CREATE TABLE hosts (
  user_id uuid NOT NULL REFERENCES boxd_connections(user_id),
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  region text NOT NULL CHECK (region IN ('Frankfurt', 'New York')),
  vcpu integer NOT NULL CHECK (vcpu IN (1,2,4,8)),
  remote text UNIQUE,
  revision uuid NOT NULL DEFAULT gen_random_uuid(),
  services jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(services) = 'array'),
  job jsonb,
  UNIQUE (user_id,name)
);

CREATE TABLE host_events (
  user_id uuid NOT NULL REFERENCES boxd_connections(user_id),
  operation uuid NOT NULL,
  machine text NOT NULL,
  subject text NOT NULL,
  step text NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(user_id,operation,step)
);
CREATE INDEX host_events_recent ON host_events(user_id,recorded_at DESC);
