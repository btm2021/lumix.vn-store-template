# lumix.vn-store-template

Kho mẫu và kho tài nguyên của Lumix: `https://store.lumix.vn` (`/v1/*`, `/b/*`, `/f/*`), luật nhận bài, và bộ phông. Trang store, Studio, factory và app PC đọc thẳng từ đây. Worker (`worker/`) nhận bài, giữ tệp ở R2 và bộ đệm; danh mục là SQLite trên VPS (`server/`). Hợp đồng: [`docs/STORE-HOP-DONG.md`](docs/STORE-HOP-DONG.md).

- **Tài nguyên** (phông, viền, nền, hiệu ứng, hình, ảnh, chuyển động): [`RESOURCES.md`](RESOURCES.md). Phần riêng của phông: [`FONTS.md`](FONTS.md).
- **Mẫu** là bản ghép các tài nguyên, chạy trên card Lumix flux 1.8.4 (LPDP v5). Luật cứng (meta, cảnh, ảnh, 4 khối, bản ghép): [`RULES.md`](RULES.md); sai luật thì Worker từ chối (400). Mẫu do factory (`lumix.ads-factory/dang_kho.py`) đẩy lên, không nằm trong git.
- **Phông trong git:** người điền `fonts/fonts.json`; `fonts/<slug>/` có TTF tĩnh và `LICENSE.txt` (53 MB), `meta.json` + `preview.png` do `python3 -I -B tools/fonts.py build` sinh. `check` chỉ kiểm, `push [--dry-run] [slug…]` đăng lên kho, đăng nhập bằng `LUMIX_STORE_EMAIL` + `LUMIX_STORE_PASSWORD` (tài khoản có quyền đăng, mục "Quyền đăng" của `RULES.md`); bản đã có thì bỏ qua.
- **Worker và máy chủ:** `cd worker && node --test`; chạy cả cặp trên máy, sao lưu, nạp `blobs`: [`server/README.md`](server/README.md). Máy chủ chạy với `--max-old-space-size=96 --max-semi-space-size=2` (`MemoryMax=160M`).
