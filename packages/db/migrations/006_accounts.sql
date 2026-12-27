CREATE TABLE accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text UNIQUE NOT NULL
);

CREATE TABLE login_codes (
  email text PRIMARY KEY,
  proof text NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT now(),
  attempts integer NOT NULL DEFAULT 0
);

CREATE TABLE login_limits (
  bucket text PRIMARY KEY,
  hits integer NOT NULL DEFAULT 1,
  expires timestamptz NOT NULL DEFAULT now() + interval '1 hour'
);

CREATE TABLE sessions (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES accounts(id),
  expires timestamptz NOT NULL DEFAULT now() + interval '7 days'
);
CREATE INDEX sessions_expiry ON sessions(expires);
