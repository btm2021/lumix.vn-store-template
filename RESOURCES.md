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
| `hash` | máy chủ tính, gửi lên là 400. sha256 của công thức đã chuẩn hoá: khoá xếp thứ tự; trong `put` bỏ `o, id, ta, rect, square, tall, from, to, chu` và mọi khoá có tên trong `adjust`. Trùng `hash` cùng `kind` là cùng một món: cùng hình khác màu không thành món mới |
| `preview`, `files` | ảnh xem thử `preview.webp` (hoặc `.png`); `[{path, sha256, bytes, url}]` |

Riêng từng loại:

- `border`, `background`, `effect`, `shape`, `motion`: `recipe` = `{put, khoi?, tao?}`, JSON tối đa 128 KB, đúng dạng món của factory (`harness/kho.py`); `adjust` = khoá được chỉnh (0 tới 64 khoá, món chữ của factory đang có 25); `colors` = số màu đổi được. Cả ba bắt buộc. Kèm được tối đa 16 tệp `.png .jpg .webp` ngoài ảnh xem thử.
- `image`: `file`, `w`, `h`, `focus` (`"50,40"`), `license`, `license_url`, `author`, `source`. Thiếu nguồn thì không nhận.
- `font`: theo FONTS.md. Khoá `kind` cũ của phông (serif, sans…) đổi tên thành `class`; `pairs` ghi id đầy đủ: `font/be-vietnam-pro`.

## API

Địa chỉ: `https://store.lumix.vn`. Hợp đồng đầy đủ: [`docs/STORE-HOP-DONG.md`](docs/STORE-HOP-DONG.md).

- `GET /v1/resources?kind=&q=&tone=&industry=&publisher=&since=&sort=&page=&per=`: `{total, page, per, items, facets}`, `per` tối đa 500, chỉ món `shared`. Mặc định xếp theo tên; `sort=new` = món mới đăng trước. `since` = chỉ món đăng sau mốc ISO đó, để factory lấy dần. Phông thêm bộ lọc `class`, `role`, `width`. `facets` = `{kinds, tones, industries, classes, roles, widths}`. Danh sách không có `recipe`; `publisher` là `{id, name}`.
- `GET /v1/resource/<kind>/<slug>[@version]`: một món, cả `template`, có `recipe`, thêm `versions`.
- `GET /v1/rev`: `{"rev": N}`, số hiệu thay đổi của kho. Hỏi câu này trước, khác bản trên máy mới hỏi `/v1/sync`.
- `GET /v1/sync?rev=<bản đang có>`: mọi thứ bản chép trên máy còn thiếu, một lượt: `{rev, full, counts: {resources, templates}, resources: [đủ như /v1/resource/<id>, mọi scope], templates: [đủ như /v1/t/<slug>, thêm `updated` và các trường riêng của /v1/search], gone: [id | slug, …]}`, chỉ bản mới nhất. `rev=0` hoặc `full: true` = thay cả bản cũ; còn lại thì gộp, bỏ các món trong `gone`. Gộp xong mà số món khác `counts` thì hỏi lại `rev=0`.
- Trả lời của `GET /v1/*` có `ETag` theo rev: gửi lại `If-None-Match` thì 304. Mọi trả lời, kể cả lỗi, mở CORS cho GET và POST. Trả lời của các lượt ghi có thêm `rev`.
- `GET /b/<sha256>/<tên tệp>`: tệp theo nội dung, giữ vĩnh viễn; mọi `url`, `preview`, `cover` trong trả lời trỏ tới `https://store-cdn.lumix.vn/blob/<sha256>` (thẳng từ R2 qua CDN).
- `GET /f/r/<kind>/<slug>/<version>/<tệp>`: địa chỉ tự ghép của cùng tệp đó, giữ vĩnh viễn.
- `POST /v1/resources` (multipart `meta` + tệp): tài khoản có `template_publisher`. Muốn biết món đã có chưa thì cứ gửi: 201 = mới, 200 = đã có (trùng `hash`, kể cả dưới id khác); luôn dùng `id` và `version` trong câu trả lời. Cùng id, bản mới, cùng `hash` thì vẫn nhận, để sửa tên hay mô tả. Trùng `id@version` khác nội dung: 409. Bản sau chỉ nhà đăng bản đầu.
- `POST /v1/resources/batch` (multipart): `items` = mảng JSON 1 đến 40 meta, tệp của món thứ i tên `<i>/<tệp>`. Trả 200 `{items: [{id, version} | {error}]}` đúng thứ tự; món hỏng không chặn món khác, gửi lại cả gói thì ra đúng mã cũ. Mã đã thuộc món khác thì Worker tự thêm đuôi, nên luôn dùng `id` trả về.
- Thân của `POST /v1/push`, `/v1/resources`, `/v1/resources/batch` được nén gzip, kèm `Content-Encoding: gzip`.
- `POST /v1/blobs/check` `{sha256: [...]}` (tối đa 1000): `{missing: [...]}`, không cần đăng nhập.
- `POST /v1/push` (multipart): `meta`, `compiler`, `checked_at`, các tệp cảnh, `compose.json`, và `assets` = chuỗi JSON `{"assets/x.ttf": {sha256, bytes}}` liệt kê đủ tài sản. Tệp còn thiếu gửi kèm, tên trường đúng bằng đường dẫn. Không có trường `assets` = mẫu không có tài sản.
- `POST /v1/delete` `{templates: [slug, …], resources: ["<kind>/<slug>", …]}` (mỗi loại tối đa 100): xoá hẳn mọi bản, kèm tệp không còn ai dùng. Chỉ nhà phát hành của món. Trả 200 `{templates: [đã xoá], resources: [đã xoá], kept: [{id, error, templates?}]}`; món còn mẫu khác dùng thì giữ lại và nêu tên mẫu. Tên đã xoá dùng lại được nhưng chỉ với bản mới hơn bản cuối. Địa chỉ `/b/…`, `/f/…` đã nằm trong bộ nhớ đệm của Cloudflare có thể còn mở được một thời gian.

