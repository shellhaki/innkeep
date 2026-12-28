-- Legacy signed API identities can predate accounts. Keep their Boxd FK.
ALTER TABLE hosts
 DROP CONSTRAINT hosts_user_id_fkey,
 DROP CONSTRAINT hosts_region_check,
 DROP CONSTRAINT hosts_vcpu_check,
 ADD COLUMN memory integer,
 ADD COLUMN boxd_owner uuid GENERATED ALWAYS AS (CASE WHEN memory IS NULL THEN user_id END) STORED REFERENCES boxd_connections(user_id),
 ADD COLUMN server_owner uuid GENERATED ALWAYS AS (CASE WHEN memory IS NOT NULL THEN user_id END) STORED REFERENCES accounts(id),
 ADD CONSTRAINT machine_size CHECK (
   (memory IS NULL AND region IN ('Frankfurt','New York') AND vcpu IN (1,2,4,8)) OR
   (memory IS NOT NULL AND memory>0 AND region='Your server' AND vcpu>0 AND remote IS NOT NULL AND remote='own-'||replace(id::text,'-',''))
 );
ALTER TABLE host_events DROP CONSTRAINT host_events_user_id_fkey,
 ADD COLUMN own boolean NOT NULL DEFAULT false,
 ADD COLUMN boxd_owner uuid GENERATED ALWAYS AS (CASE WHEN NOT own THEN user_id END) STORED REFERENCES boxd_connections(user_id),
 ADD COLUMN server_owner uuid GENERATED ALWAYS AS (CASE WHEN own THEN user_id END) STORED REFERENCES accounts(id);

CREATE TABLE connectors (
 id uuid PRIMARY KEY,
 user_id uuid NOT NULL REFERENCES accounts(id),
 name text NOT NULL,
 proof text UNIQUE,
 sealed jsonb,
 expires timestamptz DEFAULT now()+interval '15 minutes',
 UNIQUE (user_id,name)
);
CREATE INDEX connector_expiry ON connectors(expires);
