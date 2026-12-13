-- ============================================================================
-- MATRAN DEPOT — DEC-240 (giai đoạn 2): EDI GỬI HÃNG TÀU — file đã tạo + trạng thái gửi + thiết lập SFTP / tự động gửi.
--   • KHÔNG lưu mật khẩu / khóa SFTP (chỉ ở supabase secrets: EDI_MSK_SFTP_PASSWORD / EDI_MSK_SFTP_KEY).
--   • Mỗi lượt hạ / cấp chỉ nằm trong 1 file: event_keys không được trùng giữa các file cùng hãng.
--   • Trạng thái PENDING → SENDING → SENT / FAILED; lỗi tự thử lại retry_count lần cách retry_minutes phút (edi_record_result).
--   • Người dùng: xem / tạo / gửi lại = EDI_MANAGE (Văn phòng, Quản lý; Admin luôn có); SFTP + tự động gửi = Admin.
--   • Máy chủ (Edge Function edi-send, khóa service_role): edi_system_create_file / edi_claim_due / edi_record_result.
-- Hợp đồng: src/services/ediTransfer.ts.
-- ============================================================================

insert into public.role_permissions (permission, role) values ('EDI_MANAGE', 'OFFICE'), ('EDI_MANAGE', 'MANAGER') on conflict do nothing;

create table if not exists public.edi_settings (
  carrier text primary key,
  sftp_host text not null default '',
  sftp_port int not null default 22 check (sftp_port between 1 and 65535),
  sftp_username text not null default '',
  sftp_remote_dir text not null default '/' check (sftp_remote_dir like '/%'),
  auto_send boolean not null default false,
  retry_count int not null default 3 check (retry_count between 0 and 10),
  retry_minutes int not null default 5 check (retry_minutes between 1 and 60),
  updated_by_name text,
  updated_at timestamptz
);

create table if not exists public.edi_files (
  id uuid primary key default gen_random_uuid(),
  carrier text not null,
  file_name text not null,
  stamp timestamptz not null,
  created_at timestamptz not null default now(),
  created_by_name text not null,
  content text not null,
  msg_count int not null check (msg_count > 0),
  event_keys text[] not null default '{}',
  status text not null default 'PENDING' check (status in ('PENDING', 'SENDING', 'SENT', 'FAILED')),
  attempts jsonb not null default '[]'::jsonb,
  sent_at timestamptz,
  unique (carrier, file_name)
);
create index if not exists edi_files_created_idx on public.edi_files (carrier, created_at desc);
create index if not exists edi_files_status_idx on public.edi_files (status) where status in ('PENDING', 'SENDING');
create index if not exists edi_files_keys_idx on public.edi_files using gin (event_keys);

alter table public.edi_settings enable row level security;
alter table public.edi_files enable row level security;
create policy edi_settings_read on public.edi_settings for select to authenticated using ((select public.has_permission('EDI_MANAGE')));
create policy edi_files_read on public.edi_files for select to authenticated using ((select public.has_permission('EDI_MANAGE')));
-- Không có policy ghi: mọi thay đổi qua RPC bên dưới

-- Kiểm tra chung khi tạo file (người dùng / máy chủ)
create or replace function public.edi_insert_file(p_carrier text, p_file_name text, p_stamp timestamptz, p_content text, p_count int, p_event_keys text[], p_by text)
returns public.edi_files language plpgsql security definer set search_path = public as $$
declare
  v public.edi_files;
begin
  if p_file_name !~ '^[0-9]{12}\.txt$' then raise exception 'Tên file EDI không hợp lệ.'; end if;
  if coalesce(p_count, 0) < 1 or trim(coalesce(p_content, '')) = '' then raise exception 'File EDI rỗng — không tạo (DEC-232).'; end if;
  if exists (select 1 from public.edi_files where carrier = p_carrier and file_name = p_file_name) then
    raise exception 'File % đã tạo rồi.', p_file_name;
  end if;
  if exists (select 1 from public.edi_files where carrier = p_carrier and event_keys && coalesce(p_event_keys, '{}')) then
    raise exception 'Có lượt đã nằm trong file khác — mỗi lượt chỉ gửi 1 lần (DEC-240).';
  end if;
  insert into public.edi_files (carrier, file_name, stamp, created_by_name, content, msg_count, event_keys)
  values (p_carrier, p_file_name, p_stamp, p_by, p_content, p_count, coalesce(p_event_keys, '{}')) returning * into v;
  return v;
end $$;
revoke execute on function public.edi_insert_file(text, text, timestamptz, text, int, text[], text) from public, anon, authenticated;

-- Người dùng bấm "Tạo file giờ HH:00" (app dựng nội dung bằng đúng bộ CODECO)
create or replace function public.edi_create_file(p_carrier text, p_file_name text, p_stamp timestamptz, p_content text, p_count int, p_event_keys text[])
returns uuid language plpgsql security definer set search_path = public as $$
declare
  me public.staff := public.assert_permission('EDI_MANAGE', 'chỉ Admin / Văn phòng / Quản lý được tạo file EDI.');
  v public.edi_files;
