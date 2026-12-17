# Nguồn ảnh và font

Mọi ảnh là ảnh chụp thật tải từ Wikimedia Commons (CC0, riêng `dem` là CC BY 2.0: ghi tác giả như bảng dưới; đều dùng thương mại miễn phí), đã cắt, thu nhỏ, chỉnh sáng/tương phản cho LED 192×64 và lưu thành RGB phẳng (`assets/<tên>.bin`, đúng cỡ `<img>`). Ảnh Commons có hậu tố "(Unsplash)" là ảnh Unsplash được nhập vào Commons dưới CC0. Ảnh minh hoạ, không phải phối cảnh của một dự án thật.

| File | Ảnh gốc | Tác giả | Giấy phép | Dùng ở |
|---|---|---|---|---|
| `assets/skyline.bin` | [Ho Chi Minh City - Saigon1324.jpg](https://commons.wikimedia.org/wiki/File:Ho_Chi_Minh_City_-_Saigon1324.jpg) | lumoplank | CC0 | cảnh 1 |
| `assets/toanha.bin` | [Apartment High Rise Building (Unsplash).jpg](https://commons.wikimedia.org/wiki/File:Apartment_High_Rise_Building_(Unsplash).jpg) | Jimmy Chang photohunter | CC0 | cảnh 2 |
| `assets/hoboi.bin` | [Exotic swimming pool at sunset (Unsplash).jpg](https://commons.wikimedia.org/wiki/File:Exotic_swimming_pool_at_sunset_(Unsplash).jpg) | Raining Huang iourain | CC0 | cảnh 3, ảnh trượt 1 |
| `assets/congvien.bin` | [Negombo Beach resort pool (Unsplash).jpg](https://commons.wikimedia.org/wiki/File:Negombo_Beach_resort_pool_(Unsplash).jpg) | Recal Media recalmedia | CC0 | cảnh 3, ảnh trượt 2 |
| `assets/noithat.bin` | [Take a seat (Unsplash).jpg](https://commons.wikimedia.org/wiki/File:Take_a_seat_(Unsplash).jpg) | Sabri Tuzcu sabrituzcu | CC0 | cảnh 3, ảnh trượt 3 |
| `assets/kinh.bin` | [Glass building corner (Unsplash).jpg](https://commons.wikimedia.org/wiki/File:Glass_building_corner_(Unsplash).jpg) | Jonathan Simcoe jdsimcoe | CC0 | cảnh 4 |
| `assets/dem.bin` | [Saigon skyline night view.jpg](https://commons.wikimedia.org/wiki/File:Saigon_skyline_night_view.jpg) | Gurval Le Bouter | CC BY 2.0 | cảnh 6 |

## Font (Google Fonts, SIL Open Font License 1.1)

| Font | File | Dùng ở |
|---|---|---|
| Playfair Display SC Bold (Claus Eggers Sørensen) | `assets/fonts/playfairdisplaysc/PlayfairDisplaySC-Bold.ttf` + `OFL.txt` | logo Aurora, tiêu đề, giá đếm, 50% |
| Be Vietnam Pro SemiBold, Bold (Lâm Bảo, Tony Le, ViệtAnh Nguyễn) | `assets/fonts/bevietnampro/BeVietnamPro-SemiBold.ttf`, `BeVietnamPro-Bold.ttf` + `OFL.txt` | chữ phụ, dòng chữ chạy, hotline |

Tải từ https://github.com/google/fonts (`ofl/playfairdisplaysc`, `ofl/bevietnampro`), nạp bằng `@font-face` trong scene.dom.
