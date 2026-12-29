# lumix.vn-store-template

Kho mẫu và kho tài nguyên của Lumix: Worker `template.lumix.vn` (D1 + R2), luật nhận bài, và bộ phông. `store.lumix.vn`, factory và app PC đọc thẳng từ đây.

- **Tài nguyên** (phông, viền, nền, hiệu ứng, hình, ảnh, chuyển động): [`RESOURCES.md`](RESOURCES.md). Phần riêng của phông: [`FONTS.md`](FONTS.md).
- **Mẫu** là bản ghép các tài nguyên, chạy trên card Lumix flux 1.8.4 (LPDP v5). Luật cứng (meta, cảnh, ảnh, 4 khối, bản ghép): [`RULES.md`](RULES.md); sai luật thì Worker từ chối (400). Mẫu do factory (`lumix.ads-factory/dang_kho.py`) đẩy lên, không nằm trong git.
- **Phông trong git:** người điền `fonts/fonts.json`; `fonts/<slug>/` có TTF tĩnh và `LICENSE.txt` (53 MB), `meta.json` + `preview.png` do `python3 -I -B tools/fonts.py build` sinh. `check` chỉ kiểm, `push [--dry-run] [slug…]` đăng lên kho, đăng nhập bằng `LUMIX_STORE_EMAIL` + `LUMIX_STORE_PASSWORD` (tài khoản có quyền đăng, mục "Quyền đăng" của `RULES.md`); bản đã có thì bỏ qua.
- **Worker:** `cd worker && node --test`. D1 cần chạy `migrations/0004_resources.sql` và `0005_gone.sql` trước khi triển khai Worker này.
