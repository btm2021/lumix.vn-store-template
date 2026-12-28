-- 0004: resources (RESOURCES.md). For a DB made before this change, before the Worker that reads it:
--   wrangler d1 execute lumix-templates --remote --file migrations/0004_resources.sql
-- Only new tables: safe to run twice. Templates pushed before it have no compose.json and no blobs: push them again.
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
