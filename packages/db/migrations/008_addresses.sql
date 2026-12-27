UPDATE hosts h SET services = (
 SELECT jsonb_agg(s || jsonb_build_object('free', (s->>'name') || '-' ||
 left(replace(gen_random_uuid()::text,'-',''),20) || '.innkeep.tech'))
 FROM jsonb_array_elements(h.services) s
) WHERE services <> '[]';

CREATE TABLE addresses (
 hostname text PRIMARY KEY,
 user_id uuid NOT NULL,
 host_id uuid NOT NULL REFERENCES hosts(id) ON DELETE CASCADE,
 service text NOT NULL,
 active boolean NOT NULL
);
CREATE INDEX addresses_host ON addresses(user_id,host_id);

-- Reserve even pending names in the same transaction as the machine revision.
CREATE FUNCTION index_addresses() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 DELETE FROM addresses WHERE user_id=NEW.user_id AND host_id=NEW.id;
 INSERT INTO addresses
 SELECT s->>'free', NEW.user_id, NEW.id, s->>'name', true
 FROM jsonb_array_elements(NEW.services) s WHERE s ? 'free'
 UNION ALL
 SELECT d->>'name', NEW.user_id, NEW.id, s->>'name', d->>'status'='active'
 FROM jsonb_array_elements(NEW.services) s, jsonb_array_elements(s->'domains') d;
 RETURN NEW;
END $$;
CREATE TRIGGER host_addresses AFTER INSERT OR UPDATE OF services ON hosts
 FOR EACH ROW EXECUTE FUNCTION index_addresses();
UPDATE hosts SET services=services WHERE services <> '[]';

CREATE TABLE setup_access (
 user_id uuid NOT NULL, free text NOT NULL,
 token text NOT NULL, expires timestamptz NOT NULL, redeemed boolean NOT NULL DEFAULT false,
 PRIMARY KEY(user_id,free,token)
);
