ALTER TABLE services
  ADD COLUMN kind text NOT NULL DEFAULT 'n8n' CHECK (kind IN ('n8n', 'memos', 'uptime-kuma')),
  ADD COLUMN name text GENERATED ALWAYS AS ('ik-' || left(replace(id::text, '-', ''), 16)) STORED,
  DROP CONSTRAINT services_state_check,
  ADD CONSTRAINT services_state_check CHECK (state IN ('pending', 'ready', 'failed', 'cleanup_required', 'deleting', 'deleted'));

CREATE UNIQUE INDEX service_name_per_user ON services (user_id, name);
CREATE INDEX services_by_user ON services (user_id, state);
