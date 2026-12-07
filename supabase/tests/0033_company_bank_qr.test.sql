-- pgTAP — DEC-210: tài khoản nhận QR chuyển khoản VietQR trong Danh mục Công ty (chỉ Admin).
begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a7', 'ad7@matrandepot.local'), ('00000000-0000-0000-0000-0000000000a8', 'vp7@matrandepot.local');
insert into public.staff (id, staff_code, username, full_name) values
  ('00000000-0000-0000-0000-0000000000a7', 'A7', 'ad.q', 'Admin Q'), ('00000000-0000-0000-0000-0000000000a8', 'V7', 'vp.q', 'Văn phòng Q');
update public.staff set must_change_password = false; -- SEC-005: nhân viên giả lập coi như đã đổi mật khẩu
insert into public.staff_roles values ('00000000-0000-0000-0000-0000000000a7', 'ADMIN'), ('00000000-0000-0000-0000-0000000000a8', 'OFFICE');
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a7', 'role', 'authenticated')::text, true);
select public.catalog_update_company('CÔNG TY TEST', 'TEST', '', '', '', '', '');

select lives_ok($$ select public.catalog_update_company_bank('970436', '0123 456 789', 'Cong ty Test') $$, 'Admin lưu tài khoản nhận');
select is((select bank_account_no || '|' || bank_account_name from public.company_profile), '0123456789|CONG TY TEST', 'Bỏ dấu cách số TK, tên chữ hoa');
select throws_like($$ select public.catalog_update_company_bank('9704', '0123456789', '') $$, '%6 chữ số%', 'BIN sai → chặn');
select throws_like($$ select public.catalog_update_company_bank('970436', '', '') $$, '%cả NGÂN HÀNG và SỐ TÀI KHOẢN%', 'Thiếu số TK → chặn');
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a8', 'role', 'authenticated')::text, true);
select throws_like($$ select public.catalog_update_company_bank('970436', '0123456789', '') $$, '%Admin%', 'Văn phòng không sửa');

select * from finish();
rollback;
