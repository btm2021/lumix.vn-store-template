-- template.lumix.vn D1 schema. Apply: wrangler d1 execute lumix-templates --remote --file schema.sql
CREATE TABLE IF NOT EXISTS publishers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  name_key TEXT NOT NULL UNIQUE, -- lower(NFC(name)) from the Worker: names unique without case
  bio TEXT NOT NULL DEFAULT '',
  created TEXT NOT NULL
);
INSERT OR IGNORE INTO publishers (id, name, name_key, bio, created) VALUES ('lumix', 'Lumix', 'lumix', '', '2026-12-17T00:00:00.000Z');

CREATE TABLE IF NOT EXISTS templates (
  slug TEXT PRIMARY KEY,
  latest TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  tags TEXT NOT NULL DEFAULT '[]',
  size TEXT NOT NULL,
  w INTEGER NOT NULL,
  h INTEGER NOT NULL,
  created TEXT NOT NULL,
  updated TEXT NOT NULL,
  publisher TEXT NOT NULL DEFAULT 'lumix'
);
CREATE INDEX IF NOT EXISTS templates_updated ON templates (updated DESC);
CREATE INDEX IF NOT EXISTS templates_size ON templates (size, updated DESC);
CREATE INDEX IF NOT EXISTS templates_publisher ON templates (publisher, updated DESC);

CREATE TABLE IF NOT EXISTS versions (
  slug TEXT NOT NULL,
  version TEXT NOT NULL,
  files TEXT NOT NULL,
  compiler TEXT NOT NULL,
  meta TEXT NOT NULL,
  created TEXT NOT NULL,
  publisher TEXT NOT NULL DEFAULT 'lumix',
  -- 0003 (contract 2): layouts, dict_industry, also_for, style, purpose, tone, description_yaml
  layouts TEXT NOT NULL DEFAULT '{"ngang":{"w":192,"h":64}}',
  dict_industry TEXT NOT NULL DEFAULT '',
  also_for TEXT NOT NULL DEFAULT '[]',
  style TEXT NOT NULL DEFAULT '',
  purpose TEXT NOT NULL DEFAULT '',
  tone TEXT NOT NULL DEFAULT '',
  description_yaml TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (slug, version)
);

CREATE VIRTUAL TABLE IF NOT EXISTS templates_fts USING fts5 (
  slug UNINDEXED, title, description, tags,
  tokenize = 'unicode61 remove_diacritics 2'
);
