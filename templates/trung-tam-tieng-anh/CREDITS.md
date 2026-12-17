# Nguồn ảnh và font

Mọi ảnh là ảnh chụp thật tải từ Wikimedia Commons (CC0; ảnh có hậu tố "(Unsplash)" là ảnh Unsplash được nhập vào Commons dưới CC0), đã cắt theo chủ thể, thu nhỏ, tăng tương phản, mép ảnh tan vào nền đen cho LED 192×64, lưu thành RGB phẳng (`assets/<tên>.bin`, đúng cỡ `<img>`).

| File | Ảnh gốc | Tác giả | Giấy phép | Dùng ở |
|---|---|---|---|---|
| `assets/hoc-nhom.bin` | [Students learning together (Unsplash).jpg](https://commons.wikimedia.org/wiki/File:Students_learning_together_(Unsplash).jpg) | Alexis Brown alexisrbrown | CC0 | cảnh 2, nhóm học viên đọc sách |
| `assets/be-hoc.bin` | [Child studying (Unsplash).jpg](https://commons.wikimedia.org/wiki/File:Child_studying_(Unsplash).jpg) | Les Anderson lesanderson | CC0 | cảnh 4, bé học bài |
| `assets/lop-hoc.bin` | [20230709 English classroom in school.jpg](https://commons.wikimedia.org/wiki/File:20230709_English_classroom_in_school.jpg) | Orgio89 | CC0 | cảnh 5, phòng học có bảng |

## Font (Google Fonts, SIL Open Font License 1.1)

| Font | File | Dùng ở |
|---|---|---|
| Alfa Slab One (JM Solé) | `assets/fonts/alfaslabone/AlfaSlabOne-Regular.ttf` + `OFL.txt` | tên trung tâm, bảng lật, tiêu đề |
| Chakra Petch SemiBold, Bold (Cadson Demak) | `assets/fonts/chakrapetch/ChakraPetch-SemiBold.ttf`, `ChakraPetch-Bold.ttf` + `OFL.txt` | dòng chữ, học phí, ngày, bộ đếm, hotline |
| Patrick Hand (Patrick Wagesreiter) | `assets/fonts/patrickhand/PatrickHand-Regular.ttf` + `OFL.txt` | Tự tin giao tiếp!, Let's talk! |

Tải từ https://github.com/google/fonts (`ofl/alfaslabone`, `ofl/chakrapetch`, `ofl/patrickhand`); khai báo bằng `@font-face` trong `scene.dom`.

## Hiệu ứng (lumix.dom-lib)

bg/paper-plane, border/blueprint, typo/flap-board, typo/hop-color, typo/typing, clock/countdown, lumix/transition, lumix/qr.
