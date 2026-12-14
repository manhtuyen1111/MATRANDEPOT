# EDI CODECO gửi Maersk — cài đặt & vận hành (DEC-240)

> Tài liệu cho người vận hành (Admin). Kỹ thuật chi tiết: `docs/EDI_MAERSK.md`, `supabase/README.md` (mục "EDI gửi hãng tàu").

## 1. Hệ thống làm gì

- **Chạy hoàn toàn trên máy chủ Supabase** — không cần mở app / bật máy tính nào (khác app cũ phải để 1 máy chạy liên tục).
- Lịch `pg_cron` gọi Edge Function **`edi-send` mỗi 5 phút**:
  1. **Đúng xx:00** (khi bật *Tự động TẠO file* hoặc *Tự động gửi* — DEC-247): tạo file `yyyyMMddHH00.txt` gồm các lượt hạ / cấp của giờ vừa qua. Giờ không có lượt → không tạo file.
  2. Upload các file **CHỜ GỬI** lên SFTP của Maersk.
  3. Gửi lỗi → **tự thử lại 3 lần, cách 5 phút** (chỉnh được); vẫn lỗi → trạng thái **LỖI**, menu *EDI hãng tàu* hiện số đếm.
- **Mỗi lượt hạ / cấp chỉ nằm trong đúng 1 file** (database chặn) — lượt nhập muộn tự vào file giờ kế tiếp, giữ giờ thật, **tối đa 30 ngày**. Tránh lỗi gửi trùng của app cũ (ngày 12/12/2026).
- **DEC-244 — đủ IN / OUT:** mỗi lần nâng cont lên xe = 1 tin OUT (kể cả cont bị đổi / lệnh bị hủy sau khi nâng); hạ lại = IN; hủy hồ sơ Hạ vỏ đã gửi IN → **OUT bù**. Maersk không có tin hủy / sửa, không trả phản hồi → kiểm bằng *Điều hành → EDI Maersk → **Đối chiếu***. (Bỏ khung cảnh báo "quá 2 giờ" ở Danh sách file — 2026-12-14, kiểm bằng Đối chiếu.)
- **Chỉ gửi khi *Tự động gửi* BẬT**; file bấm *Tạo file giờ* lúc đang tắt nằm ở "chờ bấm Gửi" (chạy song song app cũ an toàn).
- File lưu **trong database** (không có thư mục trên ổ đĩa) — xem / tải ở app: *Điều hành → EDI Maersk → bấm file → Tải file* (cài đặt SFTP / tự động gửi / chạy thử: *Cài đặt chung → EDI Maersk* — DEC-243).

## 2. Nội dung file — đã đối chiếu với file thật của app cũ

| Mục | Quy tắc |
|---|---|
| Hạ vỏ (gate-in) | `BGM+34`, `EQD …+++4`, `RFF+BN:GRADE<hạng>`, `DAM+1+2` (GRADED) / `DAM+1+6` (còn lại) |
| Cấp vỏ (gate-out) | `BGM+36`, `EQD …++2+4`, `RFF+BN:<booking>` (booking có thể chữ + số, VD IK0235071) |
| Cấp sale | `EQD …++8+4`, `RFF+BN:<mã sale>` (VD SALE0053065) |
| Mã size / type | 20DC = 2200 · 40DC = 4200 · 40HC = 4200 · 45HC = 4500 |
| Khung giờ | File HH:00 = lượt (HH-1):00 → (HH-1):59; đúng xx:00 sang file sau |

## 3. Đã làm xong

- [x] Bộ tạo file CODECO + test đối chiếu file thật.
- [x] Màn *EDI hãng tàu*: Danh sách file · Chạy thử · Thiết lập SFTP · Tự động gửi.
- [x] Database (migration `20261213000002`) — **đã có trên staging**.
- [x] Edge Function `edi-send` (code) + bộ CODECO đóng gói (`npm run build:edge`).
- [x] Demo có dữ liệu thử 3 ngày (file ĐÃ GỬI / LỖI / CHỜ GỬI).
- [x] Thiết lập SFTP hãng MSK đã nhập ở app (người dùng, 2026-12-13).
- [x] Migration `20261213000001` + `20261213000002` đã `db push` lên staging; **Edge Function `edi-send` đã deploy** lên staging (người dùng, 2026-12-13).

## 4. Còn phải làm (theo thứ tự)

