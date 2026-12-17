# Nguồn ảnh và font

Mọi ảnh là ảnh chụp thật tải từ Wikimedia Commons (giấy phép cho dùng thương mại miễn phí), đã cắt, thu nhỏ, chỉnh sáng/tương phản cho LED 192×64 và lưu thành RGB phẳng (`assets/<tên>.bin`, đúng cỡ `<img>`). Ảnh Commons có hậu tố "(Unsplash)" là ảnh Unsplash được nhập vào Commons dưới CC0.

| File | Ảnh gốc | Tác giả | Giấy phép | Dùng ở |
|---|---|---|---|---|
| `assets/croissant.bin` | [Croissants au beurre (18953292873).jpg](https://commons.wikimedia.org/wiki/File:Croissants_au_beurre_(18953292873).jpg) | Herry Wibisono (herryway) | CC0 | cảnh 1, cắt khay bánh sừng bò |
| `assets/matong.bin` | [Honey Cake (Unsplash).jpg](https://commons.wikimedia.org/wiki/File:Honey_Cake_(Unsplash).jpg) | Toa Heftiba heftiba | CC0 | cảnh 2 |
| `assets/sinhnhat.bin` | [Birthday Cake with Candles (Unsplash M20ylqCzSZw).jpg](https://commons.wikimedia.org/wiki/File:Birthday_Cake_with_Candles_(Unsplash_M20ylqCzSZw).jpg) | Annie Spratt anniespratt | CC0 | cảnh 3 |
| `assets/macaron.bin` | [Des macarons de chez Bouillet (mars 2023).jpg](https://commons.wikimedia.org/wiki/File:Des_macarons_de_chez_Bouillet_(mars_2023).jpg) | Benoît Prieur | CC0 | cảnh 4, ảnh trượt 1 |
| `assets/cupcake.bin` | [Pink Cupcakes.jpg](https://commons.wikimedia.org/wiki/File:Pink_Cupcakes.jpg) | Jess Watters | CC0 | cảnh 4, ảnh trượt 2 |
| `assets/cupcake2.bin` | [Gourmet Cupcakes (Unsplash).jpg](https://commons.wikimedia.org/wiki/File:Gourmet_Cupcakes_(Unsplash).jpg) | Clem Onojeghuo clemono2 | CC0 | cảnh 4, ảnh trượt 3 |
| `assets/combo.bin` | [Cappuccinos and cake (Unsplash).jpg](https://commons.wikimedia.org/wiki/File:Cappuccinos_and_cake_(Unsplash).jpg) | Alisa Anton alisaanton | CC0 | cảnh 5 |

## Font (Google Fonts, SIL Open Font License 1.1)

| Font | File | Dùng ở |
|---|---|---|
| Pacifico (Vernon Adams) | `assets/fonts/pacifico/Pacifico-Regular.ttf` + `OFL.txt` | logo "Bánh Mây", tên món lớn (20–21 px) |
| Mali Bold (Cadson Demak) | `assets/fonts/mali/Mali-Bold.ttf` + `OFL.txt` | mọi chữ còn lại, giá, hotline, dòng chữ chạy (11–20 px) |

Tải từ https://github.com/google/fonts (`ofl/pacifico`, `ofl/mali`); khai báo bằng `@font-face` trong `scene.dom`, compiler nướng glyph vào atlas của `.pdp`.
