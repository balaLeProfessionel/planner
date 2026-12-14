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

-- Comptes (facultatifs) : un email relié à un identifiant de synchronisation.
CREATE TABLE IF NOT EXISTS accounts (
  email TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE,
  created_at INTEGER,
  last_login INTEGER
);
-- Codes de connexion à 6 chiffres (on ne garde que leur empreinte).
CREATE TABLE IF NOT EXISTS login_codes (
  email TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  ip TEXT,
  attempts INTEGER DEFAULT 0,
  created_at INTEGER,
  expires INTEGER
);
CREATE INDEX IF NOT EXISTS login_codes_email ON login_codes(email);
-- Sessions (on ne garde que l'empreinte du jeton).
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  created_at INTEGER,
  expires INTEGER
);
-- Abonnements Premium (gérés à la main depuis l'admin, en attendant le paiement).
CREATE TABLE IF NOT EXISTS subscriptions (
  user_id TEXT PRIMARY KEY,
  plan TEXT,
  until INTEGER,
  note TEXT,
  updated_at INTEGER,
  updated_by TEXT
);
-- Annonces affichées dans l'app.
CREATE TABLE IF NOT EXISTS announcements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  text TEXT NOT NULL,
  created_at INTEGER,
  active INTEGER DEFAULT 1,
  pushed INTEGER DEFAULT 0
);