begin
  if p_stamp > now() then raise exception 'Chưa tới giờ của file này.'; end if;
  v := public.edi_insert_file(p_carrier, p_file_name, p_stamp, p_content, p_count, p_event_keys, me.full_name);
  perform public.write_audit('EDI_FILE_CREATE', 'EDI', v.file_name, format('Tạo file EDI %s (%s tin) — hãng %s', v.file_name, v.msg_count, v.carrier));
  return v.id;
end $$;
revoke execute on function public.edi_create_file(text, text, timestamptz, text, int, text[]) from public, anon;
grant execute on function public.edi_create_file(text, text, timestamptz, text, int, text[]) to authenticated;

-- Gửi lại (bấm tay): file ĐÃ GỬI phải xác nhận + lý do
create or replace function public.edi_request_resend(p_id uuid, p_reason text, p_confirm boolean)
returns void language plpgsql security definer set search_path = public as $$
declare
  me public.staff := public.assert_permission('EDI_MANAGE', 'chỉ Admin / Văn phòng / Quản lý được gửi lại file EDI.');
  f public.edi_files;
  v_reason text := nullif(trim(coalesce(p_reason, '')), '');
begin
  select * into f from public.edi_files where id = p_id for update;
  if f.id is null then raise exception 'Không tìm thấy file EDI.'; end if;
  if f.status = 'SENDING' then raise exception 'File % đang gửi — chờ kết quả.', f.file_name; end if;
  if f.status = 'SENT' then
    if not coalesce(p_confirm, false) then raise exception 'File % đã gửi thành công — gửi lại Maersk sẽ nhận trùng tin. Phải xác nhận.', f.file_name; end if;
    if v_reason is null then raise exception 'Gửi lại file đã gửi thành công: bắt buộc nhập lý do.'; end if;
  end if;
  update public.edi_files set status = 'PENDING',
    attempts = attempts || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('at', now(), 'by', me.full_name, 'ok', false, 'manual', true, 'reason', v_reason, 'error', 'Yêu cầu gửi lại')))
  where id = f.id;
  perform public.write_audit('EDI_FILE_RESEND', 'EDI', f.file_name, format('Yêu cầu gửi lại %s%s', f.file_name, coalesce(' — Lý do: ' || v_reason, '')));
end $$;
revoke execute on function public.edi_request_resend(uuid, text, boolean) from public, anon;
grant execute on function public.edi_request_resend(uuid, text, boolean) to authenticated;

-- Thiết lập SFTP (Admin) — không có mật khẩu
create or replace function public.edi_save_sftp(p_carrier text, p_host text, p_port int, p_username text, p_remote_dir text)
returns void language plpgsql security definer set search_path = public as $$
declare
  me public.staff := public.assert_admin();
  v_host text := trim(coalesce(p_host, ''));
  v_user text := trim(coalesce(p_username, ''));
  v_dir text := coalesce(nullif(trim(coalesce(p_remote_dir, '')), ''), '/');
begin
  if v_host = '' then raise exception 'Nhập địa chỉ máy chủ SFTP.'; end if;
  if v_host ~ '\s' or v_host ~* '^[a-z]+://' then raise exception 'Địa chỉ máy chủ chỉ gồm tên miền hoặc IP (không có sftp://, không dấu cách).'; end if;
  if p_port is null or p_port < 1 or p_port > 65535 then raise exception 'Cổng SFTP phải là số 1 → 65535.'; end if;
  if v_user = '' then raise exception 'Nhập tài khoản SFTP.'; end if;
  if v_dir !~ '^/' then raise exception 'Thư mục đích phải bắt đầu bằng "/".'; end if;
  insert into public.edi_settings (carrier, sftp_host, sftp_port, sftp_username, sftp_remote_dir, updated_by_name, updated_at)
  values (p_carrier, v_host, p_port, v_user, v_dir, me.full_name, now())
  on conflict (carrier) do update set sftp_host = excluded.sftp_host, sftp_port = excluded.sftp_port, sftp_username = excluded.sftp_username,
    sftp_remote_dir = excluded.sftp_remote_dir, updated_by_name = excluded.updated_by_name, updated_at = excluded.updated_at;
  perform public.write_audit('EDI_SETTINGS', 'EDI', p_carrier, format('Cập nhật SFTP hãng %s: %s@%s:%s%s', p_carrier, v_user, v_host, p_port, v_dir));
end $$;
revoke execute on function public.edi_save_sftp(text, text, int, text, text) from public, anon;
grant execute on function public.edi_save_sftp(text, text, int, text, text) to authenticated;

-- Tự động gửi (Admin)
create or replace function public.edi_save_auto(p_carrier text, p_auto boolean, p_retry_count int, p_retry_minutes int)
returns void language plpgsql security definer set search_path = public as $$
declare
  me public.staff := public.assert_admin();
  s public.edi_settings;
