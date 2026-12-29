-- 0005: deleting. For a DB made before this change, before the Worker that reads it. Only a new table: safe to run twice.
-- templates and resources taken out of the store: the name, its last version, when (GET /v1/sync `gone`)
CREATE TABLE IF NOT EXISTS gone (
  id TEXT PRIMARY KEY,     -- <slug> | <kind>/<slug>
  version TEXT NOT NULL,
  at TEXT NOT NULL
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS gone_at ON gone (at);
