-- pgTAP — Kiểm toán bảo mật 2026-12-07 (SEC-001 → SEC-003, docs/SECURITY/).
-- Phần 1: quét catalog — chặn lỗi CÙNG LOẠI tái xuất hiện ở bảng / view / partition mới.
-- Phần 2: tấn công thật bằng vai trò authenticated / anon (phải bị từ chối).
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

-- ---------- Phần 1: quét catalog ----------
select is(
  (select coalesce(string_agg(c.relname, ', ' order by c.relname), '') from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity),
  '', 'Mọi bảng / partition trong public đều bật RLS');

select is(
  (select coalesce(string_agg(c.relname, ', ' order by c.relname), '') from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm')
     and (has_table_privilege('anon', c.oid, 'select') or has_table_privilege('anon', c.oid, 'insert,update,delete'))),
  '', 'anon không có quyền đọc / ghi bảng hay view nào');

select is(
  (select coalesce(string_agg(c.relname, ', ' order by c.relname), '') from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm')
     and has_table_privilege('authenticated', c.oid, 'insert,update,delete,truncate')),
  '', 'authenticated không ghi thẳng bảng / view nào (chỉ qua RPC)');

select is(
  (select coalesce(string_agg(c.relname, ', ' order by c.relname), '') from pg_inherits i join pg_class c on c.oid = i.inhrelid
   where i.inhparent in ('public.audit_logs'::regclass, 'public.location_history'::regclass)
     and has_table_privilege('authenticated', c.oid, 'select')),
  '', 'Partition nhật ký / lịch sử vị trí không đọc thẳng được');

select is(
  (select coalesce(string_agg(p.proname, ', ' order by p.proname), '') from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.prosecdef
     and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) x where x like 'search_path=%')),
  '', 'Mọi hàm security definer đều khóa search_path');

select is(
  (select coalesce(string_agg(p.proname, ', ' order by p.proname), '') from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')
     and not exists (select 1 from pg_depend d where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e')),
  'invoice_cancel_group, invoice_portal_company, invoice_portal_lookup, invoice_submit_group, invoice_submit_request',
  'anon chỉ gọi được đúng 5 hàm trang hóa đơn');

-- Partition mới (cron tạo) cũng bị khóa
select public.ensure_audit_partition('2031-01-15');
select ok((select relrowsecurity and not has_table_privilege('authenticated', oid, 'select') from pg_class where relname = 'audit_logs_2031_01'),
  'Partition tạo mới tự bật RLS + thu hồi quyền');

-- ---------- Phần 2: tấn công ----------
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000005e1', 'admin.sec@matrandepot.local'),
  ('00000000-0000-0000-0000-0000000005e2', 'vs.sec@matrandepot.local'),
  ('00000000-0000-0000-0000-0000000005e3', 'nghi.sec@matrandepot.local'),
  ('00000000-0000-0000-0000-0000000005e4', 'ql.sec@matrandepot.local');
insert into public.staff (id, staff_code, username, full_name, is_active) values
  ('00000000-0000-0000-0000-0000000005e1', 'S1', 'admin.sec', 'Admin Sec', true),
  ('00000000-0000-0000-0000-0000000005e2', 'S2', 'vs.sec', 'Vệ sinh Sec', true),
  ('00000000-0000-0000-0000-0000000005e3', 'S3', 'nghi.sec', 'Đã nghỉ Sec', false),
  ('00000000-0000-0000-0000-0000000005e4', 'S4', 'ql.sec', 'Quản lý Sec', true);
update public.staff set must_change_password = false; -- SEC-005: nhân viên giả lập coi như đã đổi mật khẩu
insert into public.staff_roles values
  ('00000000-0000-0000-0000-0000000005e1', 'ADMIN'), ('00000000-0000-0000-0000-0000000005e2', 'CLEANING'),
  ('00000000-0000-0000-0000-0000000005e3', 'OFFICE'), ('00000000-0000-0000-0000-0000000005e4', 'MANAGER');
insert into public.audit_logs (actor_name, actor_role, action_code, entity_type, entity_code, summary)
values ('sec', 'SYSTEM', 'SEC_PROBE', 'PAYMENT', 'X', 'dữ liệu nhật ký');

create or replace function pg_temp.login(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;

set local role authenticated;
select pg_temp.login('00000000-0000-0000-0000-0000000005e2');
select throws_ok($$ update public.staff_directory set is_active = false where staff_code = 'S1' $$, '42501', null,
  'SEC-001: Vệ sinh không khóa được Admin qua staff_directory');
select throws_ok($$ update public.staff_directory set is_active = true where staff_code = 'S3' $$, '42501', null,
  'SEC-001: không mở lại được tài khoản đã nghỉ');
select is((select count(*)::int from public.staff_directory where staff_code = 'S1'), 1, 'staff_directory vẫn đọc được tên');
select throws_ok($$ select count(*) from public.audit_logs_default $$, '42501', null,
  'SEC-002: nhân viên thường không đọc thẳng partition nhật ký');
select is((select count(*)::int from public.audit_logs), 0, 'Nhân viên thường không đọc nhật ký qua bảng cha');

select pg_temp.login('00000000-0000-0000-0000-0000000005e4');
select ok((select count(*) from public.audit_logs where action_code = 'SEC_PROBE') = 1, 'Quản lý vẫn đọc nhật ký qua bảng cha');
reset role;

set local role anon;
select throws_ok($$ select count(*) from public.location_history_default $$, '42501', null,
  'SEC-002/003: anon không đọc partition lịch sử vị trí');
reset role;

select * from finish();
rollback;
