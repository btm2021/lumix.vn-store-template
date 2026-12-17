# Nguồn ảnh và font: Hoa tươi gửi trọn yêu thương

Mọi ảnh là ảnh chụp thật từ Wikimedia Commons, giấy phép CC0, CC BY hoặc CC BY-SA. Ảnh đã cắt (theo điểm nhấn), thu nhỏ, tăng sáng/bão hoà. File trong `assets/`: `<tên>.bin` (RGB phẳng theo từng kênh, dùng bởi `<img src="assets/<tên>">`) và `<tên>.png` (cùng điểm ảnh, để xem). Mỗi thẻ giá `k1`–`k3` là ảnh ghép sẵn giấy kem và ảnh hoa.

| File | Kích thước | Ảnh gốc (Wikimedia Commons) | Tác giả | Giấy phép |
|---|---|---|---|---|
| `assets/hA, hB, k1` | 58×50, 66×57, 50×27 | [Rose bouquet, Döhren.jpg](https://commons.wikimedia.org/wiki/File:Rose_bouquet,_D%C3%B6hren.jpg) | Gerda Arendt | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `assets/k2` | 50×27 | [Red roses (Rosa) bouquet in flower shop 01.jpg](https://commons.wikimedia.org/wiki/File:Red_roses_(Rosa)_bouquet_in_flower_shop_01.jpg) | Gkm563 | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `assets/k3, pano (đoạn 3)` | 50×27, 128×64 | [Bouquet de roses roses.jpg](https://commons.wikimedia.org/wiki/File:Bouquet_de_roses_roses.jpg) | Jebulon | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) |
| `assets/pic, pano (đoạn 1)` | 64×56, 128×64 | [Tulip-bouquet-vienna (Unsplash).jpg](https://commons.wikimedia.org/wiki/File:Tulip-bouquet-vienna_(Unsplash).jpg) | Gábor Juhász juhg | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `assets/pano (đoạn 2)` | 128×64 | [Valentine's Day in Dangwa Flower Market 15.jpg](https://commons.wikimedia.org/wiki/File:Valentine%27s_Day_in_Dangwa_Flower_Market_15.jpg) | Zarate123 | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |

Ghi tên tác giả khi phát hành mẫu (CC BY, CC BY-SA); ảnh CC BY-SA đã được cắt, đổi màu và thu nhỏ nên là bản phái sinh, giữ cùng giấy phép khi chia sẻ lại.

## Font (Google Fonts, SIL Open Font License 1.1)

| File | Họ font | Nguồn | Giấy phép |
|---|---|---|---|
| `assets/fonts/Pacifico-Regular.ttf` | Pacifico | [google/fonts ofl/pacifico](https://github.com/google/fonts/tree/main/ofl/pacifico) | OFL 1.1, `assets/fonts/OFL-pacifico.txt` |
| `assets/fonts/Lobster-Regular.ttf` | Lobster | [google/fonts ofl/lobster](https://github.com/google/fonts/tree/main/ofl/lobster) | OFL 1.1, `assets/fonts/OFL-lobster.txt` |
| `assets/fonts/Baloo2-ExtraBold.ttf` | Baloo 2 ExtraBold (bản tĩnh dựng từ font biến thiên) | [google/fonts ofl/baloo2](https://github.com/google/fonts/tree/main/ofl/baloo2) | OFL 1.1, `assets/fonts/OFL-baloo2.txt` |
| `assets/fonts/DancingScript-Bold.ttf` | Dancing Script Bold (bản tĩnh dựng từ font biến thiên, chỉ chữ số) | [google/fonts ofl/dancingscript](https://github.com/google/fonts/tree/main/ofl/dancingscript) | OFL 1.1, `assets/fonts/OFL-dancingscript.txt` |

## Gói thư viện

`border/sparkle-edge` (lumix.dom-lib, viền lấp lánh cảnh cuối). Hạt `petals`, `hearts`, `sparkles` là preset của runtime; vòng tiến độ 60 phút và nền rượu vang do chính `scene.dom` vẽ.
