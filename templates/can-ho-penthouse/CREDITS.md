# Nguồn ảnh và font: Căn hộ penthouse: tầng 68

Mọi ảnh là ảnh chụp thật từ Wikimedia Commons, giấy phép cho dùng thương mại (CC0, CC BY hoặc CC BY-SA). Ảnh CC BY / CC BY-SA phải ghi
tên tác giả như dưới đây khi phát hành mẫu. Ảnh đã được cắt, thu nhỏ, chỉnh độ sáng / tương phản / tông màu cho hợp bảng LED
(nên là bản chỉnh sửa của ảnh gốc). File trong `assets/`: `<tên>.bin` (RGB phẳng, dùng bởi `<img src="assets/<tên>">`) và `<tên>.png` (cùng điểm ảnh, để xem).

| File | Kích thước | Ảnh gốc | Tác giả | Giấy phép | Chỉnh sửa |
|---|---|---|---|---|---|
| `assets/len` | 140x128 | [Skylines of the Central Business District, Singapore at dusk.jpg](https://commons.wikimedia.org/wiki/File:Skylines_of_the_Central_Business_District,_Singapore_at_dusk.jpg) | Basile Morin | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | cắt, tăng sáng và tương phản, khổ dọc 140x128 để trượt |
| `assets/pan` | 236x64 | [Skyline of the Central Business District of Singapore with Esplanade Bridge.jpg](https://commons.wikimedia.org/wiki/File:Skyline_of_the_Central_Business_District_of_Singapore_with_Esplanade_Bridge.jpg) | Basile Morin | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | cắt khổ ngang, tăng sáng, đáy ảnh tối dần |
| `assets/dem` | 92x64 | [Marina Bay Singapore-3499.jpg](https://commons.wikimedia.org/wiki/File:Marina_Bay_Singapore-3499.jpg) | Bijay Chaurasia | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | cắt, tăng sáng, mờ dần mép phải |

## Font (Google Fonts, SIL Open Font License 1.1)

Bản tĩnh tạo từ font biến thiên của Google Fonts (một độ đậm), cắt còn Latin + tiếng Việt, số dạng ngang hàng (lining).

| File | Họ font | Nguồn | Giấy phép |
|---|---|---|---|
| `assets/fonts/CormorantGaramond-SemiBoldItalic.ttf` | Cormorant Garamond SemiBoldItalic | [google/fonts ofl/cormorantgaramond](https://github.com/google/fonts/tree/main/ofl/cormorantgaramond) | OFL 1.1, `assets/fonts/OFL-CormorantGaramond.txt` |
| `assets/fonts/JosefinSans-SemiBold.ttf` | Josefin Sans SemiBold | [google/fonts ofl/josefinsans](https://github.com/google/fonts/tree/main/ofl/josefinsans) | OFL 1.1, `assets/fonts/OFL-JosefinSans.txt` |
| `assets/fonts/Montserrat-Medium.ttf` | Montserrat Medium | [google/fonts ofl/montserrat](https://github.com/google/fonts/tree/main/ofl/montserrat) | OFL 1.1, `assets/fonts/OFL-Montserrat.txt` |
| `assets/fonts/PlayfairDisplay-Italic.ttf` | Playfair Display Italic | [google/fonts ofl/playfairdisplay](https://github.com/google/fonts/tree/main/ofl/playfairdisplay) | OFL 1.1, `assets/fonts/OFL-PlayfairDisplay.txt` |
| `assets/fonts/PlayfairDisplay-SemiBold.ttf` | Playfair Display SemiBold | [google/fonts ofl/playfairdisplay](https://github.com/google/fonts/tree/main/ofl/playfairdisplay) | OFL 1.1, `assets/fonts/OFL-PlayfairDisplay.txt` |

## Gói thư viện

Không dùng gói ngoài: mọi hiệu ứng (chữ giãn cách từng ký tự, vệt sáng quét chữ, chuyển cảnh, nền canvas) do chính scene.dom viết.
