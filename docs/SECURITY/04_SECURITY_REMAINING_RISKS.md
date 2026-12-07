# 04 — Rủi ro còn lại

| Mã | Mức | Lý do chưa xử lý | Phương án tiếp theo | Ai quyết |
|---|---|---|---|---|
| SEC-006 (phần còn lại) | LOW | Độ dài tối thiểu chỉ kiểm ở client (Supabase chỉ thấy mật khẩu đã ghép `::matran`) | Bật rate limit + CAPTCHA Supabase Auth | Người dùng (Dashboard) |
| SEC-007 (phần còn lại) | LOW | 7 CVE moderate qua `exceljs` (`glob`, `uuid`) — không có bản sửa không hạ cấp | Theo dõi `exceljs` bản mới; `npm audit` mỗi tháng | Agent |
| SEC-008 (phần còn lại) | LOW | CSP đang ở chế độ Report-Only | Mở staging, F12 → Console xem lỗi `Content-Security-Policy`; không có lỗi thì đổi tên header thành `Content-Security-Policy` | Người dùng thử, Agent đổi |
| SEC-011 | INFO | Cần xem cấu hình Supabase thật | Người dùng kiểm tra lịch `purge-expired-photos` đã tắt (DEC-176); so khóa hằng thời gian | Người dùng kiểm tra |
| — | — | CHƯA ĐƯỢC XÁC MINH | Supabase Dashboard → Advisors → Security; Auth → Rate limits; Vercel → Members / Env; GitHub → Branch protection `main` | Người dùng tự xem |
