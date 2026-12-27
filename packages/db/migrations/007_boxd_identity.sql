CREATE TABLE boxd_identity (
  user_id uuid PRIMARY KEY REFERENCES accounts(id),
  boxd_user_id text UNIQUE NOT NULL CHECK (length(boxd_user_id)>0),
  linked_at timestamptz NOT NULL DEFAULT now()
);
