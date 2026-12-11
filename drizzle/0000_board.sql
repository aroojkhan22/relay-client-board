CREATE TABLE visitors (token TEXT PRIMARY KEY, id TEXT NOT NULL UNIQUE, name TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE projects (id TEXT PRIMARY KEY, name TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE members (project TEXT NOT NULL, visitor TEXT NOT NULL, role TEXT NOT NULL, PRIMARY KEY(project,visitor));
--> statement-breakpoint
CREATE TABLE tasks (id TEXT PRIMARY KEY, project TEXT NOT NULL, data TEXT NOT NULL);
--> statement-breakpoint
CREATE INDEX tasks_by_project ON tasks(project);
--> statement-breakpoint
CREATE TABLE invites (token TEXT PRIMARY KEY, project TEXT NOT NULL, role TEXT NOT NULL, expires INTEGER NOT NULL);
