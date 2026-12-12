-- pgTAP — sửa hồ sơ Nhập tàu (Số xe): quyền + chặn dữ liệu sai.
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);
insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000ab01', 'vp.nt@matrandepot.local'), ('00000000-0000-0000-0000-00000000ab02', 'xn.nt@matrandepot.local');
insert into public.staff (id, staff_code, username, full_name) values ('00000000-0000-0000-0000-00000000ab01', 'N1', 'vp.nt', 'VP nt'), ('00000000-0000-0000-0000-00000000ab02', 'N2', 'xn.nt', 'XN nt');
update public.staff set must_change_password = false;
insert into public.staff_roles values ('00000000-0000-0000-0000-00000000ab01', 'OFFICE'), ('00000000-0000-0000-0000-00000000ab02', 'FORKLIFT');
create or replace function pg_temp.login(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;
select ok(not has_function_privilege('anon', 'public.correct_vessel_import_info(uuid, text, text)', 'EXECUTE'), 'anon không gọi được');
set local role authenticated;
select pg_temp.login('00000000-0000-0000-0000-00000000ab02');
select throws_ok($$ select public.correct_vessel_import_info(gen_random_uuid(), '15C-1', 'x') $$, null, null, 'Xe nâng không sửa được');
select pg_temp.login('00000000-0000-0000-0000-00000000ab01');
select throws_like($$ select public.correct_vessel_import_info(gen_random_uuid(), '15C-1', ' ') $$, '%lý do%', 'Bắt buộc lý do');
select throws_like($$ select public.correct_vessel_import_info(gen_random_uuid(), '15C-1', 'x') $$, '%Không tìm thấy%', 'Cont không có trong danh sách');
select * from finish();
rollback;
