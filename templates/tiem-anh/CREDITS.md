# Nguồn ảnh và font: Tiệm ảnh dải phim

Mọi ảnh là ảnh thật từ Wikimedia Commons, giấy phép cho dùng thương mại (CC0, CC BY hoặc CC BY-SA). Ảnh CC BY và CC BY-SA phải ghi tên tác giả như dưới đây khi phát hành mẫu; ảnh CC BY-SA đã chỉnh sửa (cắt, thu nhỏ, đổi tông màu, tăng tương phản) nên bản phái sinh giữ cùng giấy phép CC BY-SA. File trong `assets/`: `<tên>.bin` (RGB phẳng, dùng bởi `<img src="assets/<tên>">`) và `<tên>.png` (cùng điểm ảnh, để xem).

| File | Kích thước | Ảnh gốc | Tác giả | Giấy phép |
|---|---|---|---|---|
| `assets/may` (cắt, đổi tông sepia) | 64×64 | [Old School Camera (168126785).jpeg](https://commons.wikimedia.org/wiki/File:Old_School_Camera_%28168126785%29.jpeg) | Janos Virag | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `assets/yashica` (cắt, đổi tông sepia) | 80×64 | [Yashica-A Twin Lens Reflex Camera (5333824487).jpg](https://commons.wikimedia.org/wiki/File:Yashica-A_Twin_Lens_Reflex_Camera_%285333824487%29.jpg) | Martin Reynolds | [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/) |
| `assets/hang` (cắt, đổi tông sepia) | 96×40 | [Several TLR cameras in a row.jpg](https://commons.wikimedia.org/wiki/File:Several_TLR_cameras_in_a_row.jpg) | Elmo Alves from Belo Horizonte, Brasil | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) |
| `assets/rollei` (cắt, đổi tông sepia) | 48×64 | [Rolleiflex Synchro Compur Twin-Lens Reflex Camera 1.jpg](https://commons.wikimedia.org/wiki/File:Rolleiflex_Synchro_Compur_Twin-Lens_Reflex_Camera_1.jpg) | Heimatmuseum Aesch | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |

## Font (Google Fonts, SIL Open Font License 1.1)

| File | Họ font | Nguồn | Giấy phép |
|---|---|---|---|
| `assets/fonts/PinyonScript-Regular.ttf` | Pinyon Script | [google/fonts ofl/pinyonscript](https://github.com/google/fonts/tree/main/ofl/pinyonscript) | OFL 1.1, `assets/fonts/OFL-PinyonScript.txt` |
| `assets/fonts/Playball-Regular.ttf` | Playball | [google/fonts ofl/playball](https://github.com/google/fonts/tree/main/ofl/playball) | OFL 1.1, `assets/fonts/OFL-Playball.txt` |
| `assets/fonts/PlayfairDisplay-Bold.ttf` | Playfair Display Bold | [google/fonts ofl/playfairdisplay](https://github.com/google/fonts/tree/main/ofl/playfairdisplay) | OFL 1.1, `assets/fonts/OFL-PlayfairDisplay.txt` |
| `assets/fonts/Lora-Bold.ttf` | Lora Bold | [google/fonts ofl/lora](https://github.com/google/fonts/tree/main/ofl/lora) | OFL 1.1, `assets/fonts/OFL-Lora.txt` |

Font đã được cắt còn bộ chữ Latin và tiếng Việt (subset) để giảm dung lượng. Bản Bold của họ biến thiên được dựng từ file font gốc bằng fontTools instancer
