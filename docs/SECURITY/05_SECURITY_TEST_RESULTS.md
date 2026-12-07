# 05 — Kết quả kiểm thử

Môi trường: container Postgres riêng `public.ecr.aws/supabase/postgres:17.12.0.002` (cổng 55432, xóa sau khi chạy) — áp đủ migration của repo.
`auth.uid()` thay bằng bản giống Supabase thật (đọc `request.jwt.claims`); `storage.buckets/objects` là bảng giả lập tối thiểu.

## 1. Tấn công thủ công (trước khi sửa)

| Kịch bản | Kết quả trước | Sau |
|---|---|---|
| Nhân viên Vệ sinh `UPDATE staff_directory SET is_active=false, full_name='HACKED'` cho Admin | **Thành công** (Admin bị khóa) | Bị từ chối `42501` |
| Nhân viên Vệ sinh đọc `audit_logs` (bảng cha) | 0 dòng (đúng) | 0 dòng |
| Nhân viên Vệ sinh đọc `audit_logs_2026_12` (partition) | **Đọc được** | Bị từ chối `42501` |
| Tài khoản đã khóa đọc partition nhật ký | **Đọc được** | Bị từ chối |
| Tài khoản đăng nhập không phải nhân viên đọc partition nhật ký | **Đọc được** | Bị từ chối |
| anon có quyền SELECT `location_history_*` | **Có** (không RLS) | Không |
| Quản lý đọc nhật ký qua bảng cha | Được | Được (không hồi quy) |

## 2. pgTAP toàn bộ (`supabase/tests/*.test.sql`, 37 file, 461 assertion)

| Lần chạy | Hỏng |
|---|---|
| 48 migration (trước sửa) | 11 — gồm **10/14 của `0037_security_hardening`** (lỗ hổng có thật) + 2 lỗi môi trường bên dưới |
| 49 migration (sau sửa SEC-001→004) | 1 assertion + 1 lỗi môi trường — **chỉ lỗi môi trường**, `0037` pass 14/14 |
| 50 migration (thêm SEC-005), 38 file / 473 assertion | 1 assertion + 1 lỗi môi trường — **chỉ lỗi môi trường**, `0038` pass 12/12 |
| 51 migration (thêm SEC-010), 39 file / 479 assertion | 1 assertion + 1 lỗi môi trường — **chỉ lỗi môi trường**, `0039` pass 6/6 |
| 52 migration (thêm SEC-009), 40 file / 486 assertion, `storage.objects` giả lập cấp INSERT cho authenticated như Storage thật | **0 assertion hỏng**; chỉ `0016_db_health` lỗi cột `metadata` (môi trường) |

Lỗi môi trường (có cả trước và sau, không liên quan bản sửa): `0005_ops` #11 và `0016_db_health` cần dịch vụ Storage thật
(`storage.objects` giả lập thiếu quyền / cột `metadata`). Chạy trên Supabase local đầy đủ (`supabase test db`) để xác nhận.

## 3. Ứng dụng
- `npm test`: 361 pass / 14 skipped (gồm `tests/pdf-lib.test.ts` cho jsPDF 4 và kiểm độ dài mật khẩu).
- `npm run build`: pass.
- `npm audit --omit=dev`: trước 1 critical / 1 high / 7 moderate → sau **0 critical / 0 high** / 7 moderate (qua `exceljs`).

## 4. Secret scanning
- `git log --all -G` các mẫu `eyJ[...]{20,}\.`, `sb_secret_`, `-----BEGIN`, `AKIA…`: 0 khóa thật (chỉ chữ hướng dẫn trong tài liệu).
