# Nguồn ảnh và font: Giao hàng nhanh radar định vị

Mọi ảnh là ảnh chụp thật từ Wikimedia Commons, giấy phép cho dùng thương mại (CC0, CC BY hoặc CC BY-SA). Ảnh CC BY và CC BY-SA phải ghi tên tác giả như dưới đây khi phát hành mẫu; ảnh CC BY-SA khi chỉnh sửa phải giữ cùng giấy phép. Ảnh đã được cắt (cover), thu nhỏ, tăng tương phản và bão hoà; file trong `assets/`: `<tên>.bin` (RGB phẳng, dùng bởi `<img src="assets/<tên>">`) và `<tên>.png` (cùng điểm ảnh, để xem).

| File | Kích thước | Ảnh gốc | Tác giả | Giấy phép |
|---|---|---|---|---|
| `assets/cour` | 56×64 | [Moscow, Yandex.Go courier, Sept 2025 02.jpg](https://commons.wikimedia.org/wiki/File:Moscow,_Yandex.Go_courier,_Sept_2025_02.jpg) | Retired electrician | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `assets/bike` | 60×64 | [Moscow, Baumanskaya Street, delivery bicycles, Mar 2026 02.jpg](https://commons.wikimedia.org/wiki/File:Moscow,_Baumanskaya_Street,_delivery_bicycles,_Mar_2026_02.jpg) | Retired electrician | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `assets/food` | 48×64 | [Moscow, Foodband courier, June 2025 02.jpg](https://commons.wikimedia.org/wiki/File:Moscow,_Foodband_courier,_June_2025_02.jpg) | Retired electrician | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `assets/red` | 60×64 | [Moscow, Yandex.Go delivery courier on monowheel, Aug 2025 02.jpg](https://commons.wikimedia.org/wiki/File:Moscow,_Yandex.Go_delivery_courier_on_monowheel,_Aug_2025_02.jpg) | Retired electrician | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `assets/redbg` | 192×64 (nền tối đi) | [Moscow, Yandex.Go delivery courier on monowheel, Aug 2025 02.jpg](https://commons.wikimedia.org/wiki/File:Moscow,_Yandex.Go_delivery_courier_on_monowheel,_Aug_2025_02.jpg) | Retired electrician | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |

## Font (Google Fonts, SIL Open Font License 1.1)

| File | Họ font | Nguồn | Giấy phép |
|---|---|---|---|
| `assets/fonts/ChakraPetch-Bold.ttf` | Chakra Petch Bold | [google/fonts ofl/chakrapetch](https://github.com/google/fonts/tree/main/ofl/chakrapetch) | OFL 1.1 |
| `assets/fonts/BarlowCondensed-Bold.ttf` | Barlow Condensed Bold | [google/fonts ofl/barlowcondensed](https://github.com/google/fonts/tree/main/ofl/barlowcondensed) | OFL 1.1 |

## Gói thư viện

Không dùng gói thư viện: radar (canvas), tuyến đường, đồng hồ đếm ngược, thông báo đẩy và vạch tốc độ đổi cảnh do chính `scene.dom` viết.
