-- pgTAP — DEC-231: sửa sai hồ sơ Hạ vỏ đã GATE IN OK / lệnh Cấp vỏ (Văn phòng, bắt buộc lý do, ghi Hồ sơ container).
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000ff01', 'vp.fix@matrandepot.local'),
  ('00000000-0000-0000-0000-00000000ff02', 'xn.fix@matrandepot.local');
insert into public.staff (id, staff_code, username, full_name) values
  ('00000000-0000-0000-0000-00000000ff01', 'F1', 'vp.fix', 'Văn phòng fix'),
  ('00000000-0000-0000-0000-00000000ff02', 'F2', 'xn.fix', 'Xe nâng fix');
update public.staff set must_change_password = false;
insert into public.staff_roles values ('00000000-0000-0000-0000-00000000ff01', 'OFFICE'), ('00000000-0000-0000-0000-00000000ff02', 'FORKLIFT');
insert into public.container_sizes (code) values ('20') on conflict do nothing;
insert into public.container_types (code) values ('DC') on conflict do nothing;
insert into public.yard_blocks (code, name, max_bay, max_row, max_tier, capacity) values ('BLOCK-FIX', 'Khu thử', 5, 5, 5, 125) on conflict do nothing;
insert into public.release_bookings (booking_no, requester_name, receiver_name, size, type) values ('BKFIX1', 'A', 'B', '20', 'DC');
insert into public.gate_in_orders (code, status, condition_class, cleaning_items, manufacture_year, stuffing_class, field_by, field_by_name, container_no, size, type, customer_name, truck_no)
  values ('HV-FIX-1', 'GATE_IN_OK', 'AV', array['KHÔNG VỆ SINH'], 2019, 'E', '00000000-0000-0000-0000-00000000ff01', 'VP', 'FIXU0000011', '20', 'DC', 'KHÁCH CŨ', '51C-1');
insert into public.containers (dossier_code, container_no, size, type, manufacture_year, condition_class, stuffing_class, cleaning_items, active_qr_code, status, current_block, gate_in_at, customer_name, truck_no)
  values ('HV-FIX-1', 'FIXU0000011', '20', 'DC', 2019, 'AV', 'E', array['KHÔNG VỆ SINH'], 'QR-HV-FIX-1', 'ALLOCATED', 'BLOCK-FIX', now(), 'KHÁCH CŨ', '51C-1');
insert into public.gate_out_orders (code, booking_id, booking_no, container_id, dossier_code, container_no, truck_no, receiver_name, created_by_name, status)
  select 'CV-FIX-1', b.id, 'BKFIX1', c.id, 'HV-FIX-1', 'FIXU0000011', '29H-1', 'NHẬN CŨ', 'VP', 'PENDING_FORKLIFT' from public.release_bookings b, public.containers c where b.booking_no = 'BKFIX1' and c.dossier_code = 'HV-FIX-1';
create temp table t as select (select id from public.gate_in_orders where code = 'HV-FIX-1') as gi, (select id from public.gate_out_orders where code = 'CV-FIX-1') as go;
grant select on t to authenticated;
create or replace function pg_temp.login(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;

select ok(not has_function_privilege('anon', 'public.correct_gate_in_info(uuid, text, text, text, text, text)', 'EXECUTE'), 'anon không gọi được');
set local role authenticated;
select pg_temp.login('00000000-0000-0000-0000-00000000ff02');
select throws_ok($$ select public.correct_gate_in_info((select gi from t), 'X', null, null, null, 'x') $$, null, null, 'Xe nâng không sửa được');
select pg_temp.login('00000000-0000-0000-0000-00000000ff01');
select throws_like($$ select public.correct_gate_in_info((select gi from t), 'X', null, null, null, ' ') $$, '%lý do%', 'Bắt buộc lý do');
select throws_like($$ select public.correct_gate_in_info((select gi from t), 'KHÁCH CŨ', null, null, null, 'x') $$, '%Không có thông tin%', 'Không đổi gì → chặn');
select lives_ok($$ select public.correct_gate_in_info((select gi from t), 'KHÁCH MỚI', '51c-2', null, 'L-2', 'Gõ nhầm') $$, 'Sửa hồ sơ Hạ vỏ');
select lives_ok($$ select public.correct_release_order_info((select go from t), 'NHẬN MỚI', '29h-2', null, 'Đổi xe') $$, 'Sửa lệnh Cấp vỏ');
select throws_like($$ select public.correct_release_order_info((select go from t), null, ' ', null, 'x') $$, '%Số xe%', 'Số xe lệnh cấp không được trống');
reset role;
select is((select customer_name || '|' || truck_no || '|' || order_doc_no from public.gate_in_orders where code = 'HV-FIX-1'), 'KHÁCH MỚI|51C-2|L-2', 'Hồ sơ Hạ vỏ đã sửa');
select is((select receiver_name || '|' || truck_no from public.gate_out_orders where code = 'CV-FIX-1'), 'NHẬN MỚI|29H-2', 'Lệnh Cấp vỏ đã sửa');
select is((select count(*)::int from public.container_events where dossier_code = 'HV-FIX-1' and action = 'SỬA'), 2, 'Ghi 2 dòng vào Hồ sơ container');

select * from finish();
rollback;
