# Kho chung store.lumix.vn: hợp đồng (Bao giao 30/12/2026)

Một địa chỉ duy nhất cho mẫu và tài nguyên: `https://store.lumix.vn`. Không tương thích ngược: `template.lumix.vn`, D1 và `?since=` đã bỏ (xoá ngày 31/12/2026); client không giữ nhánh cũ.

```
client ──► Cloudflare Worker lumix-store-api (store.lumix.vn/v1/*, /f/*, /b/*) ──► VPS: gw.lumix.vn/storedb/* ──► lumix-storedb 127.0.0.1:7098 ──► SQLite
                     └── R2 lumix-templates-apac (blob/<sha256>)
        các đường khác của store.lumix.vn: trang store (Worker lumix-vn-store, Next.js) như cũ
```

Worker mới tên `lumix-store-api`. Worker cũ `lumix-templates`, tên miền template.lumix.vn, hai D1 và R2 `lumix-templates` đã xoá ngày 31/12/2026. R2 `lumix-templates-apac` là kho tệp đang dùng, không được xoá.

## 1. Phân vai
- **Worker**: định tuyến, bộ đệm, đọc ghi R2, kiểm và nhận đăng (POST). Không tính toán danh mục.
- **lumix-storedb** (Node 22, `node:sqlite`, không gói ngoài): giữ SQLite (WAL) và chạy MỌI câu đọc `GET /v1/*` ngay cạnh dữ liệu, bằng chính mã đọc của `worker/src` với `env.DB` là SQLite tại chỗ.
- Nguồn mã của cả hai: repo `lumix.vn-store-template` (`worker/`, `server/`). Repo `lumix.vps-allToolVPS` giữ bản chép để cài (`tools/sync.sh`, `SOURCES`).

