-- pgTAP — DEC-235: GIÁM ĐỊNH SAU (W-SURVEY) ở Hạ vỏ không bắt buộc ảnh cửa; giám định trực tiếp vẫn bắt buộc.
begin;
create extension if not exists pgtap with schema extensions;
select plan(3);
insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000ac01', 'gd.ws@matrandepot.local');
insert into public.staff (id, staff_code, username, full_name) values ('00000000-0000-0000-0000-00000000ac01', 'W1', 'gd.ws', 'GD ws');
update public.staff set must_change_password = false;
insert into public.staff_roles values ('00000000-0000-0000-0000-00000000ac01', 'INSPECTOR');
insert into public.partners (code, name, is_shipping_line) values ('MSK', 'MSK', true) on conflict do nothing;
create or replace function pg_temp.login(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;
set local role authenticated;
select pg_temp.login('00000000-0000-0000-0000-00000000ac01');
select throws_like($$ select public.record_gate_in_field_step(gen_random_uuid(), null, 'AV', array['KHÔNG VỆ SINH'], '{}', 'E', 2019, p_shipping_line_code => 'MSK') $$,
  '%ảnh cửa%', 'Giám định trực tiếp vẫn bắt buộc ảnh cửa');
select lives_ok($$ select public.record_gate_in_field_step(gen_random_uuid(), null, 'W-SURVEY', array['WP - QUÉT'], p_shipping_line_code => 'MSK') $$,
  'GIÁM ĐỊNH SAU lưu được khi không có ảnh cửa');
reset role;
select ok((select door_photo_path is null and to_inspection_rack from public.gate_in_orders where field_by = '00000000-0000-0000-0000-00000000ac01' order by code desc limit 1), 'Hồ sơ lưu không ảnh, hạ kệ giám định');
select * from finish();
rollback;
