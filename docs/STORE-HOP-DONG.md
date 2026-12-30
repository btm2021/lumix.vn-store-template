# Kho chung store.lumix.vn: hợp đồng (Bao giao 30/12/2026)

Một địa chỉ duy nhất cho mẫu và tài nguyên: `https://store.lumix.vn`. Không tương thích ngược: `template.lumix.vn`, D1 và `?since=` bị bỏ sau khi chuyển xong; client mới không giữ nhánh cũ.

```
client ──► Cloudflare Worker lumix-store-api (store.lumix.vn/v1/*, /f/*, /b/*) ──► VPS: gw.lumix.vn/storedb/* ──► lumix-storedb 127.0.0.1:7098 ──► SQLite
                     └── R2 lumix-templates-apac (blob/<sha256>)
        các đường khác của store.lumix.vn: trang store (Worker lumix-vn-store, Next.js) như cũ
```

Worker mới tên `lumix-store-api`. Worker cũ `lumix-templates` (template.lumix.vn, D1) để nguyên, chỉ bỏ khi Bao đồng ý; hai bên dùng chung R2: xoá một món ở kho mới thì tệp của nó cũng mất ở kho cũ.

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
- `GET /v1/rev` → `{"rev":N}`. Câu hỏi rẻ nhất: client hỏi câu này trước.
- `GET /v1/sync?rev=N` → `{rev, full, counts:{resources,templates}, resources:[…], templates:[…], gone:[…]}`
  - Không phân trang, không `more`. `rev=0`, hay N lớn hơn rev hiện tại: `full:true`, client THAY cả bản cũ. Còn lại: chỉ món có rev > N; `gone` là id tài nguyên (`kind/slug`) hay slug mẫu đã xoá.
  - `resources[]`: đúng dạng `/v1/resource/<id>` hiện nay (có `recipe`, `versions`). `templates[]`: đúng dạng `/v1/t/<slug>` cộng `updated` và mọi trường mà một dòng của `/v1/search` có, để client tự lọc, tìm, xếp mà không gọi `/v1/search`. Riêng `layouts` là đối tượng như ở `/v1/t` (tên bố cục là các khoá), không phải mảng tên như ở `/v1/search`.
  - Bản đầy đủ (gzip) dựng khi có người hỏi, giữ trong bộ nhớ theo rev.
- `/v1/search`, `/v1/resources`, `/v1/resource/<id>[@v]`, `/v1/t/<slug>[@v]`, `/v1/publishers`, `/v1/p/<id>`, `/v1`: giữ tham số và dạng trả lời.
- Mọi `files[…].url`, `styles[].url` của phông, `preview`, `cover` trong trả lời là địa chỉ theo nội dung: `https://store-cdn.lumix.vn/blob/<sha256>`, đi thẳng từ R2 qua CDN: không tốn lượt Worker, không hỏi VPS, giữ 1 năm. Client coi url là địa chỉ mờ, sha lấy ở trường `sha256`.

- `used` của tài nguyên không làm đổi rev: client muốn số đúng thì đếm từ `uses` của các mẫu.
- Worker khác trong zone lumix.vn không gọi được store.lumix.vn/v1 bằng fetch (không đi vào route), phải dùng service binding.

## 5. Tệp
- `https://store-cdn.lumix.vn/blob/<sha256>`: tên miền riêng của bucket R2 `lumix-templates-apac`, có luật bộ đệm và `Access-Control-Allow-Origin: *`. Bucket này công khai: không để gì riêng tư vào đó (bản sao lưu nằm ở bucket `lumix-store-backup`).
- `GET /b/<sha256>/<tên>`: chỉ cho máy thử (`server/dev.mjs`); Worker đọc thẳng R2 `blob/<sha256>`, không hỏi DB, giữ mãi (`immutable`).
- `GET /f/<slug>/<version>/<đường>` và `/f/r/<kind>/<slug>/<version>/<tệp>`: vẫn có cho địa chỉ tự ghép; Worker hỏi sha qua storedb một lần rồi giữ mãi.

## 6. Bộ đệm ở Worker
`/v1/rev` giữ 30 giây mỗi vùng. Trả lời `GET /v1/*` khác giữ theo (đường, rev) 1 ngày, nên kho không đổi thì VPS không bị hỏi. VPS lỗi hay không tới được: trả bản giữ gần nhất của đường đó (tối đa 1 ngày); không có thì 503 `{error}`. Đăng xong thì vùng đó thấy ngay (xoá bản giữ `/v1/rev`). `Cache-Control` trả cho khách: `no-cache` + `ETag: "<rev>"`, có `If-None-Match` trúng thì 304.

## 7. API ghi
`POST /v1/push`, `/v1/resources`, `/v1/resources/batch`, `/v1/blobs/check`, `/v1/delete`: luật, quyền (tài khoản Supabase lumixstore), dạng trả lời như cũ; trả thêm `rev`. Mã kiểm ở Worker, SQL đi qua `POST /sql`; gom câu lệnh vào ít lượt gọi nhất.

## 8. Client giữ gì
- Địa chỉ `https://store.lumix.vn/v1/sync` (không tham số) trên máy = bản danh mục đã gộp: `{rev, resources:[…], templates:[…]}`, thứ tự: resources theo id, templates theo `updated` giảm dần. App PC ghi, Studio nhúng trong app PC đọc đúng chỗ đó; Studio trên web tự ghi, tự đọc.
- Cập nhật: đúng MỘT lượt gọi `/v1/sync?rev=<bản đang có>`; không đổi thì trả lời rỗng cùng rev; có đổi thì gộp, ghi. Không hỏi `/v1/rev` trước. Sau khi gộp, số món phải khớp `counts`, lệch thì hỏi lại `rev=0`.
- Lọc, tìm, đọc công thức, chi tiết: làm trên bản danh mục, không gọi mạng. Hỏi `/v1/resource/<id>@<v>` chỉ khi mẫu cần phiên bản cũ.
- Hai lần cập nhật cách nhau ít nhất 5 phút, trừ khi người dùng bấm Làm mới.
- App PC giữ `rev` cũ (hoặc 0) khi chưa tải đủ tệp; Studio nhúng trong app chỉ đọc bản này, không ghi.
- Mất mạng hay kho lỗi: dùng bản trên máy, không báo lỗi nếu đã có bản.

## 9. Thứ tự chuyển (Bao chốt 30/12/2026: KHÔNG chép dữ liệu cũ)
Kho mới bắt đầu trống. Xưởng đánh dấu mọi mẫu và tài nguyên là chưa đăng, Bao bấm đăng lại.
1. Cài lumix-storedb trên VPS. 2. Nạp sẵn bảng `blobs` từ danh sách tệp đang có trong R2 (`blob/<sha256>`, cỡ tệp), để đăng lại không phải gửi lại nội dung đã có. 3. Đưa Worker mới lên với route store.lumix.vn. 4. Xưởng đổi địa chỉ, đặt lại dấu đã đăng, đăng thử một mẫu và vài tài nguyên. 5. Chuyển các client khác. 6. Bỏ template.lumix.vn và D1 khi Bao đồng ý.
Sao lưu: mỗi đêm một bản `VACUUM INTO` nén, giữ 14 bản trên VPS, chép một bản sang R2 qua Worker (`POST /v1/backup`, khoá STOREDB_KEY).
