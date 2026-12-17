# Nguồn ảnh và font

Mọi ảnh là ảnh chụp thật tải từ Wikimedia Commons, dùng thương mại miễn phí: bốn ảnh CC0 (ảnh Unsplash nhập vào Commons dưới CC0), riêng `thosua` là CC BY 2.0 nên phải ghi tác giả như bảng dưới. Ảnh đã cắt theo chủ thể (giữ đúng tỉ lệ), thu nhỏ, chỉnh sáng/tương phản/độ bão hoà, làm tối mép cho LED 192×64 và lưu thành RGB phẳng (`assets/<tên>.bin`, đúng cỡ `<img>`). Ảnh minh hoạ, không phải ảnh của một tiệm thật; logo hãng xe trên ảnh không gắn với dịch vụ trong mẫu.

| File | Ảnh gốc | Tác giả | Giấy phép | Dùng ở |
|---|---|---|---|---|
| `assets/duongmua.bin` | [Porsche 911 on a rainy evening (Unsplash).jpg](https://commons.wikimedia.org/wiki/File:Porsche_911_on_a_rainy_evening_(Unsplash).jpg) | Gabriel Gurrola | CC0 | cảnh 1 |
| `assets/xebac.bin` | [Silver Porsche 918 (Unsplash).jpg](https://commons.wikimedia.org/wiki/File:Silver_Porsche_918_(Unsplash).jpg) | Pietro De Grandi | CC0 | cảnh 2 |
| `assets/xevang.bin` | [Porsche (Unsplash).jpg](https://commons.wikimedia.org/wiki/File:Porsche_(Unsplash).jpg) | Julian Friedle | CC0 | cảnh 3 |
| `assets/denhau.bin` | [MOTIVID .ORG 2016 (Unsplash).jpg](https://commons.wikimedia.org/wiki/File:MOTIVID_.ORG_2016_(Unsplash).jpg) | MOTIVID .ORG | CC0 | cảnh 5 |
| `assets/thosua.bin` | [Man repairing engine with wrench under the hood of an old car in a garage during the day.jpg](https://commons.wikimedia.org/wiki/File:Man_repairing_engine_with_wrench_under_the_hood_of_an_old_car_in_a_garage_during_the_day.jpg) | Shixart1985 | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | cảnh 6 |

## Font (Google Fonts, SIL Open Font License 1.1)

| Font | File | Dùng ở |
|---|---|---|
| Bungee Regular (David Jonathan Ross) | `assets/fonts/Bungee-Regular.ttf` + `OFL-Bungee.txt` | tên AUTO SPA, tiêu đề, -30% |
| Chakra Petch SemiBold, Bold (Cadson Demak) | `assets/fonts/ChakraPetch-SemiBold.ttf`, `ChakraPetch-Bold.ttf` + `OFL-ChakraPetch.txt` | chữ phụ, bảng giá, số điện thoại |

Tải từ https://github.com/google/fonts (`ofl/bungee`, `ofl/chakrapetch`), nạp bằng `@font-face` trong scene.dom.
