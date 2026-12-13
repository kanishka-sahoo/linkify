CREATE TABLE "qr_designs" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text,
	"organization_id" text,
	"name" text NOT NULL,
	"style" jsonb NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "clicks" ADD COLUMN "placement_id" text;--> statement-breakpoint
ALTER TABLE "instance_options" ADD COLUMN "studio" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "studio" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "placements" ADD COLUMN "print_run" text;--> statement-breakpoint
ALTER TABLE "placements" ADD COLUMN "verified_at" timestamp;--> statement-breakpoint
ALTER TABLE "placements" ADD COLUMN "destination_hash" text;--> statement-breakpoint
ALTER TABLE "placements" ADD COLUMN "design_id" text;--> statement-breakpoint
ALTER TABLE "placements" ADD COLUMN "print_base" text;--> statement-breakpoint
ALTER TABLE "teams" ADD COLUMN "studio_pin" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "workspace_preferences" ADD COLUMN "studio" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "workspace_preferences" ADD COLUMN "studio_pin" text DEFAULT 'team' NOT NULL;--> statement-breakpoint
ALTER TABLE "workspace_preferences" ADD COLUMN "hide_tools" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "qr_designs" ADD CONSTRAINT "qr_designs_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "qr_designs" ADD CONSTRAINT "qr_designs_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "qr_design_scope" ON "qr_designs" USING btree ("organization_id","user_id");--> statement-breakpoint
CREATE INDEX "clicks_placement_idx" ON "clicks" USING btree ("placement_id") WHERE "clicks"."placement_id" is not null;
--> statement-breakpoint
-- Preserve only identifiers in lifecycle metadata. Existing audit retention applies.
CREATE FUNCTION record_resource_event() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE kind text;
BEGIN
  IF (NEW.organization_id,NEW.user_id,NEW.steward_id,NEW.team_id) IS DISTINCT FROM
        (OLD.organization_id,OLD.user_id,OLD.steward_id,OLD.team_id) THEN
    kind:='transferred';
    IF (NEW.organization_id,NEW.user_id) IS DISTINCT FROM (OLD.organization_id,OLD.user_id) THEN
      UPDATE placements SET design_id=NULL WHERE link_id=NEW.id;
    END IF;
  ELSIF NEW.status IS DISTINCT FROM OLD.status AND NEW.status<>'active' THEN kind:='retired';
  ELSIF NEW.audience IS DISTINCT FROM OLD.audience OR NEW.status IS DISTINCT FROM OLD.status THEN kind:='published';
  ELSE RETURN NEW; END IF;
  INSERT INTO audit_logs(id,action,organization_id,target_type,target_id,metadata)
    VALUES(gen_random_uuid()::text,'resource.'||kind,NEW.organization_id,'link',NEW.id,
     jsonb_build_object('owner',coalesce(NEW.team_id,NEW.steward_id,NEW.user_id),'revision',NEW.revision));
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER resource_lifecycle AFTER UPDATE OF status,user_id,organization_id,steward_id,team_id,audience
 ON links FOR EACH ROW EXECUTE FUNCTION record_resource_event();
--> statement-breakpoint
-- A common projection for consumers. No new per-visit writes or visitor fields.
CREATE VIEW resource_events AS
 SELECT 'audit:'||id event_id,organization_id,coalesce(metadata->>'owner',actor_user_id) owner_id,
 target_type resource_type,target_id resource_id,action kind,created_at occurred_at
 FROM audit_logs WHERE action LIKE 'resource.%' OR action LIKE 'qr.%'
 UNION ALL
 SELECT 'revision:'||r.link_id||':'||r.revision,l.organization_id,coalesce(l.team_id,l.steward_id,l.user_id),
 'link',r.link_id,CASE WHEN r.revision=1 THEN 'resource.created' ELSE 'resource.revised' END,r.created_at
 FROM link_revisions r JOIN links l ON l.id=r.link_id
 UNION ALL
 SELECT 'visit:'||c.id,l.organization_id,coalesce(l.team_id,l.steward_id,l.user_id),
 CASE WHEN c.placement_id IS NULL THEN 'link' ELSE 'placement' END,coalesce(c.placement_id,l.id),'resource.used',c.timestamp
 FROM clicks c JOIN links l ON l.id=c.link_id WHERE c.outcome='redirected';
--> statement-breakpoint
CREATE FUNCTION cleanup_personal_designs() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 DELETE FROM qr_designs WHERE user_id=OLD.id AND organization_id IS NULL;
 RETURN OLD;
END $$;
--> statement-breakpoint
CREATE TRIGGER cleanup_personal_designs BEFORE DELETE ON "user" FOR EACH ROW EXECUTE FUNCTION cleanup_personal_designs();
