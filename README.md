# lumix.vn-store-template

Mẫu scene cho card Lumix flux 1.7.5 (LPDP v5: `scene.pdp` + `scene.dpv`), tấm 192×64 (khổ `2x3`).

- Mỗi mẫu một thư mục `templates/<slug>/`: `scene.dom` (nguồn), `meta.json`, `scene.pdp`, `scene.dpv`, `scene-1..N.png` (một ảnh mỗi cảnh, 3:1), `assets/` (font `.ttf`, ảnh nướng `.bin`, giấy phép `.txt`; `push.py` gửi lên để Studio dịch lại được, luật mục F; `push.py --dry-run` liệt kê tệp sẽ gửi).
- **Luật cứng của mẫu (meta, cảnh, ảnh, 4 khối): [`RULES.md`](RULES.md).** Server template.lumix.vn từ chối (400) mẫu sai luật.
- File quản lí: `registry.json` ở gốc (mọi mẫu: slug, version, tag, tags, sha256 + bytes từng file, compiler).
- Mỗi bản có git tag `<slug>@<version>`. Bản đã tag không sửa; đổi thì nâng `version` trong `meta.json`.
- Build + kiểm bằng compiler và runtime card 1.7.5: `LUMIX_ROOT=~/Desktop python3 -I -B tools/build.py [slug ...]` (`--check` chỉ kiểm); kiểm cả luật `RULES.md`. Đẩy lên store: `python3 -I -B tools/push.py <slug> ...`, đăng nhập bằng `LUMIX_STORE_EMAIL` + `LUMIX_STORE_PASSWORD` (tài khoản store có quyền đăng, mục "Quyền đăng" của `RULES.md`). Ảnh cảnh sinh bằng MCP `lumix_gallery` (compiler-runtime `v2/mcp`).
- Đọc: `https://raw.githubusercontent.com/btm2021/lumix.vn-store-template/main/registry.json`, file ở `.../main/templates/<slug>/<file>`.
- **Hợp đồng 2 (21/12/2026):** kho nhận thêm, tuỳ chọn, ba layout (`vuong.*`, `doc.*`, `scene-<layout>-<i>.png`), `idea.yaml`, ảnh `.jpg` và tối đa 160 tệp / 16 MiB tài sản, cùng các khoá meta `layouts`, `dict_industry`, `also_for`, `style`, `purpose`, `tone`; kho tự rút `description_yaml` từ `scene.dom`. Luật ở mục G của [`RULES.md`](RULES.md). Client và mẫu một layout cũ không phải đổi gì. D1 cần chạy `worker/migrations/0003_layouts.sql` một lần trước khi triển khai Worker mới.
