# 02 — Báo cáo kiểm toán bảo mật (2026-12-07)

Phạm vi: `01_SECURITY_AUDIT_SCOPE.md`. Phương pháp: đọc code + quét catalog Postgres + **tấn công thật** trên database
dựng từ đủ 48 migration (container `public.ecr.aws/supabase/postgres:17.12.0.002` riêng, không đụng project thật), `npm audit`,
quét secret toàn bộ lịch sử Git. Không ghi giá trị khóa / dữ liệu cá nhân.

## Tổng hợp

| Mức | Số lượng | Đã sửa (trong repo) | Còn lại |
|---|---|---|---|
| CRITICAL | 1 | 1 | 0 |
| HIGH | 2 | 2 | 0 |
| MEDIUM | 2 | 2 | 0 |
| LOW | 5 | 5 | 0 (+ phần còn lại SEC-006/007/008, 7 CVE moderate qua `exceljs`) |
| INFO | 4 | 0 | 4 |

> "Đã sửa" ở tầng database = đã có migration `20261207000001_security_hardening.sql` + test; **có hiệu lực trên Supabase sau khi người dùng chạy `supabase db push`**.

## Chi tiết

### SEC-001 — CRITICAL — Nhân viên bất kỳ khóa / mở / đổi tên tài khoản khác qua view `staff_directory`
- **Vị trí:** `supabase/migrations/20261027000005_rls_foundation.sql` (tạo view sau lệnh `revoke insert, update, delete … on all tables`).
- **Nguyên nhân gốc:** view tự cập nhật được (simple view), chủ sở hữu `postgres` (BYPASSRLS) → ghi xuyên RLS bảng `staff`; view tạo **sau** lệnh thu hồi nên giữ quyền ghi mặc định Supabase cấp cho `authenticated`.
- **Khai thác:** nhân viên Vệ sinh đăng nhập → `PATCH /rest/v1/staff_directory?staff_code=eq.<Admin>` body `{"is_active":false}`. Đã tái hiện: Admin bị đổi tên `HACKED` + khóa. Cũng mở lại được tài khoản người đã nghỉ (khôi phục quyền cũ của họ).
- **Ảnh hưởng:** khóa toàn bộ Admin (mất quản trị), khôi phục tài khoản đã thu hồi, giả mạo tên trên mọi chứng từ / nhật ký.
- **Khắc phục:** thu hồi INSERT/UPDATE/DELETE/TRUNCATE/REFERENCES/TRIGGER trên view; test catalog "authenticated không ghi thẳng bảng / view nào".

### SEC-002 — HIGH — Đọc nhật ký thao tác / lịch sử vị trí xuyên RLS qua partition
- **Vị trí:** `audit_logs_*`, `location_history_*` (tạo bởi `ensure_audit_partition` / `ensure_location_partition`).
- **Nguyên nhân gốc:** Postgres chỉ áp policy của bảng cha khi truy vấn bảng cha; partition không bật RLS và vẫn có quyền SELECT mặc định.
- **Khai thác (đã tái hiện):** tài khoản đăng nhập bất kỳ — kể cả **không phải nhân viên** hoặc **đã bị khóa** — `GET /rest/v1/audit_logs_2026_12` đọc toàn bộ nhật ký (MST, email khách, nội dung thao tác) dù policy cha chỉ cho Quản lý. `location_history_*` tạo sau migration nền còn cấp SELECT cho **anon**.
- **Khắc phục:** bật RLS + thu hồi quyền mọi partition hiện có; hàm tạo partition tự khóa partition mới (`lock_partition`). Bảng cha giữ nguyên policy — báo cáo / Quản lý không đổi.

### SEC-003 — MEDIUM — Default privileges vẫn cấp SELECT cho anon trên bảng mới
- **Nguyên nhân gốc:** `alter default privileges … revoke insert, update, delete, truncate … from anon` — thiếu SELECT. Bảng tạo sau đó (`container_events`, `container_iso_codes`, partition…) anon có SELECT; hiện chỉ RLS chặn → quên bật RLS ở một bảng là lộ ra internet bằng khóa anon công khai.
- **Khắc phục:** thu hồi mọi quyền bảng / sequence của anon + default privileges.

