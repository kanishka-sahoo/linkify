CREATE TABLE "page_versions" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"page" text NOT NULL,
	"profile" jsonb NOT NULL,
	"created" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "platform_assets" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"owner" text NOT NULL,
	"org" text,
	"link" text,
	"name" text NOT NULL,
	"config" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"created" timestamp DEFAULT now() NOT NULL,
	"due" timestamp,
	"expires" timestamp
);
--> statement-breakpoint
CREATE TABLE "platform_events" (
	"id" text PRIMARY KEY NOT NULL,
	"asset" text NOT NULL,
	"kind" text NOT NULL,
	"detail" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "secure_shares" (
	"id" text PRIMARY KEY NOT NULL,
	"owner" text NOT NULL,
	"name" text NOT NULL,
	"recipient" text,
	"password" text,
	"remaining" integer NOT NULL,
	"backend" text NOT NULL,
	"bytes" integer NOT NULL,
	"content" text,
	"encrypted" boolean NOT NULL,
	"expires" timestamp NOT NULL,
	"created" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE bio_pages DROP CONSTRAINT bio_pages_pkey;--> statement-breakpoint
ALTER TABLE "bio_pages" ADD COLUMN "id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL;--> statement-breakpoint
ALTER TABLE "bio_pages" ADD COLUMN "org" text;--> statement-breakpoint
ALTER TABLE "bio_pages" ADD COLUMN "domain" text;--> statement-breakpoint
ALTER TABLE "bio_pages" ADD COLUMN "code" text;--> statement-breakpoint
ALTER TABLE "bio_pages" ADD COLUMN "verified" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "bio_pages" ADD COLUMN "revision" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "page_versions" ADD CONSTRAINT "page_versions_page_bio_pages_id_fk" FOREIGN KEY ("page") REFERENCES "public"."bio_pages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform_assets" ADD CONSTRAINT "platform_assets_owner_user_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform_assets" ADD CONSTRAINT "platform_assets_org_organizations_id_fk" FOREIGN KEY ("org") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform_assets" ADD CONSTRAINT "platform_assets_link_links_id_fk" FOREIGN KEY ("link") REFERENCES "public"."links"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "secure_shares" ADD CONSTRAINT "secure_shares_owner_user_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "asset_scope" ON "platform_assets" USING btree ("org","owner","kind");--> statement-breakpoint
CREATE INDEX "asset_link" ON "platform_assets" USING btree ("link");--> statement-breakpoint
CREATE INDEX "asset_due" ON "platform_assets" USING btree ("kind","due");--> statement-breakpoint
CREATE INDEX "event_asset_time" ON "platform_events" USING btree ("asset","created");--> statement-breakpoint
CREATE INDEX "share_owner" ON "secure_shares" USING btree ("owner");--> statement-breakpoint
ALTER TABLE "bio_pages" ADD CONSTRAINT "bio_pages_org_organizations_id_fk" FOREIGN KEY ("org") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bio_pages" ADD CONSTRAINT "bio_pages_domain_unique" UNIQUE("domain");
--> statement-breakpoint
INSERT INTO page_versions(page,profile) SELECT id,live FROM bio_pages WHERE live IS NOT NULL;
--> statement-breakpoint
CREATE FUNCTION version_bio() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN DELETE FROM platform_events WHERE asset=OLD.id; RETURN OLD; END IF;
 IF NEW.live IS NOT NULL AND (TG_OP='INSERT' OR OLD.live IS DISTINCT FROM NEW.live) THEN
 INSERT INTO page_versions(page,profile) VALUES(NEW.id,NEW.live);
 END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER version_page AFTER INSERT OR UPDATE OF live OR DELETE ON bio_pages FOR EACH ROW EXECUTE FUNCTION version_bio();
--> statement-breakpoint
CREATE UNIQUE INDEX alias_name ON platform_assets(org,lower(name),coalesce(config->>'team','')) WHERE kind='alias';
--> statement-breakpoint
CREATE UNIQUE INDEX site_domain ON platform_assets(lower(name)) WHERE kind='site' AND enabled;
--> statement-breakpoint
CREATE UNIQUE INDEX per_link_experiment ON platform_assets(link) WHERE kind='campaign' AND enabled AND config->>'variant' <> '';
--> statement-breakpoint
CREATE FUNCTION erase_asset_events() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN DELETE FROM platform_events WHERE asset=OLD.id; RETURN OLD; END $$;
--> statement-breakpoint
CREATE TRIGGER erase_events AFTER DELETE ON platform_assets FOR EACH ROW EXECUTE FUNCTION erase_asset_events();
