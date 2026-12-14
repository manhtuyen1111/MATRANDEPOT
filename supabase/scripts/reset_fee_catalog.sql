-- ============================================================================
-- MATRAN DEPOT — XÓA TOÀN BỘ BIỂU GIÁ (người dùng 2026-12-14: tự tạo lại biểu giá mới ở Cài đặt chung → Biểu giá).
-- KHÔNG phải migration — chỉ chạy tay ở Supabase Dashboard → đúng project (STAGING) → SQL Editor → dán → Run.
-- ⚠ XÓA VĨNH VIỄN. Chứng từ / phiếu thu cũ KHÔNG bị ảnh hưởng (đã chụp lại tên + đơn giá lúc lập — fee_lines).
-- Nên chạy SAU reset_operational_data.sql khi làm sạch toàn bộ dữ liệu thử.
-- ============================================================================
begin;
delete from public.fee_catalog;
commit;

-- KIỂM TRA (phải = 0):
select count(*) as so_bieu_gia from public.fee_catalog;
