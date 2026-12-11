CREATE TABLE IF NOT EXISTS relay_users (
 id uuid PRIMARY KEY, name text NOT NULL, email text, google_sub text UNIQUE
);
CREATE TABLE IF NOT EXISTS relay_sessions (
 hash text PRIMARY KEY, user_id uuid NOT NULL REFERENCES relay_users(id), expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS relay_projects (
 id uuid PRIMARY KEY, name text NOT NULL, tasks jsonb NOT NULL DEFAULT '[]', created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS relay_members (
 project_id uuid NOT NULL REFERENCES relay_projects(id), user_id uuid NOT NULL REFERENCES relay_users(id),
 role text NOT NULL CHECK (role IN ('owner','editor','client')), PRIMARY KEY(project_id,user_id)
);
CREATE INDEX IF NOT EXISTS relay_members_user ON relay_members(user_id);
CREATE TABLE IF NOT EXISTS relay_invites (
 hash text PRIMARY KEY, project_id uuid NOT NULL REFERENCES relay_projects(id), role text NOT NULL,
 expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS relay_oauth (
 hash text PRIMARY KEY, session_hash text NOT NULL REFERENCES relay_sessions(hash) ON DELETE CASCADE,
 expires_at timestamptz NOT NULL
);
