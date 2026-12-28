# Kho tài nguyên chung

Một kho cho mọi mảnh dùng lại được: phông, viền, nền, hiệu ứng, hình, ảnh, chuyển động. Mẫu (template) là **bản ghép**: chỉ ghi món nào, đặt ở đâu, màu gì, chữ gì, lúc nào. Chủ dự án chốt 28/12/2026:

1. Duyệt một mẫu thì món mới trong mẫu tự tách ra và tự công khai ở đây.
2. Món đã đăng không đổi. Mẫu giữ đúng bản món đã dùng.
3. Factory tìm kho trước khi vẽ; khớp từ 70 điểm thì bắt buộc dùng lại, chỉ được chỉnh màu, cỡ, tốc độ, hướng; dưới 70 mới viết mới.

## Loại (`kind`)

| `kind` | Là gì | Tương ứng trong factory |
|---|---|---|
| `font` | phông chữ | `phong` ([FONTS.md](FONTS.md)) |
| `border` | viền quanh màn | `vien` |
| `background` | nền, hoạ tiết lặp, khối `nen` | `nen` |
| `effect` | hạt rơi, bay, lấp lánh, khối `hat` | `hieu_ung` |
| `shape` | hình vẽ: pixel, svg, khối `vat` | `hinh` |
| `image` | ảnh chụp | `anh` |
| `motion` | cú diễn chữ, khối `chu` | `chu_dong` |

## Thuộc tính chung

| Khoá | Nghĩa |
|---|---|
| `id` | `<kind>/<slug>`: `border/trien`, `font/playfair-display` |
| `version` | `x.y.z`, bản đã đăng không sửa |
| `kind`, `name`, `description` | loại; tên tiếng Việt 2 tới 60 ký tự; một câu 20 tới 200 ký tự: nhìn thấy gì, động ra sao |
| `tags`, `tones`, `industries` | thẻ slug 0 tới 12; phong cách 0 tới 4 theo bảng ở FONTS.md; ngành 0 tới 6 theo RULES.md mục A |
| `scope` | `shared`: ai cũng tìm được. `template`: chỉ hợp mẫu sinh ra nó (hình vẽ riêng chữ, tên quán, giá); lưu để ghép lại mẫu, không hiện khi tìm |
| `publisher`, `created`, `used` | nhà đăng; lúc đăng; số mẫu đang dùng (máy chủ đếm) |
| `hash` | sha256 của công thức đã chuẩn hoá (khoá xếp thứ tự, bỏ chỗ đặt, giờ, chữ và mọi khoá có trong `adjust`); trùng `hash` cùng `kind` là cùng một món |
| `preview`, `files` | ảnh xem thử `preview.webp` (hoặc `.png`); `[{path, sha256, bytes, url}]` |

Riêng từng loại:

- `border`, `background`, `effect`, `shape`, `motion`: `recipe` = `{put, khoi?, tao?}`, JSON tối đa 128 KB, đúng dạng món của factory (`harness/kho.py`); `adjust` = khoá được chỉnh; `colors` = số màu đổi được.
- `image`: `file`, `w`, `h`, `focus` (`"50,40"`), `license`, `license_url`, `author`, `source`. Thiếu nguồn thì không nhận.
- `font`: theo FONTS.md. Khoá `kind` cũ của phông (serif, sans…) đổi tên thành `class`.

## API

- `GET /v1/resources?kind=&q=&tone=&industry=&publisher=&since=&page=&per=`: `{total, page, per, items, facets}`, `per` tối đa 500, chỉ món `shared`. `since` = chỉ món đăng sau mốc ISO đó, để factory lấy dần. Phông thêm bộ lọc `class`, `role`, `width`.
- `GET /v1/resource/<kind>/<slug>[@version]`: một món, cả `template`, thêm `versions`.
- `GET /f/r/<kind>/<slug>/<version>/<tệp>`: giữ vĩnh viễn, CORS mở.
- `POST /v1/resources` (multipart `meta` + tệp): tài khoản có `template_publisher`. Trùng `hash` với món đã có: 200 kèm món đó, không tạo thêm. Trùng `id@version` khác nội dung: 409. Bản sau chỉ nhà đăng bản đầu.
- `POST /v1/blobs/check` `{sha256: [...]}` (tối đa 1000): `{missing: [...]}`.

## Mẫu là bản ghép

- Tệp bắt buộc `compose.json` (tối đa 256 KB): bản ghép, mọi chỗ dùng tài nguyên là `{"mon": "<kind>/<slug>@<version>", …chỗ đặt, giờ, chữ, khoá chỉnh}`; phông là `"phong": "<key>-<kiểu>"`. Không chứa mã khối, tranh ô hay svg.
- `meta.uses` = mọi món và phông đã dùng, `["border/trien@1.0.0", "font/playfair-display@1.0.0"]`, tối đa 128, phải có thật; mọi `mon` trong `compose.json` phải nằm trong đó. Thay cho khoá `fonts`.
- **Đủ để dựng lại**: `compose.json` + các món trong `uses` ra đúng `.dom` của mẫu.
- Còn giữ `.pdp`, `.dpv` ba khổ để phát ngay, và `.dom` cùng tài sản cho Studio hiện tại. Tài sản lưu theo nội dung: một tệp giống nhau chỉ nằm một lần ở R2 `blob/<sha256>` cho mọi mẫu; khi đẩy, `assets` = `{đường dẫn: {sha256, bytes}}` và chỉ gửi tệp còn thiếu.
- `GET /v1/t/<slug>` trả `uses` kèm `{id, kind, name, preview}`; `GET /v1/search?uses=<kind>/<slug>` lọc mẫu dùng một món.
