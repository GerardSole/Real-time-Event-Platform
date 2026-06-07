-- Phase 7: Immutable audit log table
-- No foreign keys intentionally: deleted channels/messages/users must remain in audit history.
-- No updated_at: rows are append-only (immutable by design).

CREATE TABLE IF NOT EXISTS audit_logs (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type   VARCHAR(50) NOT NULL,
  actor_id     UUID        NOT NULL,
  actor_username VARCHAR(100) NOT NULL,
  channel_id   UUID,
  message_id   UUID,
  metadata     JSONB,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_event_type  ON audit_logs(event_type);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_id    ON audit_logs(actor_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_channel_id  ON audit_logs(channel_id) WHERE channel_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at  ON audit_logs(created_at DESC);
