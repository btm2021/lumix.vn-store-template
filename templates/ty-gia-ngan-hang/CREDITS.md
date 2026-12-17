# Nguồn ảnh và font

Mọi ảnh là ảnh chụp thật tải từ Wikimedia Commons, dùng thương mại miễn phí: ba ảnh CC0 (ảnh Unsplash nhập vào Commons dưới CC0), riêng `tien` là CC BY 2.0 nên phải ghi tác giả như bảng dưới. Ảnh đã cắt theo chủ thể, thu nhỏ, chỉnh sáng/tương phản (ảnh toà nhà nhuộm xanh, nền trắng của ảnh heo đất được xoá thành đen), làm tối mép cho LED 192×64 và lưu thành RGB phẳng (`assets/<tên>.bin`, đúng cỡ `<img>`). Tên "An Phú Bank", lãi suất và tỷ giá trong mẫu là minh hoạ, không phải số liệu của một ngân hàng thật.

| File | Ảnh gốc | Tác giả | Giấy phép | Dùng ở |
|---|---|---|---|---|
| `assets/toanha.bin` | [Deutche Bank HQ (Unsplash).jpg](https://commons.wikimedia.org/wiki/File:Deutche_Bank_HQ_(Unsplash).jpg) | Dmitri Popov | CC0 | cảnh 1 |
| `assets/heo.bin` | [Cute piggy bank (Unsplash).jpg](https://commons.wikimedia.org/wiki/File:Cute_piggy_bank_(Unsplash).jpg) | Fabian Blank | CC0 | cảnh 2 |
| `assets/tien.bin` | [EURO Cash Money Banknote (49643807026).jpg](https://commons.wikimedia.org/wiki/File:EURO_Cash_Money_Banknote_(49643807026).jpg) | Markus Spiske | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | cảnh 3 |
| `assets/nha.bin` | [White and gray wooden house.jpg](https://commons.wikimedia.org/wiki/File:White_and_gray_wooden_house.jpg) | Aurélien Bellanger | CC0 | cảnh 5 |

## Font (Google Fonts, SIL Open Font License 1.1)

| Font | File | Dùng ở |
|---|---|---|
| Barlow Condensed SemiBold, Bold, ExtraBold (Jeremy Tribby) | `assets/fonts/BarlowCondensed-SemiBold.ttf`, `BarlowCondensed-Bold.ttf`, `BarlowCondensed-ExtraBold.ttf` + `OFL-BarlowCondensed.txt` | mọi chữ: tên ngân hàng, bảng lật, bảng tỷ giá, giá nhảy, hotline |

Tải từ https://github.com/google/fonts (`ofl/barlowcondensed`), nạp bằng `@font-face` trong scene.dom.
