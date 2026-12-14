-- ============================================================================
-- DEC-248 — BIỂU GIÁ: mã tự nhảy BG-0001, sửa tên + thời gian sử dụng, dừng / dùng lại, xóa khi chưa dùng.
--   - Mã BG-NNNN cấp từ sequence riêng (không dùng lại số, kể cả sau xóa; script reset không đụng tới).
--   - KHÔNG sửa đơn giá (đổi giá = biểu giá mới + dừng biểu giá cũ).
--   - valid_from bắt buộc, valid_to trống = không thời hạn. Cùng Nhóm + Size + Type + Hãng tàu (nhóm Rác / Khác: + cùng tên)
--     không được có 2 biểu giá đang dùng có thời gian chồng nhau.
--   - Lập chi phí (fee_lines) chỉ từ biểu giá đang dùng + trong thời gian (trigger — áp cho cả Hạ vỏ / Cấp vỏ / Phiếu thu trả trước).
-- Nghiệp vụ tương ứng: src/services/feeCatalog.ts. Agent chỉ viết file — người dùng tự apply.
-- ============================================================================

alter table public.fee_catalog
  add column if not exists valid_from timestamptz not null default now(),
  add column if not exists valid_to timestamptz;

-- Biểu giá có sẵn: bắt đầu sử dụng từ lúc tạo
update public.fee_catalog set valid_from = created_at where valid_from > created_at;

alter table public.fee_catalog drop constraint if exists fee_catalog_period_chk;
alter table public.fee_catalog add constraint fee_catalog_period_chk check (valid_to is null or valid_to > valid_from);

-- Dãy số mã BG- (bắt đầu sau mã BG- lớn nhất nếu đã có)
create sequence if not exists public.fee_code_seq;
select setval('public.fee_code_seq',
  greatest(1, coalesce((select max(substring(code from '^BG-(\d+)$')::bigint) from public.fee_catalog where code ~ '^BG-\d+$'), 0)),
  coalesce((select max(substring(code from '^BG-(\d+)$')::bigint) from public.fee_catalog where code ~ '^BG-\d+$'), 0) > 0);
revoke all on sequence public.fee_code_seq from public, anon, authenticated;

-- Biểu giá đang dùng có thời gian chồng nhau với khoảng mới → trả mã biểu giá trùng (null = không trùng)
create or replace function public.fee_period_clash(
  p_id uuid, p_category public.fee_category, p_size text, p_type text, p_line text, p_name text,
  p_from timestamptz, p_to timestamptz
) returns text
language sql stable security definer set search_path = public as $$
  select f.code from public.fee_catalog f
  where f.is_active
    and f.id is distinct from p_id
    and f.category = p_category
    and f.size is not distinct from p_size
    and f.type is not distinct from p_type
    and f.shipping_line_code is not distinct from p_line
    and (p_category = 'NANG_HA' or upper(trim(f.name)) = upper(trim(p_name)))
    and f.valid_from <= coalesce(p_to, 'infinity'::timestamptz)
    and p_from <= coalesce(f.valid_to, 'infinity'::timestamptz)
  order by f.code limit 1
$$;
revoke execute on function public.fee_period_clash(uuid, public.fee_category, text, text, text, text, timestamptz, timestamptz) from public, anon, authenticated;

-- THÊM (thay catalog_add_fee cũ: mã LOLO_/RAC_/DV_ đếm theo số dòng → trùng sau khi xóa)
create or replace function public.catalog_add_fee_v2(
  p_category public.fee_category, p_amount bigint, p_name text default null, p_size text default null,
  p_type text default null, p_shipping_line_code text default null,
  p_valid_from timestamptz default null, p_valid_to timestamptz default null
) returns public.fee_catalog
language plpgsql security definer set search_path = public as $$
declare
  v_line text := nullif(nullif(upper(trim(coalesce(p_shipping_line_code, ''))), ''), 'ALL');
  v_size text := nullif(trim(coalesce(p_size, '')), '');
  v_type text := nullif(trim(coalesce(p_type, '')), '');
  v_name text := nullif(trim(coalesce(p_name, '')), '');
  v_from timestamptz := coalesce(p_valid_from, now());
  v_code text;
  v_clash text;
  v_row public.fee_catalog;