| # | Việc | Ai | Lệnh / chỗ làm |
|---|---|---|---|
| 1 | ~~Deploy Edge Function~~ ✅ 2026-12-13 | Người dùng | `npx supabase functions deploy edi-send` (sửa bộ CODECO → build:edge + deploy lại) |
| 2 | Nhập mật khẩu (hoặc khóa) SFTP — **không** đưa ai, không ghi vào app | Người dùng | `npx supabase secrets set EDI_MSK_SFTP_PASSWORD=…` (hoặc `EDI_MSK_SFTP_KEY`) |
| 3 | **Thử kết nối** | Admin | App → Cài đặt chung → EDI Maersk → Thiết lập SFTP → *Thử kết nối*. Lỗi → gửi nguyên câu lỗi cho agent |
| 3b | Bật extension **pg_net** + **pg_cron** (1 lần) | Người dùng | Database → Extensions. Thiếu pg_net → lịch lỗi `function net.http_post does not exist` |
| 3c | Thêm 2 khóa Vault (1 lần) | Người dùng | SQL Editor: `select vault.create_secret('https://<mã-project>.supabase.co', 'project_url');` và `select vault.create_secret('<service_role key>', 'service_role_key');` — **bắt buộc có tên ở cuối** (thiếu tên → lịch lỗi `null value in column "url"`). Kiểm tra: `select name from vault.secrets` ra đủ 2 tên |
| 4 | Đặt lịch 5 phút (1 lần) | Người dùng | SQL Editor: câu `cron.schedule('matran-edi-send', '*/5 * * * *', …)` trong `supabase/README.md` (cần 2 secret Vault `project_url`, `service_role_key` — đã có nếu đã đặt lịch xóa ảnh) |
| 4b | Chạy migration `20261213000004_edi_send_gate.sql` (DEC-244 D) + deploy lại `edi-send` | Người dùng | `npx supabase db push --remote` · `npx supabase functions deploy edi-send` |
| 4c | Chạy migration `20261214000001_edi_auto_create.sql` (DEC-247) + deploy lại `edi-send` | Người dùng | `npx supabase db push --remote` · `npx supabase functions deploy edi-send` |
| 5 | Chạy song song 1–2 ngày: **bật *Tự động TẠO file*** (không gửi) ở Cài đặt chung → EDI Maersk → Tự động gửi — file tự có mỗi giờ, tải về so với app cũ | Người dùng | Mỗi giờ: Cài đặt chung → EDI Maersk → *Chạy thử* (hoặc Điều hành → EDI Maersk → *Tạo file giờ*) → tải file → so với file app cũ |
| 6 | **Chuyển hẳn**: bật *Tự động gửi* ở app mới **và tắt gửi EDI ở app cũ cùng lúc** | Admin | App → Cài đặt chung → EDI Maersk → Tự động gửi |
| 7 | Theo dõi tuần đầu | Admin / Văn phòng | Danh sách file: không còn file LỖI; Maersk không báo thiếu / trùng |

## 5. Rủi ro / điểm chưa kiểm

- **Thư viện SFTP (`npm:ssh2-sftp-client`) chưa chạy thử trên Edge Function của Supabase** — bước 3 sẽ xác nhận. Nếu lỗi kiểu *module not found / net not supported / timeout* → agent đổi cách upload.
- Hãng khác ngoài MSK: chưa có (cấu hình theo hãng ở `src/services/carriers/<hãng>/`).
- Sửa bộ tạo file CODECO trong `src/` → **phải chạy `npm run build:edge` rồi deploy lại** `edi-send` (test sẽ báo nếu bundle cũ).

## 6. Xử lý sự cố

| Hiện tượng | Làm gì |
|---|---|
| File **LỖI** | Bấm file → xem *Theo dõi gửi* (câu lỗi) → sửa nguyên nhân (mật khẩu / mạng / thư mục) → **Gửi lại** |
| Maersk báo thiếu file đã ĐÃ GỬI | Bấm file → **Gửi lại** → xác nhận + nhập lý do (Maersk sẽ nhận trùng) |
| Kiểm tra cài đặt đủ chưa | Chạy `supabase/scripts/check_edi_setup.sql` (chỉ đọc, 7 dòng). Máy chủ trả lời: `select created, status_code, content from net._http_response order by created desc limit 5;` — 200 là tốt |
| Không thấy file giờ nào đó | Giờ đó không có lượt hạ / cấp (bình thường) — hoặc kiểm *Tự động gửi* đang bật + lịch `matran-edi-send` còn chạy (`select * from cron.job`) |
| Muốn tạm dừng gửi | Tắt *Tự động gửi* (file đã tạo vẫn còn, không gửi thêm file mới) |
