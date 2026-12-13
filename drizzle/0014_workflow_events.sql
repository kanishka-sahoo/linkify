ALTER TABLE "automations" ADD COLUMN "created_at" timestamp DEFAULT now() NOT NULL;
--> statement-breakpoint
CREATE FUNCTION record_steward_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.change_reason IN ('Offboarding','Member removed') AND OLD.steward_id IS NOT NULL AND OLD.steward_id IS DISTINCT FROM NEW.steward_id THEN
  INSERT INTO link_events(id,link_id,kind) VALUES(gen_random_uuid()::text,NEW.id,'Steward departed');
 ELSE
  UPDATE link_events SET delivered_at=now() WHERE link_id=NEW.id AND kind LIKE '% · reassign' AND delivered_at IS NULL;
 END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER stewardship_events AFTER UPDATE OF steward_id,team_id ON links FOR EACH ROW EXECUTE FUNCTION record_steward_change();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION flow_ready(a automations,l links) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT (a.condition='any' OR a.condition=l.status) AND CASE a.trigger
 WHEN 'expiry' THEN l.expires_at BETWEEN now() AND now()+interval '1 day'*a.threshold
 WHEN 'ended' THEN l.expires_at<=now()
 WHEN 'failure' THEN EXISTS(SELECT FROM monitors WHERE link_id=l.id AND failures>=a.threshold)
 WHEN 'departure' THEN l.organization_id IS NOT NULL AND ((l.steward_id IS NULL AND l.team_id IS NULL) OR EXISTS(SELECT FROM link_events WHERE link_id=l.id AND kind='Steward departed' AND created_at>=a.created_at))
 WHEN 'clicks' THEN l.click_count>=a.threshold
 WHEN 'spike' THEN (SELECT count(*) FROM clicks WHERE link_id=l.id AND timestamp>=now()-interval '1 hour' AND outcome='redirected')>=a.threshold
 ELSE false END
$$;
