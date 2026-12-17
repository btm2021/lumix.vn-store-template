# Nguồn ảnh và font: Radio âm nhạc live chữ chuyển động

Mọi ảnh là ảnh chụp thật từ Wikimedia Commons, giấy phép cho dùng thương mại miễn phí (CC BY 2.0 hoặc CC BY 4.0). Ảnh phải ghi tên tác
giả như dưới đây khi phát hành mẫu. Ảnh đã được cắt (cover, theo điểm nhấn), thu nhỏ, tăng tương phản / bão hoà, làm tối dần ở mép dưới
và ghép chéo (`split`) nên đã chỉnh sửa so với bản gốc. File trong `assets/`: `<tên>.bin` (RGB phẳng, dùng bởi
`<img src="assets/<tên>">`) và `<tên>.png` (cùng điểm ảnh, để xem).

| File | Kích thước | Ảnh gốc | Tác giả | Giấy phép |
|---|---|---|---|---|
| `assets/pano` | 288×64 | [Musicians performing on stage at a night concert featuring vibrant lights and energetic atmosphere.jpg](https://commons.wikimedia.org/wiki/File:Musicians_performing_on_stage_at_a_night_concert_featuring_vibrant_lights_and_energetic_atmosphere.jpg) | Shixart1985 | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) |
| `assets/split` (nửa trái) | 192×64 | [Vagator, Goa, India, DJ playing music on turntable.jpg](https://commons.wikimedia.org/wiki/File:Vagator,_Goa,_India,_DJ_playing_music_on_turntable.jpg) | Vyacheslav Argenberg | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| `assets/split` (nửa phải) | 192×64 | [Local rock band performs under vibrant stage lights during outdoor festival at night.jpg](https://commons.wikimedia.org/wiki/File:Local_rock_band_performs_under_vibrant_stage_lights_during_outdoor_festival_at_night.jpg) | Shixart1985 | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) |

## Font (Google Fonts, SIL Open Font License 1.1)

| File | Họ font | Nguồn | Giấy phép |
|---|---|---|---|
| `assets/fonts/Anton-Regular.ttf` | Anton | [google/fonts ofl/anton](https://github.com/google/fonts/tree/main/ofl/anton) | OFL 1.1, `assets/fonts/OFL-Anton.txt` |
| `assets/fonts/BarlowCondensed-ExtraBold.ttf` | Barlow Condensed ExtraBold | [google/fonts ofl/barlowcondensed](https://github.com/google/fonts/tree/main/ofl/barlowcondensed) | OFL 1.1, `assets/fonts/OFL-BarlowCondensed.txt` |

## Gói thư viện

`fx/equalizer` (lumix.dom-lib, dải cột nhạc ở cảnh cuối). Thước đài dò sóng và toàn bộ chuyển động chữ do chính `scene.dom` viết.
