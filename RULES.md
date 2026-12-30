# Luật cứng "dàn bài mẫu"

**Từ 28/12/2026 mẫu là bản ghép:** `compose.json` và `meta.uses` bắt buộc (mục H), tài sản chỉ gửi tệp kho còn thiếu (mục F), khoá `fonts` đã bỏ. Kho tài nguyên: [`RESOURCES.md`](RESOURCES.md).

Mỗi mẫu trên store (store.lumix.vn) phải theo đúng luật dưới đây. Server kiểm khi push: **sai một mục = HTTP 400**, lỗi
bắt đầu bằng tên mục (vd `A.description: ...`, `C.scene-3.png: ...`, `D.sections[2].title: ...`). Không có ngoại lệ,
không nhận định dạng cũ, không clip.

## A. Tên, mô tả, ngành, tag
- `title`: 4–60 ký tự.
- `description`: **đúng 1 câu**, 20–160 ký tự, kết thúc bằng `.` `!` `?` hoặc `…`, không có dấu kết câu nào khác ở giữa (dấu chấm trong số như `1.250.000đ` thì được).
- `industry`: đúng 1 mã trong danh sách cố định (server trả ở `GET /v1` → `industries`):
  `cafe`, `nha-hang`, `ban-le`, `dien-thoai`, `thoi-trang`, `my-pham`, `y-te`, `giao-duc`, `tai-chinh`, `bat-dong-san`, `su-kien`, `le-tet`, `thong-tin`, `khac`.
- `tags`: 1–8 tag, không trùng, chữ thường không dấu, từ nối bằng `-` (`a-z 0-9`, vd `tra-gop`).
- Mọi chuỗi không có khoảng trắng thừa ở đầu/cuối.
- Khoá tuỳ chọn mới (bản 2; không gửi thì không kiểm, lỗi bắt đầu bằng `A.`):
  - `dict_industry`: slug ngành của từ điển, `a-z 0-9 -`, ≤ 64 (`industry` vẫn bắt buộc và vẫn là một trong 14 mã kho).
  - `also_for`: 0–12 slug (như trên), không trùng.
  - `style`: slug phong cách, `a-z 0-9 -`, ≤ 40.
  - `purpose`: một trong `gioi-thieu`, `khuyen-mai`, `bang-gia`, `thong-bao`, `su-kien`, `dat-lich`.
  - `tone`: một trong `than-mat`, `trang-trong`, `manh`, `vui`.
  (server trả danh sách `purposes`, `tones`, `layouts` ở `GET /`.)

## B. Bài giới thiệu
- `about`: 2–4 đoạn, cách nhau bằng **một** dòng trống, tổng 300–1500 ký tự.

## C. Cảnh và ảnh cảnh
- `scenes`: 1–8 cảnh, **đúng thứ tự phát**. Mỗi cảnh chỉ có `{title, body, ms}`:
  - `title` 2–40 ký tự;
  - `body` 40–300 ký tự: cảnh **hiển thị gì** + **hiệu ứng gì** (chữ, giá, hình, chuyển cảnh, hạt…);
  - `ms` thời lượng, số nguyên 1000–60000.
- Mỗi cảnh **bắt buộc** một ảnh `scene-<i>.png` (i từ 1, liên tục, đủ số cảnh, không thừa): PNG, tỉ lệ **đúng 3:1** (kiểm IHDR; MCP sinh 768×256), ≤ 2 MiB.
  Bản 2: nếu `meta.layouts.ngang` có tỉ lệ khác 3:1 thì ảnh phải đúng tỉ lệ `w:h` của nó (cạnh dài được lệch 1 px khi tỉ lệ không chia hết); không có `layouts` thì vẫn đúng 3:1 như cũ.
  Ảnh cảnh 1 là ảnh đại diện (cover).
