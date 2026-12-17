# Nguồn ảnh và font: Rạp chiếu phim mini đêm ngược

Mọi ảnh là ảnh chụp thật từ Wikimedia Commons, giấy phép cho dùng thương mại (CC0, CC BY hoặc CC BY-SA). Ảnh CC BY và CC BY-SA phải ghi tên tác giả như dưới đây khi phát hành mẫu; ảnh CC BY-SA khi chỉnh sửa phải giữ cùng giấy phép. Ảnh đã được cắt (cover), thu nhỏ, tăng tương phản và bão hoà; file trong `assets/`: `<tên>.bin` (RGB phẳng, dùng bởi `<img src="assets/<tên>">`) và `<tên>.png` (cùng điểm ảnh, để xem).

| File | Kích thước | Ảnh gốc | Tác giả | Giấy phép |
|---|---|---|---|---|
| `assets/maxw` | 192×42 | [Auditorium at Maxim in May 2024.jpg](https://commons.wikimedia.org/wiki/File:Auditorium_at_Maxim_in_May_2024.jpg) | JIP | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| `assets/maxbg` | 192×64 (nền tối đi) | [Auditorium at Maxim in May 2024.jpg](https://commons.wikimedia.org/wiki/File:Auditorium_at_Maxim_in_May_2024.jpg) | JIP | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| `assets/gilda` | 48×64 | [Auditorium at Gilda on an afternoon in January 2025.jpg](https://commons.wikimedia.org/wiki/File:Auditorium_at_Gilda_on_an_afternoon_in_January_2025.jpg) | JIP | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| `assets/pop` | 64×64 | [Popcorn 9.jpg](https://commons.wikimedia.org/wiki/File:Popcorn_9.jpg) | ViajeroExtraviado | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `assets/reel` | 44×64 | [Film Reel on an IMAX 15 70 mm Film Projector.jpg](https://commons.wikimedia.org/wiki/File:Film_Reel_on_an_IMAX_15_70_mm_Film_Projector.jpg) | DiscoA340 | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |

## Font (Google Fonts, SIL Open Font License 1.1)

| File | Họ font | Nguồn | Giấy phép |
|---|---|---|---|
| `assets/fonts/Bungee-Regular.ttf` | Bungee | [google/fonts ofl/bungee](https://github.com/google/fonts/tree/main/ofl/bungee) | OFL 1.1 |
| `assets/fonts/BarlowCondensed-Bold.ttf` | Barlow Condensed Bold | [google/fonts ofl/barlowcondensed](https://github.com/google/fonts/tree/main/ofl/barlowcondensed) | OFL 1.1 |

## Gói thư viện

Không dùng gói thư viện: đầu cuộn phim và màn nhung (canvas), vé xé cuống, giá đếm lên, lịch chiếu và hai tấm màn đổi cảnh do chính `scene.dom` viết.
