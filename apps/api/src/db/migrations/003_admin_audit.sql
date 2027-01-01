-- Who did what in the organiser dashboard.
CREATE TABLE IF NOT EXISTS admin_audit (
  id          TEXT PRIMARY KEY,
  actor_id    TEXT,                    -- no foreign key: the log outlives the account
  actor_email TEXT,
  action      TEXT NOT NULL,           -- 'event.create', 'event.update', 'event.cancel', 'order.refund', 'ticket.check_in'
  target_type TEXT NOT NULL,           -- 'event', 'order' or 'ticket'
  target_id   TEXT NOT NULL,
  detail      TEXT,                    -- JSON with the values that changed
  ip          TEXT,
  created_at  BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS admin_audit_created ON admin_audit(created_at);
CREATE INDEX IF NOT EXISTS admin_audit_target ON admin_audit(target_type, target_id);
