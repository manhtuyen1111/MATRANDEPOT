# 03 — Nhật ký khắc phục

| Mã | Mức | File thay đổi | Giải pháp | Trạng thái |
|---|---|---|---|---|
| SEC-001 | CRITICAL | `supabase/migrations/20261207000001_security_hardening.sql` | Thu hồi mọi quyền ghi trên view `staff_directory` (giữ SELECT cho nhân viên) | Đã viết + test local. **Chờ người dùng `supabase db push`** |
| SEC-002 | HIGH | như trên | `lock_partition()`: bật RLS + thu hồi quyền mọi partition `audit_logs_*` / `location_history_*`; `ensure_*_partition` tự khóa partition mới | như trên |
| SEC-003 | MEDIUM | như trên | `revoke all` bảng / sequence từ anon + default privileges | như trên |
| SEC-004 | LOW | như trên | Thu hồi EXECUTE từ PUBLIC / anon cho hàm ngoài 5 hàm trang hóa đơn (cấp lại authenticated nếu đang dùng); default privileges cho hàm | như trên |
| SEC-008 | LOW | `vercel.json` | Header chống clickjacking / MIME sniffing / referrer / quyền thiết bị / HSTS | Có hiệu lực khi Vercel deploy |
| — | — | `supabase/tests/0037_security_hardening.test.sql` | 14 kiểm tra: 7 quét catalog (chặn tái phát) + 7 tấn công thật bằng `authenticated` / `anon` | Pass |

Migration không xóa / sửa dữ liệu, chạy lại nhiều lần an toàn, không đổi giao diện hay nghiệp vụ.
