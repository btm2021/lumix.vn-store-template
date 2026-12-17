# Nguồn ảnh và font: Cà phê phin biển tôn tráng men

Mọi ảnh là ảnh thật từ Wikimedia Commons, giấy phép cho dùng thương mại (CC0, CC BY hoặc CC BY-SA). Ảnh CC BY và CC BY-SA phải ghi tên tác giả như dưới đây khi phát hành mẫu; ảnh CC BY-SA đã chỉnh sửa (cắt, thu nhỏ, đổi tông màu, tăng tương phản) nên bản phái sinh giữ cùng giấy phép CC BY-SA. File trong `assets/`: `<tên>.bin` (RGB phẳng, dùng bởi `<img src="assets/<tên>">`) và `<tên>.png` (cùng điểm ảnh, để xem).

| File | Kích thước | Ảnh gốc | Tác giả | Giấy phép |
|---|---|---|---|---|
| `assets/phin` (đổi tông nâu) | 64×64 | [An Nam, Vietnamese French Coffee (5914403283).jpg](https://commons.wikimedia.org/wiki/File:An_Nam,_Vietnamese_French_Coffee_%285914403283%29.jpg) | Kenny Louie from Vancouver, Canada | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) |
| `assets/rot` (cắt, tăng tương phản) | 84×64 | [Pouring hot water into filter for Vietnamese Coffee.jpg](https://commons.wikimedia.org/wiki/File:Pouring_hot_water_into_filter_for_Vietnamese_Coffee.jpg) | HungryHuy | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) |

## Font (Google Fonts, SIL Open Font License 1.1)

| File | Họ font | Nguồn | Giấy phép |
|---|---|---|---|
| `assets/fonts/Charm-Bold.ttf` | Charm Bold | [google/fonts ofl/charm](https://github.com/google/fonts/tree/main/ofl/charm) | OFL 1.1, `assets/fonts/OFL-Charm.txt` |
| `assets/fonts/PlayfairDisplay-Black.ttf` | Playfair Display Black | [google/fonts ofl/playfairdisplay](https://github.com/google/fonts/tree/main/ofl/playfairdisplay) | OFL 1.1, `assets/fonts/OFL-PlayfairDisplay.txt` |
| `assets/fonts/Lora-Bold.ttf` | Lora Bold | [google/fonts ofl/lora](https://github.com/google/fonts/tree/main/ofl/lora) | OFL 1.1, `assets/fonts/OFL-Lora.txt` |
| `assets/fonts/DancingScript-Bold.ttf` | Dancing Script Bold | [google/fonts ofl/dancingscript](https://github.com/google/fonts/tree/main/ofl/dancingscript) | OFL 1.1, `assets/fonts/OFL-DancingScript.txt` |

Font đã được cắt còn bộ chữ Latin và tiếng Việt (subset) để giảm dung lượng. Bản Black, Bold của họ biến thiên được dựng từ file font gốc bằng fontTools instancer
