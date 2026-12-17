# Nguồn ảnh và font: Đồng hồ cao cấp: nhịp thời gian

Mọi ảnh là ảnh chụp thật từ Wikimedia Commons, giấy phép cho dùng thương mại (CC0, CC BY hoặc CC BY-SA). Ảnh CC BY / CC BY-SA phải ghi
tên tác giả như dưới đây khi phát hành mẫu. Ảnh đã được cắt, thu nhỏ, chỉnh độ sáng / tương phản / tông màu cho hợp bảng LED
(nên là bản chỉnh sửa của ảnh gốc). File trong `assets/`: `<tên>.bin` (RGB phẳng, dùng bởi `<img src="assets/<tên>">`) và `<tên>.png` (cùng điểm ảnh, để xem).

| File | Kích thước | Ảnh gốc | Tác giả | Giấy phép | Chỉnh sửa |
|---|---|---|---|---|---|
| `assets/skel` | 100x64 | [Chronoswiss Opus.JPG](https://commons.wikimedia.org/wiki/File:Chronoswiss_Opus.JPG) | Ferengi | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) | cắt sát mặt máy, tăng sáng, mờ dần mép trái |
| `assets/dial` | 92x64 | [Rolex Deepsea Sea-Dweller 116660 Blue Dial 'James Cameron'.jpg](https://commons.wikimedia.org/wiki/File:Rolex_Deepsea_Sea-Dweller_116660_Blue_Dial_%27James_Cameron%27.jpg) | amh1988 | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) | cắt sát mặt số, tăng tương phản |

## Font (Google Fonts, SIL Open Font License 1.1)

Bản tĩnh tạo từ font biến thiên của Google Fonts (một độ đậm), cắt còn Latin + tiếng Việt, số dạng ngang hàng (lining).

| File | Họ font | Nguồn | Giấy phép |
|---|---|---|---|
| `assets/fonts/JosefinSans-SemiBold.ttf` | Josefin Sans SemiBold | [google/fonts ofl/josefinsans](https://github.com/google/fonts/tree/main/ofl/josefinsans) | OFL 1.1, `assets/fonts/OFL-JosefinSans.txt` |
| `assets/fonts/Montserrat-Medium.ttf` | Montserrat Medium | [google/fonts ofl/montserrat](https://github.com/google/fonts/tree/main/ofl/montserrat) | OFL 1.1, `assets/fonts/OFL-Montserrat.txt` |
| `assets/fonts/PlayfairDisplay-Italic.ttf` | Playfair Display Italic | [google/fonts ofl/playfairdisplay](https://github.com/google/fonts/tree/main/ofl/playfairdisplay) | OFL 1.1, `assets/fonts/OFL-PlayfairDisplay.txt` |
| `assets/fonts/PlayfairDisplay-Regular.ttf` | Playfair Display Regular | [google/fonts ofl/playfairdisplay](https://github.com/google/fonts/tree/main/ofl/playfairdisplay) | OFL 1.1, `assets/fonts/OFL-PlayfairDisplay.txt` |
| `assets/fonts/PlayfairDisplay-SemiBold.ttf` | Playfair Display SemiBold | [google/fonts ofl/playfairdisplay](https://github.com/google/fonts/tree/main/ofl/playfairdisplay) | OFL 1.1, `assets/fonts/OFL-PlayfairDisplay.txt` |

## Gói thư viện

Không dùng gói ngoài: mọi hiệu ứng (chữ giãn cách từng ký tự, vệt sáng quét chữ, chuyển cảnh, nền canvas) do chính scene.dom viết.
