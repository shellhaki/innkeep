ALTER TABLE hosts
  ADD COLUMN agents jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(agents) = 'array'),
  ADD COLUMN access jsonb NOT NULL DEFAULT '{"keys": []}' CHECK (jsonb_array_length(access->'keys') <= 10);

CREATE TABLE terminal_tickets (
  user_id uuid NOT NULL REFERENCES boxd_connections(user_id),
  hash text PRIMARY KEY,
  revision uuid NOT NULL,
  expires timestamptz NOT NULL DEFAULT now() + interval '30 seconds'
);
CREATE INDEX terminal_expiry ON terminal_tickets(user_id,expires);
