# Nguồn ảnh và font: Quán bar đêm chữ dồn nhịp

Mọi ảnh là ảnh chụp thật từ Wikimedia Commons, giấy phép cho dùng thương mại miễn phí (CC0 hoặc CC BY 2.0). Ảnh CC BY 2.0 phải ghi
tên tác giả như dưới đây khi phát hành mẫu. Ảnh đã được cắt (cover, theo điểm nhấn), thu nhỏ, tăng tương phản / bão hoà; ba ảnh
(`chanh`, `bia`, `ly`) còn được đổi sang hai tông màu (duotone) nên đã chỉnh sửa nhiều so với bản gốc. File trong `assets/`:
`<tên>.bin` (RGB phẳng, dùng bởi `<img src="assets/<tên>">`) và `<tên>.png` (cùng điểm ảnh, để xem).

| File | Kích thước | Ảnh gốc | Tác giả | Giấy phép |
|---|---|---|---|---|
| `assets/lucky` | 76×64 | [Lucky Day Cocktail Bar Madonna.jpg](https://commons.wikimedia.org/wiki/File:Lucky_Day_Cocktail_Bar_Madonna.jpg) | Julian Lupyan | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `assets/chanh` (duotone vàng) | 52×31 | [Week 8 - Splash of Lime.jpg](https://commons.wikimedia.org/wiki/File:Week_8_-_Splash_of_Lime.jpg) | Christopher Craig | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) |
| `assets/neon` | 52×31 | [Scotch & Sofa Bar Berlin Neon Art.jpg](https://commons.wikimedia.org/wiki/File:Scotch_%26_Sofa_Bar_Berlin_Neon_Art.jpg) | tup wanders | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) |
| `assets/martini` | 60×40 | [Bright red cocktail in a glass with ice and splash against a dark background.jpg](https://commons.wikimedia.org/wiki/File:Bright_red_cocktail_in_a_glass_with_ice_and_splash_against_a_dark_background.jpg) | Shixart1985 | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) |
| `assets/ly` (duotone hồng) | 94×64 | cùng ảnh ly martini ở trên, cắt cận | Shixart1985 | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) |
| `assets/bia` (duotone xanh ngọc) | 94×64 | [People enjoying nightlife while a glass of beer stands out in a lively bar setting with colorful lighting.jpg](https://commons.wikimedia.org/wiki/File:People_enjoying_nightlife_while_a_glass_of_beer_stands_out_in_a_lively_bar_setting_with_colorful_lighting.jpg) | Shixart1985 | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) |

## Font (Google Fonts, SIL Open Font License 1.1)

| File | Họ font | Nguồn | Giấy phép |
|---|---|---|---|
| `assets/fonts/Anton-Regular.ttf` | Anton | [google/fonts ofl/anton](https://github.com/google/fonts/tree/main/ofl/anton) | OFL 1.1, `assets/fonts/OFL-Anton.txt` |
| `assets/fonts/BarlowCondensed-ExtraBold.ttf` | Barlow Condensed ExtraBold | [google/fonts ofl/barlowcondensed](https://github.com/google/fonts/tree/main/ofl/barlowcondensed) | OFL 1.1, `assets/fonts/OFL-BarlowCondensed.txt` |

## Gói thư viện

`border/neon-tube` (lumix.dom-lib, khung neon hồng nhấp nháy). Sọc chéo nền cảnh 2 và toàn bộ chuyển động chữ do chính `scene.dom` viết.
