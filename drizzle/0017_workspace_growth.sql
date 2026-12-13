CREATE TABLE "instance_options" (
	"id" integer PRIMARY KEY NOT NULL,
	"creation" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "workspace_preferences" (
	"user_id" text PRIMARY KEY NOT NULL,
	"tools" boolean DEFAULT false NOT NULL,
	"collections" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
ALTER TABLE "memberships" ADD COLUMN "manager_id" text;--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "multiple" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "hierarchy" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "identity" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "teams" ADD COLUMN "parent_id" text;--> statement-breakpoint
ALTER TABLE "teams" ADD COLUMN "tools" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "workspace_preferences" ADD CONSTRAINT "workspace_preferences_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
-- Reporting relationships never participate in link_rights.
ALTER TABLE teams ADD CONSTRAINT team_parent_scope FOREIGN KEY(organization_id,parent_id)
  REFERENCES teams(organization_id,id) ON DELETE SET NULL (parent_id);
--> statement-breakpoint
ALTER TABLE memberships ADD CONSTRAINT manager_scope FOREIGN KEY(organization_id,manager_id)
  REFERENCES memberships(organization_id,user_id) ON DELETE SET NULL (manager_id);
--> statement-breakpoint
CREATE FUNCTION validate_structure() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE enabled boolean; many boolean; cyclic boolean;
BEGIN
  SELECT hierarchy,multiple INTO enabled,many FROM organizations WHERE id=NEW.organization_id FOR UPDATE;
  IF TG_TABLE_NAME='teams' THEN
    IF TG_OP='INSERT' AND NOT many AND EXISTS(SELECT FROM teams WHERE organization_id=NEW.organization_id)
      THEN RAISE EXCEPTION 'Enable multiple teams first'; END IF;
    IF NEW.parent_id IS NULL THEN RETURN NEW; END IF;
    WITH RECURSIVE chain(id) AS (
      SELECT NEW.parent_id UNION SELECT t.parent_id FROM teams t JOIN chain c ON t.id=c.id WHERE t.organization_id=NEW.organization_id
    ) SELECT EXISTS(SELECT FROM chain WHERE id=NEW.id) INTO cyclic;
  ELSE
    IF NEW.manager_id IS NULL THEN RETURN NEW; END IF;
    WITH RECURSIVE chain(id) AS (
      SELECT NEW.manager_id UNION SELECT m.manager_id FROM memberships m JOIN chain c ON m.user_id=c.id WHERE m.organization_id=NEW.organization_id
    ) SELECT EXISTS(SELECT FROM chain WHERE id=NEW.user_id) INTO cyclic;
  END IF;
  IF NOT enabled OR cyclic THEN RAISE EXCEPTION 'Invalid reporting relationship'; END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER validate_team_tree BEFORE INSERT OR UPDATE OF parent_id ON teams FOR EACH ROW EXECUTE FUNCTION validate_structure();
--> statement-breakpoint
CREATE TRIGGER validate_manager_tree BEFORE INSERT OR UPDATE OF manager_id ON memberships FOR EACH ROW EXECUTE FUNCTION validate_structure();
--> statement-breakpoint
CREATE FUNCTION join_single_team() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.role='member' THEN
   INSERT INTO team_members(organization_id,team_id,user_id,role)
     SELECT t.organization_id,t.id,NEW.user_id,'viewer' FROM teams t JOIN organizations o ON o.id=t.organization_id
     WHERE o.id=NEW.organization_id AND NOT o.multiple ON CONFLICT DO NOTHING;
 END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER join_single_team AFTER INSERT ON memberships FOR EACH ROW EXECUTE FUNCTION join_single_team();
--> statement-breakpoint
CREATE FUNCTION start_team(workspace text,team text,creator text,label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO organizations(id,name,multiple,analytics,integrations,identity) VALUES(workspace,label,false,false,false,false);
 INSERT INTO memberships(organization_id,user_id,role) VALUES(workspace,creator,'owner');
 INSERT INTO teams(organization_id,id,name) VALUES(workspace,team,label);
 INSERT INTO team_members(organization_id,team_id,user_id,role) VALUES(workspace,team,creator,'lead');
END $$;
