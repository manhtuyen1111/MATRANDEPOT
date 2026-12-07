-- ============================================================================
-- MATRAN DEPOT — Kiểm toán bảo mật 2026-12-07 (docs/SECURITY/): vá quyền truy cập trực tiếp qua REST.
--
-- SEC-001 (CRITICAL): view public.staff_directory (chủ sở hữu postgres → bỏ qua RLS bảng staff) tạo SAU lệnh
--   "revoke insert/update/delete on all tables" nên còn quyền ghi mặc định của Supabase → MỌI nhân viên đang hoạt động
--   sửa được tên / KHÓA hoặc MỞ LẠI tài khoản bất kỳ (kể cả Admin, người đã nghỉ) bằng PATCH /rest/v1/staff_directory.
-- SEC-002 (HIGH): RLS của bảng cha KHÔNG áp dụng khi truy vấn thẳng partition → audit_logs_* / location_history_*
--   (không bật RLS) đọc được bởi mọi tài khoản đăng nhập (kể cả không phải nhân viên / đã khóa); location_history_*
--   tạo sau migration nền còn cấp SELECT cho anon.
-- SEC-003 (MEDIUM): default privileges chỉ thu hồi quyền GHI của anon → mọi bảng tạo sau đó anon vẫn có SELECT
--   (hiện được RLS chặn, nhưng chỉ cần một bảng quên bật RLS là lộ ra internet).
--
-- Không xóa / sửa dữ liệu. Chỉ thu hồi quyền + bật RLS. Chạy lại nhiều lần an toàn.
-- ============================================================================

-- SEC-001: directory chỉ để ĐỌC tên nhân viên
revoke insert, update, delete, truncate, references, trigger on public.staff_directory from public, anon, authenticated;
revoke all on public.staff_directory from anon;

-- SEC-002: khóa partition — chỉ truy cập qua bảng cha (bảng cha giữ nguyên policy)
create or replace function public.lock_partition(p_table regclass) returns void
language plpgsql security definer set search_path = public as $$
begin
  execute format('alter table %s enable row level security', p_table);
  execute format('revoke all on %s from public, anon, authenticated', p_table);
end $$;
revoke execute on function public.lock_partition(regclass) from public, anon, authenticated;

do $$
declare p record;
begin
  for p in select i.inhrelid::regclass as rel from pg_inherits i
           where i.inhparent in ('public.audit_logs'::regclass, 'public.location_history'::regclass) loop
    perform public.lock_partition(p.rel);
  end loop;
end $$;

-- Partition tạo về sau (cron hằng tháng) cũng bị khóa ngay khi tạo
create or replace function public.ensure_audit_partition(month_start date) returns void
language plpgsql security definer set search_path = public as $$
declare
  m date := date_trunc('month', month_start)::date;
  name text := 'audit_logs_' || to_char(m, 'YYYY_MM');
begin
  if to_regclass('public.' || name) is null then
    execute format('create table public.%I partition of public.audit_logs for values from (%L) to (%L)',
                   name, m, (m + interval '1 month')::date);
    perform public.lock_partition(('public.' || quote_ident(name))::regclass);
  end if;
end $$;

create or replace function public.ensure_location_partition(month_start date) returns void
language plpgsql security definer set search_path = public as $$
declare
  m date := date_trunc('month', month_start)::date;
  name text := 'location_history_' || to_char(m, 'YYYY_MM');
begin
  if to_regclass('public.' || name) is null then
    execute format('create table public.%I partition of public.location_history for values from (%L) to (%L)',
                   name, m, (m + interval '1 month')::date);
    perform public.lock_partition(('public.' || quote_ident(name))::regclass);
  end if;
end $$;
revoke execute on function public.ensure_audit_partition(date), public.ensure_location_partition(date) from public, anon, authenticated;

-- SEC-003: anon không đọc / ghi bảng nào (trang khách chỉ dùng RPC security definer)
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon;

-- SEC-004 (LOW): một số hàm tạo sau migration nền vẫn gọi được bằng anon qua quyền PUBLIC (trigger, hàm trả mã cấu hình,
--   hàm extension pg_trgm). Thu hồi từ PUBLIC + anon; ai đang gọi được bằng authenticated thì cấp lại đích danh.
--   anon chỉ còn đúng 5 hàm trang hóa đơn (#/hoa-don).
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig, has_function_privilege('authenticated', p.oid, 'execute') as auth_ok
           from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')
             -- hàm của extension (pg_trgm…) do extension sở hữu, chỉ là hàm tính chuỗi — bỏ qua
             and not exists (select 1 from pg_depend d where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e')
             and p.proname not in ('invoice_portal_lookup', 'invoice_submit_request', 'invoice_submit_group',
                                   'invoice_cancel_group', 'invoice_portal_company') loop
    execute format('revoke execute on function %s from public, anon', f.sig);
    if f.auth_ok then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
alter default privileges in schema public revoke execute on functions from public, anon;
