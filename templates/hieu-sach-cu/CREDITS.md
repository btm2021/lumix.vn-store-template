# Nguồn ảnh và font: Hiệu sách cũ bìa da xanh

Mọi ảnh là ảnh thật từ Wikimedia Commons, giấy phép cho dùng thương mại (CC0, CC BY hoặc CC BY-SA). Ảnh CC BY và CC BY-SA phải ghi tên tác giả như dưới đây khi phát hành mẫu; ảnh CC BY-SA đã chỉnh sửa (cắt, thu nhỏ, đổi tông màu, tăng tương phản) nên bản phái sinh giữ cùng giấy phép CC BY-SA. File trong `assets/`: `<tên>.bin` (RGB phẳng, dùng bởi `<img src="assets/<tên>">`) và `<tên>.png` (cùng điểm ảnh, để xem).

| File | Kích thước | Ảnh gốc | Tác giả | Giấy phép |
|---|---|---|---|---|
| `assets/trang` (trang bản thảo, cắt và thu nhỏ) | 56×58 | [Mira calligraphiae monumenta (Model Book of Calligraphy) G. Bocskay 1562 J. Hoefnagel illumination 1596 Ms.20 (86.MV.527) fol. 102 martagon lily and tomato (enhanced image by Rawpixel).jpg](https://commons.wikimedia.org/wiki/File:Mira_calligraphiae_monumenta_%28Model_Book_of_Calligraphy%29_G._Bocskay_1562_J._Hoefnagel_illumination_1596_Ms.20_%2886.MV.527%29_fol._102_martagon_lily_and_tomato_%28enhanced_image_by_Rawpixel%29.jpg) | Folios 1-129 written 1561–1562 by Georg Bocskay (Hungarian calligrapher, died 15 | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| `assets/kegach` (kệ sách tường gạch, cắt, tăng tương phản) | 78×64 | [Bredevoort (NL), Antiquariat -- 2018 -- 1784.jpg](https://commons.wikimedia.org/wiki/File:Bredevoort_%28NL%29,_Antiquariat_--_2018_--_1784.jpg) | Dietmar Rabich | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| `assets/hoa` (trang bản thảo) | 44×60 | [Mira calligraphiae monumenta (Model Book of Calligraphy) G. Bocskay 1562 J. Hoefnagel illumination 1596 Ms.20 (86.MV.527) fol. 125 dog tooth violet and butterflies (enhanced image by Rawpixel).jpg](https://commons.wikimedia.org/wiki/File:Mira_calligraphiae_monumenta_%28Model_Book_of_Calligraphy%29_G._Bocskay_1562_J._Hoefnagel_illumination_1596_Ms.20_%2886.MV.527%29_fol._125_dog_tooth_violet_and_butterflies_%28enhanced_image_by_Rawpixel%29.jpg) | Folios 1-129 written 1561–1562 by Georg Bocskay (Hungarian calligrapher, died 15 | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| `assets/chuP` (trang bản thảo) | 44×60 | [Mira calligraphiae monumenta (Model Book of Calligraphy) Joris Hoefnagel 1596 Ms.20 (86.MV.527) fol. 137 guide for constructing the letter p (enhanced image by Rawpixel).jpg](https://commons.wikimedia.org/wiki/File:Mira_calligraphiae_monumenta_%28Model_Book_of_Calligraphy%29_Joris_Hoefnagel_1596_Ms.20_%2886.MV.527%29_fol._137_guide_for_constructing_the_letter_p_%28enhanced_image_by_Rawpixel%29.jpg) | Folios 130–151 written and illustrated about 1591–1596 by Joris Hoefnagel, a Fle | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |

## Font (Google Fonts, SIL Open Font License 1.1)

| File | Họ font | Nguồn | Giấy phép |
|---|---|---|---|
| `assets/fonts/PlayfairDisplay-Black.ttf` | Playfair Display Black | [google/fonts ofl/playfairdisplay](https://github.com/google/fonts/tree/main/ofl/playfairdisplay) | OFL 1.1, `assets/fonts/OFL-PlayfairDisplay.txt` |
| `assets/fonts/PlayfairDisplaySC-Bold.ttf` | Playfair Display SC Bold | [google/fonts ofl/playfairdisplaysc](https://github.com/google/fonts/tree/main/ofl/playfairdisplaysc) | OFL 1.1, `assets/fonts/OFL-PlayfairDisplaySC.txt` |
| `assets/fonts/CormorantGaramond-BoldItalic.ttf` | Cormorant Garamond Bold Italic | [google/fonts ofl/cormorantgaramond](https://github.com/google/fonts/tree/main/ofl/cormorantgaramond) | OFL 1.1, `assets/fonts/OFL-CormorantGaramond.txt` |
| `assets/fonts/Lora-Bold.ttf` | Lora Bold | [google/fonts ofl/lora](https://github.com/google/fonts/tree/main/ofl/lora) | OFL 1.1, `assets/fonts/OFL-Lora.txt` |
| `assets/fonts/Mansalva-Regular.ttf` | Mansalva | [google/fonts ofl/mansalva](https://github.com/google/fonts/tree/main/ofl/mansalva) | OFL 1.1, `assets/fonts/OFL-Mansalva.txt` |
| `assets/fonts/GreatVibes-Regular.ttf` | Great Vibes | [google/fonts ofl/greatvibes](https://github.com/google/fonts/tree/main/ofl/greatvibes) | OFL 1.1, `assets/fonts/OFL-GreatVibes.txt` |

Font đã được cắt còn bộ chữ Latin và tiếng Việt (subset) để giảm dung lượng. Các bản Black, Bold của họ biến thiên được dựng từ file font gốc bằng fontTools instancer
