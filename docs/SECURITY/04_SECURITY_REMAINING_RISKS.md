# 04 — Rủi ro còn lại

| Mã | Mức | Lý do chưa xử lý | Phương án tiếp theo | Ai quyết |
|---|---|---|---|---|
| SEC-006 (phần còn lại) | LOW | Độ dài tối thiểu chỉ kiểm ở client (Supabase chỉ thấy mật khẩu đã ghép `::matran`) | Bật rate limit + CAPTCHA Supabase Auth | Người dùng (Dashboard) |
| SEC-007 (phần còn lại) | LOW | 7 CVE moderate qua `exceljs` (`glob`, `uuid`) — không có bản sửa không hạ cấp | Theo dõi `exceljs` bản mới; `npm audit` mỗi tháng | Agent |
| SEC-008 (phần còn lại) | LOW | CSP đầy đủ dễ chặn Supabase / ảnh blob nếu chưa thử | Bật `Content-Security-Policy-Report-Only` trên staging, xem báo lỗi rồi mới bật thật | Agent làm được |
| SEC-009 | LOW | Thay đổi nhỏ, cần đối chiếu đường dẫn ảnh thực tế | Ràng buộc `name` theo mẫu `yyyy/mm/<mã>-…` trong policy upload | Agent làm được |
| SEC-010 | LOW | Ảnh hưởng nhỏ | Thêm kiểm nhân viên đang hoạt động vào 2 hàm chỉ-đọc | Agent làm được |
| SEC-011 | INFO | Cần xem cấu hình Supabase thật | Người dùng kiểm tra lịch `purge-expired-photos` đã tắt (DEC-176); so khóa hằng thời gian | Người dùng kiểm tra |
| SEC-013 | INFO | Chưa có CI | GitHub Actions: `npm ci && npm test && npm run build`, `npm audit --omit=dev --audit-level=high`, gitleaks; pgTAP trên Supabase local | Người dùng duyệt |
| — | — | CHƯA ĐƯỢC XÁC MINH | Supabase Dashboard → Advisors → Security; Auth → Rate limits; Vercel → Members / Env; GitHub → Branch protection `main` | Người dùng tự xem |
