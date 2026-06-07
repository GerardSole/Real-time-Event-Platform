-- Phase 2: add is_public flag to channels and role to channel_members
-- Safe to run on existing DBs (IF NOT EXISTS guards)

ALTER TABLE channels
  ADD COLUMN IF NOT EXISTS is_public BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE channel_members
  ADD COLUMN IF NOT EXISTS role VARCHAR(20) NOT NULL DEFAULT 'member';

CREATE INDEX IF NOT EXISTS idx_channel_members_role ON channel_members(channel_id, role);