## 2. lumix-storedb
Biến: `STOREDB_KEY` (bí mật), `STOREDB_FILE` (mặc định /var/lib/lumix-storedb/store.db), `PORT` (7098). Chỉ nghe 127.0.0.1. Mọi đường trừ `/healthz` đòi `Authorization: Bearer <STOREDB_KEY>`.
| Đường | Việc |
|---|---|
| `GET /healthz` | `{ok:true, rev, resources, templates}` |
| `GET /v1/...` | trả đúng thân mà khách nhận (Worker chuyển nguyên). Header `X-Rev: <rev>` ở mọi trả lời. URL tệp trong thân theo header `X-Store-Origin` (mặc định https://store.lumix.vn) |
| `POST /sql` | `{batch:[{sql,args:[…]}]}` → `{rev, results:[{rows:[…]}]}`, cả lô trong một giao dịch; lỗi SQL: 400 `{error}`, không ghi gì |
Trả lời gzip khi khách nhận gzip.

## 3. Số hiệu thay đổi (rev)
Bảng `changes(rev INTEGER PRIMARY KEY AUTOINCREMENT, type, id, UNIQUE(type,id))`, type = resource | template. Trigger SQLite trên `resources`, `templates` (thêm, sửa, xoá) ghi lại bằng INSERT OR REPLACE, nên mỗi món chỉ còn lần đổi mới nhất. rev hiện tại = max(rev). Đổi tên nhà phát hành thì các món của họ đổi rev.

## 4. API đọc
- `GET /v1/rev` → `{"rev":N}`. Chỉ để xem; client gọi thẳng `/v1/sync?rev=`.
- `GET /v1/sync?rev=N` → `{rev, full, counts:{resources,templates}, resources:[…], templates:[…], gone:[…]}`
  - Không phân trang, không `more`. `rev=0`, hay N lớn hơn rev hiện tại: `full:true`, client THAY cả bản cũ. Còn lại: chỉ món có rev > N; `gone` là id tài nguyên (`kind/slug`) hay slug mẫu đã xoá.
  - `resources[]`: đúng dạng `/v1/resource/<id>` hiện nay (có `recipe`, `versions`). `templates[]`: đúng dạng `/v1/t/<slug>` trừ `description_yaml`, cộng `updated` và mọi trường mà một dòng của `/v1/search` có, để client tự lọc, tìm, xếp mà không gọi `/v1/search`. Riêng `layouts` là đối tượng như ở `/v1/t` (tên bố cục là các khoá), không phải mảng tên như ở `/v1/search`.
  - Bản đầy đủ (gzip) dựng khi có người hỏi, giữ trong bộ nhớ theo rev.
- `/v1/search`, `/v1/resources`, `/v1/resource/<id>[@v]`, `/v1/t/<slug>[@v]`, `/v1/publishers`, `/v1/p/<id>`, `/v1`: giữ tham số và dạng trả lời.
- Mọi `files[…].url`, `styles[].url` của phông, `preview`, `cover` trong trả lời là địa chỉ theo nội dung: `https://store-cdn.lumix.vn/blob/<sha256>`, đi thẳng từ R2 qua CDN: không tốn lượt Worker, không hỏi VPS, giữ 1 năm. Client coi url là địa chỉ mờ, sha lấy ở trường `sha256`.

- `used` của tài nguyên không làm đổi rev: client muốn số đúng thì đếm từ `uses` của các mẫu.
- Worker khác trong zone lumix.vn không gọi được store.lumix.vn/v1 bằng fetch (không đi vào route), phải dùng service binding.

- `GET /v1/store.db[?rev=N]`: tệp SQLite của danh mục (brotli, hoặc gzip), MỘT tệp cho mọi web và app, dựng theo rev khi có người hỏi: đủ bảng và công thức để `worker/src/read.js` trả lời mọi câu đọc; bỏ `blobs`, `gone`, `description_yaml`. `rev=N` là bản client đang có: chưa đổi thì 204. Không dùng `If-None-Match` ở đây (gọi khác gốc sinh thêm một lượt OPTIONS).

## 4b. Trang store đọc bằng SQLite trong trình duyệt (Bao chốt 30/12/2026)
Trang store.lumix.vn tải `/v1/store.db` một lần, mở bằng SQLite WASM trong Web Worker và chạy chính `read.js` (bản chép, có lệnh kiểm lệch) với `env.DB` là SQLite tại chỗ. Tìm, lọc, lật trang, mở chi tiết: 0 lượt gọi. Tệp giữ trên máy khách; mở lại thì tối đa một lượt hỏi (204 khi không đổi), cách nhau ít nhất 5 phút. Tệp WASM và mã giữ lâu dài, tự phục vụ từ store.lumix.vn, không lấy từ CDN ngoài.

## 4c. SQLite chung cho mọi *.lumix.vn và app (Bao chốt 30/12/2026)
Store, Studio (web và nhúng trong app PC), app PC và app sau này giữ cùng một tệp `https://store.lumix.vn/v1/store.db` trên máy, mở bằng SQLite WASM trong Web Worker, đọc tại chỗ, mất mạng vẫn dùng. Cập nhật: một lượt gọi `?rev=N`; đổi thì tải lại cả tệp (kho chỉ đổi theo đợt khi Bao bấm đồng bộ ở xưởng). Mô-đun WASM + `read.js` có một nguồn, các repo giữ bản chép có lệnh kiểm lệch. Không viết API hỏi từng dòng. `/v1/sync` chỉ còn cho xưởng; mục 8 áp dụng cho tệp .db thay bản JSON.

## 4d. Xưởng đăng vào kho trên máy trước (Bao chốt 30/12/2026)
Nút đăng ở xưởng ghi mẫu và món vào kho trên máy xưởng (`data/kho`), KHÔNG gọi mạng. Khi đủ hàng, Bao bấm "Đồng bộ lên store": đẩy mọi thứ máy có mà store.lumix.vn chưa có, theo đợt. Xoá, loại hay rút mẫu chưa lên store thì bỏ khỏi kho trên máy; món dùng chung ở lại.

## 4e. Tệp ảnh, phông, cảnh: tải khi cần (30/12/2026)
Cả kho 413 MB, 16 803 tệp; một mẫu giữa khoảng 2 MB. Không client nào tự tải cả kho. Trình tự: `store.db` → ảnh bìa đang nhìn → trọn tệp của một mẫu khi khách mở hay chọn nó, rồi giữ vĩnh viễn (địa chỉ theo nội dung, không bao giờ đổi). App PC: bộ giữ tệp là đệm đọc xuyên (có trên đĩa thì dùng, chưa có thì tải rồi giữ), thêm nút "Tải hết để dùng khi không có mạng". Mất mạng: mẫu chưa tải chỉ xem được thông tin và bìa đã có.

## 4f. Nén và truy vấn store.db (đo 30/12/2026 trên kho thật, Node 24, máy Mac)
Đo tệp dựng lại chỉ có bảng, 1 947 món, 171 mẫu:
| Tệp | Mở ra | gzip 6 | brotli 9 | brotli 11 |
|---|---|---|---|---|
| đủ cột | 10,09 MB | 2,33 MB | 1,75 MB | 1,49 MB (35 s) |
| bỏ `description_yaml` | 6,51 MB | 1,75 MB | 1,42 MB (0,5 s) | 1,22 MB (11 s) |

- Bỏ `description_yaml` khỏi store.db; trang store không hiện và không hỏi phần đó.
- Nén brotli 7, cửa sổ 1 MB, một lần cho mỗi rev: 1,52 MB, đỉnh RAM storedb 127–138 MB (đo trên Mac với `--max-semi-space-size=2`). Brotli 9 nhỏ hơn 3% nhưng đỉnh 170–174 MB, vượt trần 160 MB. Client không nhận brotli thì gzip.
- KHÔNG làm: sha dạng nhị phân (nén xong không nhỏ hơn), trang 16 KB (không đổi), bỏ FTS (chỉ bớt 0,03 MB).
- Tệp gửi đi không kèm chỉ mục; client/ tạo chỉ mục trong bộ nhớ mỗi lần mở (chỉ hai cái có ích: `templates(updated, slug)` và `templates(publisher)`; 0,15 ms, kho gấp 10 là 1,1 ms), không ghi lại tệp.
- Danh sách mẫu: chọn slug của trang trước (chỉ mục `updated`), rồi mới nối lấy `meta`, `files` của đúng các dòng đó.
- Tài nguyên: danh mục không đổi trong một rev, nên đọc và phân tích JSON một lần, giữ trong Worker của trình duyệt; lọc, đếm nhóm, tìm chạy trên bản đó. `used` đếm gộp một lần, không đếm từng dòng. Danh sách không đọc `recipe`.
- Mốc phải đạt với kho gấp 10 (đo bằng Node, trước khi sửa): `/v1/resources?kind=motion&per=500` 1 904 ms, `?q=hoa` 1 664 ms, `/v1/search` trang 3 101 ms. Đích: từ lần thứ hai dưới 50 ms.
- Tải phần chênh thay cho cả tệp: chưa làm. Xem lại khi store.db nén vượt 10 MB.

## 5. Tệp
- `https://store-cdn.lumix.vn/blob/<sha256>`: tên miền riêng của bucket R2 `lumix-templates-apac`, có luật bộ đệm và `Access-Control-Allow-Origin: *`. Bucket này công khai: không để gì riêng tư vào đó (bản sao lưu nằm ở bucket `lumix-store-backup`).
- `GET /b/<sha256>/<tên>`: chỉ cho máy thử (`server/dev.mjs`); Worker đọc thẳng R2 `blob/<sha256>`, không hỏi DB, giữ mãi (`immutable`).
- `GET /f/<slug>/<version>/<đường>` và `/f/r/<kind>/<slug>/<version>/<tệp>`: vẫn có cho địa chỉ tự ghép; Worker hỏi sha qua storedb một lần rồi giữ mãi.

## 6. Bộ đệm ở Worker
`/v1/rev` giữ 30 giây mỗi vùng. Trả lời `GET /v1/*` khác giữ theo (đường, rev) 1 ngày, nên kho không đổi thì VPS không bị hỏi. VPS lỗi hay không tới được: trả bản giữ gần nhất của đường đó (tối đa 1 ngày); không có thì 503 `{error}`. Đăng xong thì vùng đó thấy ngay (xoá bản giữ `/v1/rev`). `Cache-Control` trả cho khách: `no-cache` + `ETag: "<rev>"`, có `If-None-Match` trúng thì 304.

## 7. API ghi
`POST /v1/push`, `/v1/resources`, `/v1/resources/batch`, `/v1/blobs/check`, `/v1/delete`: luật, quyền (tài khoản Supabase lumixstore), dạng trả lời như cũ; trả thêm `rev`. Mã kiểm ở Worker, SQL đi qua `POST /sql`; gom câu lệnh vào ít lượt gọi nhất.

## 8. Client giữ gì
- Một tệp `https://store.lumix.vn/v1/store.db` (mục 4c, 4f). App PC tải và ghi, Studio nhúng trong app chỉ đọc; Studio trên web và trang store tự tải, tự giữ.
- Mỗi đợt cập nhật đúng một lượt gọi, cách nhau ít nhất 5 phút, trừ khi người dùng bấm Làm mới. Tải cụt thì giữ bản cũ.
- Lọc, tìm, công thức, chi tiết, phiên bản cũ: hỏi trên tệp đó, không gọi mạng.
- Tệp ảnh, phông, cảnh: mục 4e. App PC tải trọn mẫu ngay khi khách mở hay chọn.
- Bản nháp mang `files` và `uses` của mẫu; client không dọn thứ gì bản nháp còn nhắc. Kho chưa có mẫu nào thì client không dọn tệp.
- Mất mạng hay kho lỗi: dùng bản trên máy, không báo lỗi nếu đã có bản.
- Riêng xưởng dùng `/v1/sync?rev=N`.

## 9. Thứ tự chuyển (Bao chốt 30/12/2026: KHÔNG chép dữ liệu cũ)
Kho mới bắt đầu trống. Xưởng đánh dấu mọi mẫu và tài nguyên là chưa đăng, Bao bấm đăng lại.
1. Cài lumix-storedb trên VPS. 2. Nạp sẵn bảng `blobs` từ danh sách tệp đang có trong R2 (`blob/<sha256>`, cỡ tệp), để đăng lại không phải gửi lại nội dung đã có. 3. Đưa Worker mới lên với route store.lumix.vn. 4. Xưởng đổi địa chỉ, đặt lại dấu đã đăng, đăng thử một mẫu và vài tài nguyên. 5. Chuyển các client khác. 6. Bỏ template.lumix.vn và D1: đã xoá 31/12/2026.
Sao lưu: mỗi đêm một bản `VACUUM INTO` nén, giữ 14 bản trên VPS, chép một bản sang R2 qua Worker (`POST /v1/backup`, khoá STOREDB_KEY).
