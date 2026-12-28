-- Rows from before this migration take the earliest date we know. Null means unknown.
ALTER TABLE accounts ADD COLUMN created_at timestamptz;
UPDATE accounts a SET created_at = least(
  (SELECT linked_at FROM boxd_identity WHERE user_id=a.id),
  (SELECT min(recorded_at) FROM host_events WHERE user_id=a.id));
ALTER TABLE accounts ALTER COLUMN created_at SET DEFAULT now();

ALTER TABLE hosts ADD COLUMN created_at timestamptz;
UPDATE hosts h SET created_at = (SELECT max(recorded_at) FROM host_events
  WHERE user_id=h.user_id AND machine=h.name AND step='Machine created');
ALTER TABLE hosts ALTER COLUMN created_at SET DEFAULT now();

-- Separate from user sessions, so neither kind can ever open the other's pages.
CREATE TABLE admin_sessions (
  token_hash text PRIMARY KEY,
  expires timestamptz NOT NULL DEFAULT now() + interval '12 hours'
);