- Ảnh chụp ở mốc giữa cảnh (tổng `ms` các cảnh trước + `ms/2`); MCP nhận `at_ms` để dời mốc (phải nằm trong cảnh), `at_ms` không gửi lên server.
- File nhận: `compose.json` (mục H), `scene.dom`, `scene.pdp` (LPDP v5), `scene.dpv` (tuỳ), `scene-<i>.png`, `assets/<đường dẫn>` (mục F, tuỳ) và, bản 2, các tệp của mục G (`vuong.*`, `doc.*`, `scene-vuong-<i>.png`, `scene-doc-<i>.png`, `idea.yaml`). Gửi `preview.png`, `clip.png`, `shot-*.png` hay file khác = 400.

## D. Bốn khối
- `sections`: **đúng 4 khối, đúng thứ tự, đúng tiêu đề**: `Dùng cho ai`, `Tuỳ biến`, `Thông số kỹ thuật`, `Lưu ý khi dùng`.
- `body` mỗi khối 80–800 ký tự.

## E. Server tự sinh (client gửi trong meta = 400)
Khổ (`size`, `w`, `h`: `2x3` 192×64 khi meta không có `layouts`, nếu có thì lấy từ `layouts.ngang`, `size` là `2x3` cho 192×64, còn lại `<w>x<h>`), số cảnh, tổng thời lượng vòng (tổng `ms`), cỡ `.pdp`/`.dpv`, runtime (`flux-1.8.4`),
compiler, nhà phát hành, `verified`. meta chỉ có các khoá: `slug`, `version` (tuỳ, x.y.z), `title`, `description`, `industry`,
`tags`, `about`, `scenes`, `sections`, và (bản 2, tuỳ) `layouts`, `dict_industry`, `also_for`, `style`, `purpose`, `tone`; cộng `uses` (bắt buộc, mục H). Khoá khác = `E.<khoá>: not accepted`. Sha compiler, `checked_at` và danh sách tài sản đi kèm push thành trường riêng
(`compiler`, `checked_at`, `assets`), không nằm trong meta. Nhà phát hành lấy từ tài khoản đăng nhập, gửi trường `publisher` = 400.

## F. Assets (tuỳ chọn)
`scene.dom` nhắc tới font và ảnh nướng (`@font-face src="assets/fonts/X.ttf"`, `<img src="assets/tt1">`); compiler (Studio chạy dom2pdp trong trình duyệt) cần đủ chúng để dịch lại ra đúng `.pdp`. Mẫu không có assets vẫn hợp lệ. Trường form `assets` là JSON `{"assets/<đường dẫn>": {"sha256", "bytes"}}` ghi **đủ** mọi tài sản. Hỏi trước `POST /v1/blobs/check` `{sha256: [...]}`, rồi trong cùng `POST /v1/push` chỉ gửi tệp kho còn thiếu, mỗi tệp một trường multipart mang đúng tên đường dẫn (vd `assets/fonts/coiny/Coiny-Regular.ttf`); hai đường dẫn cùng nội dung thì gửi một. Thiếu tệp = `F.<tên>: not in the store, send the file`; tệp không ghi trong `assets` hay khác `sha256` cũng bị từ chối.
- Đường dẫn khớp `^assets/([A-Za-z0-9._-]+/){0,3}[A-Za-z0-9._-]+$`: tối đa 3 cấp thư mục, không rỗng, không đoạn `.` hay `..`. Sai = `F.<tên>: path ...`.
- Đuôi chỉ `.ttf` `.bin` `.png` `.jpg` `.txt` (phân biệt hoa thường; `.jpeg` và `.JPG` không nhận). Sai = `F.<tên>: extension ...`.
- Mỗi tệp ≤ 2 MiB (`F.<tên>: larger than 2 MiB`); tối đa 480 tệp (`F.assets: at most 480 files`) và tổng ≤ 16 MiB mỗi phiên bản (`F.assets: at most 16 MiB in total`). Tệp của mục G không tính vào hai số này. Clip là dãy khung `.bin`.
- `.ttf` phải bắt đầu bằng `00 01 00 00`, `true` hoặc `OTTO` (`F.<tên>: not a TrueType/OpenType font`); `.png` đúng chữ ký PNG (`F.<tên>: not a PNG`; không đòi tỉ lệ 3:1); `.jpg` bắt đầu bằng `FF D8 FF` (`F.<tên>: not a JPEG`). Không kiểm gì thêm.
- Mọi tệp của mẫu và của tài nguyên lưu R2 ở `blob/<sha256>`, nội dung giống nhau chỉ nằm một lần; cột `files` ghi đường dẫn nào là `sha256` nào. Dung lượng assets không tính vào `specs`.
- Đọc: `GET /v1/t/<slug>[@version]` trả `files["assets/<đường dẫn>"] = {sha256, bytes, url}`; `GET /f/<slug>/<version>/assets/<đường dẫn>` trả tệp (CORS mở, `Cache-Control: public, max-age=31536000, immutable`, ETag, edge cache). `Content-Type`: `.ttf` `font/ttf`, `.png` `image/png`, `.jpg` `image/jpeg`, `.txt` `text/plain; charset=utf-8`, còn lại `application/octet-stream`. Không có tệp / đường dẫn lạ = 404.

