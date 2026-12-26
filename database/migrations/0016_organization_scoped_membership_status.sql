-- Move the existing per-member status into the organization membership.
-- Preserve the current effective status for every existing organization before
-- resetting users.status to its account-level default.
ALTER TABLE memberships
  ADD COLUMN status TEXT NOT NULL DEFAULT 'active'
  CHECK(status IN ('active','suspended','disabled'));

UPDATE memberships
SET status = (
  SELECT users.status
  FROM users
  WHERE users.id = memberships.user_id
);

UPDATE users SET status = 'active';

CREATE INDEX IF NOT EXISTS idx_memberships_org_status_role
  ON memberships(organization_id, status, role);
