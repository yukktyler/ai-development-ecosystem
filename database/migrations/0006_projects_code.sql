ALTER TABLE projects ADD COLUMN repository_url TEXT;
ALTER TABLE projects ADD COLUMN repository_provider TEXT;
ALTER TABLE projects ADD COLUMN default_branch TEXT NOT NULL DEFAULT 'main';
ALTER TABLE projects ADD COLUMN visibility TEXT NOT NULL DEFAULT 'private'
  CHECK(visibility IN ('private','public'));
ALTER TABLE projects ADD COLUMN created_by TEXT REFERENCES users(id);
ALTER TABLE projects ADD COLUMN updated_by TEXT REFERENCES users(id);
ALTER TABLE projects ADD COLUMN archived_at TEXT;

CREATE UNIQUE INDEX idx_projects_org_name_unique ON projects(organization_id, lower(name));
CREATE INDEX idx_projects_org_status ON projects(organization_id, status, updated_at DESC);

INSERT INTO d1_migrations(name) VALUES ('0006_projects_code.sql');
