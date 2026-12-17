# Nguồn ảnh và font: Hiệu đồng hồ mặt số cổ

Mọi ảnh là ảnh thật từ Wikimedia Commons, giấy phép cho dùng thương mại (CC0, CC BY hoặc CC BY-SA). Ảnh CC BY và CC BY-SA phải ghi tên tác giả như dưới đây khi phát hành mẫu; ảnh CC BY-SA đã chỉnh sửa (cắt, thu nhỏ, đổi tông màu, tăng tương phản) nên bản phái sinh giữ cùng giấy phép CC BY-SA. File trong `assets/`: `<tên>.bin` (RGB phẳng, dùng bởi `<img src="assets/<tên>">`) và `<tên>.png` (cùng điểm ảnh, để xem).

| File | Kích thước | Ảnh gốc | Tác giả | Giấy phép |
|---|---|---|---|---|
| `assets/banh` (cắt, tăng tương phản) | 96×64 | [Dülmen, Heilig-Kreuz-Kirche, Uhrwerk -- 2019 -- 3057.jpg](https://commons.wikimedia.org/wiki/File:D%C3%BClmen,_Heilig-Kreuz-Kirche,_Uhrwerk_--_2019_--_3057.jpg) | Dietmar Rabich | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| `assets/cho` (cắt, đổi tông ấm) | 64×64 | [Antique Clock at Dilli Haat, New Delhi.jpg](https://commons.wikimedia.org/wiki/File:Antique_Clock_at_Dilli_Haat,_New_Delhi.jpg) | Slyronit | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| `assets/tu` (cắt) | 44×64 | [Antique Clock.jpg](https://commons.wikimedia.org/wiki/File:Antique_Clock.jpg) | BengalClub1827 | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| `assets/vang` (cắt) | 48×48 | [Vintage Union (Swiss Union) 1950s Wrist Watch, Mechanical-Wind Swiss Movement, 7 Jewel Unadjusted YOX, Art Deco Design Detail, 10K RGP Gold Case (8498297463).jpg](https://commons.wikimedia.org/wiki/File:Vintage_Union_%28Swiss_Union%29_1950s_Wrist_Watch,_Mechanical-Wind_Swiss_Movement,_7_Jewel_Unadjusted_YOX,_Art_Deco_Design_Detail,_10K_RGP_Gold_Case_%288498297463%29.jpg) | Joe Haupt from USA | [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/) |

## Font (Google Fonts, SIL Open Font License 1.1)

| File | Họ font | Nguồn | Giấy phép |
|---|---|---|---|
| `assets/fonts/GreatVibes-Regular.ttf` | Great Vibes | [google/fonts ofl/greatvibes](https://github.com/google/fonts/tree/main/ofl/greatvibes) | OFL 1.1, `assets/fonts/OFL-GreatVibes.txt` |
| `assets/fonts/CormorantSC-Bold.ttf` | Cormorant SC Bold | [google/fonts ofl/cormorantsc](https://github.com/google/fonts/tree/main/ofl/cormorantsc) | OFL 1.1, `assets/fonts/OFL-CormorantSC.txt` |
| `assets/fonts/PlayfairDisplay-Bold.ttf` | Playfair Display Bold | [google/fonts ofl/playfairdisplay](https://github.com/google/fonts/tree/main/ofl/playfairdisplay) | OFL 1.1, `assets/fonts/OFL-PlayfairDisplay.txt` |
| `assets/fonts/Vollkorn-Bold.ttf` | Vollkorn Bold | [google/fonts ofl/vollkorn](https://github.com/google/fonts/tree/main/ofl/vollkorn) | OFL 1.1, `assets/fonts/OFL-Vollkorn.txt` |

Font đã được cắt còn bộ chữ Latin và tiếng Việt (subset) để giảm dung lượng. Bản Bold của họ biến thiên được dựng từ file font gốc bằng fontTools instancer
