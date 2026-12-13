CREATE TABLE share_cleanup(id text PRIMARY KEY, backend text NOT NULL);
--> statement-breakpoint
CREATE FUNCTION queue_share_cleanup() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN
  IF OLD.backend<>'database' THEN INSERT INTO share_cleanup VALUES(OLD.id,OLD.backend) ON CONFLICT DO NOTHING; END IF;
  RETURN OLD;
 END IF;
 PERFORM pg_advisory_xact_lock(hashtext(NEW.owner));
 IF (SELECT coalesce(sum(bytes),0) FROM secure_shares WHERE owner=NEW.owner AND remaining<>0 AND expires>now())+NEW.bytes>50000000 THEN RAISE EXCEPTION 'Quota exceeded'; END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER share_limits BEFORE INSERT OR DELETE ON secure_shares FOR EACH ROW EXECUTE FUNCTION queue_share_cleanup();
--> statement-breakpoint
CREATE UNIQUE INDEX template_name ON platform_assets(coalesce(org,owner),kind,name) WHERE kind IN ('theme','qr');
--> statement-breakpoint
CREATE FUNCTION run_sequences() RETURNS void LANGUAGE plpgsql AS $$
DECLARE a platform_assets; l links; f automations; step jsonb; pos int; cfg jsonb; retries int; ready boolean;
BEGIN
 FOR a IN SELECT * FROM platform_assets WHERE kind='workflow' AND enabled AND due<=now() ORDER BY due LIMIT 50 FOR UPDATE SKIP LOCKED LOOP
  BEGIN
   cfg:=a.config;
   pos:=coalesce((cfg->>'position')::int,0);
   step:=cfg->'steps'->pos;
   SELECT * INTO STRICT l FROM links WHERE id=a.link FOR UPDATE;
   IF l.organization_id IS DISTINCT FROM a.org OR (a.org IS NULL AND l.user_id IS DISTINCT FROM a.owner) THEN RAISE EXCEPTION 'Scope changed'; END IF;
   f:=jsonb_populate_record(null::automations,cfg);
   f.id:=gen_random_uuid()::text; f.actor:=a.owner; f.link_id:=a.link; f.created_at:=a.created;
   f.effect:=step->>'effect'; f.destination:=step->>'destination';
   IF NOT coalesce(flow_allowed(f,l),false) OR (f.trigger='inactive' AND a.org IS NOT NULL AND NOT ('stats'=ANY(link_rights(l,a.owner)))) THEN RAISE EXCEPTION 'Access changed'; END IF;
   ready:=flow_ready(f,l);
   IF NOT coalesce(ready,false) THEN
    UPDATE platform_assets SET due=now()+interval '1 minute' WHERE id=a.id; CONTINUE;
   END IF;
   IF step->>'when' IN ('any',l.status) THEN
    INSERT INTO automations(id,actor,link_id,trigger,threshold,condition,effect,destination,created_at)
    VALUES(f.id,f.actor,f.link_id,f.trigger,f.threshold,f.condition,f.effect,f.destination,f.created_at);
    IF fire_flows(f.id)<>1 THEN RAISE EXCEPTION 'Action failed'; END IF;
   ELSE f.effect:='skipped'; END IF;
   INSERT INTO platform_events(id,asset,kind,detail) VALUES(f.id,a.id,'step',jsonb_build_object('action',f.effect,'number',pos+1));
   pos:=pos+1;
   IF pos>=jsonb_array_length(cfg->'steps') THEN
    UPDATE platform_assets SET config=config-'position'-'retries', enabled=(cfg->>'repeat')::int>0,
    due=now()+interval '1 day'*(cfg->>'repeat')::int WHERE id=a.id;
   ELSE
    UPDATE platform_assets SET config=(config-'retries')||jsonb_build_object('position',pos),
    due=now()+interval '1 minute'*(step->>'wait')::int WHERE id=a.id;
   END IF;
  EXCEPTION WHEN OTHERS THEN
   retries:=coalesce((a.config->>'retries')::int,0)+1;
   UPDATE platform_assets SET enabled=retries<3,due=now()+interval '5 minutes',config=config||jsonb_build_object('retries',retries) WHERE id=a.id;
   INSERT INTO platform_events(id,asset,kind) VALUES(gen_random_uuid()::text,a.id,CASE WHEN retries>=3 THEN 'paused' ELSE 'retry' END);
   IF retries>=3 THEN INSERT INTO link_events(id,link_id,kind) VALUES(gen_random_uuid()::text,a.link,'Workflow paused'); END IF;
  END;
 END LOOP;
END $$;

--> statement-breakpoint

CREATE OR REPLACE FUNCTION flow_ready(a automations,l links) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT (a.condition='any' OR a.condition=l.status) AND CASE a.trigger
 WHEN 'expiry' THEN l.expires_at BETWEEN now() AND now()+interval '1 day'*a.threshold
 WHEN 'ended' THEN l.expires_at<=now()
 WHEN 'failure' THEN EXISTS(SELECT FROM monitors WHERE link_id=l.id AND failures>=a.threshold)
 WHEN 'departure' THEN l.organization_id IS NOT NULL AND ((l.steward_id IS NULL AND l.team_id IS NULL) OR EXISTS(SELECT FROM link_events WHERE link_id=l.id AND kind='Steward departed' AND created_at>=a.created_at))
 WHEN 'clicks' THEN l.click_count>=a.threshold
 WHEN 'spike' THEN (SELECT count(*) FROM clicks WHERE link_id=l.id AND timestamp>=now()-interval '1 hour' AND outcome='redirected')>=a.threshold
 WHEN 'inactive' THEN l.created_at<now()-a.threshold*interval '1 day' AND NOT l.privacy_enabled AND (l.organization_id IS NULL OR EXISTS(SELECT FROM organizations WHERE id=l.organization_id AND analytics)) AND NOT EXISTS(SELECT FROM clicks WHERE link_id=l.id AND timestamp>=now()-a.threshold*interval '1 day')
 ELSE false END
$$;
