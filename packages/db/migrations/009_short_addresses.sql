-- The host trigger reserves each new name. Retry only an address collision.
DO $$
DECLARE
 item record;
 alphabet constant text := 'abcdefghjkmnpqrstuvwxyz23456789';
 suffix text;
 bytes bytea;
 n int;
 key_name text;
BEGIN
 -- Keep ordinals stable while updating multiple entries in the same array.
 LOCK TABLE hosts IN SHARE ROW EXCLUSIVE MODE;
 FOR item IN
  SELECT h.id,h.user_id,s->>'kind' kind, ord-1 idx
  FROM hosts h, jsonb_array_elements(h.services) WITH ORDINALITY AS apps(s,ord)
  WHERE s->>'kind' IN ('memos','uptime-kuma') AND s ? 'free'
    AND coalesce(jsonb_array_length(s->'domains'),0)=0
 LOOP
  FOR attempt IN 1..5 LOOP
   suffix := '';
   WHILE length(suffix)<6 LOOP
    bytes := uuid_send(gen_random_uuid());
    FOR i IN 0..5 LOOP
     n := get_byte(bytes,i);
     IF n<248 THEN suffix := suffix || substr(alphabet,1+n%31,1); END IF;
     EXIT WHEN length(suffix)=6;
    END LOOP;
   END LOOP;
   BEGIN
    UPDATE hosts SET services=jsonb_set(services, ARRAY[item.idx::text,'free'],
     to_jsonb((CASE item.kind WHEN 'memos' THEN 'memos' ELSE 'kuma' END) || '-' || suffix || '.innkeep.tech'))
    WHERE user_id=item.user_id AND id=item.id;
    EXIT;
   EXCEPTION WHEN unique_violation THEN
    GET STACKED DIAGNOSTICS key_name = CONSTRAINT_NAME;
    IF key_name <> 'addresses_pkey' OR attempt=5 THEN RAISE; END IF;
   END;
  END LOOP;
 END LOOP;
END $$;
