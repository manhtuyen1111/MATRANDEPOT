-- pgTAP — DEC-247: Tự động tạo file — chỉ Admin bật / tắt, không cần SFTP.
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000ac01', 'vp.ac@matrandepot.local'),
  ('00000000-0000-0000-0000-00000000ac02', 'ad.ac@matrandepot.local');
insert into public.staff (id, staff_code, username, full_name) values
  ('00000000-0000-0000-0000-00000000ac01', 'AC1', 'vp.ac', 'VP auto'),
  ('00000000-0000-0000-0000-00000000ac02', 'AC2', 'ad.ac', 'AD auto');
update public.staff set must_change_password = false;
insert into public.staff_roles values ('00000000-0000-0000-0000-00000000ac01', 'OFFICE'), ('00000000-0000-0000-0000-00000000ac02', 'ADMIN');
delete from public.edi_settings where carrier = 'ZZT';
create or replace function pg_temp.login(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;
set local role authenticated;
select pg_temp.login('00000000-0000-0000-0000-00000000ac01');
select throws_ok($$ select public.edi_save_auto_create('ZZT', true) $$, null, null, 'Văn phòng không bật được tự động tạo file');
select pg_temp.login('00000000-0000-0000-0000-00000000ac02');
select lives_ok($$ select public.edi_save_auto_create('ZZT', true) $$, 'Admin bật tự động tạo (chưa có SFTP vẫn được)');
reset role;
select is((select auto_create from public.edi_settings where carrier = 'ZZT'), true, 'Đã lưu auto_create = true');
select is((select auto_send from public.edi_settings where carrier = 'ZZT'), false, 'Tự động gửi vẫn TẮT');
select * from finish();
rollback;
