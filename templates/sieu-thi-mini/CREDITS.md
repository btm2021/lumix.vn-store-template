# Nguồn ảnh và font

Mọi ảnh là ảnh chụp thật tải từ Wikimedia Commons, ảnh Unsplash được nhập vào Commons dưới CC0 (dùng thương mại miễn phí, không cần ghi công; vẫn ghi để minh bạch). Ảnh đã cắt theo chủ thể, thu nhỏ, chỉnh sáng/tương phản/độ bão hoà, làm tối mép cho LED 192×64 và lưu thành RGB phẳng (`assets/<tên>.bin`, đúng cỡ `<img>`). Ảnh minh hoạ, không phải ảnh của một cửa hàng thật.

| File | Ảnh gốc | Tác giả | Giấy phép | Dùng ở |
|---|---|---|---|---|
| `assets/rau.bin` | [Veggies For Sale (Unsplash).jpg](https://commons.wikimedia.org/wiki/File:Veggies_For_Sale_(Unsplash).jpg) | Heder Neves | CC0 | cảnh 1 |
| `assets/cachua.bin` | [Fresh Vegetable Produce (Unsplash).jpg](https://commons.wikimedia.org/wiki/File:Fresh_Vegetable_Produce_(Unsplash).jpg) | Sven Scheuermeier | CC0 | cảnh 2 |
| `assets/cam.bin` | [Fruit Presentation (Unsplash).jpg](https://commons.wikimedia.org/wiki/File:Fruit_Presentation_(Unsplash).jpg) | Igor Ovsyannykov | CC0 | cảnh 3 |
| `assets/gio.bin` | [Healthy Grocery Shopping (Unsplash).jpg](https://commons.wikimedia.org/wiki/File:Healthy_Grocery_Shopping_(Unsplash).jpg) | Leonie Wise | CC0 | cảnh 4 |
| `assets/otieu.bin` | [Colorful Bell Peppers (Unsplash).jpg](https://commons.wikimedia.org/wiki/File:Colorful_Bell_Peppers_(Unsplash).jpg) | Gabriel Ghnassia | CC0 | cảnh 5 |

## Font (Google Fonts, SIL Open Font License 1.1)

| Font | File | Dùng ở |
|---|---|---|
| Coiny Regular (Marcelo Magalhães) | `assets/fonts/Coiny-Regular.ttf` + `OFL-Coiny.txt` | tên Xanh Mart, giá quay, combo, đồng hồ |
| Be Vietnam Pro SemiBold, Bold (Lâm Bảo, Tony Le, ViệtAnh Nguyễn) | `assets/fonts/BeVietnamPro-SemiBold.ttf`, `BeVietnamPro-Bold.ttf` + `OFL-BeVietnamPro.txt` | chữ phụ, nhãn, giá nhỏ |

Tải từ https://github.com/google/fonts (`ofl/coiny`, `ofl/bevietnampro`), nạp bằng `@font-face` trong scene.dom.
