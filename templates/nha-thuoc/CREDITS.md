# Nguồn ảnh và font

Mọi ảnh là ảnh chụp thật tải từ Wikimedia Commons (giấy phép cho dùng thương mại miễn phí), đã cắt theo chủ thể, thu nhỏ, tăng tương phản, nền sáng của ảnh viên nang được đưa về đen, mép ảnh tan vào nền đen cho LED 192×64, lưu thành RGB phẳng (`assets/<tên>.bin`, đúng cỡ `<img>`). Ảnh CC BY cần ghi tác giả như bảng dưới khi phát lại.

| File | Ảnh gốc | Tác giả | Giấy phép | Dùng ở |
|---|---|---|---|---|
| `assets/quay-thuoc.bin` | [SPEC 5 Patrick G. Marshall, a pharmacy specialists, surveys a shelf as 1LT Martin Beasley, the pharmacy officer, talks on the phone at the medical department activity (MEDDAC) healt - DPLA - 28d38016a9bff6bfb195088f6ced0271.jpeg](https://commons.wikimedia.org/wiki/File:SPEC_5_Patrick_G._Marshall,_a_pharmacy_specialists,_surveys_a_shelf_as_1LT_Martin_Beasley,_the_pharmacy_officer,_talks_on_the_phone_at_the_medical_department_activity_(MEDDAC)_healt_-_DPLA_-_28d38016a9bff6bfb195088f6ced0271.jpeg) | Department of Defense, American Forces Information Service (ảnh Quân đội Mỹ) | Public domain | cảnh 2, quầy thuốc |
| `assets/vitamin.bin` | [DHA pills.jpg](https://commons.wikimedia.org/wiki/File:DHA_pills.jpg) | Mx. Granger | CC0 | cảnh 4, viên nang vitamin |
| `assets/huyet-ap.bin` | [Female doctor showing blood pressure monitor closeup.jpg](https://commons.wikimedia.org/wiki/File:Female_doctor_showing_blood_pressure_monitor_closeup.jpg) | Shixart1985 | CC BY 2.0 | cảnh 5, tay cầm máy đo huyết áp |

## Font (Google Fonts, SIL Open Font License 1.1)

| Font | File | Dùng ở |
|---|---|---|
| Barlow Bold, SemiBold (Jeremy Tribby) | `assets/fonts/barlow/Barlow-Bold.ttf`, `Barlow-SemiBold.ttf` + `OFL.txt` | tiêu đề và dòng chữ nhỏ |
| Barlow Condensed Bold (Jeremy Tribby) | `assets/fonts/barlowcondensed/BarlowCondensed-Bold.ttf` + `OFL.txt` | AN TÂM, 24/7, đồng hồ, -20%, hotline |

Tải từ https://github.com/google/fonts (`ofl/barlow`, `ofl/barlowcondensed`); khai báo bằng `@font-face` trong `scene.dom`.

## Hiệu ứng (lumix.dom-lib)

fx/pulse-ring, bg/sweep, border/soft-frame, fx/heartbeat, typo/shimmer, typo/neon-flicker, typo/count-up, typo/gradient-flow, clock/digital, lumix/transition, lumix/qr.
