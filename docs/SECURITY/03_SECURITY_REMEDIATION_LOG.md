# 03 — Nhật ký khắc phục

| Mã | Mức | File thay đổi | Giải pháp | Trạng thái |
|---|---|---|---|---|
| SEC-001 | CRITICAL | `supabase/migrations/20261207000001_security_hardening.sql` | Thu hồi mọi quyền ghi trên view `staff_directory` (giữ SELECT cho nhân viên) | Đã viết + test local. **Chờ người dùng `supabase db push`** |
| SEC-002 | HIGH | như trên | `lock_partition()`: bật RLS + thu hồi quyền mọi partition `audit_logs_*` / `location_history_*`; `ensure_*_partition` tự khóa partition mới | như trên |
| SEC-003 | MEDIUM | như trên | `revoke all` bảng / sequence từ anon + default privileges | như trên |
| SEC-004 | LOW | như trên | Thu hồi EXECUTE từ PUBLIC / anon cho hàm ngoài 5 hàm trang hóa đơn (cấp lại authenticated nếu đang dùng); default privileges cho hàm | như trên |
| SEC-008 | LOW | `vercel.json` | Header chống clickjacking / MIME sniffing / referrer / quyền thiết bị / HSTS | Có hiệu lực khi Vercel deploy |
| SEC-005 | HIGH | `supabase/migrations/20261207000002_force_password_change.sql`, `supabase/functions/_shared/auth.ts`, 35 file pgTAP (tắt cờ cho nhân viên giả lập) | Database coi tài khoản chưa đổi mật khẩu là chưa hoạt động; tắt cờ chỉ khi hash mật khẩu đã đổi (`staff_password_baseline`); Edge Function chặn Admin chưa đổi | Test `0038` 12/12. **Chờ `db push` + deploy lại Edge Function** |
| SEC-006 | MEDIUM | `src/services/authPassword.ts`, `LoginScreen.tsx`, `tests/auth.test.tsx` | Mật khẩu mới ≥ 6 ký tự (DEC-222) | Có hiệu lực khi deploy frontend |
| SEC-007 | LOW | `package.json`, `package-lock.json`, `tests/pdf-lib.test.ts` | `jspdf` 4.2.1, `dompurify` 3.5.1 | 0 critical / 0 high |
| SEC-010 | LOW | `supabase/migrations/20261207000003_readonly_rpc_active_staff.sql`, test `0039` | `gate_in_container_conflict` / `receipt_invoice_status` từ chối người đăng nhập không phải nhân viên đang hoạt động; gọi nội bộ không phiên giữ nguyên | Test `0039` 6/6. **Chờ `db push`** |
| SEC-009 | LOW | `supabase/migrations/20261207000004_storage_path_constraint.sql`, test `0040`, `0005_ops` (đường dẫn thử hợp lệ) | Policy upload `door-photos` / `repair-photos` chỉ nhận đúng mẫu đường dẫn `photo.ts` (thư mục ngày, ký tự an toàn, `.jpg`); quyền giữ nguyên | Test `0040` 7/7. **Chờ `db push`** |
| SEC-008 (tiếp) | LOW | `vercel.json` | Thêm `Content-Security-Policy-Report-Only` đầy đủ (self + Supabase + Google Fonts + ảnh mẫu) — chỉ báo lỗi ở Console, **không chặn**. Xem staging ổn rồi mới đổi sang `Content-Security-Policy` | Chờ người dùng thử staging |
| SEC-013 | INFO | `.github/workflows/ci-main.yml`, `.gitleaksignore` | CI **chỉ khi PR / push vào `main`** (develop không chạy — người dùng chọn): test + build + `npm audit` high, gitleaks toàn lịch sử, pgTAP trên Supabase local trong máy CI. gitleaks chạy thử local: sạch (1 báo nhầm tên khóa localStorage đã bỏ qua) | Người dùng bật Require status checks cho `main` |
| — | — | `supabase/tests/0037_security_hardening.test.sql` | 14 kiểm tra: 7 quét catalog (chặn tái phát) + 7 tấn công thật bằng `authenticated` / `anon` | Pass |

Migration không xóa / sửa dữ liệu, chạy lại nhiều lần an toàn, không đổi giao diện hay nghiệp vụ.
