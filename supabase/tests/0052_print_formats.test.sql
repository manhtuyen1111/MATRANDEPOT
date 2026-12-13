-- pgTAP — DEC-242: Mẫu in — chỉ Admin sửa; chỉ nhận K80 / A5 / A4 cho các loại phiếu đã có.
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000bf01', 'vp.mi@matrandepot.local'),
  ('00000000-0000-0000-0000-00000000bf02', 'ad.mi@matrandepot.local');
insert into public.staff (id, staff_code, username, full_name) values
  ('00000000-0000-0000-0000-00000000bf01', 'MI1', 'vp.mi', 'VP mau in'),
  ('00000000-0000-0000-0000-00000000bf02', 'MI2', 'ad.mi', 'AD mau in');
update public.staff set must_change_password = false;
insert into public.staff_roles values ('00000000-0000-0000-0000-00000000bf01', 'OFFICE'), ('00000000-0000-0000-0000-00000000bf02', 'ADMIN');
insert into public.company_profile (name, short_name) select 'CTY TEST', 'TEST' where not exists (select 1 from public.company_profile);
create or replace function pg_temp.login(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;
set local role authenticated;
select pg_temp.login('00000000-0000-0000-0000-00000000bf01');
select throws_ok($$ select public.catalog_update_print_formats('{"EEIR_HA_VO":"A4"}') $$, null, null, 'Văn phòng không đổi được mẫu in');
select pg_temp.login('00000000-0000-0000-0000-00000000bf02');
select lives_ok($$ select public.catalog_update_print_formats('{"EEIR_HA_VO":"A4","RECEIPT":"A5"}') $$, 'Admin đổi mẫu in');
select throws_like($$ select public.catalog_update_print_formats('{"EEIR_HA_VO":"A3"}') $$, '%không hợp lệ%', 'Khổ A3 bị chặn');
select throws_like($$ select public.catalog_update_print_formats('{"PHIEU_LA":"A4"}') $$, '%không hợp lệ%', 'Loại phiếu lạ bị chặn');
reset role;
select is((select print_formats->>'EEIR_HA_VO' from public.company_profile limit 1), 'A4', 'Đã lưu EEIR Hạ vỏ = A4');
select is((select print_formats->>'RECEIPT' from public.company_profile limit 1), 'A5', 'Đã lưu Phiếu thu = A5');
select * from finish();
rollback;
