-- 0003: three layouts (contract 2). For a DB made before this change (has data):
--   wrangler d1 execute lumix-templates --remote --file migrations/0003_layouts.sql
-- Run once: ADD COLUMN fails if the column exists. Only ADD COLUMN with defaults: old rows read as a one-layout 192x64 template.
ALTER TABLE versions ADD COLUMN layouts TEXT NOT NULL DEFAULT '{"ngang":{"w":192,"h":64}}';
ALTER TABLE versions ADD COLUMN dict_industry TEXT NOT NULL DEFAULT '';
ALTER TABLE versions ADD COLUMN also_for TEXT NOT NULL DEFAULT '[]';
ALTER TABLE versions ADD COLUMN style TEXT NOT NULL DEFAULT '';
ALTER TABLE versions ADD COLUMN purpose TEXT NOT NULL DEFAULT '';
ALTER TABLE versions ADD COLUMN tone TEXT NOT NULL DEFAULT '';
ALTER TABLE versions ADD COLUMN description_yaml TEXT NOT NULL DEFAULT '';