## Mẫu là bản ghép

- Tệp bắt buộc `compose.json` (tối đa 256 KB): bản ghép, mọi chỗ dùng tài nguyên là `{"mon": "<kind>/<slug>@<version>", …chỗ đặt, giờ, chữ, khoá chỉnh}`; phông là `"phong": "<key>-<kiểu>"`. Không chứa mã khối, tranh ô hay svg: cấm khoá `tao`, `svg`, `tranh_o`, và `khoi` là object.
- Mỗi chỗ gọi món **luôn ghi rõ giá trị mọi khoá trong `adjust` của món**, không dựa vào mặc định của món (món trùng `hash` có thể mang màu khác). Máy chủ không kiểm luật này; bên đẩy phải giữ.
- `meta.uses` = mọi món và phông đã dùng, `["border/trien@1.0.0", "font/playfair-display@1.0.0"]`, bắt buộc có (rỗng cũng được), tối đa 128, phải có thật; mọi `mon` trong `compose.json` phải nằm trong đó. Lỗi của `compose.json` và `uses` bắt đầu bằng `H.`.
- **Đủ để dựng lại**: `compose.json` + các món trong `uses` ra đúng `.dom` của mẫu.
- Còn giữ `.pdp`, `.dpv` ba khổ để phát ngay, và `.dom` cùng tài sản cho Studio hiện tại. Tài sản lưu theo nội dung: một tệp giống nhau chỉ nằm một lần ở R2 `blob/<sha256>` cho mọi mẫu; khi đẩy chỉ gửi tệp còn thiếu.
- `GET /v1/t/<slug>` trả `uses` kèm `{id, version, kind, name, preview}`; `GET /v1/search?uses=<kind>/<slug>` lọc mẫu dùng một món.