### SEC-004 — LOW — anon gọi được 7 hàm ngoài danh sách
- `catalog_code_assign`, `partner_code_assign`, `containers_aems_repair_guard`, `gate_in_survey_size_guard` (trigger — không gọi trực tiếp được), `maersk_line_codes`, `cedex_text_array`, `release_photo_lines` (trả mã cấu hình).
- **Khắc phục:** thu hồi từ PUBLIC/anon (cấp lại `authenticated` nếu đang dùng); test khóa "anon chỉ gọi đúng 5 hàm trang hóa đơn". Hàm của extension `pg_trgm` bỏ qua (do extension sở hữu, hàm tính chuỗi).

### SEC-005 — HIGH — "Bắt buộc đổi mật khẩu lần đầu" chỉ kiểm ở giao diện — **ĐÃ SỬA** (người dùng duyệt, DEC-222)
- **Vị trí:** `src/app/RemoteApp.tsx:49` (chỉ chặn giao diện); `staff_password_changed()` (`20261027000004_catalog_staff_rpc.sql:267`) xóa cờ mà **không kiểm mật khẩu đã đổi thật**; `is_active_staff` / `assert_permission` không xét `must_change_password`.
- **Khai thác:** tài khoản mới / vừa đặt lại có mật khẩu `123456`, tên đăng nhập đoán được (`tuan.lv`, DEC-143). Người ngoài gọi thẳng Supabase Auth bằng khóa anon → đăng nhập → gọi mọi RPC theo vai trò của nạn nhân, hoặc gọi `staff_password_changed` để tắt cờ.
- **Đã sửa** (migration `20261207000002_force_password_change`, test `0038`, `supabase/functions/_shared/auth.ts`): (1) `is_active_staff` / `current_staff` coi tài khoản `must_change_password = true` là chưa hoạt động (trừ RPC đổi mật khẩu); (2) `staff_password_changed` chỉ xóa cờ khi hash mật khẩu trong `auth.users` khác hash lúc tạo / đặt lại. Ảnh hưởng: không đổi trải nghiệm người dùng đi đúng luồng giao diện.

### SEC-006 — MEDIUM — Chính sách mật khẩu yếu (DEC-153: độ dài tùy ý) — **ĐÃ SỬA**: tối thiểu 6 ký tự (người dùng chọn, DEC-222)
- Mật khẩu 1 ký tự hợp lệ (frontend ghép `::matran` để vượt giới hạn 6 ký tự của Supabase). Chống dò chỉ dựa vào rate limit mặc định của Supabase Auth.
- **Đã sửa:** `validateNewPassword` chặn < 6 ký tự (chỉ kiểm ở client vì Supabase chỉ thấy mật khẩu đã ghép `::matran`). Khuyến nghị thêm: bật rate limit + CAPTCHA Supabase Auth.

### SEC-007 — LOW — Thư viện có CVE: `jspdf ≤4.2.0` (critical), `dompurify ≤3.4.18` (high, đi kèm jspdf), `glob`/`uuid` (moderate, qua `exceljs`)
- **Đánh giá thực tế:** app chỉ dùng `jsPDF.addImage` với ảnh JPEG/PNG do app tạo (`src/components/inspectionPdf.ts`, `printNow.ts`); không dùng AcroForm, `addJS`, `html()`, giải mã BMP/GIF, không chạy ở Node → các đường khai thác không chạm tới. `exceljs` chỉ ghi file.
- **Đã sửa** (người dùng đồng ý): `jspdf` 3.0.4 → 4.2.1, `dompurify` 3.4.17 → 3.5.1; `npm audit --omit=dev` còn 0 critical / 0 high. Test `tests/pdf-lib.test.ts` kiểm đúng các hàm app dùng. Còn 7 moderate qua `exceljs` (`glob`, `uuid` — đường chạy Node / tham số không dùng; "sửa" tự động sẽ hạ `exceljs` xuống 3.4.0 nên không làm).

