CREATE TABLE services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES boxd_connections (user_id),
  request_id uuid NOT NULL,
  machine_id text,
  state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'ready', 'failed', 'cleanup_required')),
  url text,
  UNIQUE (user_id, request_id),
  UNIQUE (user_id, id)
);

CREATE TABLE job_steps (
  user_id uuid NOT NULL,
  service_id uuid NOT NULL,
  step text NOT NULL,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  PRIMARY KEY (user_id, service_id, step),
  FOREIGN KEY (user_id, service_id) REFERENCES services (user_id, id)
);
