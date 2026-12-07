-- pgTAP — SEC-005: bắt buộc đổi mật khẩu lần đầu kiểm ở database (docs/SECURITY/02).
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

insert into auth.users (id, email, encrypted_password) values
  ('00000000-0000-0000-0000-0000000006a1', 'moi.pw@matrandepot.local', 'hash-mac-dinh-1'),
  ('00000000-0000-0000-0000-0000000006a2', 'admin.pw@matrandepot.local', 'hash-admin');
-- Nhân viên mới: cờ must_change_password mặc định = true (như register_staff)
insert into public.staff (id, staff_code, username, full_name) values
  ('00000000-0000-0000-0000-0000000006a1', 'W1', 'moi.pw', 'Nhân viên mới'),
  ('00000000-0000-0000-0000-0000000006a2', 'W2', 'admin.pw', 'Admin PW');
insert into public.staff_roles values ('00000000-0000-0000-0000-0000000006a1', 'OFFICE'), ('00000000-0000-0000-0000-0000000006a2', 'ADMIN');
update public.staff set must_change_password = false where id = '00000000-0000-0000-0000-0000000006a2';

select is((select count(*)::int from public.staff_password_baseline where staff_id = '00000000-0000-0000-0000-0000000006a1'), 1,
  'Tạo tài khoản: lưu dấu mật khẩu ban đầu');

create or replace function pg_temp.login(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;

-- Kẻ tấn công đăng nhập bằng 123456 (chưa đổi mật khẩu)
set local role authenticated;
select pg_temp.login('00000000-0000-0000-0000-0000000006a1');
select is(public.is_active_staff(), false, 'Chưa đổi mật khẩu: chưa được coi là nhân viên hoạt động');
select is(public.has_permission('GATE_IN_OFFICE'), false, 'Chưa đổi mật khẩu: không có quyền nghiệp vụ');
select is((select count(*)::int from public.partners), 0, 'Chưa đổi mật khẩu: không đọc được Danh mục');
select is((select count(*)::int from public.staff where id = '00000000-0000-0000-0000-0000000006a1'), 1, 'Vẫn đọc được hồ sơ của chính mình (để giao diện hiện màn đổi mật khẩu)');
select throws_ok($$ select public.staff_password_changed() $$, '42501', 'Bạn chưa đổi mật khẩu — vui lòng đặt mật khẩu mới.',
  'Không tắt được cờ khi mật khẩu chưa đổi');
reset role;

-- Đổi mật khẩu thật (Supabase Auth cập nhật hash) → tắt cờ được
update auth.users set encrypted_password = 'hash-moi-cua-nhan-vien' where id = '00000000-0000-0000-0000-0000000006a1';
set local role authenticated;
select pg_temp.login('00000000-0000-0000-0000-0000000006a1');
select lives_ok($$ select public.staff_password_changed() $$, 'Đã đổi mật khẩu: tắt cờ được');
select is(public.is_active_staff(), true, 'Sau khi đổi: hoạt động bình thường');
select is(public.has_permission('GATE_IN_OFFICE'), true, 'Sau khi đổi: có quyền theo vai trò');
reset role;
select is((select count(*)::int from public.staff_password_baseline where staff_id = '00000000-0000-0000-0000-0000000006a1'), 0, 'Xóa dấu sau khi đổi');

-- Admin đặt lại mật khẩu (Edge Function cập nhật hash rồi mark_password_reset bật cờ) → khóa lại tới khi đổi
update auth.users set encrypted_password = 'hash-mac-dinh-2' where id = '00000000-0000-0000-0000-0000000006a1';
-- (mark_password_reset chỉ Edge Function gọi bằng service role — ở đây chạy bằng postgres)
select lives_ok($$ select public.mark_password_reset('00000000-0000-0000-0000-0000000006a2', '00000000-0000-0000-0000-0000000006a1') $$, 'Admin đặt lại mật khẩu');
set local role authenticated;
select pg_temp.login('00000000-0000-0000-0000-0000000006a1');
select is(public.is_active_staff(), false, 'Sau khi đặt lại: bị chặn tới khi đổi mật khẩu');
reset role;

select * from finish();
rollback;
