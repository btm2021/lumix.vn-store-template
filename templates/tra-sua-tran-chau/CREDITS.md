# Nguồn ảnh và font

Mọi ảnh là ảnh chụp thật tải từ Wikimedia Commons (giấy phép cho dùng thương mại miễn phí), đã cắt theo ly / chủ thể, thu nhỏ, tăng tương phản và độ bão hoà, làm mép tan vào nền đen cho LED 192×64, lưu thành RGB phẳng (`assets/<tên>.bin`, đúng cỡ `<img>`). Ảnh CC BY cần ghi tác giả như bảng dưới khi phát lại.

| File | Ảnh gốc | Tác giả | Giấy phép | Dùng ở |
|---|---|---|---|---|
| `assets/ly-tra-sua.bin` | [Home-Brewed Thai Tea with Tapioca - Rosa's Thai 2025-07-22.jpg](https://commons.wikimedia.org/wiki/File:Home-Brewed_Thai_Tea_with_Tapioca_-_Rosa%27s_Thai_2025-07-22.jpg) | Andy Li | CC0 | cảnh 1, ly trà sữa trân châu có ống hút |
| `assets/tran-chau.bin` | [Tapioca balls (4507369304).jpg](https://commons.wikimedia.org/wiki/File:Tapioca_balls_(4507369304).jpg) | Sophie | CC BY 2.0 | cảnh 2, hạt trân châu đen |
| `assets/hai-ly.bin` | [Thai Iced Bubble Tea - Sonoma Pho - Stierch - 2019.jpg](https://commons.wikimedia.org/wiki/File:Thai_Iced_Bubble_Tea_-_Sonoma_Pho_-_Stierch_-_2019.jpg) | Missvain | CC BY 4.0 | cảnh 4, hai ly trà sữa đá |
| `assets/ly-cao.bin` | [Pearl Milk Tea in Chun Shui Tang.jpg](https://commons.wikimedia.org/wiki/File:Pearl_Milk_Tea_in_Chun_Shui_Tang.jpg) | Battlesnake1 | CC0 | cảnh 5, ly trà sữa cao |

## Font (Google Fonts, SIL Open Font License 1.1)

| Font | File | Dùng ở |
|---|---|---|
| Coiny (Marcelo Magalhães) | `assets/fonts/coiny/Coiny-Regular.ttf` + `OFL.txt` | tên quán, tiêu đề, MUA 2 TẶNG 1, giá, hotline |
| Itim (Cadson Demak) | `assets/fonts/itim/Itim-Regular.ttf` + `OFL.txt` | các dòng chữ nhỏ, topping, bảng size |

Tải từ https://github.com/google/fonts (`ofl/coiny`, `ofl/itim`); khai báo bằng `@font-face` trong `scene.dom`, compiler nướng glyph vào atlas của `.pdp`.

## Hiệu ứng (lumix.dom-lib)

fx/bubbles, border/bulbs, bg/bokeh, typo/wave, typo/row-focus, typo/stamp, typo/slot-digits, lumix/transition, lumix/qr.
