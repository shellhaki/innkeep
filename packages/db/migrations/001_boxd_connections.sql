CREATE TABLE boxd_connections (
  user_id uuid PRIMARY KEY,
  key_version integer NOT NULL CHECK (key_version > 0),
  iv text NOT NULL,
  ciphertext text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
