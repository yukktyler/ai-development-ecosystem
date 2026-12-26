-- Bind every authenticated session to one explicit organization membership.
-- Preserve the pre-migration membership choice for existing sessions.
ALTER TABLE auth_sessions
  ADD COLUMN organization_id TEXT REFERENCES organizations(id);

UPDATE auth_sessions
SET organization_id = (
  SELECT m.organization_id
  FROM memberships m
  WHERE m.user_id = auth_sessions.user_id AND m.status = 'active'
  ORDER BY CASE m.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END,
           m.organization_id
  LIMIT 1
);

CREATE INDEX IF NOT EXISTS idx_auth_sessions_org_user_expiry
  ON auth_sessions(organization_id, user_id, expires_at);
