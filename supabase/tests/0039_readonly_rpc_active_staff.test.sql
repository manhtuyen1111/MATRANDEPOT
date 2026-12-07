-- pgTAP — SEC-010: hàm chỉ-đọc từ chối tài khoản đã khóa / không phải nhân viên (docs/SECURITY/02).
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000007a1', 'dang.lam@matrandepot.local'),
  ('00000000-0000-0000-0000-0000000007a2', 'da.nghi@matrandepot.local'),
  ('00000000-0000-0000-0000-0000000007a3', 'nguoi.ngoai@example.com');
insert into public.staff (id, staff_code, username, full_name) values
  ('00000000-0000-0000-0000-0000000007a1', 'X1', 'dang.lam', 'Đang làm'),
  ('00000000-0000-0000-0000-0000000007a2', 'X2', 'da.nghi', 'Đã nghỉ');
insert into public.staff_roles values ('00000000-0000-0000-0000-0000000007a1', 'OFFICE'), ('00000000-0000-0000-0000-0000000007a2', 'OFFICE');
update public.staff set must_change_password = false; -- SEC-005: nhân viên giả lập đã đổi mật khẩu
update public.staff set is_active = false where id = '00000000-0000-0000-0000-0000000007a2';

create or replace function pg_temp.login(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;

set local role authenticated;
select pg_temp.login('00000000-0000-0000-0000-0000000007a1');
select lives_ok($$ select public.gate_in_container_conflict('ABCU1234567') $$, 'Nhân viên đang làm: kiểm trùng cont được');
select lives_ok($$ select public.receipt_invoice_status(gen_random_uuid()) $$, 'Nhân viên đang làm: xem trạng thái hóa đơn được');

select pg_temp.login('00000000-0000-0000-0000-0000000007a2');
select throws_ok($$ select public.gate_in_container_conflict('ABCU1234567') $$, '42501', null, 'Tài khoản đã khóa: không kiểm trùng cont');
select throws_ok($$ select public.receipt_invoice_status(gen_random_uuid()) $$, '42501', null, 'Tài khoản đã khóa: không xem trạng thái hóa đơn');

select pg_temp.login('00000000-0000-0000-0000-0000000007a3');
select throws_ok($$ select public.gate_in_container_conflict('ABCU1234567') $$, '42501', null, 'Không phải nhân viên: bị từ chối');
reset role;
select set_config('request.jwt.claims', '', true);

select lives_ok($$ select public.receipt_invoice_status(gen_random_uuid()) $$, 'Gọi nội bộ không có phiên (trang hóa đơn / webhook): giữ nguyên');

select * from finish();
rollback;
