# server: lumix-storedb

SQLite của kho và mọi câu đọc `GET /v1/*`. Chỉ Worker (`../worker`) gọi. Hợp đồng: [`docs/STORE-HOP-DONG.md`](../docs/STORE-HOP-DONG.md). Schema: `worker/schema.sql`, chạy lại mỗi lần khởi động.

| Tệp | Việc |
|---|---|
| `main.mjs` | dịch vụ, `STOREDB_KEY` (≥ 32 ký tự), `STOREDB_FILE`, `PORT`; Node ≥ 22.13, không gói ngoài |
| `backup.mjs` | sao lưu mỗi đêm: 14 bản cạnh kho, một bản sang R2; cách phục hồi ở đầu tệp |
| `dev.mjs` | chạy cả cặp trên máy này |
| `../tools/nap-blobs.mjs` | nạp bảng `blobs` từ danh sách tệp của R2, trước khi đăng lại |

## Chạy cặp trên máy để thử đăng

```sh
node server/dev.mjs /tmp/kho-thu        # PORT=8790 nếu 8787 đang bận; Ctrl-C để tắt; xoá thư mục = kho trống
curl -s http://127.0.0.1:8787/v1/rev    # {"rev":0}
```

Worker thật chạy trong `wrangler dev` (lần đầu `npx` tự tải wrangler), R2 và bộ đệm nằm trên máy, không đụng tới kho thật. Dòng `store … sign-in …` in ra hai địa chỉ:
- `store`: thay cho `https://store.lumix.vn` (xưởng: `LUMIX_TEMPLATE_API`).
- `sign-in`: thay cho địa chỉ Supabase. Token nào cũng đăng được với tên `lumix`; `POST /auth/v1/token` trả `access_token`.

Test: `cd worker && node --test` (Worker nối lumix-storedb thật qua HTTP 127.0.0.1).
