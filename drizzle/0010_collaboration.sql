CREATE TABLE "link_events" (
	"id" text PRIMARY KEY NOT NULL,
	"link_id" text NOT NULL,
	"kind" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"next_attempt" timestamp,
	"delivered_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "invitations" (
	"hash" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"user_id" text NOT NULL,
	"invited_by" text NOT NULL,
	"role" text NOT NULL,
	"expires_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "link_grants" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"link_id" text NOT NULL,
	"user_id" text,
	"team_id" text,
	"permission" text NOT NULL,
	"expires_at" timestamp,
	"granted_by" text NOT NULL,
	CONSTRAINT "grant_recipient" CHECK (("link_grants"."user_id" is null) <> ("link_grants"."team_id" is null))
);
--> statement-breakpoint
CREATE TABLE "monitors" (
	"link_id" text PRIMARY KEY NOT NULL,
	"expected" text,
	"auto_return" boolean DEFAULT true NOT NULL,
	"failures" integer DEFAULT 0 NOT NULL,
	"successes" integer DEFAULT 0 NOT NULL,
	"last_check" timestamp,
	"next_check" timestamp DEFAULT now() NOT NULL,
	"last_result" text,
	"webhook" text,
	"secret" text
);
--> statement-breakpoint
CREATE TABLE "placements" (
	"id" text PRIMARY KEY NOT NULL,
	"link_id" text NOT NULL,
	"label" text NOT NULL,
	"owner" text NOT NULL,
	"quantity" integer,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"retired_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "link_revisions" (
	"link_id" text NOT NULL,
	"revision" integer NOT NULL,
	"actor" text,
	"reason" text,
	"config" jsonb NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "link_revisions_link_id_revision_pk" PRIMARY KEY("link_id","revision")
);
--> statement-breakpoint
ALTER TABLE "api_keys" ADD COLUMN "organization_id" text;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD COLUMN "organization_id" text;--> statement-breakpoint
ALTER TABLE "links" ADD COLUMN "steward_id" text;--> statement-breakpoint
ALTER TABLE "links" ADD COLUMN "creator_id" text;--> statement-breakpoint
ALTER TABLE "links" ADD COLUMN "audience" text DEFAULT 'private' NOT NULL;--> statement-breakpoint
ALTER TABLE "links" ADD COLUMN "listed" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "links" ADD COLUMN "revision" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "links" ADD COLUMN "changed_by" text;--> statement-breakpoint
ALTER TABLE "links" ADD COLUMN "change_reason" text;--> statement-breakpoint
ALTER TABLE "links" ADD COLUMN "backup_url" text;--> statement-breakpoint
ALTER TABLE "links" ADD COLUMN "using_backup" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "oauth_codes" ADD COLUMN "organization_id" text;--> statement-breakpoint
ALTER TABLE "oauth_grants" ADD COLUMN "organization_id" text;--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "directory" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "analytics" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "integrations" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "link_events" ADD CONSTRAINT "link_events_link_id_links_id_fk" FOREIGN KEY ("link_id") REFERENCES "public"."links"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_invited_by_user_id_fk" FOREIGN KEY ("invited_by") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "link_workspace" ON "links" USING btree ("organization_id","id");--> statement-breakpoint
ALTER TABLE "link_grants" ADD CONSTRAINT "grant_link" FOREIGN KEY ("organization_id","link_id") REFERENCES "public"."links"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "link_grants" ADD CONSTRAINT "grant_member" FOREIGN KEY ("organization_id","user_id") REFERENCES "public"."memberships"("organization_id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "link_grants" ADD CONSTRAINT "grant_team" FOREIGN KEY ("organization_id","team_id") REFERENCES "public"."teams"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "monitors" ADD CONSTRAINT "monitors_link_id_links_id_fk" FOREIGN KEY ("link_id") REFERENCES "public"."links"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "placements" ADD CONSTRAINT "placements_link_id_links_id_fk" FOREIGN KEY ("link_id") REFERENCES "public"."links"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "link_revisions" ADD CONSTRAINT "link_revisions_link_id_links_id_fk" FOREIGN KEY ("link_id") REFERENCES "public"."links"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "event_due" ON "link_events" USING btree ("next_attempt");--> statement-breakpoint
CREATE INDEX "event_link" ON "link_events" USING btree ("link_id","created_at");--> statement-breakpoint
CREATE INDEX "grants_link" ON "link_grants" USING btree ("link_id","user_id","team_id");--> statement-breakpoint
CREATE INDEX "monitor_due" ON "monitors" USING btree ("next_check");--> statement-breakpoint
ALTER TABLE "api_keys" ADD CONSTRAINT "api_keys_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "links" ADD CONSTRAINT "links_steward_id_user_id_fk" FOREIGN KEY ("steward_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "links" ADD CONSTRAINT "links_creator_id_user_id_fk" FOREIGN KEY ("creator_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "oauth_codes" ADD CONSTRAINT "oauth_codes_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "oauth_grants" ADD CONSTRAINT "oauth_grants_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "links" ADD CONSTRAINT "link_audience" CHECK ("links"."audience" in ('private','members','public'));
--> statement-breakpoint
-- All readers, including the redirect handler, use the same current membership.
CREATE VIEW active_members AS
 SELECT m.* FROM memberships m JOIN "user" u ON u.id=m.user_id
 WHERE m.suspended_at IS NULL AND (m.expires_at IS NULL OR m.expires_at>now())
 AND u.deactivated_at IS NULL AND NOT u.must_change_password AND u.role <> 'guest'
 AND ((m.role NOT IN ('owner','admin') AND u.role <> 'admin') OR u.two_factor_enabled);
--> statement-breakpoint
CREATE FUNCTION link_rights(l links, uid text, excluded_grant text DEFAULT NULL) RETURNS text[] LANGUAGE sql STABLE AS $$
 WITH member AS (SELECT * FROM active_members WHERE organization_id=l.organization_id AND user_id=uid),
 mine AS (SELECT t.* FROM team_members t JOIN member m USING(organization_id,user_id) WHERE m.role <> 'guest'),
 rights AS (
   SELECT 'manage' AS p FROM member WHERE role <> 'guest' AND l.steward_id=uid AND l.team_id IS NULL
   UNION SELECT CASE role WHEN 'lead' THEN 'manage' WHEN 'editor' THEN 'edit' END FROM mine WHERE team_id=l.team_id
   UNION SELECT 'open' FROM member WHERE role <> 'guest' AND l.audience='members'
   UNION SELECT 'open' FROM member WHERE l.audience='public'
   UNION SELECT g.permission FROM link_grants g JOIN member m USING(organization_id)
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
CREATE FUNCTION revision_config(l links) RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('url',l.url,'title',l.title,'code',l.code,'tags',l.tags,'status',l.status,
 'startsAt',l.starts_at,'expiresAt',l.expires_at,'maxClicks',l.max_clicks,'expiredRedirectUrl',l.expired_redirect_url)
$$;
--> statement-breakpoint
INSERT INTO link_revisions(link_id,revision,config,reason,created_at)
 SELECT id,revision,revision_config(links),'Baseline',updated_at FROM links;
--> statement-breakpoint
CREATE FUNCTION advance_link() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='UPDATE' THEN
   IF (to_jsonb(NEW)-ARRAY['updated_at','changed_by','change_reason','click_count']) =
      (to_jsonb(OLD)-ARRAY['updated_at','changed_by','change_reason','click_count']) THEN RETURN NEW; END IF;
   NEW.revision := OLD.revision+1;
   IF NEW.organization_id IS DISTINCT FROM OLD.organization_id THEN
     DELETE FROM monitors WHERE link_id=NEW.id;
     DELETE FROM link_events WHERE link_id=NEW.id;
     DELETE FROM link_revisions WHERE link_id=NEW.id;
     NEW.backup_url := NULL;
     NEW.using_backup := false;
   END IF;
   IF NEW.url IS DISTINCT FROM OLD.url THEN
     NEW.using_backup := false;
     UPDATE monitors SET failures=0,successes=0,next_check=now(),last_result=null WHERE link_id=NEW.id;
   END IF;
 END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER advance_link BEFORE UPDATE OF url,code,title,tags,status,starts_at,expires_at,max_clicks,expired_redirect_url,password_hash,privacy_enabled,user_id,organization_id,steward_id,team_id,audience,listed,backup_url,using_backup ON links FOR EACH ROW EXECUTE FUNCTION advance_link();
--> statement-breakpoint
CREATE FUNCTION save_revision() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='UPDATE' AND NEW.revision=OLD.revision THEN RETURN NEW; END IF;
 INSERT INTO link_revisions(link_id,revision,actor,reason,config)
 VALUES(NEW.id,NEW.revision,coalesce(NEW.changed_by,NEW.user_id),NEW.change_reason,revision_config(NEW));
 IF TG_OP='UPDATE' THEN
   INSERT INTO link_events(id,link_id,kind,next_attempt)
     SELECT gen_random_uuid()::text,NEW.id,'changed',now() FROM monitors WHERE link_id=NEW.id AND webhook IS NOT NULL;
 END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER save_revision AFTER INSERT OR UPDATE OF url,code,title,tags,status,starts_at,expires_at,max_clicks,expired_redirect_url,password_hash,privacy_enabled,user_id,organization_id,steward_id,team_id,audience,listed,backup_url,using_backup ON links FOR EACH ROW EXECUTE FUNCTION save_revision();
--> statement-breakpoint
CREATE FUNCTION guard_membership() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.role='owner' AND OLD.suspended_at IS NULL THEN
   PERFORM 1 FROM organizations WHERE id=OLD.organization_id FOR UPDATE;
   IF NOT EXISTS(SELECT 1 FROM active_members WHERE organization_id=OLD.organization_id AND role='owner' AND user_id<>OLD.user_id)
     THEN RAISE EXCEPTION 'Keep at least one active owner'; END IF;
 END IF;
 IF TG_OP='DELETE' OR NEW.suspended_at IS NOT NULL THEN
   DELETE FROM api_keys WHERE organization_id=OLD.organization_id AND user_id=OLD.user_id;
   DELETE FROM oauth_codes WHERE organization_id=OLD.organization_id AND user_id=OLD.user_id;
   DELETE FROM oauth_grants WHERE organization_id=OLD.organization_id AND user_id=OLD.user_id;
   DELETE FROM invitations WHERE organization_id=OLD.organization_id AND (user_id=OLD.user_id OR invited_by=OLD.user_id);
   IF TG_OP='DELETE' THEN
     UPDATE links SET steward_id=NULL,changed_by=NULL,change_reason='Member removed' WHERE organization_id=OLD.organization_id AND steward_id=OLD.user_id;
     RETURN OLD;
   END IF;
 END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER guard_membership BEFORE DELETE OR UPDATE OF role,suspended_at ON memberships FOR EACH ROW EXECUTE FUNCTION guard_membership();
--> statement-breakpoint
CREATE FUNCTION guard_owner_account() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.deactivated_at IS NOT NULL OR NOT coalesce(NEW.two_factor_enabled,false) THEN
   PERFORM 1 FROM organizations WHERE id IN (SELECT organization_id FROM memberships WHERE user_id=OLD.id AND role='owner') ORDER BY id FOR UPDATE;
   IF EXISTS(SELECT 1 FROM active_members m WHERE m.user_id=OLD.id AND m.role='owner' AND NOT EXISTS
     (SELECT 1 FROM active_members a WHERE a.organization_id=m.organization_id AND a.user_id<>OLD.id AND a.role='owner'))
   THEN RAISE EXCEPTION 'Assign another organization owner first'; END IF;
 END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER guard_owner_account BEFORE UPDATE OF deactivated_at,two_factor_enabled ON "user" FOR EACH ROW EXECUTE FUNCTION guard_owner_account();
