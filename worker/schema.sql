CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  state TEXT NOT NULL,
  updated_at INTEGER
);
CREATE TABLE IF NOT EXISTS subs (
  endpoint TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  data TEXT NOT NULL,
  created_at INTEGER
);
CREATE INDEX IF NOT EXISTS subs_user ON subs(user_id);
