PRAGMA foreign_keys = ON;

-- Keep at least one active Owner in every organization, even for writes that
-- bypass the application API and its atomic conditional UPDATE.

CREATE TRIGGER IF NOT EXISTS trg_last_active_owner_membership_update
BEFORE UPDATE OF role, status ON memberships
WHEN OLD.role = 'owner' AND OLD.status = 'active'
  AND (NEW.role <> 'owner' OR NEW.status <> 'active')
  AND NOT EXISTS (
    SELECT 1
    FROM memberships other
    JOIN users owner_user ON owner_user.id = other.user_id
    WHERE other.organization_id = OLD.organization_id
      AND other.id <> OLD.id
      AND other.role = 'owner'
      AND other.status = 'active'
      AND owner_user.status = 'active'
  )
BEGIN
  SELECT RAISE(ABORT, 'organization must retain at least one active owner');
END;

CREATE TRIGGER IF NOT EXISTS trg_last_active_owner_membership_delete
BEFORE DELETE ON memberships
WHEN OLD.role = 'owner' AND OLD.status = 'active'
  AND NOT EXISTS (
    SELECT 1
    FROM memberships other
    JOIN users owner_user ON owner_user.id = other.user_id
    WHERE other.organization_id = OLD.organization_id
      AND other.id <> OLD.id
      AND other.role = 'owner'
      AND other.status = 'active'
      AND owner_user.status = 'active'
  )
BEGIN
  SELECT RAISE(ABORT, 'organization must retain at least one active owner');
END;

CREATE TRIGGER IF NOT EXISTS trg_last_active_owner_user_status
BEFORE UPDATE OF status ON users
WHEN OLD.status = 'active' AND NEW.status <> 'active'
  AND EXISTS (
    SELECT 1
    FROM memberships own
    WHERE own.user_id = OLD.id
      AND own.role = 'owner'
      AND own.status = 'active'
      AND NOT EXISTS (
        SELECT 1
        FROM memberships other
        JOIN users owner_user ON owner_user.id = other.user_id
        WHERE other.organization_id = own.organization_id
          AND other.user_id <> OLD.id
          AND other.role = 'owner'
          AND other.status = 'active'
          AND owner_user.status = 'active'
      )
  )
BEGIN
  SELECT RAISE(ABORT, 'user is the last active owner of an organization');
END;

INSERT OR IGNORE INTO d1_migrations(name) VALUES ('0019_database_last_active_owner_invariant.sql');
