-- 0002: publishers (store developer names). For a DB made from schema.sql before this change (has data):
--   wrangler d1 execute lumix-templates --remote --file migrations/0002_publishers.sql
-- Run once: ADD COLUMN fails if the column exists. Existing templates/versions become publisher 'lumix'.
CREATE TABLE IF NOT EXISTS publishers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  name_key TEXT NOT NULL UNIQUE,
  bio TEXT NOT NULL DEFAULT '',
  created TEXT NOT NULL
);
INSERT OR IGNORE INTO publishers (id, name, name_key, bio, created) VALUES ('lumix', 'Lumix', 'lumix', '', '2026-12-17T00:00:00.000Z');
ALTER TABLE templates ADD COLUMN publisher TEXT NOT NULL DEFAULT 'lumix';
ALTER TABLE versions ADD COLUMN publisher TEXT NOT NULL DEFAULT 'lumix';
CREATE INDEX IF NOT EXISTS templates_publisher ON templates (publisher, updated DESC);
