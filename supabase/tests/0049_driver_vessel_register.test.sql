-- pgTAP — DEC-236: Lái xe đăng ký cont Nhập tàu (quyền, xe của mình, 1 cont 1 xe) + Admin gán xe.
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000ad01', 'lx.a@matrandepot.local'),
  ('00000000-0000-0000-0000-00000000ad02', 'gd.lx@matrandepot.local'),
  ('00000000-0000-0000-0000-00000000ad03', 'ad.lx@matrandepot.local');
insert into public.staff (id, staff_code, username, full_name) values
  ('00000000-0000-0000-0000-00000000ad01', 'L1', 'lx.a', 'Lái xe A'),
  ('00000000-0000-0000-0000-00000000ad02', 'L2', 'gd.lx', 'GD lx'),
  ('00000000-0000-0000-0000-00000000ad03', 'L3', 'ad.lx', 'Admin lx');
update public.staff set must_change_password = false;
insert into public.staff_roles values ('00000000-0000-0000-0000-00000000ad01', 'DRIVER'), ('00000000-0000-0000-0000-00000000ad02', 'INSPECTOR'), ('00000000-0000-0000-0000-00000000ad03', 'ADMIN');
create or replace function pg_temp.login(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;
select ok(not has_function_privilege('anon', 'public.register_vessel_import_truck(uuid, uuid, text)', 'EXECUTE'), 'anon không gọi được');
set local role authenticated;
select pg_temp.login('00000000-0000-0000-0000-00000000ad02');
select throws_ok($$ select public.admin_set_driver_vehicles('00000000-0000-0000-0000-00000000ad01', '[{"truckNo":"15C-1"}]') $$, null, null, 'Không phải Admin thì không gán xe');
select throws_ok($$ select public.register_vessel_import_truck(gen_random_uuid(), gen_random_uuid(), '15C-1') $$, null, null, 'Giám định không đăng ký được');
select pg_temp.login('00000000-0000-0000-0000-00000000ad03');
select throws_like($$ select public.admin_set_driver_vehicles('00000000-0000-0000-0000-00000000ad01', '[{"trailerNo":"15R-1"}]') $$, '%ĐẦU KÉO%', 'Thiếu đầu kéo bị chặn');
select lives_ok($$ select public.admin_set_driver_vehicles('00000000-0000-0000-0000-00000000ad01', '[{"truckNo":"15c-111.11","trailerNo":"15R-01234"}]') $$, 'Admin gán xe');
select pg_temp.login('00000000-0000-0000-0000-00000000ad01');
select throws_like($$ select public.register_vessel_import_truck(gen_random_uuid(), gen_random_uuid(), '15C-999.99') $$, '%không được gán%', 'Xe không phải của mình');
select throws_like($$ select public.register_vessel_import_truck(gen_random_uuid(), gen_random_uuid(), '15C-111.11') $$, '%Không tìm thấy%', 'Cont không có trong danh sách');
select * from finish();
rollback;
