# Nguồn ảnh và font: Hầm rượu vang: Grand Cru

Mọi ảnh là ảnh chụp thật từ Wikimedia Commons, giấy phép cho dùng thương mại (CC0, CC BY hoặc CC BY-SA). Ảnh CC BY / CC BY-SA phải ghi
tên tác giả như dưới đây khi phát hành mẫu. Ảnh đã được cắt, thu nhỏ, chỉnh độ sáng / tương phản / tông màu cho hợp bảng LED
(nên là bản chỉnh sửa của ảnh gốc). File trong `assets/`: `<tên>.bin` (RGB phẳng, dùng bởi `<img src="assets/<tên>">`) và `<tên>.png` (cùng điểm ảnh, để xem).

| File | Kích thước | Ảnh gốc | Tác giả | Giấy phép | Chỉnh sửa |
|---|---|---|---|---|---|
| `assets/ham` | 236x64 | [Underground wine cellar of Pontet-Canet.jpg](https://commons.wikimedia.org/wiki/File:Underground_wine_cellar_of_Pontet-Canet.jpg) | seligmanwaite | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | cắt khổ ngang, tăng sáng, đáy ảnh tối dần |
| `assets/cask` | 54x64 | [2002 Stag's Leap Wine Cellars Cask 23.jpg](https://commons.wikimedia.org/wiki/File:2002_Stag%27s_Leap_Wine_Cellars_Cask_23.jpg) | titanium22 | [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/) | cắt quanh hai chai, tăng sáng |
| `assets/vault` | 60x64 | [Wine cellar III - Flickr - wit.jpg](https://commons.wikimedia.org/wiki/File:Wine_cellar_III_-_Flickr_-_wit.jpg) | Bill Tyne from Oxford, England | [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/) | cắt, tăng sáng (chưa dùng trong cảnh) |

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
