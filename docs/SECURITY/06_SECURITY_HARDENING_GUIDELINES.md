# 06 — Quy tắc bảo mật bắt buộc

> Khi chuyển production: làm theo `docs/PRODUCTION_CHECKLIST.md` (mục B, E, H có các bước bảo mật).

## Database (Supabase)
1. **Bảng mới:** `alter table … enable row level security` + policy SELECT rõ ràng. Không cấp INSERT/UPDATE/DELETE cho `authenticated` — ghi chỉ qua RPC.
2. **View mới:** coi như bảng. Sau `create view` luôn `revoke insert, update, delete, truncate on <view> from anon, authenticated`. View do `postgres` sở hữu **bỏ qua RLS** của bảng gốc — dùng `with (security_invoker = true)` nếu không cần vượt RLS.
3. **Bảng phân vùng (partition):** RLS của bảng cha **không** bảo vệ partition. Mọi partition tạo bằng `public.lock_partition(...)`.
4. **Hàm `security definer`:** luôn `set search_path = public`; đầu hàm gọi `assert_permission` / `assert_admin` / `current_staff`; không nhận id người thao tác (`p_actor_id`) từ client; `revoke execute … from public, anon, authenticated` rồi chỉ `grant` cho đúng vai trò.
5. **anon** chỉ gọi đúng 5 hàm trang hóa đơn. Thêm hàm cho anon → phải cập nhật test `0037` và ghi lý do vào `docs/SECURITY/`.
6. Test `supabase/tests/0037_security_hardening.test.sql` quét catalog — **phải pass** trước khi người dùng `db push`.
7. Storage: bucket riêng tư, giới hạn dung lượng + MIME; không thêm policy UPDATE/DELETE cho app.

## Xác thực
8. Mọi kiểm tra bắt buộc (đổi mật khẩu lần đầu, khóa tài khoản) phải nằm ở database, không chỉ ở giao diện.
9. Không trả mật khẩu / khóa / chuỗi kết nối trong RPC hoặc Edge Function.

## Secret
10. Không commit `.env*` (trừ `.env.example` chỉ có tên biến). Frontend chỉ khóa anon / publishable. Service role chỉ trong Edge Function / `supabase secrets`.
11. Tài liệu chỉ ghi placeholder (`<anon key>`), không dán khóa thật kể cả khóa staging.

## Frontend
12. Không dùng `dangerouslySetInnerHTML`, `innerHTML`, `eval`. Ẩn nút **không** phải là phân quyền — quyền thật ở `src/services/permissions.ts` (Demo) và database (thật).
13. Header bảo mật ở `vercel.json` — không xóa `frame-ancestors` / `X-Frame-Options`.

## Dependency
14. Trước khi thêm gói: kiểm tra `npm audit`, độ phổ biến, người duy trì. Nâng gói có CVE critical/high trong 1 tuần; nâng từng gói, chạy test + kiểm tra màn liên quan.

## Quy trình
15. Mỗi đợt thay đổi database: chạy pgTAP đầy đủ; mỗi quý chạy lại kiểm toán theo `01` → `05` và Supabase Security Advisor.
