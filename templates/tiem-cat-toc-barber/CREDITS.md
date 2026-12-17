# Nguồn ảnh và font: Tiệm cắt tóc nam kiểu xưa

Mọi ảnh là ảnh thật từ Wikimedia Commons, giấy phép cho dùng thương mại (CC0, CC BY hoặc CC BY-SA). Ảnh CC BY và CC BY-SA phải ghi tên tác giả như dưới đây khi phát hành mẫu; ảnh CC BY-SA đã chỉnh sửa (cắt, thu nhỏ, đổi tông màu, tăng tương phản) nên bản phái sinh giữ cùng giấy phép CC BY-SA. File trong `assets/`: `<tên>.bin` (RGB phẳng, dùng bởi `<img src="assets/<tên>">`) và `<tên>.png` (cùng điểm ảnh, để xem).

| File | Kích thước | Ảnh gốc | Tác giả | Giấy phép |
|---|---|---|---|---|
| `assets/xua` (đổi tông nâu) | 84×64 | [Mayor Raymond L. Flynn at barbershop (9516891931).jpg](https://commons.wikimedia.org/wiki/File:Mayor_Raymond_L._Flynn_at_barbershop_%289516891931%29.jpg) | City of Boston Archives from West Roxbury, United States | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) |
| `assets/keo` (đổi tông nâu) | 56×64 | [Barbershop haircutting session (51210140096).jpg](https://commons.wikimedia.org/wiki/File:Barbershop_haircutting_session_%2851210140096%29.jpg) | Hair Spies from US | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) |

## Font (Google Fonts, SIL Open Font License 1.1)

| File | Họ font | Nguồn | Giấy phép |
|---|---|---|---|
| `assets/fonts/PlayfairDisplay-Black.ttf` | Playfair Display Black | [google/fonts ofl/playfairdisplay](https://github.com/google/fonts/tree/main/ofl/playfairdisplay) | OFL 1.1, `assets/fonts/OFL-PlayfairDisplay.txt` |
| `assets/fonts/AlfaSlabOne-Regular.ttf` | Alfa Slab One | [google/fonts ofl/alfaslabone](https://github.com/google/fonts/tree/main/ofl/alfaslabone) | OFL 1.1, `assets/fonts/OFL-AlfaSlabOne.txt` |
| `assets/fonts/CormorantGaramond-BoldItalic.ttf` | Cormorant Garamond Bold Italic | [google/fonts ofl/cormorantgaramond](https://github.com/google/fonts/tree/main/ofl/cormorantgaramond) | OFL 1.1, `assets/fonts/OFL-CormorantGaramond.txt` |
| `assets/fonts/Lora-Bold.ttf` | Lora Bold | [google/fonts ofl/lora](https://github.com/google/fonts/tree/main/ofl/lora) | OFL 1.1, `assets/fonts/OFL-Lora.txt` |
| `assets/fonts/PlayfairDisplaySC-Bold.ttf` | Playfair Display SC Bold | [google/fonts ofl/playfairdisplaysc](https://github.com/google/fonts/tree/main/ofl/playfairdisplaysc) | OFL 1.1, `assets/fonts/OFL-PlayfairDisplaySC.txt` |

Font đã được cắt còn bộ chữ Latin và tiếng Việt (subset) để giảm dung lượng. Bản Black, Bold của họ biến thiên được dựng từ file font gốc bằng fontTools instancer
