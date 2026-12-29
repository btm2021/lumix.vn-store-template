# Phông (`kind: "font"`)

Phông là một loại trong kho tài nguyên chung. Khoá chung, API, quyền đăng và luật trùng món ở [RESOURCES.md](RESOURCES.md); trang này chỉ ghi phần riêng của phông.

Phông mã nguồn mở, chọn tay, đủ dấu tiếng Việt, có mô tả và số đo để người và AI cùng tìm được. `template.lumix.vn` là nguồn duy nhất: factory tìm và tải ở đây; phông kho chưa có thì factory tải một lần từ Google Fonts, đo, phân loại rồi đăng vào đây (`phong_google.py` của lumix.ads-factory, thẻ `google-fonts`), `store.lumix.vn` trưng bày từ đây.

Một phông = một họ (Playfair Display). Mỗi kiểu (độ đậm, nghiêng) là một tệp TTF tĩnh.

## Thuộc tính

| Khoá | Ai điền | Nghĩa |
|---|---|---|
| `id` | người | `font/playfair-display` |
| `name` | người | tên họ: `Playfair Display` |
| `key` | máy | tên máy, bỏ mọi ký tự ngoài A-Za-z0-9: `PlayfairDisplay`. Tên một kiểu là `<key>-<độ đậm>[i]`: `PlayfairDisplay-900i` |
| `alias` | người | 0 tới 8 tên khác vẫn gọi được, chỉ A-Za-z0-9: `["Playfair", "PlayfairI"]`. `key` và `alias` không trùng phông khác, không phân biệt hoa thường |
| `class` | người | một trong `serif` (có chân), `slab` (chân vuông dày), `sans` (không chân), `display` (trưng bày), `script` (thư pháp, chữ nối), `handwriting` (viết tay), `mono` (đều bề rộng), `pixel`, `stencil` (khuôn tô) |
| `tones` | người | 1 tới 4 phong cách (loại khác được để trống), xếp hợp nhất trước |
| `roles` | người | 1 tới 4 trong `tieu-de` (câu to), `con-so` (giá, giờ), `cau-phu` (câu nhỏ), `dien` (chữ làm hình, cần to) |
| `use` | người | một câu 20 tới 160 ký tự: nên dùng ở đâu, tránh ở đâu |
| `pairs` | người | 0 tới 4 `id` phông đi cùng, để làm câu phụ: `font/be-vietnam-pro` |
| `vietnamese` | máy | `true` khi mọi kiểu đủ dấu tiếng Việt hoa và thường (134 chữ có dấu) |
| `missing` | máy | ký tự thiếu trong bộ hay dùng: `₫ • · – — … × ° & % → ★ ●` |
| `width` | máy | `hep`, `vua`, `rong` theo `advance` của kiểu đứng gần độ đậm 700 nhất: dưới 0,80 là `hep`, từ 1,08 là `rong` |
| `styles` | máy | `[{style: "900i", weight: 900, italic: true, name: "PlayfairDisplay-900i", file, sha256, bytes, url, cap, advance, stem, min_px}]` |
| `license`, `license_url`, `copyright`, `designer`, `source` | người | giấy phép (`OFL-1.1`, `Apache-2.0`, `UFL-1.0`), dòng bản quyền, tác giả, nơi lấy |

Số đo của một kiểu: `cap` = cao chữ hoa / cỡ phông; `advance` = bề rộng trung bình một chữ hoa / cao chữ hoa; `stem` = nét mảnh nhất / cao chữ hoa; `min_px` = chiều cao chữ hoa nhỏ nhất (điểm LED) mà nét mảnh nhất còn đủ một điểm, tối thiểu 6.

## Phong cách (`tones`)

| Mã | Đạo diễn nói | Mã | Đạo diễn nói |
|---|---|---|---|
| `nghiem-trang` | nghiêm túc, trang trọng, chỉn chu | `vui-nhon` | vui, tinh nghịch |
| `sang-trong` | sang, cao cấp, tinh tế | `tre-tho` | trẻ em, ngây thơ |
| `co-dien` | cổ điển, sách vở, truyền thống | `am-ap` | ấm, gần gũi, gia đình |
| `hoai-co` | hoài cổ, biển hiệu xưa, retro | `mem-mai` | mềm, tròn, dịu |
| `hien-dai` | hiện đại, gọn | `lang-man` | lãng mạn, bay bổng |
| `toi-gian` | tối giản, trung tính | `thu-cong` | thủ công, viết tay, mộc |
| `ky-thuat` | công nghệ, máy móc | `le-hoi` | lễ hội, tưng bừng |
| `manh-me` | mạnh, nặng, dứt khoát | `ky-bi` | huyền bí, kỳ ảo |
| `nang-dong` | nhanh, thể thao | | |

Bảng này dùng chung cho mọi loại tài nguyên.

## Riêng khi gọi API

- `GET /v1/resources?kind=font` có thêm bộ lọc `class`, `role`, `width`. Mọi bộ lọc nhận nhiều giá trị cách nhau dấu phẩy, khớp một là được; `per` mặc định 48.
- `facets` = `{kinds, tones, industries, classes, roles, widths}`, mỗi mục là `{mã: số món}`, ví dụ `classes: {serif: 27, sans: 35}`. Số của một mục đếm khi vẫn giữ các bộ lọc khác nhưng bỏ bộ lọc của chính nó.
- `POST /v1/resources`: tệp phải đúng tên `<key>-<kiểu>.ttf` cho từng kiểu, `LICENSE.txt`, `preview.png` hoặc `preview.webp`; mỗi tệp tối đa 2 MiB.
- Máy chủ không đọc TTF. Số đo `cap`, `advance`, `stem` của từng kiểu, cùng `vietnamese`, `missing`, `width` do `tools/fonts.py` đo và gửi trong `meta`; `styles` gửi lên chỉ có `{style, cap, advance, stem}`. Máy chủ tự điền `key`, phần còn lại của `styles` và `min_px`.
- Sửa mô tả hay thẻ: nâng `version` rồi đẩy lại, TTF giữ nguyên.
