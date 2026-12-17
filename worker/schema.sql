-- template.lumix.vn D1 schema. Apply: wrangler d1 execute lumix-templates --remote --file schema.sql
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
  updated TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS templates_updated ON templates (updated DESC);
CREATE INDEX IF NOT EXISTS templates_size ON templates (size, updated DESC);

CREATE TABLE IF NOT EXISTS versions (
  slug TEXT NOT NULL,
  version TEXT NOT NULL,
  files TEXT NOT NULL,
  compiler TEXT NOT NULL,
  meta TEXT NOT NULL,
  created TEXT NOT NULL,
  PRIMARY KEY (slug, version)
);

CREATE VIRTUAL TABLE IF NOT EXISTS templates_fts USING fts5 (
  slug UNINDEXED, title, description, tags,
  tokenize = 'unicode61 remove_diacritics 2'
);
