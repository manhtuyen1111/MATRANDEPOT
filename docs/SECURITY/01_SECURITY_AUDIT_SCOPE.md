# 01 — Phạm vi kiểm toán bảo mật (Discovery)

Ngày khảo sát: 2026-12-07 • Nhánh: `develop` • Người thực hiện: Claude Code (kiểm toán độc lập, không mặc định các lần rà trước là đủ).
Tài liệu này **không** chứa giá trị khóa / mật khẩu thật.

## 1. Kiến trúc

| Thành phần | Công nghệ | Ghi chú bảo mật |
|---|---|---|
| Frontend | React 19 + TS + Vite, PWA (`public/sw.js`) | Deploy Vercel (`develop` → bản xem thử). Không có `vercel.json` → chưa đặt header bảo mật (CSP, X-Frame-Options…). |
| Chế độ Demo | localStorage (`matran_depot_erp_state_v15`) | Không có dữ liệu thật; kiểm tra quyền ở `src/services/`. Không phải ranh giới bảo mật. |
| Chế độ database | Supabase (Postgres + Auth + Storage), khóa **anon** ở frontend (`src/lib/supabase.ts`, `src/lib/env.ts`) | **Ranh giới bảo mật thật = database** (RLS + RPC `security definer` + `assert_permission`). |
| Edge Functions | `supabase/functions/` — `admin-create-staff`, `admin-reset-password`, `purge-expired-photos`, `_shared/auth.ts` | Dùng `SUPABASE_SERVICE_ROLE_KEY` từ môi trường Supabase (không có trong repo). |
| Storage | bucket riêng tư `door-photos` (≤1 MB, jpeg/webp), `repair-photos` (≤200 KB, jpeg) | Đọc: nhân viên đang hoạt động; ghi: theo quyền; không có policy update/delete. |
| Trang công khai | `#/hoa-don` — khách yêu cầu xuất hóa đơn bằng mã bảo mật 12 ký tự | 5 RPC cấp cho `anon`: `invoice_portal_lookup`, `invoice_submit_request`, `invoice_submit_group`, `invoice_cancel_group`, `invoice_portal_company`. |
| Tích hợp ngoài | VietQR (tạo chuỗi QR phía client, không gọi API), API hãng tàu / EDI CODECO / eEIR (bản chạy thử, chưa gửi), SePay (chưa làm) | `bank_transfer_callback` đã thu hồi quyền gọi — chưa có webhook công khai. |
| CI/CD | **Không có** `.github/workflows`; Vercel tự build theo nhánh | Không có cổng test/bảo mật trước deploy. |
| Môi trường | Supabase staging (develop) + production riêng; Supabase local (Docker) để chạy thử | `.env*` bị `.gitignore` (trừ `.env.example`). |

## 2. Mô hình phân quyền

- 9 vai trò (DEC-045, DEC-111); quyền khai báo ở `src/services/permissions.ts` và hàm SQL `has_permission` / `assert_permission`.
- Một doanh nghiệp (một depot) — **không có đa tenant**, nên các kiểm tra "truy cập chéo doanh nghiệp" không áp dụng; thay bằng kiểm tra chéo **vai trò** và **chéo hồ sơ** (IDOR theo id hồ sơ / phiếu / container).
- Ghi dữ liệu chỉ qua RPC; migration `20261027000005_rls_foundation.sql` thu hồi INSERT/UPDATE/DELETE trên mọi bảng từ `anon`/`authenticated`, thu hồi EXECUTE mọi hàm rồi cấp lại từng hàm, và đặt default privileges.

## 3. Bề mặt đã liệt kê

- 48 migration, 36 file pgTAP (`supabase/tests/`), 3 Edge Function, 2 bucket Storage, 52 file service, 39 màn hình, 4 file `src/lib`.
- RPC mở cho `anon`: 5 (trang hóa đơn). RPC mở cho `authenticated`: cần liệt kê đầy đủ bằng truy vấn catalog trên DB local (giai đoạn 2).

## 4. Phát hiện sơ bộ khi khảo sát (chưa phân loại chính thức)

| # | Nội dung | Bằng chứng |
|---|---|---|
| P1 | `npm audit` (chỉ dependency chạy thật): 1 critical (`jspdf ≤4.2.0`), 1 high (`dompurify ≤3.4.18`, phụ thuộc gián tiếp), 7 moderate (`glob`/`uuid` qua `exceljs`) | `npm audit --omit=dev` |
| P2 | Không có header bảo mật HTTP (CSP, frame-ancestors, nosniff, Referrer-Policy) | không có `vercel.json` / header |
| P3 | Mật khẩu mặc định `123456` + cho phép mật khẩu ngắn tùy ý (DEC-143, DEC-153) — quyết định nghiệp vụ, rủi ro brute force | `supabase/functions/_shared/auth.ts` |
| P4 | Edge Function trả CORS `*` | `_shared/auth.ts` (có kiểm JWT + Admin nên rủi ro thấp) |
| P5 | Upload Storage không ràng buộc đường dẫn theo hồ sơ | policy `door_photos_upload`, `repair_photos_upload` |
| P6 | Trang `#/hoa-don` không có giới hạn số lần thử ở tầng DB | RPC `invoice_*` cấp `anon` |
| P7 | Không có CI chạy test / quét bảo mật trước deploy | không có `.github/` |
| P8 | Secret scan lịch sử Git (mẫu JWT `eyJ…`, `sb_secret_`, private key, AWS key): **không thấy khóa thật**; chỉ có chữ hướng dẫn trong `devs/PROGRESS.md`, `supabase/README.md`, `docs/HUONG_DAN_DB_DEVELOP.md` | `git log --all -G` |

## 5. Không kiểm tra được / CHƯA ĐƯỢC XÁC MINH (thiếu quyền truy cập)

- Cấu hình thực tế project Supabase staging / production (Auth settings, rate limit, Security Advisor, secrets đã đặt). Agent không được kết nối.
- Cấu hình Vercel (biến môi trường, ai có quyền deploy), GitHub (branch protection, collaborator).
