#!/usr/bin/env python3
"""Build D1 import SQL + R2 upload list from ../registry.json and templates/<slug>/.

Usage: python3 -I -B worker/tools/import.py --out <dir>
Writes <dir>/import.sql (run after schema.sql) and <dir>/upload.tsv ("r2key<TAB>abs path").
"""
import argparse, hashlib, json, pathlib, datetime

FILES = ("scene.pdp", "scene.dpv", "scene.dom", "preview.png")
ROOT = pathlib.Path(__file__).resolve().parents[2]


def q(v):
    if isinstance(v, int):
        return str(v)
    return "'" + str(v).replace("'", "''") + "'"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True)
    out = pathlib.Path(ap.parse_args().out)
    out.mkdir(parents=True, exist_ok=True)
    reg = json.loads((ROOT / "registry.json").read_text(encoding="utf-8"))
    now = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z")
    sql, up = [], []
    for t in reg["templates"]:
        slug, ver = t["slug"], t["version"]
        d = ROOT / t.get("path", "templates/" + slug)
        files = {}
        for f in FILES:
            p = d / f
            if p.is_file():
                b = p.read_bytes()
                files[f] = {"sha256": hashlib.sha256(b).hexdigest(), "bytes": len(b)}
                up.append(f"templates/{slug}/{ver}/{f}\t{p}")
        if "scene.pdp" not in files or "scene.dom" not in files:
            raise SystemExit(f"{slug}: missing scene.pdp/scene.dom")
        meta = {k: t[k] for k in ("title", "description", "tags", "size", "w", "h")}
        meta["verified"] = {"compiler": reg["compiler"], "runtime": reg.get("runtime", "flux-1.7.4"), "checked_at": now}
        tags = json.dumps(t["tags"], ensure_ascii=False)
        sql.append("INSERT OR REPLACE INTO templates (slug, latest, title, description, tags, size, w, h, created, updated) VALUES ("
                   + ", ".join(q(v) for v in (slug, ver, t["title"], t["description"], tags, t["size"], t["w"], t["h"], now, now)) + ");")
        sql.append("INSERT OR REPLACE INTO versions (slug, version, files, compiler, meta, created) VALUES ("
                   + ", ".join(q(v) for v in (slug, ver, json.dumps(files), reg["compiler"], json.dumps(meta, ensure_ascii=False), now)) + ");")
        sql.append(f"DELETE FROM templates_fts WHERE slug = {q(slug)};")
        sql.append("INSERT INTO templates_fts (slug, title, description, tags) VALUES ("
                   + ", ".join(q(v) for v in (slug, t["title"], t["description"], " ".join(t["tags"]))) + ");")
    (out / "import.sql").write_text("\n".join(sql) + "\n", encoding="utf-8")
    (out / "upload.tsv").write_text("\n".join(up) + "\n", encoding="utf-8")
    print(f"{len(reg['templates'])} templates, {len(up)} files -> {out}")


if __name__ == "__main__":
    main()
