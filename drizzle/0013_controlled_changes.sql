CREATE TABLE "controls" (
	"organization_id" text PRIMARY KEY NOT NULL,
	"policy" text DEFAULT 'standard' NOT NULL,
	"retention" integer,
	"domain" text,
	"challenge" text,
	"verified_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "protections" (
	"link_id" text PRIMARY KEY NOT NULL
);
--> statement-breakpoint
CREATE TABLE "saml_requests" (
	"id" text PRIMARY KEY NOT NULL,
	"value" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "automations" ADD COLUMN "paused" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "automations" ADD COLUMN "effect" text DEFAULT 'notify' NOT NULL;--> statement-breakpoint
ALTER TABLE "automations" ADD COLUMN "destination" text;--> statement-breakpoint
ALTER TABLE "automations" ADD COLUMN "condition" text DEFAULT 'any' NOT NULL;--> statement-breakpoint
ALTER TABLE "change_sets" ADD COLUMN "reviewer" text;--> statement-breakpoint
ALTER TABLE "change_sets" ADD COLUMN "approved_at" timestamp;--> statement-breakpoint
ALTER TABLE "change_sets" ADD COLUMN "scheduled_at" timestamp;--> statement-breakpoint
ALTER TABLE "change_sets" ADD COLUMN "cancelled_at" timestamp;--> statement-breakpoint
ALTER TABLE "change_sets" ADD COLUMN "failure" text;--> statement-breakpoint
ALTER TABLE "change_sets" ADD COLUMN "reason" text;--> statement-breakpoint
ALTER TABLE "controls" ADD CONSTRAINT "controls_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "protections" ADD CONSTRAINT "protections_link_id_links_id_fk" FOREIGN KEY ("link_id") REFERENCES "public"."links"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE change_sets ADD COLUMN credential text;
--> statement-breakpoint
CREATE INDEX due_changes ON change_sets(scheduled_at) WHERE applied_at IS NULL AND cancelled_at IS NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX verified_domain ON controls(domain) WHERE verified_at IS NOT NULL;
--> statement-breakpoint
CREATE FUNCTION protected_link(l links) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT l.organization_id IS NOT NULL AND (
 EXISTS(SELECT FROM protections WHERE link_id=l.id) OR EXISTS(SELECT FROM controls WHERE organization_id=l.organization_id AND
 (policy='all' OR (policy='public' AND l.audience='public'))))
$$;
--> statement-breakpoint
-- Guard every mutation path, including legacy clients. Counters and approved failover stay live.
CREATE FUNCTION require_review() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF protected_link(OLD) AND nullif(current_setting('linkify.review',true),'') IS NULL THEN
   RAISE EXCEPTION 'Protected link. Use a reviewed change set';
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER require_review BEFORE UPDATE OF url,code,title,rules,status,starts_at,expires_at,max_clicks,expired_redirect_url,password_hash,privacy_enabled,managed_key OR DELETE ON links FOR EACH ROW EXECUTE FUNCTION require_review();
--> statement-breakpoint
CREATE FUNCTION may_review(p change_sets, uid text) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT p.actor<>uid AND EXISTS(SELECT FROM active_members WHERE organization_id=p.organization_id AND user_id=uid AND role<>'guest')
 AND NOT EXISTS(SELECT FROM jsonb_array_elements(p.items) j LEFT JOIN links l ON l.id=j->>'id'
 WHERE CASE WHEN (j->>'revision')::int=0 AND p.applied_at IS NULL THEN
 NOT EXISTS(SELECT FROM active_members WHERE organization_id=p.organization_id AND user_id=uid AND role IN ('admin','owner'))
 ELSE l.organization_id IS DISTINCT FROM p.organization_id OR NOT ('manage'=ANY(link_rights(l,uid))) END)
$$;
--> statement-breakpoint
CREATE FUNCTION needs_review(p change_sets) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT EXISTS(SELECT FROM jsonb_array_elements(p.items) j JOIN links l ON l.id=j->>'id' WHERE protected_link(l))
 OR EXISTS(SELECT FROM controls WHERE organization_id=p.organization_id AND policy='all')
$$;
--> statement-breakpoint
CREATE FUNCTION reset_review() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.items IS DISTINCT FROM OLD.items OR NEW.scheduled_at IS DISTINCT FROM OLD.scheduled_at OR NEW.reason IS DISTINCT FROM OLD.reason THEN
 NEW.reviewer:=NULL; NEW.approved_at:=NULL;
 END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER reset_review BEFORE UPDATE ON change_sets FOR EACH ROW EXECUTE FUNCTION reset_review();
--> statement-breakpoint
ALTER FUNCTION apply_changes(text,text,text,boolean) RENAME TO commit_items;
--> statement-breakpoint
CREATE FUNCTION apply_changes(plan_id text,uid text,org text,undo boolean) RETURNS integer LANGUAGE plpgsql AS $$
DECLARE p change_sets; n integer;
BEGIN
 SELECT * INTO STRICT p FROM change_sets WHERE id=plan_id AND organization_id IS NOT DISTINCT FROM org AND cancelled_at IS NULL FOR UPDATE;
 IF NOT EXISTS(SELECT FROM "user" WHERE id=p.actor AND deactivated_at IS NULL AND NOT must_change_password AND role<>'guest' AND (role<>'admin' OR two_factor_enabled))
 OR (p.actor<>uid AND (p.reviewer IS DISTINCT FROM uid OR NOT may_review(p,uid))) THEN RAISE EXCEPTION 'Access changed'; END IF;
 IF NOT undo AND p.scheduled_at>now() THEN RAISE EXCEPTION 'Publication is scheduled for later'; END IF;
 IF p.credential IS NOT NULL AND ((org IS NOT NULL AND NOT EXISTS(SELECT FROM organizations WHERE id=org AND integrations)) OR NOT (
 EXISTS(SELECT FROM api_keys WHERE id=p.credential AND user_id=p.actor AND organization_id IS NOT DISTINCT FROM org AND expires_at>now() AND scopes @> array['links:read','links:write']) OR
 EXISTS(SELECT FROM oauth_grants WHERE id=p.credential AND user_id=p.actor AND organization_id IS NOT DISTINCT FROM org AND refresh_expires_at>now() AND scopes @> array['links:read','links:write'])))
 THEN RAISE EXCEPTION 'Proposal credential expired or revoked'; END IF;
 IF org IS NOT NULL THEN
   PERFORM 1 FROM organizations WHERE id=org FOR SHARE;
   PERFORM 1 FROM links WHERE id IN (SELECT j->>'id' FROM jsonb_array_elements(p.items) j) ORDER BY id FOR UPDATE;
   IF (needs_review(p) OR p.reviewer IS NOT NULL) AND (p.approved_at IS NULL OR NOT may_review(p,p.reviewer))
   THEN RAISE EXCEPTION 'Independent approval required'; END IF;
 END IF;
 PERFORM set_config('linkify.review',p.id,true);
 n:=commit_items(plan_id,p.actor,org,undo);
 PERFORM set_config('linkify.review','',true);
 RETURN n;
END $$;
--> statement-breakpoint
CREATE FUNCTION publish_due() RETURNS integer LANGUAGE plpgsql AS $$
DECLARE p change_sets; n integer:=0;
BEGIN
 FOR p IN SELECT * FROM change_sets WHERE scheduled_at<=now() AND applied_at IS NULL AND cancelled_at IS NULL AND failure IS NULL ORDER BY scheduled_at LIMIT 10 FOR UPDATE SKIP LOCKED LOOP
 BEGIN
 PERFORM apply_changes(p.id,p.actor,p.organization_id,false);
 INSERT INTO audit_logs(id,organization_id,actor_user_id,action,target_type,target_id) VALUES(gen_random_uuid()::text,p.organization_id,p.actor,'changes.scheduled','change_set',p.id);
 n:=n+1;
 EXCEPTION WHEN OTHERS THEN UPDATE change_sets SET failure='Recheck permissions, approvals and base revisions' WHERE id=p.id;
 END;
 END LOOP;
 RETURN n;
END $$;


--> statement-breakpoint
-- Each definition describes one event. Replaying a consumed event never repeats the effect.
CREATE FUNCTION flow_ready(a automations,l links) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT (a.condition='any' OR a.condition=l.status) AND CASE a.trigger
 WHEN 'expiry' THEN l.expires_at BETWEEN now() AND now()+interval '1 day'*a.threshold
 WHEN 'ended' THEN l.expires_at<=now()
 WHEN 'failure' THEN EXISTS(SELECT FROM monitors WHERE link_id=l.id AND failures>=a.threshold)
 WHEN 'departure' THEN l.organization_id IS NOT NULL AND l.steward_id IS NULL AND l.team_id IS NULL
 WHEN 'clicks' THEN l.click_count>=a.threshold
 WHEN 'spike' THEN (SELECT count(*) FROM clicks WHERE link_id=l.id AND timestamp>=now()-interval '1 hour' AND outcome='redirected')>=a.threshold
 ELSE false END
$$;
--> statement-breakpoint
CREATE FUNCTION flow_allowed(a automations,l links) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT EXISTS(SELECT FROM "user" WHERE id=a.actor AND role<>'guest' AND deactivated_at IS NULL AND NOT must_change_password AND (role<>'admin' OR two_factor_enabled))
 AND (l.user_id=a.actor OR ('manage'=ANY(link_rights(l,a.actor)) AND
 (a.trigger NOT IN ('clicks','spike') OR 'stats'=ANY(link_rights(l,a.actor)))))
 AND (a.effect<>'webhook' OR (EXISTS(SELECT FROM monitors WHERE link_id=l.id AND webhook IS NOT NULL)
 AND (l.organization_id IS NULL OR EXISTS(SELECT FROM organizations WHERE id=l.organization_id AND integrations))))
$$;
--> statement-breakpoint
CREATE FUNCTION fire_flows(target text DEFAULT NULL) RETURNS integer LANGUAGE plpgsql AS $$
DECLARE a automations; l links; n integer:=0; cfg jsonb;
BEGIN
 FOR a IN SELECT t.* FROM automations t JOIN links x ON x.id=t.link_id
  WHERE t.fired IS NULL AND NOT t.paused AND (target IS NULL OR target=t.id) AND flow_allowed(t,x) AND flow_ready(t,x)
  ORDER BY t.id LIMIT 50 FOR UPDATE OF t SKIP LOCKED LOOP
   SELECT * INTO l FROM links WHERE id=a.link_id FOR UPDATE;
   IF NOT coalesce(flow_allowed(a,l) AND flow_ready(a,l),false) THEN CONTINUE; END IF;
   IF a.effect='propose' THEN
     cfg:=jsonb_build_object('url',l.url,'title',l.title,'code',l.code,'rules',l.rules,'key',l.managed_key,'status',l.status,'expiresAt',l.expires_at,'fallback',l.expired_redirect_url);
     INSERT INTO change_sets(id,actor,organization_id,environment,reason,items)
     VALUES(a.id,a.actor,l.organization_id,'production','Automation · '||a.trigger,jsonb_build_array(jsonb_build_object('id',l.id,'revision',l.revision,'retire',false,'before',cfg,'after',cfg||jsonb_build_object('url',a.destination))));
   END IF;
   INSERT INTO link_events(id,link_id,kind,next_attempt) VALUES(a.id,l.id,CASE WHEN a.effect='notify' THEN a.trigger ELSE a.trigger||' · '||a.effect END,
   CASE WHEN a.effect IN ('notify','webhook') AND EXISTS(SELECT FROM monitors WHERE link_id=l.id AND webhook IS NOT NULL) THEN now() END);
   UPDATE automations SET fired=now() WHERE id=a.id;
   n:=n+1;
 END LOOP;
 RETURN n;
END $$;