begin
  perform public.assert_admin();
  if p_amount is null or p_amount < 0 then raise exception 'Vui lòng nhập đơn giá (đã bao gồm VAT) hợp lệ.'; end if;
  if p_valid_to is not null and p_valid_to <= v_from then
    raise exception 'Thời gian kết thúc (Đến) phải sau thời gian bắt đầu (Từ).';
  end if;
  if p_category = 'NANG_HA' then
    if v_line is not null and not exists (select 1 from public.partners where code = v_line and is_shipping_line) then
      raise exception 'Hãng tàu % không có trong Danh mục chung.', v_line;
    end if;
    v_name := coalesce(v_name, regexp_replace(format('Nâng hạ vỏ %s %s — Hãng tàu %s (Đã gồm VAT)',
      coalesce(v_size || '''', ''), coalesce(v_type, ''), coalesce(v_line, 'Tất cả')), '\s+', ' ', 'g'));
  elsif p_category = 'THU_GOM_RAC' then
    v_type := null; v_line := null;
    v_name := coalesce(v_name, format('Phí thu gom rác %s (Đã gồm VAT)', coalesce('cont ' || v_size || '''', 'tiêu chuẩn bãi')));
  else
    v_size := null; v_type := null; v_line := null;
    if v_name is null then raise exception 'Vui lòng nhập tên biểu giá dịch vụ.'; end if;
  end if;
  v_clash := public.fee_period_clash(null, p_category, v_size, v_type, v_line, v_name, v_from, p_valid_to);
  if v_clash is not null then
    raise exception 'Trùng thời gian sử dụng với biểu giá %. Dừng biểu giá cũ hoặc đặt Đến ngày của biểu giá cũ trước Từ ngày của biểu giá mới.', v_clash;
  end if;
  v_code := 'BG-' || lpad(nextval('public.fee_code_seq')::text, 4, '0');
  insert into public.fee_catalog (code, name, category, size, type, shipping_line_code, amount, valid_from, valid_to)
  values (v_code, v_name, p_category, v_size, v_type, v_line, p_amount, v_from, p_valid_to)
  returning * into v_row;
  perform public.write_audit('ADMIN_ADD_FEE_CATALOG', 'FEE_CATALOG', v_code,
    format('[Admin Cài đặt chung] Thêm BIỂU GIÁ %s: %s (%sđ — Đã gồm VAT)', v_code, v_name, to_char(p_amount, 'FM999G999G999G999')));
  return v_row;
end $$;

-- SỬA tên + thời gian sử dụng (không sửa đơn giá)
create or replace function public.catalog_update_fee(
  p_id uuid, p_name text, p_valid_from timestamptz, p_valid_to timestamptz default null
) returns public.fee_catalog
language plpgsql security definer set search_path = public as $$
declare
  f public.fee_catalog;
  v_name text := nullif(trim(coalesce(p_name, '')), '');
  v_clash text;
begin
  perform public.assert_admin();
  select * into f from public.fee_catalog where id = p_id for update;
  if f.id is null then raise exception 'Không tìm thấy biểu giá.'; end if;
  if v_name is null then raise exception 'Vui lòng nhập tên biểu giá.'; end if;
  if p_valid_from is null then raise exception 'Vui lòng nhập thời gian bắt đầu sử dụng (Từ).'; end if;
  if p_valid_to is not null and p_valid_to <= p_valid_from then
    raise exception 'Thời gian kết thúc (Đến) phải sau thời gian bắt đầu (Từ).';
  end if;
  if f.is_active then
    v_clash := public.fee_period_clash(f.id, f.category, f.size, f.type, f.shipping_line_code, v_name, p_valid_from, p_valid_to);
    if v_clash is not null then raise exception 'Trùng thời gian sử dụng với biểu giá %.', v_clash; end if;
  end if;
  update public.fee_catalog set name = v_name, valid_from = p_valid_from, valid_to = p_valid_to where id = p_id
  returning * into f;
  perform public.write_audit('ADMIN_UPDATE_FEE_CATALOG', 'FEE_CATALOG', f.code,
    format('[Admin Cài đặt chung] Sửa BIỂU GIÁ %s: %s', f.code, v_name));
  return f;
end $$;

-- DỪNG / DÙNG LẠI (dùng lại phải không trùng thời gian)
create or replace function public.catalog_set_fee_active(p_id uuid, p_active boolean) returns void
language plpgsql security definer set search_path = public as $$
declare
  f public.fee_catalog;
  v_clash text;
begin
  perform public.assert_admin();
  select * into f from public.fee_catalog where id = p_id for update;
  if f.id is null then raise exception 'Không tìm thấy biểu giá.'; end if;
  if p_active and not f.is_active then
    v_clash := public.fee_period_clash(f.id, f.category, f.size, f.type, f.shipping_line_code, f.name, f.valid_from, f.valid_to);
    if v_clash is not null then raise exception 'Trùng thời gian sử dụng với biểu giá %.', v_clash; end if;
  end if;
  update public.fee_catalog set is_active = p_active where id = p_id;
  perform public.write_audit('ADMIN_SET_FEE_ACTIVE', 'FEE_CATALOG', f.code,
    format('[Admin Cài đặt chung] %s biểu giá %s', case when p_active then 'Dùng lại' else 'Dừng sử dụng' end, f.code));
end $$;

-- XÓA: chỉ khi chưa từng nằm trong chứng từ / phiếu thu
create or replace function public.catalog_delete_fee(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  f public.fee_catalog;
begin
  perform public.assert_admin();
  select * into f from public.fee_catalog where id = p_id for update;
  if f.id is null then raise exception 'Không tìm thấy biểu giá.'; end if;
  if exists (select 1 from public.fee_lines where catalog_code = f.code) then
    raise exception 'Biểu giá % đã dùng trong chứng từ / phiếu thu — không xóa được. Hãy bấm Dừng sử dụng.', f.code;
  end if;
  delete from public.fee_catalog where id = p_id;
  perform public.write_audit('ADMIN_DELETE_FEE_CATALOG', 'FEE_CATALOG', f.code,
    format('[Admin Cài đặt chung] Xóa BIỂU GIÁ [%s] %s', f.code, f.name));
end $$;

-- Lập chi phí chỉ từ biểu giá đang dùng được (write_fee_lines / create_prepaid_receipt chèn fee_lines ngay từ biểu giá)
create or replace function public.fee_lines_require_usable() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  f public.fee_catalog;
begin
  select * into f from public.fee_catalog where code = new.catalog_code;
  if f.id is not null and (not f.is_active or f.valid_from > now() or (f.valid_to is not null and f.valid_to < now())) then
    raise exception 'Biểu giá % (%) đã dừng hoặc ngoài thời gian sử dụng. Vui lòng chọn lại.', f.code, f.name;
  end if;
  return new;
end $$;
drop trigger if exists fee_lines_usable on public.fee_lines;
create trigger fee_lines_usable before insert on public.fee_lines for each row execute function public.fee_lines_require_usable();

revoke execute on function public.fee_lines_require_usable() from public, anon, authenticated;
revoke execute on function public.catalog_add_fee(public.fee_category, bigint, text, text, text, text) from authenticated; -- thay bằng v2
grant execute on function public.catalog_add_fee_v2(public.fee_category, bigint, text, text, text, text, timestamptz, timestamptz) to authenticated;
grant execute on function public.catalog_update_fee(uuid, text, timestamptz, timestamptz) to authenticated;
grant execute on function public.catalog_set_fee_active(uuid, boolean) to authenticated;
grant execute on function public.catalog_delete_fee(uuid) to authenticated;
