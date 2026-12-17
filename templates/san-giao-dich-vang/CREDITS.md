# Nguồn ảnh và font

Ảnh vàng thỏi là ảnh thật tải từ Wikimedia Commons, dùng thương mại miễn phí (CC0, không cần ghi nguồn nhưng vẫn ghi lại ở đây). Ảnh đã cắt theo chủ thể, thu nhỏ, làm tối cho LED 192×64 và lưu thành RGB phẳng (`assets/<tên>.bin`, đúng cỡ `<img>`). Giá, tên hãng, số hotline và tên "Kim Long" trong mẫu là minh hoạ, không phải số liệu của một đơn vị thật.

| File | Ảnh gốc | Tác giả | Giấy phép | Dùng ở |
|---|---|---|---|---|
| `assets/vang1.bin` | [Gold bullion bars.jpg](https://commons.wikimedia.org/wiki/File:Gold_bullion_bars.jpg) | Stevebidmead | CC0 | cảnh 1 (nền dải rộng) |
| `assets/vang2.bin` | [Gold bullion bars.jpg](https://commons.wikimedia.org/wiki/File:Gold_bullion_bars.jpg) | Stevebidmead | CC0 | cảnh 6 (ảnh trong khung vàng, cắt cận cảnh) |

## Font (Google Fonts, SIL Open Font License 1.1)

| Font | File | Dùng ở |
|---|---|---|
| Barlow Condensed SemiBold, Bold, ExtraBold (Jeremy Tribby) | `assets/fonts/BarlowCondensed-SemiBold.ttf`, `BarlowCondensed-Bold.ttf`, `BarlowCondensed-ExtraBold.ttf` + `OFL-BarlowCondensed.txt` | mọi chữ có dấu và số lớn |

Tải từ https://github.com/google/fonts (`ofl/barlowcondensed`), nạp bằng `@font-face` trong scene.dom.
