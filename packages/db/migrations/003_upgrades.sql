CREATE TABLE upgrades (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  service_id uuid NOT NULL,
  request_id uuid NOT NULL,
  target_image text NOT NULL,
  state text NOT NULL DEFAULT 'rehearsing' CHECK (state IN (
    'rehearsing', 'awaiting_confirmation', 'applying', 'expired',
    'failed', 'succeeded', 'rolled_back', 'recovery_required'
  )),
  expires_at timestamptz,
  UNIQUE (user_id, request_id),
  FOREIGN KEY (user_id, service_id) REFERENCES services (user_id, id)
);

CREATE UNIQUE INDEX one_active_upgrade ON upgrades (service_id)
  WHERE state IN ('rehearsing', 'awaiting_confirmation', 'applying', 'recovery_required');