## G. Ba layout, ý tưởng, description (tuỳ chọn, bản 2)
Một mẫu có thể có thêm layout vuông (`vuong`) và dọc (`doc`) bên cạnh `ngang` (tên tệp cũ). Mọi lỗi mục này bắt đầu bằng `G.`.
- `meta.layouts`: object, khoá ⊆ {`ngang`, `vuong`, `doc`}, mỗi giá trị `{w, h}` số nguyên 16–1024, phải có `ngang`. `vuong` phải `w = h`; `doc` phải `h ≥ 2w`; `ngang` phải `w ≥ 2h`
  (`G.layouts.<tên>: ...`). Có `layouts` thì cỡ mẫu (`specs.w/h/size`) lấy từ `layouts.ngang`.
- Tệp của một layout đi theo bộ: có **bất kỳ** tệp nào của `vuong` thì phải có `vuong.dom` + `vuong.pdp` (`.pdp` kiểm như `scene.pdp`, LPDP v5), `vuong.dpv` tuỳ, và đủ `scene-vuong-1..N.png`
  với N = số cảnh trong `meta.scenes`, không thừa (`G.vuong.pdp: missing`, `G.scene-doc-3.png: no scene 3`). `doc` làm y vậy với `doc.*` và `scene-doc-<i>.png`.
- Khớp hai chiều: khoá có trong `layouts` thì tệp phải có, tệp có thì khoá phải có (`G.layouts.vuong: ...`). `vuong`/`doc` có tệp mà không có `layouts` = 400.
- Ảnh cảnh của từng layout: PNG, ≤ 2 MiB, tỉ lệ đúng `w:h` của layout đó trong `layouts` (`vuong` luôn 1:1; `doc` 64×192 là 1:3), cạnh dài lệch ≤ 1 px khi tỉ lệ không chia hết (`G.scene-doc-2.png: aspect must be 1:3 (got 256x512)`).
- `idea.yaml` (tuỳ): chữ UTF-8 hợp lệ, không rỗng, ≤ 64 KiB (`G.idea.yaml: ...`). Chỉ lưu và phát lại, server không phân tích.
- `description_yaml`: server rút khối `<description> … </description>` đầu tiên trong `scene.dom` (nếu có) và lưu **nguyên văn** (không gồm hai thẻ, không phân tích YAML), ≤ 64 KiB tính theo byte
  (`G.description_yaml: larger than 64 KiB`). Không có khối hoặc thiếu thẻ đóng thì là chuỗi rỗng. Client không gửi trường này.
- `sha256`, `bytes`, `url` trong `files` như mọi tệp.

