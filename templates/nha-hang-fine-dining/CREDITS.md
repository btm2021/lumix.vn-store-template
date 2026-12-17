# Nguồn ảnh và font: Nhà hàng fine dining: Aurea

Mọi ảnh là ảnh chụp thật từ Wikimedia Commons, giấy phép cho dùng thương mại (CC0, CC BY hoặc CC BY-SA). Ảnh CC BY / CC BY-SA phải ghi
tên tác giả như dưới đây khi phát hành mẫu. Ảnh đã được cắt, thu nhỏ, chỉnh độ sáng / tương phản / tông màu cho hợp bảng LED
(nên là bản chỉnh sửa của ảnh gốc). File trong `assets/`: `<tên>.bin` (RGB phẳng, dùng bởi `<img src="assets/<tên>">`) và `<tên>.png` (cùng điểm ảnh, để xem).

| File | Kích thước | Ảnh gốc | Tác giả | Giấy phép | Chỉnh sửa |
|---|---|---|---|---|---|
| `assets/sod` | 74x58 | [Pan seared scallops with grilled asparagus fine dining appetizer.jpg](https://commons.wikimedia.org/wiki/File:Pan_seared_scallops_with_grilled_asparagus_fine_dining_appetizer.jpg) | Wiki.cullin | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) | cắt quanh đĩa, tăng tương phản, tối viền |
| `assets/cuu` | 192x64 | [Roasted rack of lamb with potato gratin and ratatouille main course.jpg](https://commons.wikimedia.org/wiki/File:Roasted_rack_of_lamb_with_potato_gratin_and_ratatouille_main_course.jpg) | Wiki.cullin | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) | cắt khổ ngang, làm tối nền và viền, tăng tương phản |

## Font (Google Fonts, SIL Open Font License 1.1)

Bản tĩnh tạo từ font biến thiên của Google Fonts (một độ đậm), cắt còn Latin + tiếng Việt, số dạng ngang hàng (lining).

| File | Họ font | Nguồn | Giấy phép |
|---|---|---|---|
| `assets/fonts/CormorantGaramond-Bold.ttf` | Cormorant Garamond Bold | [google/fonts ofl/cormorantgaramond](https://github.com/google/fonts/tree/main/ofl/cormorantgaramond) | OFL 1.1, `assets/fonts/OFL-CormorantGaramond.txt` |
| `assets/fonts/CormorantGaramond-SemiBoldItalic.ttf` | Cormorant Garamond SemiBoldItalic | [google/fonts ofl/cormorantgaramond](https://github.com/google/fonts/tree/main/ofl/cormorantgaramond) | OFL 1.1, `assets/fonts/OFL-CormorantGaramond.txt` |
| `assets/fonts/JosefinSans-SemiBold.ttf` | Josefin Sans SemiBold | [google/fonts ofl/josefinsans](https://github.com/google/fonts/tree/main/ofl/josefinsans) | OFL 1.1, `assets/fonts/OFL-JosefinSans.txt` |
| `assets/fonts/Montserrat-Medium.ttf` | Montserrat Medium | [google/fonts ofl/montserrat](https://github.com/google/fonts/tree/main/ofl/montserrat) | OFL 1.1, `assets/fonts/OFL-Montserrat.txt` |
| `assets/fonts/PlayfairDisplay-Italic.ttf` | Playfair Display Italic | [google/fonts ofl/playfairdisplay](https://github.com/google/fonts/tree/main/ofl/playfairdisplay) | OFL 1.1, `assets/fonts/OFL-PlayfairDisplay.txt` |
| `assets/fonts/PlayfairDisplay-Regular.ttf` | Playfair Display Regular | [google/fonts ofl/playfairdisplay](https://github.com/google/fonts/tree/main/ofl/playfairdisplay) | OFL 1.1, `assets/fonts/OFL-PlayfairDisplay.txt` |
| `assets/fonts/PlayfairDisplay-SemiBold.ttf` | Playfair Display SemiBold | [google/fonts ofl/playfairdisplay](https://github.com/google/fonts/tree/main/ofl/playfairdisplay) | OFL 1.1, `assets/fonts/OFL-PlayfairDisplay.txt` |

## Gói thư viện

Không dùng gói ngoài: mọi hiệu ứng (chữ giãn cách từng ký tự, vệt sáng quét chữ, chuyển cảnh, nền canvas) do chính scene.dom viết.
