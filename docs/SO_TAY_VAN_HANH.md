# SỔ TAY VẬN HÀNH — MATRAN DEPOT

Cập nhật: 06/12/2026. Dành cho: **người quản trị hệ thống** (không cần biết lập trình).
Khi vận hành chỉ cần mở file này: làm theo **lịch việc định kỳ** (mục 3) và **xử lý sự cố** (mục 6).

> Quy ước: lệnh `npx …` chạy trong PowerShell tại thư mục `D:\Projects\MATRANDEPOT\MATRANDEPOT`.
> Mục có nhãn **[CHƯA LÀM]** là việc phải hoàn thiện trước khi tới hạn — nhắc agent làm.

---

## 1. Hệ thống gồm những gì

| Thành phần | Ở đâu | Ghi chú |
|---|---|---|
| App web / điện thoại | Vercel (bản test: nhánh `develop`) | Cài lên điện thoại như ứng dụng (menu tài khoản → Cài ứng dụng) |
| Database | Supabase — staging `mfyrbxkvnlewoxuvajie` (Singapore) | Production: tạo project riêng, **không** dùng chung staging |
| Kho ảnh | Supabase Storage: bucket `door-photos` (Giám định, Cấp vỏ), `repair-photos` (Sửa chữa) | Thư mục theo ngày: `ANH-GATE-IN/…`, `ANH-CAP-VO/…`, `ANH-SUA-CHUA/…` |
| Hàm máy chủ | Edge Function `admin-create-staff`, `admin-reset-password` | Tạo nhân viên, đặt lại mật khẩu |
| Lịch tự chạy (database) | `matran-ensure-partitions` (ngày 25 hằng tháng), `matran-purge-request-log`, `matran-purge-sync-deletions` (hằng đêm) | Tự chạy — chỉ cần kiểm tra (mục 3) |

Dựng project mới từ đầu: xem `docs/HUONG_DAN_DB_DEVELOP.md` (Bước 0 → 9).

**Bí mật:** mật khẩu database, khóa `service_role`, mật khẩu SFTP / email EDI **chỉ** người quản trị giữ.
Không gửi qua chat, không đưa vào code, không đưa cho agent.

---

## 2. Quy mô thiết kế (số liệu chủ dự án — 06/12/2026)

| Chỉ số | Giá trị |
|---|---|
| Cont vào (IN) / ra (OUT) mỗi ngày | 200–500 / 200–500 |
| Cont tồn bãi tối đa | 3.000–4.000 |
| Người dùng cùng lúc giờ cao điểm | 30–50 |
| Ảnh / cont | Giám định AV 5–10, hư 10–20 · Sửa chữa 10–15 · Cấp vỏ 3–6 · tỉ lệ hư ~60% |

**Ước tính tăng trưởng** (ảnh ~150 KB, trung bình ~24 ảnh / lượt cont):

| | 200 cont/ngày | 500 cont/ngày |
|---|---|---|
| Ảnh / năm | ~260 GB | ~650 GB |
| Database / năm | ~3 GB | ~8 GB |
| Ảnh cộng dồn 5 năm (nếu không chuyển kho) | ~1,3 TB | ~3,2 TB |

Gói đề xuất: **Supabase Pro**, máy chủ **Small** (nâng **Medium** nếu giờ cao điểm thấy chậm), bật **PITR 7 ngày**.
Kết quả đo tải thật: mục 8.

---

## 3. LỊCH VIỆC ĐỊNH KỲ (checklist)

### Hằng ngày (2 phút — đầu ca)
- [ ] Mở app, đăng nhập được, màn **Điều hành** hiện số liệu.
- [ ] Cài đặt chung → **Database** (Admin): không có ô đỏ / vàng. Có cảnh báo → mục 6.
- [ ] Điều hành → **EDI Maersk** (Văn phòng): không có file LỖI, không có khung đỏ "quá 2 giờ"; tab **Đối chiếu** ngày hôm trước lọc "Chưa gửi" → không còn dòng (DEC-244). Có thì xử lý / Gửi lại trong ngày.