begin
  if p_retry_count is null or p_retry_count < 0 or p_retry_count > 10 then raise exception 'Số lần tự thử lại: 0 → 10.'; end if;
  if p_retry_minutes is null or p_retry_minutes < 1 or p_retry_minutes > 60 then raise exception 'Thử lại cách nhau: 1 → 60 phút.'; end if;
  select * into s from public.edi_settings where carrier = p_carrier;
  if coalesce(p_auto, false) and (s.carrier is null or s.sftp_host = '' or s.sftp_username = '') then
    raise exception 'Chưa thiết lập SFTP — vào tab Thiết lập SFTP trước khi bật tự động gửi.';
  end if;
  insert into public.edi_settings (carrier, auto_send, retry_count, retry_minutes, updated_by_name, updated_at)
  values (p_carrier, coalesce(p_auto, false), p_retry_count, p_retry_minutes, me.full_name, now())
  on conflict (carrier) do update set auto_send = excluded.auto_send, retry_count = excluded.retry_count, retry_minutes = excluded.retry_minutes,
    updated_by_name = excluded.updated_by_name, updated_at = excluded.updated_at;
  perform public.write_audit('EDI_SETTINGS', 'EDI', p_carrier,
    format('%s tự động gửi EDI hãng %s (thử lại %s lần, cách %s phút)', case when p_auto then 'BẬT' else 'TẮT' end, p_carrier, p_retry_count, p_retry_minutes));
end $$;
revoke execute on function public.edi_save_auto(text, boolean, int, int) from public, anon;
grant execute on function public.edi_save_auto(text, boolean, int, int) to authenticated;

-- ---------------------------------------------------------------- MÁY CHỦ (service_role)
create or replace function public.edi_system_create_file(p_carrier text, p_file_name text, p_stamp timestamptz, p_content text, p_count int, p_event_keys text[])
returns uuid language plpgsql security definer set search_path = public as $$
declare v public.edi_files;
begin
  v := public.edi_insert_file(p_carrier, p_file_name, p_stamp, p_content, p_count, p_event_keys, 'Tự động');
  return v.id;
end $$;

-- Lấy các file đến lượt gửi + đánh dấu ĐANG GỬI (khóa dòng, tránh 2 lần chạy trùng)
create or replace function public.edi_claim_due(p_carrier text) returns setof public.edi_files
language plpgsql security definer set search_path = public as $$
declare s public.edi_settings;
begin
  select * into s from public.edi_settings where carrier = p_carrier;
  -- File ĐANG GỬI quá 15 phút (máy chủ chết giữa chừng) → trả về hàng chờ
  update public.edi_files set status = 'PENDING' where carrier = p_carrier and status = 'SENDING'
    and coalesce((attempts -> -1 ->> 'at')::timestamptz, created_at) < now() - interval '15 minutes';
  return query
  update public.edi_files f set status = 'SENDING'
  where f.id in (
    select id from public.edi_files
    where carrier = p_carrier and status = 'PENDING'
      and (jsonb_array_length(attempts) = 0 or (attempts -> -1 ->> 'manual')::boolean is true
           or (attempts -> -1 ->> 'at')::timestamptz <= now() - make_interval(mins => coalesce(s.retry_minutes, 5)))
    order by stamp
    for update skip locked
  ) returning f.*;
end $$;

-- Ghi kết quả gửi: OK → SENT; lỗi → còn lượt thử lại thì PENDING, hết → FAILED (đếm lỗi kể từ lần bấm gửi lại gần nhất)
create or replace function public.edi_record_result(p_id uuid, p_ok boolean, p_error text) returns void
language plpgsql security definer set search_path = public as $$
declare
  f public.edi_files;
  s public.edi_settings;
  v_attempts jsonb;
  v_fails int;
begin
  select * into f from public.edi_files where id = p_id for update;
  if f.id is null then raise exception 'Không tìm thấy file EDI.'; end if;
  select * into s from public.edi_settings where carrier = f.carrier;
  v_attempts := f.attempts || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('at', now(), 'by', 'Tự động', 'ok', p_ok,
    'error', case when p_ok then null else coalesce(nullif(p_error, ''), 'Lỗi không rõ') end)));
  if p_ok then
    update public.edi_files set status = 'SENT', sent_at = now(), attempts = v_attempts where id = f.id;
    return;
  end if;
  select count(*) into v_fails from jsonb_array_elements(v_attempts) with ordinality a(x, i)
  where i > coalesce((select max(i2) from jsonb_array_elements(v_attempts) with ordinality b(y, i2) where (y ->> 'manual')::boolean is true), 0)
    and not (x ->> 'ok')::boolean;
  update public.edi_files set attempts = v_attempts,
    status = case when v_fails > coalesce(s.retry_count, 3) then 'FAILED' else 'PENDING' end
  where id = f.id;
end $$;

revoke execute on function public.edi_system_create_file(text, text, timestamptz, text, int, text[]) from public, anon, authenticated;
revoke execute on function public.edi_claim_due(text) from public, anon, authenticated;
revoke execute on function public.edi_record_result(uuid, boolean, text) from public, anon, authenticated;
grant execute on function public.edi_system_create_file(text, text, timestamptz, text, int, text[]) to service_role;
grant execute on function public.edi_claim_due(text) to service_role;
grant execute on function public.edi_record_result(uuid, boolean, text) to service_role;
