-- pgTAP — Mở app bước 1 trong 1 lượt gọi (load_working_snapshot): quyền theo người đăng nhập (RLS), anon không gọi được.
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000aa01', 'vp.snap@matrandepot.local'),
  ('00000000-0000-0000-0000-00000000aa02', 'xn.snap@matrandepot.local');
insert into public.staff (id, staff_code, username, full_name) values
  ('00000000-0000-0000-0000-00000000aa01', 'Q1', 'vp.snap', 'Văn phòng snap'),
  ('00000000-0000-0000-0000-00000000aa02', 'Q2', 'xn.snap', 'Xe nâng snap');
update public.staff set must_change_password = false; -- SEC-005: nhân viên giả lập đã đổi mật khẩu
insert into public.staff_roles values ('00000000-0000-0000-0000-00000000aa01', 'OFFICE'), ('00000000-0000-0000-0000-00000000aa02', 'FORKLIFT');
insert into public.container_sizes (code) values ('20') on conflict do nothing;
insert into public.container_types (code) values ('DC') on conflict do nothing;
insert into public.containers (dossier_code, container_no, size, type, manufacture_year, condition_class, stuffing_class, cleaning_items, active_qr_code,
  status, current_block, gate_in_at)
values ('HV-SNAP-1', 'SNPU0000001', '20', 'DC', 2019, 'AV', 'E', array['KHÔNG VỆ SINH'], 'QR-HV-SNAP-1', 'WAITING_PLACEMENT', null, now() - interval '10 days');
insert into public.vouchers (voucher_no, service_type, dossier_code, container_no, payer_name, amount, created_by_name, created_at)
values ('HV-SNAP-1', 'GATE_IN', 'HV-SNAP-1', 'SNPU0000001', 'KHÁCH', 100000, 'x', now() - interval '10 days');

create or replace function pg_temp.login(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;

select ok(not has_function_privilege('anon', 'public.load_working_snapshot(timestamptz, boolean)', 'EXECUTE'), 'anon không gọi được');

set local role authenticated;
select pg_temp.login('00000000-0000-0000-0000-00000000aa01');
select ok(jsonb_array_length(public.load_working_snapshot(now() - interval '2 days', true) -> 'containers') >= 1, 'Văn phòng: có cont đang chờ hạ');
select ok(jsonb_array_length(public.load_working_snapshot(now() - interval '2 days', true) -> 'vouchers') >= 1, 'Văn phòng: có chứng từ của cont đang có việc (theo mã hồ sơ)');
select ok((select bool_and(public.load_working_snapshot(now() - interval '2 days', true) ? k)
           from unnest(array['containers','gateIns','gateOuts','bookings','prepaids','vouchers','txs','receipts','deductions','prints','groups',
                             'groupItems','fees','tickets','works','members','history','lists','items','feedbacks']) k), 'Đủ 20 nhóm dữ liệu như app');

select pg_temp.login('00000000-0000-0000-0000-00000000aa02');
select is(jsonb_array_length(public.load_working_snapshot(now() - interval '2 days', false) -> 'vouchers'), 0, 'Vai trò không thu tiền (p_payments = false): không tải chứng từ cũ — như cách tải hiện tại');

select set_config('request.jwt.claims', '', true);
select is(jsonb_array_length(public.load_working_snapshot(now() - interval '2 days', true) -> 'containers'), 0, 'Không đăng nhập: không đọc được gì (RLS)');
reset role;

select * from finish();
rollback;
