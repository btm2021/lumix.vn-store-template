# lumix.vn-store-template

Mẫu scene cho card Lumix flux 1.7.4 (LPDP v5: `scene.pdp` + `scene.dpv`), tấm 192×64 (khổ `2x3`).

- Mỗi mẫu một thư mục `templates/<slug>/`: `scene.dom` (nguồn), `meta.json` (slug, version, title, description, tags có `lpdp-v5`), `scene.pdp`, `scene.dpv`, tuỳ chọn `preview.png`.
- File quản lí: `registry.json` ở gốc (mọi mẫu: slug, version, tag, tags, sha256 + bytes từng file, compiler).
- Mỗi bản có git tag `<slug>@<version>`. Bản đã tag không sửa; đổi thì nâng `version` trong `meta.json`.
- Build + kiểm bằng compiler và runtime card 1.7.4: `LUMIX_ROOT=~/Desktop python3 -I -B tools/build.py [slug ...]` (`--check` chỉ kiểm).
- Đọc: `https://raw.githubusercontent.com/btm2021/lumix.vn-store-template/main/registry.json`, file ở `.../main/templates/<slug>/<file>`.
