# Nguồn ảnh và font: Nhà thuốc bắc tủ ngăn kéo

Mọi ảnh là ảnh thật từ Wikimedia Commons, giấy phép cho dùng thương mại (CC0, CC BY hoặc CC BY-SA). Ảnh CC BY và CC BY-SA phải ghi tên tác giả như dưới đây khi phát hành mẫu; ảnh CC BY-SA đã chỉnh sửa (cắt, thu nhỏ, đổi tông màu, tăng tương phản) nên bản phái sinh giữ cùng giấy phép CC BY-SA. File trong `assets/`: `<tên>.bin` (RGB phẳng, dùng bởi `<img src="assets/<tên>">`) và `<tên>.png` (cùng điểm ảnh, để xem).

| File | Kích thước | Ảnh gốc | Tác giả | Giấy phép |
|---|---|---|---|---|
| `assets/tu` (đổi tông nâu) | 40×64 | [Antique Chinese medicine cabinet (16210218551).jpg](https://commons.wikimedia.org/wiki/File:Antique_Chinese_medicine_cabinet_%2816210218551%29.jpg) | Thomas Quine | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) |
| `assets/tu2` (đổi tông nâu) | 44×64 | [黑漆描金龙纹方角药柜07565.jpg](https://commons.wikimedia.org/wiki/File:%E9%BB%91%E6%BC%86%E6%8F%8F%E9%87%91%E9%BE%99%E7%BA%B9%E6%96%B9%E8%A7%92%E8%8D%AF%E6%9F%9C07565.jpg) | Augusthaiho | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| `assets/lo` (cắt, tăng tương phản) | 64×64 | [Hong Kong Museum of Medical Sciences, The Herbalist Shop.jpg](https://commons.wikimedia.org/wiki/File:Hong_Kong_Museum_of_Medical_Sciences,_The_Herbalist_Shop.jpg) | Mk2010 | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) |

## Font (Google Fonts, SIL Open Font License 1.1)

| File | Họ font | Nguồn | Giấy phép |
|---|---|---|---|
| `assets/fonts/PlayfairDisplaySC-Bold.ttf` | Playfair Display SC Bold | [google/fonts ofl/playfairdisplaysc](https://github.com/google/fonts/tree/main/ofl/playfairdisplaysc) | OFL 1.1, `assets/fonts/OFL-PlayfairDisplaySC.txt` |
| `assets/fonts/Lora-Bold.ttf` | Lora Bold | [google/fonts ofl/lora](https://github.com/google/fonts/tree/main/ofl/lora) | OFL 1.1, `assets/fonts/OFL-Lora.txt` |
| `assets/fonts/CormorantGaramond-Bold.ttf` | Cormorant Garamond Bold | [google/fonts ofl/cormorantgaramond](https://github.com/google/fonts/tree/main/ofl/cormorantgaramond) | OFL 1.1, `assets/fonts/OFL-CormorantGaramond.txt` |
| `assets/fonts/Mansalva-Regular.ttf` | Mansalva | [google/fonts ofl/mansalva](https://github.com/google/fonts/tree/main/ofl/mansalva) | OFL 1.1, `assets/fonts/OFL-Mansalva.txt` |

Font đã được cắt còn bộ chữ Latin và tiếng Việt (subset) để giảm dung lượng. Bản Bold của họ biến thiên được dựng từ file font gốc bằng fontTools instancer