## H. Bản ghép (bắt buộc)
Lỗi mục này bắt đầu bằng `H.`. Hình dạng `compose.json` ở [`RESOURCES.md`](RESOURCES.md), mục "Mẫu là bản ghép".
- `compose.json`: object JSON UTF-8, ≤ 256 KB. Mọi chuỗi `mon` phải nằm trong `meta.uses`. Không có khoá `tao`, `svg`, `tranh_o`, hay `khoi` là object: các thứ đó là tài nguyên, đăng ở `POST /v1/resources` rồi gọi bằng `mon`.
- `meta.uses`: 0–128 chuỗi `<kind>/<slug>@<version>` không trùng, đúng bản có trong kho (`H.uses: no resource ...`), kể cả phông.

## Quyền đăng
`POST /v1/push` và `POST /v1/resources` cần `Authorization: Bearer <access_token>` của một tài khoản Supabase Auth trên store (`AUTH_URL` trong `worker/wrangler.jsonc`) có `app_metadata.template_publisher = {id, name, bio}`:
`id` khớp `^[a-z0-9][a-z0-9-]{1,31}$`, `name` 1–48 ký tự (không trùng nhà khác, bất kể hoa thường), `bio` ≤ 280 ký tự. Mỗi lần đăng, tên và giới thiệu của nhà phát hành được cập nhật theo tài khoản.
Lỗi: 401 chưa đăng nhập hoặc token hỏng; 403 tài khoản không có quyền, hoặc mẫu, tài nguyên của nhà khác; 409 trùng tên nhà hoặc trùng phiên bản; 503 máy chủ đăng nhập không trả lời.

## API đọc
- `GET /v1`: `industries`, `sections` (4 tiêu đề), đường dẫn API; bản 2 thêm `contract: 2`, `layouts`, `purposes`, `tones`, `search_params`.
- `GET /v1/t/<slug>[@version]`: `title`, `description`, `industry`, `tags`, `about`, `scenes` `[{title, body, ms, image, images}]` (`images` = `{ngang, vuong?, doc?}`: URL ảnh cảnh theo layout; `image` vẫn là ảnh ngang), `sections`,
  `specs` `{size, w, h, scenes, loop_ms, pdp_bytes, dpv_bytes, runtime, compiler}`, `publisher` `{id, name}`, `verified`, `versions`, `files` (kể cả `assets/...`, mục F, và tệp mục G). Bản 2 thêm: `layouts` (mặc định `{"ngang":{"w":192,"h":64}}` cho mẫu cũ), `dict_industry`, `also_for`, `style`, `purpose`, `tone` (rỗng / `[]` nếu không gửi), `description_yaml`; và `uses` `[{id, version, kind, name, preview}]`.
- `GET /f/<slug>/<version>/<file>` và `/f/<slug>/<version>/assets/<đường dẫn>`: nội dung tệp.
- `GET /v1/search?q=&tags=&industry=&publisher=&size=&dict_industry=&style=&layout=&uses=&page=&per=`: item có `cover` (ảnh cảnh 1), `images` (≤ 4 ảnh cảnh đầu), `scenes_n`, `loop_ms`, `industry`, và (bản 2) `layouts` (danh sách tên), `dict_industry`, `style`. `layout=<tên>` chỉ lấy mẫu có layout đó ở bản mới nhất; `uses=<kind>/<slug>` chỉ lấy mẫu có bản mới nhất dùng tài nguyên đó.

## Mẫu meta.json hoàn chỉnh
(rút gọn còn 2 cảnh; thư mục kèm `scene-1.png`, `scene-2.png`)

