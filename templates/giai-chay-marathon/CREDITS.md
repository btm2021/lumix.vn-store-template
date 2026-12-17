# Nguồn ảnh và font

Mọi ảnh là ảnh chụp thật tải từ Wikimedia Commons, giấy phép CC0 (dùng thương mại miễn phí, không cần ghi nguồn nhưng vẫn ghi lại ở đây). Ảnh đã cắt theo chủ thể, thu nhỏ, chỉnh sáng/tương phản cho LED 192×64 và lưu thành RGB phẳng (`assets/<tên>.bin`, đúng cỡ `<img>`). Tên giải "Lumix City Run", ngày giờ, số vận động viên và địa chỉ web trong mẫu là minh hoạ, không phải của một giải thật.

| File | Ảnh gốc | Tác giả | Giấy phép | Dùng ở |
|---|---|---|---|---|
| `assets/duong.bin` | [A clear road for Mumbai Marathon Runners at 'Century Bazaar'.JPG](https://commons.wikimedia.org/wiki/File:A_clear_road_for_Mumbai_Marathon_Runners_at_%27Century_Bazaar%27.JPG) | Rudolph.A.furtado | CC0 | cảnh 1 (ảnh nền poster) |
| `assets/anh1.bin` | [Runners in a race, Vieux-Limoilou.jpg](https://commons.wikimedia.org/wiki/File:Runners_in_a_race,_Vieux-Limoilou.jpg) | Wilfredo Rodríguez (Wilfredor) | CC0 | cảnh 5 (ô trái) |
| `assets/anh2a.bin`, `assets/anh3b.bin` | [Pittsburgh Marathon Finish Line 2010.jpg](https://commons.wikimedia.org/wiki/File:Pittsburgh_Marathon_Finish_Line_2010.jpg) | John Marino | CC0 | cảnh 5 (hai ô giữa, cắt phần đường và chân người chạy) |
| `assets/anh3a.bin` | [Runners in the Course de la Cité-Limoilou, 24 September 2017.jpg](https://commons.wikimedia.org/wiki/File:Runners_in_the_Course_de_la_Cit%C3%A9-Limoilou,_24_September_2017.jpg) | Wilfredo Rodríguez (Wilfredor) | CC0 | cảnh 5 (ô giữa dưới) |
| `assets/anh2b.bin` | [20251012 Amos Kipruto Chicago Marathon.jpg](https://commons.wikimedia.org/wiki/File:20251012_Amos_Kipruto_Chicago_Marathon.jpg) | TonyTheTiger | CC0 | cảnh 5 (ô giữa trên, chỉ cắt phần chân và mặt đường) |

## Font (Google Fonts, SIL Open Font License 1.1)

| Font | File | Dùng ở |
|---|---|---|
| Barlow Condensed ExtraBold Italic, Bold Italic, SemiBold Italic (Jeremy Tribby) | `assets/fonts/BarlowCondensed-ExtraBoldItalic.ttf`, `BarlowCondensed-BoldItalic.ttf`, `BarlowCondensed-SemiBoldItalic.ttf` + `OFL-BarlowCondensed.txt` | mọi chữ |

Tải từ https://github.com/google/fonts (`ofl/barlowcondensed`), nạp bằng `@font-face` trong scene.dom.
