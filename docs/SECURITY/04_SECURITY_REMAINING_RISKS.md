# 04 — Rủi ro còn lại

| Mã | Mức | Lý do chưa xử lý | Phương án tiếp theo | Ai quyết |
|---|---|---|---|---|
| SEC-005 | HIGH | Đổi luồng xác thực (quy định phải xin duyệt) | Database chặn tài khoản `must_change_password` gọi RPC / đọc dữ liệu; `staff_password_changed` chỉ xóa cờ khi hash mật khẩu đã đổi thật. Viết migration + pgTAP + test luồng đăng nhập. | Người dùng duyệt |
| SEC-006 | MEDIUM | Trái DEC-153 (mật khẩu độ dài tùy ý) | Tối thiểu 8 ký tự (ít nhất cho Admin / Văn phòng / Kế toán); bật rate limit + CAPTCHA Supabase Auth | Người dùng quyết |
| SEC-007 | LOW | Cần cài / nâng gói (quy định phải xin phép); `jspdf` 4.2.1 là bản breaking | Nâng `jspdf`, `dompurify`; test PDF giám định + Xuất PDF; `exceljs` theo dõi bản mới | Người dùng đồng ý cài gói |
| SEC-008 (phần còn lại) | LOW | CSP đầy đủ dễ chặn Supabase / ảnh blob nếu chưa thử | Bật `Content-Security-Policy-Report-Only` trên staging, xem báo lỗi rồi mới bật thật | Agent làm được |
| SEC-009 | LOW | Thay đổi nhỏ, cần đối chiếu đường dẫn ảnh thực tế | Ràng buộc `name` theo mẫu `yyyy/mm/<mã>-…` trong policy upload | Agent làm được |
| SEC-010 | LOW | Ảnh hưởng nhỏ | Thêm kiểm nhân viên đang hoạt động vào 2 hàm chỉ-đọc | Agent làm được |
| SEC-011 | INFO | Cần xem cấu hình Supabase thật | Người dùng kiểm tra lịch `purge-expired-photos` đã tắt (DEC-176); so khóa hằng thời gian | Người dùng kiểm tra |
| SEC-013 | INFO | Chưa có CI | GitHub Actions: `npm ci && npm test && npm run build`, `npm audit --omit=dev --audit-level=high`, gitleaks; pgTAP trên Supabase local | Người dùng duyệt |
| — | — | CHƯA ĐƯỢC XÁC MINH | Supabase Dashboard → Advisors → Security; Auth → Rate limits; Vercel → Members / Env; GitHub → Branch protection `main` | Người dùng tự xem |
