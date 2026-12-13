-- Restricting access is always immediate. Publishing a protected link uses the normal review queue.
CREATE FUNCTION guard_publication() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.audience='public' AND OLD.audience<>'public' AND protected_link(NEW)
 AND nullif(current_setting('linkify.review',true),'') IS NULL
 THEN RAISE EXCEPTION 'Protected link. Submit publication for review'; END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER guard_publication BEFORE UPDATE OF audience ON links FOR EACH ROW EXECUTE FUNCTION guard_publication();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION needs_review(p change_sets) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT EXISTS(SELECT FROM jsonb_array_elements(p.items) j LEFT JOIN links l ON l.id=j->>'id'
 WHERE protected_link(l) OR j->'after'->>'audience'='public')
 OR EXISTS(SELECT FROM controls WHERE organization_id=p.organization_id AND policy='all')
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION commit_items(plan_id text, uid text, org text, undo boolean) RETURNS integer LANGUAGE plpgsql AS $$
DECLARE plan change_sets; item jsonb; target links; config jsonb; n integer:=0;
BEGIN
 SELECT * INTO STRICT plan FROM change_sets WHERE id=plan_id AND actor=uid
  AND organization_id IS NOT DISTINCT FROM org AND (applied_at IS NOT NULL)=undo AND reverted_at IS NULL FOR UPDATE;
 IF org IS NOT NULL AND NOT EXISTS(SELECT FROM active_members WHERE user_id=uid AND organization_id=org AND role<>'guest')
 THEN RAISE EXCEPTION 'Membership changed'; END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(plan.items) ORDER BY value->>'id' LOOP
   config:=CASE WHEN undo THEN item->'before' ELSE item->'after' END;
   SELECT * INTO target FROM links WHERE id=item->>'id' FOR UPDATE;
   IF NOT undo AND (item->>'revision')::int=0 THEN
     INSERT INTO links(id,user_id,organization_id,steward_id,creator_id,changed_by,change_reason,code,url,title,rules,managed_key,expires_at,privacy_enabled,audience)
     VALUES(item->>'id',CASE WHEN org IS NULL THEN uid END,org,CASE WHEN org IS NOT NULL THEN uid END,uid,uid,plan_id,
       config->>'code',config->>'url',config->>'title',config->'rules',config->>'key',(config->>'expiresAt')::timestamp,org IS NOT NULL,
       CASE WHEN org IS NULL THEN 'private' ELSE 'members' END);
   ELSE
     IF target.id IS NULL OR target.organization_id IS DISTINCT FROM org OR
       target.revision<>(item->>'revision')::int+undo::int OR
       (org IS NULL AND target.user_id IS DISTINCT FROM uid) OR
       (org IS NOT NULL AND NOT ('edit'=ANY(link_rights(target,uid))))
     THEN RAISE EXCEPTION 'Conflict or access changed for %',item->>'id'; END IF;
     IF config->>'status'='paused' AND item->>'retire'='true' AND org IS NOT NULL AND NOT ('manage'=ANY(link_rights(target,uid)))
     THEN RAISE EXCEPTION 'Management rights required'; END IF;
     IF config ? 'audience' THEN
       IF NOT ('manage'=ANY(link_rights(target,uid))) OR
         (config->>'audience'='public' AND NOT ('publish'=ANY(link_rights(target,uid))) AND
          NOT EXISTS(SELECT FROM active_members WHERE organization_id=org AND user_id=uid AND role IN ('owner','admin')))
       THEN RAISE EXCEPTION 'Publishing access changed'; END IF;
       IF (config->>'listed')::boolean AND NOT EXISTS(SELECT FROM organizations WHERE id=org AND directory)
       THEN RAISE EXCEPTION 'Directory disabled'; END IF;
     END IF;
     UPDATE links SET audience=coalesce(config->>'audience',audience),listed=coalesce((config->>'listed')::boolean,listed),url=config->>'url',title=config->>'title',rules=config->'rules',
       expires_at=(config->>'expiresAt')::timestamp,status=config->>'status',expired_redirect_url=config->>'fallback',
       updated_at=now(),changed_by=uid,change_reason=CASE WHEN undo THEN 'Rollback ' ELSE 'Apply ' END||plan_id
     WHERE id=target.id;
   END IF;
   n:=n+1;
 END LOOP;
 UPDATE change_sets SET applied_at=coalesce(applied_at,now()),reverted_at=CASE WHEN undo THEN now() END WHERE id=plan_id;
 RETURN n;
END $$;
