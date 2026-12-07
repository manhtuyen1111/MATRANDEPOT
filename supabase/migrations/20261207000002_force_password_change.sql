-- ============================================================================
-- MATRAN DEPOT — SEC-005 (docs/SECURITY/02): BẮT BUỘC ĐỔI MẬT KHẨU LẦN ĐẦU KIỂM Ở DATABASE (người dùng duyệt 2026-12-07).
--
-- Trước: cờ staff.must_change_password chỉ được giao diện kiểm (RemoteApp) → người biết tên đăng nhập + mật khẩu mặc định
--   123456 gọi thẳng API vẫn thao tác được; staff_password_changed() xóa cờ mà không kiểm mật khẩu đã đổi.
-- Sau:
--   1. current_staff / is_active_staff / has_permission / has_any_role coi tài khoản còn cờ là CHƯA HOẠT ĐỘNG
--      → mọi RPC (assert_permission…) và RLS đọc dữ liệu đều từ chối. Đọc hồ sơ của chính mình vẫn được (policy id = auth.uid()).
--   2. Lúc tạo / đặt lại mật khẩu (cờ bật) lưu dấu sha256 của hash mật khẩu (bảng riêng, client không đọc được).
--      staff_password_changed() chỉ xóa cờ khi hash hiện tại KHÁC dấu đó (= mật khẩu đã đổi thật).
-- Người đi đúng luồng giao diện (đăng nhập → đổi mật khẩu → vào app) không thấy khác biệt.
-- ============================================================================

create table if not exists public.staff_password_baseline (
  staff_id uuid primary key references public.staff (id) on delete cascade,
  hash_digest text not null,
  captured_at timestamptz not null default now()
);
alter table public.staff_password_baseline enable row level security; -- không policy → client không đọc / ghi
revoke all on public.staff_password_baseline from public, anon, authenticated;

create or replace function public.password_digest(p_staff_id uuid) returns text
language sql stable security definer set search_path = public, extensions as $$
  select encode(extensions.digest(coalesce(u.encrypted_password, '')::text, 'sha256'), 'hex') from auth.users u where u.id = p_staff_id;
$$;

create or replace function public.capture_password_baseline() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.must_change_password then
    insert into public.staff_password_baseline (staff_id, hash_digest)
    values (new.id, coalesce(public.password_digest(new.id), ''))
    on conflict (staff_id) do update set hash_digest = excluded.hash_digest, captured_at = now();
  end if;
  return new;
end $$;

drop trigger if exists staff_password_baseline_capture on public.staff;
create trigger staff_password_baseline_capture
  after insert or update of must_change_password on public.staff
  for each row execute function public.capture_password_baseline();

-- Tài khoản đang chờ đổi mật khẩu hiện có: lưu dấu ngay
insert into public.staff_password_baseline (staff_id, hash_digest)
select s.id, coalesce(public.password_digest(s.id), '') from public.staff s where s.must_change_password
on conflict (staff_id) do update set hash_digest = excluded.hash_digest, captured_at = now();

-- 4 hàm gốc của mọi kiểm tra quyền
create or replace function public.current_staff() returns public.staff
language sql stable security definer set search_path = public as $$
  select s.* from public.staff s where s.id = auth.uid() and s.is_active and not s.must_change_password;
$$;

create or replace function public.is_active_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.staff s where s.id = auth.uid() and s.is_active and not s.must_change_password);
$$;

create or replace function public.has_any_role(roles public.app_role[]) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.staff s join public.staff_roles r on r.staff_id = s.id
    where s.id = auth.uid() and s.is_active and not s.must_change_password and (r.role = 'ADMIN' or r.role = any (roles))
  );
$$;

create or replace function public.has_permission(perm text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.staff s join public.staff_roles r on r.staff_id = s.id
    where s.id = auth.uid() and s.is_active and not s.must_change_password
      and (r.role = 'ADMIN' or exists (select 1 from public.role_permissions p where p.permission = perm and p.role = r.role))
  );
$$;

-- Xóa cờ chỉ khi mật khẩu đã đổi thật (không dùng current_staff vì tài khoản còn cờ bị coi là chưa hoạt động)
create or replace function public.staff_password_changed() returns void
language plpgsql security definer set search_path = public as $$
declare
  me public.staff;
  v_base text;
begin
  select * into me from public.staff s where s.id = auth.uid() and s.is_active;
  if me.id is null then raise exception 'Phiên đăng nhập không hợp lệ.' using errcode = '42501'; end if;
  if me.must_change_password then
    select hash_digest into v_base from public.staff_password_baseline where staff_id = me.id;
    if v_base is not null and v_base = coalesce(public.password_digest(me.id), '') then
      raise exception 'Bạn chưa đổi mật khẩu — vui lòng đặt mật khẩu mới.' using errcode = '42501';
    end if;
  end if;
  update public.staff set must_change_password = false where id = me.id;
  delete from public.staff_password_baseline where staff_id = me.id;
  perform public.write_audit('STAFF_CHANGE_PASSWORD', 'STAFF', me.username, format('%s đổi mật khẩu', me.full_name));
end $$;

revoke execute on function public.password_digest(uuid), public.capture_password_baseline() from public, anon, authenticated;
revoke execute on function public.current_staff(), public.is_active_staff(), public.has_any_role(public.app_role[]),
  public.has_permission(text), public.staff_password_changed() from public, anon;
grant execute on function public.is_active_staff(), public.has_any_role(public.app_role[]), public.has_permission(text),
  public.staff_password_changed() to authenticated;
