# Checklist chuyển sang PRODUCTION (chạy thật)

> Người làm: **người dùng** (agent không có quyền vào project Supabase / Vercel / GitHub thật). Tích ☐ → ☑ khi xong.
> Nguyên tắc: **staging để thử, production chỉ chạy thật** — project Supabase **riêng**, tạo mới sạch; không copy dữ liệu thử sang.
> Chi tiết kỹ thuật: `supabase/README.md`, `docs/HUONG_DAN_DB_DEVELOP.md`, `docs/EDI_SEND_SETUP.md`, `docs/SECURITY/`.

## A. Trước ngày chuyển (trên staging)

- ☐ Test đủ các luồng trên staging: Hạ vỏ → Văn phòng → Xe nâng → Trả chứng từ; Cấp vỏ; Nhập / Xuất tàu; Báo giá → Sửa chữa; Phiếu thu, công nợ, hủy / sửa sai.
- ☐ EDI chạy song song 1–2 ngày khớp file app cũ (`docs/EDI_SEND_SETUP.md` bước 5).
- ☐ Chốt danh sách Danh mục thật: hãng tàu, khách hàng, biểu giá, Size / Type, Phân loại, khu / dãy vị trí, tổ sửa chữa, công ty (thông tin in phiếu), tài khoản ngân hàng.
- ☐ Chốt danh sách nhân viên + vai trò (ai là Admin — **càng ít càng tốt**).
- ☐ Chuẩn bị file Excel **tồn vỏ đầu kỳ** (10 cột — `docs/IMPORT_TON_VO_BAN_DAU.md`), thử import trên staging trước.
- ☐ Chọn **ngày / giờ chốt sổ** (thời điểm ngưng app cũ, bắt đầu app mới).

## B. Tạo project Supabase production

- ☐ supabase.com → New project, vùng **Singapore**, đặt tên `matrandepot - production`. Mật khẩu database: lưu nơi an toàn (không gửi agent, không để trong Git).
- ☐ **Gói Pro + bật PITR** (sao lưu khôi phục theo thời điểm — DEC-152). Bản Free không đủ cho dữ liệu thật.
- ☐ **Authentication → Sign In / Providers → Email:** tắt *Confirm email*; **tắt *Allow new users to sign up*** (tài khoản chỉ Admin tạo).
- ☐ **Authentication → Attack Protection:** bật **CAPTCHA**; **Rate limits:** giảm số lần đăng nhập sai cho phép.
- ☐ Ghi lại: Project URL, khóa **anon** (cho app), khóa **service_role** dạng JWT (chỉ cho Vault — **không bao giờ** đưa vào app / Git / chat).

## C. Database

- ☐ Máy tính: `npx supabase link --project-ref <mã-project-production>` → kiểm tra dòng *Target* hiện đúng **production** trước mọi lệnh.
- ☐ `npx supabase db push --remote` — chạy toàn bộ migration (đã thử trên staging).
- ☐ `npx supabase migration list --remote` — cột local / remote khớp hết.
- ☐ Tạo Admin đầu tiên: Authentication → Users → Add user (`admin@matrandepot.local`, mật khẩu **dài, riêng** + `::matran`, Auto Confirm) → SQL Editor chạy `supabase/test-data/02_admin_dau_tien.sql`.
- ☐ **KHÔNG** chạy `01_danh_muc_test.sql` (dữ liệu test) trên production.
- ☐ Supabase → **Advisors → Security / Performance**: không còn cảnh báo đỏ (có thì gửi agent).
- ☐ **Sau khi chạy xong:** `npx supabase link` lại về **staging** để lần sau không chạy nhầm lên production.

## D. Edge Function + bí mật + lịch chạy

- ☐ `npx supabase functions deploy admin-create-staff admin-reset-password edi-send` (đang link production).
- ☐ Bí mật: `npx supabase secrets set EDI_MSK_SFTP_PASSWORD=…` (hoặc `EDI_MSK_SFTP_KEY`).
- ☐ **Database → Vault:** thêm `project_url`, `service_role_key` (JWT `eyJ…`).
- ☐ Lịch EDI (SQL Editor): `cron.schedule('matran-edi-send', '*/5 * * * *', …)` — câu đầy đủ ở `supabase/README.md`.
- ☐ **Không** đặt lịch `purge-expired-photos` (ảnh không tự xóa — DEC-176).

## E. Ứng dụng (Vercel) + GitHub

- ☐ GitHub: tạo Pull Request `develop` → `main`, xem lại, merge. **Bảo vệ nhánh `main`:** bắt buộc qua PR, cấm force push.
- ☐ Vercel: project / môi trường **Production** build từ nhánh **`main`**, biến môi trường:
  `VITE_SUPABASE_URL` = URL production · `VITE_SUPABASE_ANON_KEY` = khóa anon production · **`VITE_APP_ENV=production`** (tắt chế độ Demo).
  Kiểm tra **không có** khóa service_role trong biến môi trường.
- ☐ Tên miền riêng (nếu có) → Vercel Domains; HTTPS tự bật.
- ☐ Vercel → Settings → Members: chỉ người cần thiết.
- ☐ Mở app production → F12 → Console: không có lỗi `Content-Security-Policy` → báo agent bật CSP chặn thật (SEC-008).
- ☐ Staging giữ nguyên để thử các bản sau (luôn thử staging trước rồi mới merge `main`).

## F. Dữ liệu thật (trước giờ chốt sổ)

- ☐ Admin đăng nhập app production → nhập Danh mục thật (mục A).
- ☐ Danh mục → Vị trí: các khu + số dãy thật (DEC-238).
- ☐ User - Role: tạo nhân viên + vai trò; Lái xe gán xe (đầu kéo / rơ moóc). Mỗi người đổi mật khẩu lần đầu.
- ☐ EDI: Cài đặt chung → EDI hãng tàu → Thiết lập SFTP → **Thử kết nối** (chưa bật Tự động gửi — file tạo tay sẽ **không** tự gửi, DEC-244).

## G. Ngày chốt sổ

- ☐ Ngưng nhập trên app cũ; xuất tồn vỏ cuối cùng → **Import tồn đầu kỳ** (Admin) → đối chiếu số lượng.
- ☐ Bật **Tự động gửi EDI** ở app mới **và tắt EDI app cũ cùng lúc**.
- ☐ Ngày đầu: theo dõi sát — Điều hành → EDI Maersk: Danh sách file không có LỖI / không có khung đỏ "quá 2 giờ", tab **Đối chiếu** không còn lượt chưa gửi (DEC-244); phiếu thu / công nợ khớp; nhân viên hiện trường dùng được trên điện thoại.
- ☐ Kế hoạch quay lại: giữ app cũ sẵn sàng 1–2 tuần; sự cố nặng → dùng lại app cũ, báo agent.

## H. Vận hành định kỳ

- ☐ Mỗi tháng: xem nhật ký kiểm toán (thao tác lạ), danh sách Admin / nhân viên còn làm (khóa người nghỉ), Supabase Advisors; agent chạy `npm audit`.
- ☐ Mỗi quý: **diễn tập khôi phục** sao lưu vào staging, đếm số hồ sơ / phiếu thu khớp (`docs/DATABASE_PLATFORM_ADVICE.md`).
- ☐ Mọi thay đổi database sau này: viết migration mới → thử staging → sao lưu thủ công production → `db push` production.
- ☐ Nghi lộ khóa / mật khẩu: đổi ngay (Supabase → API Keys rotate; mật khẩu SFTP; mật khẩu Admin) rồi báo agent cập nhật.