### Hằng tuần (15 phút — sáng thứ Hai)
- [ ] Supabase Dashboard → **Reports / Usage**: dung lượng database, dung lượng Storage, lượt API, lỗi.
  Gần **80%** hạn mức gói → báo nâng gói / chuyển kho ảnh sớm.
- [ ] Supabase → **Database → Backups**: có bản sao lưu ngày gần nhất.
- [ ] Tải **bản sao lưu ngoài** (mục 4.2) và cất vào ổ công ty.
- [ ] User - Role: khóa tài khoản người đã nghỉ (tắt hoạt động — **không xóa**, để giữ lịch sử).

### Hằng tháng (30 phút — sau ngày 25)
- [ ] Kiểm tra bảng nhật ký tháng tới đã được tạo (SQL Editor):
  ```sql
  select tablename from pg_tables where tablename like 'audit_logs_20%' order by 1 desc limit 3;
  ```
  Phải thấy tháng sau và tháng sau nữa. Thiếu → chạy `select public.ensure_future_partitions();`
- [ ] Kiểm tra lịch tự chạy không lỗi:
  ```sql
  select jobname, status, start_time from cron.job_run_details order by start_time desc limit 10;
  ```
- [ ] **Diễn tập khôi phục 3 tháng / lần** (mục 4.3).

### Hằng năm (tháng 12 — 1 buổi)
- [ ] **Chuyển ảnh cũ sang kho lưu trữ** (mục 5).
- [ ] Rà soát gói Supabase theo dung lượng thực tế.
- [ ] Đổi mật khẩu tài khoản quản trị Supabase / Vercel / GitHub; rà soát ai có quyền truy cập.

---

## 4. SAO LƯU & KHÔI PHỤC

### 4.1 Supabase tự sao lưu
Gói Pro: sao lưu hằng ngày (giữ 7 ngày). Bật thêm **PITR** để khôi phục tới **từng phút** (Settings → Add-ons).
**Lưu ý:** bản sao lưu database **không gồm ảnh** — ảnh sao lưu riêng (mục 5).

### 4.2 Sao lưu ngoài (hằng tuần)
```powershell
npx supabase db dump --linked -f "D:\SaoLuu\matran-$(Get-Date -Format yyyyMMdd).sql"
npx supabase db dump --linked --data-only -f "D:\SaoLuu\matran-data-$(Get-Date -Format yyyyMMdd).sql"
```
Giữ: 4 bản tuần gần nhất + 1 bản / tháng trong 12 tháng. Cất ở **2 nơi** (ổ công ty + đám mây công ty).

### 4.3 Khôi phục
- **Lỡ xóa / sai dữ liệu trong ngày:** Supabase → Database → Backups → **Point in time** → chọn thời điểm trước sự cố.
  Khôi phục ghi đè toàn bộ database → báo mọi người **dừng thao tác**, làm ngoài giờ nếu được.
- **Mất cả project:** tạo project mới theo `HUONG_DAN_DB_DEVELOP.md`, rồi nạp bản dump:
  `psql "<chuỗi kết nối project mới>" -f D:\SaoLuu\matran-data-YYYYMMDD.sql`
- **Diễn tập (3 tháng / lần):** nạp bản dump vào Supabase local (Docker) hoặc project nháp, mở app kiểm vài hồ sơ. Ghi ngày diễn tập vào cuối file này.

---

## 5. LƯU TRỮ ẢNH HẰNG NĂM

**Chính sách (chủ dự án 06/12/2026):** giữ ảnh thoải mái; trọng tâm là cont **đang tồn bãi**; **mỗi năm chuyển 1 lần**.

| Ảnh | Để ở |
|---|---|
| Năm hiện tại + cont đang tồn bãi | Supabase Storage (xem ngay trong app) |
| Năm cũ của cont đã ra bãi | Kho lưu trữ rẻ (đề xuất Cloudflare R2 hoặc Backblaze B2) |