### SEC-008 — LOW — Thiếu header bảo mật HTTP — **ĐÃ SỬA một phần**
- Thêm `vercel.json`: `X-Content-Type-Options`, `X-Frame-Options: SAMEORIGIN` + CSP `frame-ancestors 'self'` (chống clickjacking từ trang ngoài; cho phép khung xem mobile của chính app — 2026-12-08, trước là DENY / 'none' làm khung xem mobile báo "từ chối kết nối"), `Referrer-Policy`, `Permissions-Policy` (chỉ camera cho chính trang), HSTS.
- Chưa đặt CSP đầy đủ (`script-src`/`connect-src`) — cần chạy thử trên staging trước để không chặn Supabase / ảnh blob.

### SEC-009 — LOW — Upload ảnh không ràng buộc đường dẫn — **ĐÃ SỬA** (migration `20261207000004`, test `0040`)
- Policy `door_photos_upload` / `repair_photos_upload` chỉ kiểm bucket + quyền. Không có policy UPDATE/DELETE nên **không ghi đè / xóa** được ảnh có sẵn; rủi ro: chiếm trước tên file / rác kho. Giới hạn dung lượng + MIME đã đặt ở bucket.

### SEC-010 — LOW — Hàm chỉ-đọc không kiểm nhân viên đang hoạt động — **ĐÃ SỬA** (migration `20261207000003`, test `0039`)
- `gate_in_container_conflict`, `receipt_invoice_status` (security definer) — tài khoản đã khóa còn token hợp lệ (≤1 giờ) gọi được, lộ mã hồ sơ / vị trí 1 container. Đề xuất thêm `assert` nhân viên đang hoạt động.

### SEC-011 — INFO — Edge Function
- CORS `*` (có kiểm JWT + Admin → rủi ro thấp). `purge-expired-photos` so khóa bằng `!==` (không hằng thời gian) và **trái DEC-176 "ảnh không tự xóa"** nếu còn lịch chạy — cần người dùng xác nhận đã tắt lịch trên Supabase. Lỗi DB trả nguyên `error.message` cho Admin.

### SEC-012 — INFO — Trang `#/hoa-don`
- Mã bảo mật 12 ký tự từ `gen_random_bytes` (≈71 bit, lấy mẫu không lệch) → dò mã không khả thi. Vẫn nên bật rate limit API của Supabase.

### SEC-013 — INFO — Không có CI kiểm tra trước khi deploy
- Vercel build thẳng từ nhánh; không có bước `npm test` / pgTAP / `npm audit` / gitleaks.

### SEC-014 — INFO — Secret
- Quét toàn bộ lịch sử Git (JWT `eyJ…`, `sb_secret_`, private key, AWS key): **không có khóa thật**. `.env*` bị `.gitignore`. Frontend chỉ dùng khóa anon. Service role chỉ trong Edge Function.

## Đã kiểm tra, không thấy lỗi
- 89 RPC cấp cho `authenticated`: đều gọi `assert_permission` / `assert_admin` / `current_staff` hoặc chỉ đọc (xem SEC-010).
- Mọi hàm `security definer` khóa `search_path` (test catalog).
- RLS bật ở mọi bảng thường; dữ liệu thanh toán giới hạn `RECEIPT_VIEW` / `PAYMENT_CONFIRM`; CCCD nhân viên chỉ Admin + chính chủ (DEC-191).
- Hàm nội bộ nhận `p_actor_id` (`register_staff`, `mark_password_reset`, `apply_succeeded_tx`, `complete_gate_in`…) không cấp cho client.
- Webhook ngân hàng `bank_transfer_callback`: đã thu hồi quyền — chưa mở ra ngoài.
- Frontend: không `dangerouslySetInnerHTML` / `innerHTML` / `eval`; `window.open` chỉ mở blob PDF do app tạo.

## CHƯA ĐƯỢC XÁC MINH
- Cấu hình thật của Supabase staging / production (Auth rate limit, Security Advisor, lịch `purge-expired-photos`, secrets).
- Vercel (quyền deploy, biến môi trường), GitHub (branch protection, collaborator, lịch sử PR).
- Policy Storage chạy trên dịch vụ Storage thật (môi trường thử dùng bảng `storage.objects` giả lập).
