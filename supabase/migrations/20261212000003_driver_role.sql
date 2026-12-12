-- ============================================================================
-- MATRAN DEPOT — DEC-236: vai trò LÁI XE (DRIVER). Tách file riêng: giá trị enum mới chỉ dùng được sau khi commit.
-- ============================================================================
alter type public.app_role add value if not exists 'DRIVER';
