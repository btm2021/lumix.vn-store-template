# Nguồn ảnh và font

Mọi ảnh là ảnh chụp thật tải từ Wikimedia Commons, dùng thương mại miễn phí: bốn ảnh CC0, ảnh ga Đà Lạt là public domain, riêng `halong` là CC BY 4.0 nên phải ghi tác giả như bảng dưới. Ảnh đã cắt theo chủ thể (giữ đúng tỉ lệ), thu nhỏ, chỉnh sáng/tương phản/độ bão hoà (ảnh ban công nhuộm ấm như nắng chiều), làm tối mép cho LED 192×64 và lưu thành RGB phẳng (`assets/<tên>.bin`, đúng cỡ `<img>`). Tên "Ngọc Biển", giá phòng và giá tour là minh hoạ.

| File | Ảnh gốc | Tác giả | Giấy phép | Dùng ở |
|---|---|---|---|---|
| `assets/hoanghon.bin` | [1 Phu Quoc sunset.jpg](https://commons.wikimedia.org/wiki/File:1_Phu_Quoc_sunset.jpg) | Elmschrat | CC0 | cảnh 1 |
| `assets/bancong.bin` | [Phu Quoc beach Saigon Phu Quoc Resort and Spa (2).jpg](https://commons.wikimedia.org/wiki/File:Phu_Quoc_beach_Saigon_Phu_Quoc_Resort_and_Spa_(2).jpg) | Elmschrat | CC0 | cảnh 2 |
| `assets/halong.bin` | [Ha Long Bay, Vietnam, View from above.jpg](https://commons.wikimedia.org/wiki/File:Ha_Long_Bay,_Vietnam,_View_from_above.jpg) | Vyacheslav Argenberg | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | cảnh 3, ảnh trượt 1 |
| `assets/dalat.bin` | [Da Lat train station 02.JPG](https://commons.wikimedia.org/wiki/File:Da_Lat_train_station_02.JPG) | Diane Selwyn | Public domain | cảnh 3, ảnh trượt 2 |
| `assets/phuquoc.bin` | [Phu Quoc - PhuQuoc10277.jpg](https://commons.wikimedia.org/wiki/File:Phu_Quoc_-_PhuQuoc10277.jpg) | lumoplank | CC0 | cảnh 3, ảnh trượt 3 |
| `assets/phong.bin` | [Hotel bedroom windows (Unsplash).jpg](https://commons.wikimedia.org/wiki/File:Hotel_bedroom_windows_(Unsplash).jpg) | Markus Spiske | CC0 | cảnh 5 |

## Font (Google Fonts, SIL Open Font License 1.1)

| Font | File | Dùng ở |
|---|---|---|
| Pacifico Regular (Vernon Adams, Jacques Le Bailly, Botjo Nikoltchev, Ani Petrova) | `assets/fonts/Pacifico-Regular.ttf` + `OFL-Pacifico.txt` | tên Ngọc Biển, Xin chào / Welcome, Đặt phòng / Book now |
| Be Vietnam Pro SemiBold, Bold (Lâm Bảo, Tony Le, ViệtAnh Nguyễn) | `assets/fonts/BeVietnamPro-SemiBold.ttf`, `BeVietnamPro-Bold.ttf` + `OFL-BeVietnamPro.txt` | chú thích hai thứ tiếng, giá, hotline |

Tải từ https://github.com/google/fonts (`ofl/pacifico`, `ofl/bevietnampro`), nạp bằng `@font-face` trong scene.dom.