Quy trình mỗi tháng 12:
1. Sao lưu database (mục 4.2).
2. Chạy script chuyển ảnh **[CHƯA LÀM — nhắc agent viết trước 11/2027]**: chép thư mục ảnh của năm cũ
   (trừ ảnh cont còn tồn bãi) sang kho lưu trữ → kiểm đủ số file + dung lượng → mới xóa bản trên Supabase.
3. App vẫn mở được ảnh đã chuyển **[CHƯA LÀM — cần sửa app: đọc ảnh từ kho lưu trữ khi Supabase không còn]**.
4. Ghi lại: năm đã chuyển, số file, dung lượng, ngày chạy (cuối file này).

**Không** tự xóa ảnh khi chưa có bản ở kho lưu trữ (DEC-176: ảnh không tự xóa).

---

## 6. XỬ LÝ SỰ CỐ

| Hiện tượng | Kiểm tra / xử lý |
|---|---|
| Mọi người không vào được app | Vercel còn chạy? Supabase Dashboard có báo sự cố (status.supabase.com)? Gói có bị tạm dừng / hết hạn mức? |
| 1 người không đăng nhập được | User - Role: tài khoản còn hoạt động? Đặt lại mật khẩu (về 123456, bắt đổi lần đầu) |
| App chậm giờ cao điểm | Supabase → Reports: CPU / RAM cao → nâng máy chủ (Small → Medium) — chỉ mất vài phút gián đoạn |
| Báo "mất mạng / chưa lưu" | Wifi / 4G tại bãi. Thao tác chưa lưu phải làm lại khi có mạng |
| Màn Database báo đỏ | Đọc dòng cảnh báo — thường là dung lượng gần đầy → chuyển ảnh sớm hoặc nâng gói |
| Ảnh không hiện | Storage còn dung lượng? File còn trên Supabase hay đã chuyển kho (mục 5)? |
| Sai dữ liệu do thao tác nhầm | **Không sửa thẳng trong database.** Dùng chức năng trong app (sửa / hủy có quyền); không được thì ghi lại mã hồ sơ → báo agent |
| Cần xóa sạch dữ liệu thử | Chỉ trên staging: chạy `supabase/scripts/reset_operational_data.sql` ở SQL Editor (giữ tài khoản + danh mục). **Không bao giờ chạy trên production** |

---

## 7. CẬP NHẬT PHIÊN BẢN

1. Agent làm trên nhánh `develop` → thử trên staging (Vercel bản test).
2. Bản có **migration mới**: chạy `npx supabase db push --linked` **trước**, rồi mới cho đưa code lên
   (code mới đọc cột mới — đưa code trước sẽ lỗi).
3. Kiểm: `npx supabase migration list --linked` — cột local và remote khớp.
4. Lên production: làm **ngoài giờ**, sao lưu trước (mục 4.2), sau khi cập nhật mở app thử 1 lượt Hạ vỏ / Cấp vỏ.

---

## 8. KẾT QUẢ ĐO TẢI

(điền sau mỗi lần đo — `tests/load.local.test.ts` trên Supabase local)

| Ngày | Dữ liệu thử | Mở app | Ghi chú |
|---|---|---|---|
| 29/10/2026 | 200.000 lượt + 2.000 cont tồn | ~7 s | lần đo đầu |
| 06/12/2026 | ~270.000 lượt (≈ 1,5–2 năm ở 400–500 cont/ngày) + **4.000 cont tồn** | Admin **3,7 s** (26 MB) · Xe nâng **0,7 s** (17 MB) · đồng bộ 0,08 s | Tìm số cont 0,02–0,3 s · mở hồ sơ 0,24 s · báo cáo phân trang 0,03–2,3 s · Excel Hạ vỏ 3 tháng (46.000 dòng) 11 s. Sửa 2 lỗi phát hiện khi đo: lệnh cấp chưa trả chứng từ chỉ tải 30 ngày gần nhất; lỗi mở hồ sơ container (lọc lệnh đổi cont). Máy đo: Supabase local trên Docker máy cá nhân — máy chủ thật nhanh hơn, mạng 4G chậm hơn |

---

## 9. NHẬT KÝ VẬN HÀNH

| Ngày | Việc | Người làm | Kết quả |
|---|---|---|---|
| | | | |
