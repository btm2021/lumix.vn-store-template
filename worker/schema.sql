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

-- 0004: resources (RESOURCES.md)
CREATE TABLE IF NOT EXISTS resources (
  id TEXT NOT NULL,        -- <kind>/<slug>
  version TEXT NOT NULL,
  kind TEXT NOT NULL,
  latest INTEGER NOT NULL, -- 1 on the newest version of the id, else 0
  scope TEXT NOT NULL,     -- shared | template (not listed)
  publisher TEXT NOT NULL, -- who pushed the first version; only they push the next ones
  name TEXT NOT NULL,
  hash TEXT NOT NULL,      -- same kind and hash = same thing
  meta TEXT NOT NULL,      -- JSON: every property but recipe, files and what is counted or made from the URL
  recipe TEXT NOT NULL DEFAULT '', -- JSON {put, khoi?, tao?}; '' for font and image
  files TEXT NOT NULL,     -- JSON [{path, sha256, bytes}]
  created TEXT NOT NULL,
  PRIMARY KEY (id, version)
);
CREATE INDEX IF NOT EXISTS resources_list ON resources (latest, scope, name COLLATE NOCASE, id);
CREATE INDEX IF NOT EXISTS resources_hash ON resources (kind, hash);
-- which templates (their latest version) use a resource
CREATE TABLE IF NOT EXISTS uses (
  resource TEXT NOT NULL,
  slug TEXT NOT NULL,
  PRIMARY KEY (resource, slug)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS uses_slug ON uses (slug);
-- contents in R2 at blob/<sha256>
CREATE TABLE IF NOT EXISTS blobs (
  sha256 TEXT PRIMARY KEY,
  bytes INTEGER NOT NULL
) WITHOUT ROWID;
-- templates and resources taken out of the store: the name, its last version, when (GET /v1/sync `gone`)
CREATE TABLE IF NOT EXISTS gone (
  id TEXT PRIMARY KEY,     -- <slug> | <kind>/<slug>
  version TEXT NOT NULL,
  at TEXT NOT NULL
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS gone_at ON gone (at);
