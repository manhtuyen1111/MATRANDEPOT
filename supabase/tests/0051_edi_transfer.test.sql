-- pgTAP — DEC-240: EDI gửi hãng tàu — quyền, mỗi lượt chỉ 1 file, gửi lại file đã gửi phải xác nhận + lý do, thử lại → LỖI.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000ae01', 'vp.edi@matrandepot.local'),
  ('00000000-0000-0000-0000-00000000ae02', 'xn.edi@matrandepot.local'),
  ('00000000-0000-0000-0000-00000000ae03', 'ad.edi@matrandepot.local');
insert into public.staff (id, staff_code, username, full_name) values
  ('00000000-0000-0000-0000-00000000ae01', 'E1', 'vp.edi', 'VP edi'),
  ('00000000-0000-0000-0000-00000000ae02', 'E2', 'xn.edi', 'XN edi'),
  ('00000000-0000-0000-0000-00000000ae03', 'E3', 'ad.edi', 'AD edi');
update public.staff set must_change_password = false;
insert into public.staff_roles values ('00000000-0000-0000-0000-00000000ae01', 'OFFICE'), ('00000000-0000-0000-0000-00000000ae02', 'FORKLIFT'), ('00000000-0000-0000-0000-00000000ae03', 'ADMIN');
create or replace function pg_temp.login(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;
select ok(not has_function_privilege('authenticated', 'public.edi_record_result(uuid, boolean, text)', 'EXECUTE'), 'Người dùng không ghi được kết quả gửi (chỉ máy chủ)');
select ok(not has_function_privilege('authenticated', 'public.edi_claim_due(text)', 'EXECUTE'), 'Người dùng không lấy được hàng chờ gửi');
set local role authenticated;
select pg_temp.login('00000000-0000-0000-0000-00000000ae02');
select throws_ok($$ select public.edi_create_file('MSK', '202612130100.txt', now() - interval '1 hour', 'UNB', 1, array['k1']) $$, null, null, 'Xe nâng không tạo được file EDI');
select pg_temp.login('00000000-0000-0000-0000-00000000ae01');
select lives_ok($$ select public.edi_create_file('MSK', '202612130100.txt', now() - interval '1 hour', 'UNB', 1, array['k1', 'k2']) $$, 'Văn phòng tạo file');
select throws_like($$ select public.edi_create_file('MSK', '202612130100.txt', now() - interval '1 hour', 'UNB', 1, array['k9']) $$, '%đã tạo rồi%', 'Trùng tên file bị chặn');
select throws_like($$ select public.edi_create_file('MSK', '202612130200.txt', now() - interval '1 hour', 'UNB', 1, array['k2']) $$, '%chỉ gửi 1 lần%', 'Lượt đã nằm trong file khác bị chặn');
select throws_like($$ select public.edi_save_sftp('MSK', 'sftp.x.com', 22, 'u', '/in') $$, '%', 'Văn phòng không sửa được SFTP');
select pg_temp.login('00000000-0000-0000-0000-00000000ae03');
select throws_like($$ select public.edi_save_auto('MSK', true, 3, 5) $$, '%Chưa thiết lập SFTP%', 'Chưa có SFTP thì không bật tự động gửi');
select lives_ok($$ select public.edi_save_sftp('MSK', 'sftp.x.com', 22, 'u', '/in') $$, 'Admin lưu SFTP');
reset role;
-- máy chủ: lỗi 4 lần (thử lại 3) → FAILED; gửi lại file đã gửi phải xác nhận + lý do
select public.edi_record_result(id, false, 'timeout') from public.edi_files where file_name = '202612130100.txt';
select public.edi_record_result(id, false, 'timeout') from public.edi_files where file_name = '202612130100.txt';
select public.edi_record_result(id, false, 'timeout') from public.edi_files where file_name = '202612130100.txt';
select public.edi_record_result(id, false, 'timeout') from public.edi_files where file_name = '202612130100.txt';
select is((select status from public.edi_files where file_name = '202612130100.txt'), 'FAILED', 'Hết lượt thử lại → LỖI');
select public.edi_record_result(id, true, null) from public.edi_files where file_name = '202612130100.txt';
set local role authenticated;
select pg_temp.login('00000000-0000-0000-0000-00000000ae01');
select throws_like($$ select public.edi_request_resend((select id from public.edi_files where file_name = '202612130100.txt'), null, true) $$, '%lý do%', 'File đã gửi: gửi lại phải có lý do');
select lives_ok($$ select public.edi_request_resend((select id from public.edi_files where file_name = '202612130100.txt'), 'Maersk báo thiếu', true) $$, 'Gửi lại có xác nhận + lý do');
select * from finish();
rollback;
