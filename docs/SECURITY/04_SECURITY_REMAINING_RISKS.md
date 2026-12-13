# 04 — Rủi ro còn lại

| Mã | Mức | Lý do chưa xử lý | Phương án tiếp theo | Ai quyết |
|---|---|---|---|---|
| SEC-006 (phần còn lại) | LOW | Độ dài tối thiểu chỉ kiểm ở client (Supabase chỉ thấy mật khẩu đã ghép `::matran`) | Bật rate limit + CAPTCHA Supabase Auth | Người dùng (Dashboard) |
| SEC-007 (phần còn lại) | LOW | 7 CVE moderate qua `exceljs` (`glob`, `uuid`) — không có bản sửa không hạ cấp | Theo dõi `exceljs` bản mới; `npm audit` mỗi tháng | Agent |
| SEC-012 (2026-12-13) | LOW | `unzipper` ≤0.12.4 (HIGH — Zip Slip, ghi file ra ngoài thư mục khi GIẢI NÉN VÀO Ổ ĐĨA) qua `exceljs@4.4.0`. App chỉ đọc Excel **trong bộ nhớ trình duyệt** (import tồn đầu kỳ / CEDEX), không giải nén ra ổ đĩa → **không khai thác được** trong cách dùng hiện tại. `npm audit fix --force` hạ exceljs về 1.7.0 (hỏng chức năng) — không làm | Theo dõi bản exceljs mới; không dùng exceljs ở máy chủ (Edge Function) để giải nén file | Agent |
| SEC-013 (2026-12-13) | INFO | Rà lại các phần thêm sau 2026-12-07: Lái xe (DEC-236), EDI (DEC-240 — bảng `edi_files` / `edi_settings` có RLS, ghi chỉ qua RPC, hàm máy chủ chỉ `service_role`, mật khẩu SFTP chỉ ở secrets), refunds, vị trí — **không thấy bảng thiếu RLS / hàm cấp cho anon mới**. Hàm cho anon chỉ có cổng hóa đơn (`invoice_*`, cần mã bí mật 12 ký tự sinh bằng crypto) | Giữ quy tắc: bảng mới phải bật RLS + test pgTAP | Agent |
| SEC-008 (phần còn lại) | LOW | CSP đang ở chế độ Report-Only | Mở staging, F12 → Console xem lỗi `Content-Security-Policy`; không có lỗi thì đổi tên header thành `Content-Security-Policy` | Người dùng thử, Agent đổi |
| SEC-011 | INFO | Cần xem cấu hình Supabase thật | Người dùng kiểm tra lịch `purge-expired-photos` đã tắt (DEC-176); so khóa hằng thời gian | Người dùng kiểm tra |
| — | — | CHƯA ĐƯỢC XÁC MINH | Supabase Dashboard → Advisors → Security; Auth → Rate limits; Vercel → Members / Env; GitHub → Branch protection `main` | Người dùng tự xem |
