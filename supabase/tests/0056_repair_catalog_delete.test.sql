-- pgTAP — 2026-12-14: Cài đặt chung → Sửa chữa — xóa tổ / bậc thợ / mã CEDEX / mã sửa chữa (chỉ Admin, chặn khi đã dùng).
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000c701', 'vp.rc@matrandepot.local'),
  ('00000000-0000-0000-0000-00000000c702', 'ad.rc@matrandepot.local');
insert into public.staff (id, staff_code, username, full_name) values
  ('00000000-0000-0000-0000-00000000c701', 'RC1', 'vp.rc', 'VP sửa chữa'),
  ('00000000-0000-0000-0000-00000000c702', 'RC2', 'ad.rc', 'AD sửa chữa');
update public.staff set must_change_password = false where id in ('00000000-0000-0000-0000-00000000c701', '00000000-0000-0000-0000-00000000c702');
insert into public.staff_roles values ('00000000-0000-0000-0000-00000000c701', 'OFFICE'), ('00000000-0000-0000-0000-00000000c702', 'ADMIN');
insert into public.partners (code, name, is_shipping_line) values ('ZRC', 'HÃNG THỬ RC', true) on conflict do nothing;
insert into public.repair_teams (id, code, name) values
  ('00000000-0000-0000-0000-00000000c7a1', 'SC901', 'TỔ THỬ 1'),
  ('00000000-0000-0000-0000-00000000c7a2', 'SC902', 'TỔ THỬ 2');
insert into public.repair_grades (id, code, name, hourly_rate) values
  ('00000000-0000-0000-0000-00000000c7b1', 'BT-91', 'BẬC THỬ 1', 30000),
  ('00000000-0000-0000-0000-00000000c7b2', 'BT-92', 'BẬC THỬ 2', 30000);
insert into public.repair_team_members (team_id, full_name, grade_id) values ('00000000-0000-0000-0000-00000000c7a2', 'Thợ thử', '00000000-0000-0000-0000-00000000c7b2');
insert into public.cedex_codes (shipping_line_code, kind, code, name) values ('ZRC', 'DAMAGE', 'ZZ', 'Hư thử');
insert into public.repair_codes (shipping_line_code, item_name, repair_mode, repair_name, man_hour, repair_code, material_rate) values ('ZRC', 'ZZ001', '01', 'Sửa thử', 1, '01', 0);
create or replace function pg_temp.login(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;
set local role authenticated;
select pg_temp.login('00000000-0000-0000-0000-00000000c701');
select throws_ok($$ select public.catalog_delete_repair_team('00000000-0000-0000-0000-00000000c7a1') $$, null, null, 'Văn phòng không xóa được tổ');
select throws_ok($$ select public.catalog_delete_cedex_code('ZRC', 'DAMAGE', 'ZZ') $$, null, null, 'Văn phòng không xóa được mã CEDEX');
select pg_temp.login('00000000-0000-0000-0000-00000000c702');
select lives_ok($$ select public.catalog_delete_repair_team('00000000-0000-0000-0000-00000000c7a1') $$, 'Tổ chưa có phiếu → xóa được');
select throws_ok($$ select public.catalog_delete_repair_grade('00000000-0000-0000-0000-00000000c7b2') $$, null, null, 'Bậc thợ đang gán cho thợ → không xóa');
select lives_ok($$ select public.catalog_delete_repair_grade('00000000-0000-0000-0000-00000000c7b1') $$, 'Bậc thợ chưa gán → xóa được');
select lives_ok($$ select public.catalog_delete_cedex_code('ZRC', 'DAMAGE', 'zz') $$, 'Xóa mã CEDEX (không phân biệt hoa thường)');
select lives_ok($$ select public.catalog_delete_repair_code('ZRC', 'ZZ001') $$, 'Xóa mã sửa chữa');
select throws_ok($$ select public.catalog_delete_repair_code('ZRC', 'ZZ001') $$, null, null, 'Mã đã xóa → báo không tìm thấy');
reset role;
select is((select count(*)::int from public.repair_teams where code in ('SC901', 'SC902')), 1, 'Còn đúng tổ SC902');
select * from finish();
rollback;