```json
{
 "slug": "quan-ca-phe-tron-goi",
 "version": "2.0.0",
 "title": "Quán cà phê trọn gói",
 "description": "Bộ sáu cảnh cho quán cà phê gồm chào khách, ba trang menu có giá, món mới giảm giá và giờ mở cửa kèm mã QR.",
 "industry": "cafe",
 "tags": [
  "ca-phe",
  "menu",
  "khuyen-mai",
  "qr"
 ],
 "uses": ["font/be-vietnam-pro@1.0.0"],
 "about": "Quán cà phê trọn gói là kịch bản quảng cáo hoàn chỉnh cho bảng LED 192×64 đặt trước quầy hoặc ngoài mặt tiền. Sáu cảnh nối nhau thành vòng 30 giây, mỗi cảnh 5 giây, đổi cảnh bằng rèm kéo, quét ngang và vòng tròn mở; một thanh tiến độ mảnh chạy ở đáy cho khách biết cảnh sắp đổi.\n\nCảnh đầu chào khách bằng tách cà phê bốc khói vẽ từng điểm ảnh, chữ WELCOME nảy vào từng ký tự. Ba cảnh tiếp theo là menu cà phê, trà và trà sữa, bánh và đồ ăn nhẹ, mỗi trang ba món kèm giá, từng dòng hiện dần. Cảnh thứ năm đẩy một món mới có nhãn giảm giá, giá cũ bị gạch rồi giá mới thở màu, pháo giấy rơi.\n\nCảnh cuối ghi giờ mở cửa theo ngày trong tuần và mã QR có đèn chạy quanh để mời khách quét xem menu. Mọi chữ là tiếng Việt có dấu; đổi tên quán, món, giá, giờ và đường dẫn QR trong Studio là xong, không cần vẽ lại.",
 "scenes": [
  {
   "title": "Chào khách",
   "body": "Tách cà phê vẽ từng điểm ảnh bốc khói bên trái; chữ WELCOME nảy vào từng ký tự, màu chuyển vàng sang cam; tên quán CÀ PHÊ MỘC đổi màu nhẹ, hai dòng \"Chào ngày mới!\" và \"Rang xay mỗi sáng\" hiện dần, hạt lấp lánh quanh chữ.",
   "ms": 5000
  },
  {
   "title": "Menu cà phê",
   "body": "Thanh tiêu đề nâu MENU CÀ PHÊ, ba món Cà phê sữa đá 29K, Bạc xỉu 32K, Cà phê muối 36K hiện dần từng dòng, giá xanh lá bên phải, chấm trang đầu sáng vàng; vào cảnh bằng quét ngang từ phải sang trái.",
   "ms": 5000
  }
 ],
 "sections": [
  {
   "title": "Dùng cho ai",
   "body": "Quán cà phê, trà sữa, tiệm bánh, kiosk đồ uống mang đi cần một bảng LED 192×64 vừa chào khách, vừa giới thiệu menu, vừa kéo khách quét mã. Hợp đặt trên quầy order, cửa kính hoặc biển mặt tiền; chữ đủ lớn để đọc từ 3–5 mét."
  },
  {
   "title": "Tuỳ biến",
   "body": "Trong scene.dom: tên quán và câu chào ở w1, w2, w3; tên món và giá của ba trang menu trong hàm setmenu(); món nổi bật ở h1–h4 (tên, khuyến mãi, giá cũ, giá mới); giờ mở cửa ở o2, o4; đường dẫn QR ở thuộc tính value của <qr>. Đổi thời lượng mỗi cảnh bằng hằng PG (ms) ở cả hai script."
  },
  {
   "title": "Thông số kỹ thuật",
   "body": "Font pixel8 và pixel16 có dấu tiếng Việt. Thư viện: lumix/transition (rèm, quét ngang, vòng tròn), lumix/text (nảy chữ, thở màu), lumix/shape (khung, nhãn MOI, -20%), lumix/qr (ngoặc góc, đèn chạy), hạt sparkles và confetti. Script nền ngân sách 12000 bước, script cảnh 8000 bước; kiểm bằng dpv_play: 0 lần cắt ngân sách, hai lần chạy cùng kết quả."
  },
  {
   "title": "Lưu ý khi dùng",
   "body": "Tên món nên dưới khoảng 22 ký tự để không chạm cột giá. Mã QR được dựng lúc dịch: đổi đường dẫn thì dịch lại cảnh. Đổi PG thì đổi cả hằng 30000 (độ dài vòng) ở hai script cho khớp. Giá cũ và giá mới nên cùng số chữ số để vạch gạch vừa khít."
  }
 ]
}
```
