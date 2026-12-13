CREATE TABLE "access_requests" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"user_id" text NOT NULL,
	"link_id" text NOT NULL,
	"reason" text NOT NULL,
	"state" text DEFAULT 'pending' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "automations" (
	"id" text PRIMARY KEY NOT NULL,
	"link_id" text NOT NULL,
	"actor" text NOT NULL,
	"trigger" text NOT NULL,
	"threshold" integer NOT NULL,
	"fired" timestamp
);
--> statement-breakpoint
CREATE TABLE "change_sets" (
	"id" text PRIMARY KEY NOT NULL,
	"actor" text NOT NULL,
	"organization_id" text,
	"environment" text NOT NULL,
	"items" jsonb NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"applied_at" timestamp,
	"reverted_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "custom_roles" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"name" text NOT NULL,
	"permissions" text[] NOT NULL
);
--> statement-breakpoint
CREATE TABLE "evidence" (
	"source_id" text NOT NULL,
	"link_id" text NOT NULL,
	"path" text NOT NULL,
	"anchor" text DEFAULT '' NOT NULL,
	"seen" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "evidence_source_id_link_id_path_anchor_pk" PRIMARY KEY("source_id","link_id","path","anchor")
);
--> statement-breakpoint
CREATE TABLE "operations" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"actor" text NOT NULL,
	"rows" jsonb NOT NULL,
	"cursor" integer DEFAULT 0 NOT NULL,
	"state" text DEFAULT 'draft' NOT NULL,
	"results" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "scim_identities" (
	"organization_id" text NOT NULL,
	"external_id" text NOT NULL,
	"resource_id" text NOT NULL,
	"kind" text NOT NULL,
	CONSTRAINT "scim_identities_organization_id_kind_external_id_pk" PRIMARY KEY("organization_id","kind","external_id")
);
--> statement-breakpoint
CREATE TABLE "sources" (
	"id" text PRIMARY KEY NOT NULL,
	"actor" text NOT NULL,
	"organization_id" text,
	"root" text NOT NULL,
	"checked" timestamp,
	"coverage" text
);
--> statement-breakpoint
ALTER TABLE "link_grants" ADD COLUMN "reviewed_at" timestamp;--> statement-breakpoint
ALTER TABLE "links" ADD COLUMN "rules" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "links" ADD COLUMN "managed_key" text;--> statement-breakpoint
ALTER TABLE "monitors" ADD COLUMN "archive" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "monitors" ADD COLUMN "baseline" text;--> statement-breakpoint
ALTER TABLE "monitors" ADD COLUMN "destination_host" text;--> statement-breakpoint
ALTER TABLE "access_requests" ADD CONSTRAINT "request_member" FOREIGN KEY ("organization_id","user_id") REFERENCES "public"."memberships"("organization_id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "access_requests" ADD CONSTRAINT "request_link" FOREIGN KEY ("organization_id","link_id") REFERENCES "public"."links"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "automations" ADD CONSTRAINT "automations_link_id_links_id_fk" FOREIGN KEY ("link_id") REFERENCES "public"."links"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "automations" ADD CONSTRAINT "automations_actor_user_id_fk" FOREIGN KEY ("actor") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "change_sets" ADD CONSTRAINT "change_sets_actor_user_id_fk" FOREIGN KEY ("actor") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "change_sets" ADD CONSTRAINT "change_sets_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "custom_roles" ADD CONSTRAINT "custom_roles_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evidence" ADD CONSTRAINT "evidence_source_id_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."sources"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evidence" ADD CONSTRAINT "evidence_link_id_links_id_fk" FOREIGN KEY ("link_id") REFERENCES "public"."links"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "operations" ADD CONSTRAINT "operations_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "operations" ADD CONSTRAINT "operations_actor_user_id_fk" FOREIGN KEY ("actor") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scim_identities" ADD CONSTRAINT "scim_identities_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sources" ADD CONSTRAINT "sources_actor_user_id_fk" FOREIGN KEY ("actor") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sources" ADD CONSTRAINT "sources_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "custom_role_name" ON "custom_roles" USING btree ("organization_id","name");--> statement-breakpoint
CREATE INDEX "ref_link" ON "evidence" USING btree ("link_id");--> statement-breakpoint
CREATE INDEX "jobs_due" ON "operations" USING btree ("state","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "scim_resource" ON "scim_identities" USING btree ("organization_id","kind","resource_id");--> statement-breakpoint
CREATE INDEX "source_actor" ON "sources" USING btree ("actor","organization_id");--> statement-breakpoint
CREATE UNIQUE INDEX "managed_personal" ON "links" USING btree ("user_id","managed_key");--> statement-breakpoint
CREATE UNIQUE INDEX "managed_org" ON "links" USING btree ("organization_id","managed_key");--> statement-breakpoint
CREATE INDEX "links_directory" ON "links" USING btree ("organization_id","code");
--> statement-breakpoint
CREATE OR REPLACE FUNCTION link_rights(l links, uid text, excluded_grant text DEFAULT NULL) RETURNS text[] LANGUAGE sql STABLE AS $$
 WITH member AS (SELECT * FROM active_members WHERE organization_id=l.organization_id AND user_id=uid),
 mine AS (SELECT t.* FROM team_members t JOIN member m USING(organization_id,user_id) WHERE m.role <> 'guest'),
 rights AS (
   SELECT 'manage' AS p FROM member WHERE role <> 'guest' AND l.steward_id=uid AND l.team_id IS NULL
   UNION SELECT CASE role WHEN 'lead' THEN 'manage' WHEN 'editor' THEN 'edit' END FROM mine WHERE team_id=l.team_id
   UNION SELECT 'open' FROM member WHERE role <> 'guest' AND l.audience='members'
   UNION SELECT 'open' FROM member WHERE l.audience='public'
   UNION SELECT unnest(coalesce((select permissions from custom_roles r where r.organization_id=g.organization_id and g.permission='role:'||r.id),array[g.permission])) FROM link_grants g JOIN member m USING(organization_id)
    WHERE g.link_id=l.id AND g.id IS DISTINCT FROM excluded_grant AND (g.expires_at IS NULL OR g.expires_at>now())
    AND (g.user_id=uid OR g.team_id IN (SELECT team_id FROM mine))
    AND (m.role <> 'guest' OR (g.expires_at IS NOT NULL AND g.permission IN ('open','view','stats')))
 ), expanded AS (
   SELECT p FROM rights WHERE p IS NOT NULL
   UNION SELECT 'edit' FROM rights WHERE p='manage'
   UNION SELECT 'view' FROM rights WHERE p IN ('manage','edit')
 )
 SELECT ARRAY(SELECT p FROM expanded WHERE p NOT IN ('log','stats') OR
   EXISTS (SELECT 1 FROM organizations WHERE id=l.organization_id AND analytics))
$$;
--> statement-breakpoint
-- Snapshot only restorable fields. Counters, credentials, audience, privacy and grants stay live.
CREATE OR REPLACE FUNCTION revision_config(l links) RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('url',l.url,'title',l.title,'code',l.code,'tags',l.tags,'status',l.status,
 'startsAt',l.starts_at,'expiresAt',l.expires_at,'maxClicks',l.max_clicks,'expiredRedirectUrl',l.expired_redirect_url,'rules',l.rules)
$$;
--> statement-breakpoint
DROP TRIGGER advance_link ON links;
--> statement-breakpoint
DROP TRIGGER save_revision ON links;
--> statement-breakpoint
CREATE TRIGGER advance_link BEFORE UPDATE OF rules,managed_key,url,code,title,tags,status,starts_at,expires_at,max_clicks,expired_redirect_url,password_hash,privacy_enabled,user_id,organization_id,steward_id,team_id,audience,listed,backup_url,using_backup ON links FOR EACH ROW EXECUTE FUNCTION advance_link();
--> statement-breakpoint
CREATE TRIGGER save_revision AFTER INSERT OR UPDATE OF rules,managed_key,url,code,title,tags,status,starts_at,expires_at,max_clicks,expired_redirect_url,password_hash,privacy_enabled,user_id,organization_id,steward_id,team_id,audience,listed,backup_url,using_backup ON links FOR EACH ROW EXECUTE FUNCTION save_revision();
--> statement-breakpoint
-- Lock the draft and its targets in a stable order. Any stale or revoked item aborts the whole operation.
CREATE FUNCTION apply_changes(plan_id text, uid text, org text, undo boolean) RETURNS integer LANGUAGE plpgsql AS $$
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
     UPDATE links SET url=config->>'url',title=config->>'title',rules=config->'rules',
       expires_at=(config->>'expiresAt')::timestamp,status=config->>'status',expired_redirect_url=config->>'fallback',
       updated_at=now(),changed_by=uid,change_reason=CASE WHEN undo THEN 'Rollback ' ELSE 'Apply ' END||plan_id
     WHERE id=target.id;
   END IF;
   n:=n+1;
 END LOOP;
 UPDATE change_sets SET applied_at=coalesce(applied_at,now()),reverted_at=CASE WHEN undo THEN now() END WHERE id=plan_id;
 RETURN n;
END $$;
--> statement-breakpoint
-- Each invocation is one transaction. Repeating an already processed batch cannot duplicate membership or invitations.
CREATE FUNCTION process_operation(job text, tokens jsonb) RETURNS integer LANGUAGE plpgsql AS $$
DECLARE j operations; r jsonb; person text; result text; progress integer:=0;
BEGIN
 SELECT * INTO j FROM operations WHERE id=job AND state='running' FOR UPDATE;
 IF NOT FOUND OR NOT (tokens ? j.cursor::text) THEN RETURN 0; END IF;
 IF NOT EXISTS(SELECT FROM active_members WHERE organization_id=j.organization_id AND user_id=j.actor AND role IN ('owner','admin'))
 THEN UPDATE operations SET state='blocked' WHERE id=job; RETURN 0; END IF;
 FOR r IN SELECT value FROM jsonb_array_elements(j.rows) OFFSET j.cursor LIMIT 25 LOOP
   BEGIN
     SELECT id INTO STRICT person FROM "user" WHERE email=r->>'email' AND role<>'guest' AND deactivated_at IS NULL;
     IF person=j.actor OR left(person,4)='svc_' OR EXISTS(SELECT FROM scim_identities WHERE organization_id=j.organization_id AND resource_id=person AND kind='Users')
     THEN result:='protected';
     ELSIF r->>'action'='invite' THEN
       PERFORM pg_advisory_xact_lock(hashtext(j.organization_id),hashtext(person));
       IF EXISTS(SELECT FROM invitations WHERE organization_id=j.organization_id AND user_id=person AND expires_at>now()) THEN result:='already invited'; ELSIF EXISTS(SELECT FROM memberships WHERE organization_id=j.organization_id AND user_id=person)
       THEN result:='already joined';
       ELSE
         INSERT INTO invitations(hash,organization_id,user_id,invited_by,role,expires_at)
           VALUES(tokens->>j.cursor::text,j.organization_id,person,j.actor,r->>'role',now()+interval '7 days');
         result:='invited';
       END IF;
     ELSE
       UPDATE memberships SET role=r->>'role' WHERE organization_id=j.organization_id AND user_id=person AND role IN ('member','guest');
       IF FOUND THEN
         IF r->>'role'='guest' THEN
            DELETE FROM team_members WHERE user_id=person AND organization_id=j.organization_id;
            DELETE FROM link_grants WHERE user_id=person AND organization_id=j.organization_id;
            DELETE FROM api_keys WHERE user_id=person AND organization_id=j.organization_id;
            DELETE FROM oauth_grants WHERE user_id=person AND organization_id=j.organization_id;
            DELETE FROM oauth_codes WHERE user_id=person AND organization_id=j.organization_id;
         END IF;
         result:='updated';
       ELSE result:='not eligible'; END IF;
     END IF;
   EXCEPTION WHEN no_data_found THEN result:='account not found'; WHEN OTHERS THEN result:='failed'; END;
   j.results:=j.results||jsonb_build_array(result);
   j.cursor:=j.cursor+1; progress:=progress+1;
 END LOOP;
 UPDATE operations SET results=j.results,cursor=j.cursor,state=CASE WHEN j.cursor=jsonb_array_length(j.rows) THEN 'done' ELSE 'running' END WHERE id=job;
 RETURN progress;
END $$;
--> statement-breakpoint
CREATE UNIQUE INDEX one_access_request ON access_requests(link_id,user_id) WHERE state='pending';
--> statement-breakpoint
CREATE INDEX membership_search ON memberships(organization_id,role,user_id);
--> statement-breakpoint
CREATE INDEX org_audit ON audit_logs(organization_id,created_at);
--> statement-breakpoint
CREATE FUNCTION clear_workspace_extras() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 DELETE FROM sources WHERE actor=OLD.user_id AND organization_id=OLD.organization_id;
 DELETE FROM change_sets WHERE actor=OLD.user_id AND organization_id=OLD.organization_id;
 DELETE FROM operations WHERE actor=OLD.user_id AND organization_id=OLD.organization_id;
 DELETE FROM automations a USING links l WHERE a.link_id=l.id AND l.organization_id=OLD.organization_id AND a.actor=OLD.user_id;
 RETURN OLD;
END $$;
--> statement-breakpoint
CREATE TRIGGER clear_workspace_extras AFTER DELETE ON memberships FOR EACH ROW EXECUTE FUNCTION clear_workspace_extras();

--> statement-breakpoint
CREATE FUNCTION clear_managed_binding() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.organization_id IS DISTINCT FROM OLD.organization_id OR NEW.user_id IS DISTINCT FROM OLD.user_id THEN
   NEW.managed_key:=NULL;
   DELETE FROM evidence WHERE link_id=OLD.id;
   DELETE FROM automations WHERE link_id=OLD.id;
 END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER clear_managed_binding BEFORE UPDATE OF user_id,organization_id ON links FOR EACH ROW EXECUTE FUNCTION clear_managed_binding();
