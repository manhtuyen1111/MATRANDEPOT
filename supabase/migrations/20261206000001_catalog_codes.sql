-- ============================================================================
-- MATRAN DEPOT — DEC-219: MÃ DANH MỤC TỰ SINH + KÝ HIỆU SỬA ĐƯỢC (người dùng 2026-12-06)
--   "Mỗi mã trong danh mục tự động tạo, không thể sửa (VD Hãng tàu HT01, Size, Type, Phân loại) — để thêm / sửa / xóa;
--    mã tồn tại duy nhất". Chọn cách: THÊM mã tự sinh (khóa hiển thị, không sửa), GIỮ mã nghiệp vụ hiện tại thành KÝ HIỆU
--    (MSK, 40, HC, S…) — sửa được, không trùng, dùng cho EDI / in phiếu; sửa ký hiệu → cập nhật mọi dữ liệu dùng ký hiệu đó.
-- Hợp đồng: src/services/catalogCodes.ts (renameCatalogSymbol), src/services/api.ts (catalog_rename_symbol),
--           src/services/remote/loadState.ts (cột catalog_code).
-- Chỉ THÊM cột / hàm / trigger; đổi FK size / type sang ON UPDATE CASCADE (giữ nguyên tên cột, dữ liệu).
-- ============================================================================

-- 1) Cột MÃ TỰ SINH (duy nhất, không sửa)
alter table public.partners add column catalog_code text unique;
alter table public.container_sizes add column catalog_code text unique;
alter table public.container_types add column catalog_code text unique;
alter table public.stuffing_classes add column catalog_code text unique;

-- Mã kế tiếp theo tiền tố: HT01, HT02… (đủ 2 số, quá 99 thì 3 số)
create or replace function public.next_catalog_code(p_prefix text, p_table regclass) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_max int;
begin
  execute format('select coalesce(max(substring(catalog_code from %s)::int), 0) from %s where catalog_code ~ %L',
                 length(p_prefix) + 1, p_table, '^' || p_prefix || '[0-9]+$') into v_max;
  return p_prefix || lpad((v_max + 1)::text, 2, '0');
end $$;

-- Gán mã cho dữ liệu đang có (theo thứ tự tạo / sắp xếp)
do $$
declare r record;
begin
  for r in select id from public.partners where is_shipping_line order by created_at, code loop
    update public.partners set catalog_code = public.next_catalog_code('HT', 'public.partners') where id = r.id;
  end loop;
  for r in select id from public.partners where not is_shipping_line order by created_at, code loop
    update public.partners set catalog_code = public.next_catalog_code('KH', 'public.partners') where id = r.id;
  end loop;
  for r in select code from public.container_sizes order by sort_order, code loop
    update public.container_sizes set catalog_code = public.next_catalog_code('SZ', 'public.container_sizes') where code = r.code;
  end loop;
  for r in select code from public.container_types order by sort_order, code loop
    update public.container_types set catalog_code = public.next_catalog_code('TY', 'public.container_types') where code = r.code;
  end loop;
  for r in select id from public.stuffing_classes order by shipping_line_code, sort_order, code loop
    update public.stuffing_classes set catalog_code = public.next_catalog_code('PL', 'public.stuffing_classes') where id = r.id;
  end loop;
end $$;

-- Dòng mới tự có mã; mã không sửa được (tiền tố truyền qua tham số trigger; partners: HT hãng tàu / KH khách)
create or replace function public.catalog_code_assign() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    if old.catalog_code is not null and new.catalog_code is distinct from old.catalog_code then
      raise exception 'Mã danh mục % không sửa được.', old.catalog_code;
    end if;
    return new;
  end if;
  if new.catalog_code is null then new.catalog_code := public.next_catalog_code(tg_argv[0], tg_relid::regclass); end if;
  return new;
end $$;

create or replace function public.partner_code_assign() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    if old.catalog_code is not null and new.catalog_code is distinct from old.catalog_code then
      raise exception 'Mã danh mục % không sửa được.', old.catalog_code;
    end if;
    return new;
  end if;
  if new.catalog_code is null then
    new.catalog_code := public.next_catalog_code(case when new.is_shipping_line then 'HT' else 'KH' end, 'public.partners');
  end if;
  return new;
end $$;

create trigger partners_catalog_code before insert or update on public.partners for each row execute function public.partner_code_assign();
create trigger container_sizes_catalog_code before insert or update on public.container_sizes for each row execute function public.catalog_code_assign('SZ');
create trigger container_types_catalog_code before insert or update on public.container_types for each row execute function public.catalog_code_assign('TY');
create trigger stuffing_classes_catalog_code before insert or update on public.stuffing_classes for each row execute function public.catalog_code_assign('PL');

-- 2) FK size / type → ON UPDATE CASCADE (đổi ký hiệu size / type tự cập nhật bảng có FK)
do $$
declare r record;
begin
  for r in
    select c.conname, c.conrelid::regclass as tbl, a.attname as col, c.confrelid::regclass as ref
      from pg_constraint c
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
     where c.contype = 'f' and c.confrelid in ('public.container_sizes'::regclass, 'public.container_types'::regclass)
  loop
    execute format('alter table %s drop constraint %I', r.tbl, r.conname);
    execute format('alter table %s add constraint %I foreign key (%I) references %s (code) on update cascade', r.tbl, r.conname, r.col, r.ref);
  end loop;
end $$;

-- 3) ĐỔI KÝ HIỆU (Admin): p_kind = LINE | CUSTOMER | SIZE | TYPE | STUFFING (STUFFING: p_line = hãng tàu)
create or replace function public.catalog_rename_symbol(p_kind text, p_old text, p_new text, p_line text default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_old text := upper(trim(coalesce(p_old, '')));
  v_new text := upper(trim(coalesce(p_new, '')));
begin
  perform public.assert_admin();
  if v_new = '' or v_new !~ '^[A-Z0-9_-]+$' then raise exception 'Ký hiệu mới chỉ gồm chữ / số (không dấu, không khoảng trắng).'; end if;
  if v_new = v_old then return; end if;
  if p_kind in ('LINE', 'CUSTOMER') then
    if not exists (select 1 from public.partners where code = v_old) then raise exception 'Không tìm thấy ký hiệu %.', v_old; end if;
    if exists (select 1 from public.partners where code = v_new) then raise exception 'Ký hiệu % đã tồn tại.', v_new; end if;
    update public.partners set code = v_new, updated_at = now() where code = v_old; -- stuffing / cedex / repair_codes: ON UPDATE CASCADE
    if p_kind = 'LINE' then
      update public.fee_catalog set shipping_line_code = v_new where shipping_line_code = v_old;
      update public.gate_in_orders set shipping_line_code = v_new where shipping_line_code = v_old;
      update public.containers set shipping_line_code = v_new where shipping_line_code = v_old;
      update public.vouchers set shipping_line_code = v_new where shipping_line_code = v_old;
      update public.release_bookings set shipping_line_code = v_new where shipping_line_code = v_old;
      update public.vessel_lists set shipping_line_code = v_new where shipping_line_code = v_old;
    else
      update public.prepaid_receipts set customer_code = v_new where customer_code = v_old;
    end if;
  elsif p_kind in ('SIZE', 'TYPE') then
    if p_kind = 'SIZE' then
      if not exists (select 1 from public.container_sizes where code = v_old) then raise exception 'Không tìm thấy size %.', v_old; end if;
      if exists (select 1 from public.container_sizes where code = v_new) then raise exception 'Size % đã tồn tại.', v_new; end if;
      update public.container_sizes set code = v_new where code = v_old; -- FK ON UPDATE CASCADE
      update public.k80_tickets set size = v_new where size = v_old;
    else
      if not exists (select 1 from public.container_types where code = v_old) then raise exception 'Không tìm thấy type %.', v_old; end if;
      if exists (select 1 from public.container_types where code = v_new) then raise exception 'Type % đã tồn tại.', v_new; end if;
      update public.container_types set code = v_new where code = v_old;
      update public.k80_tickets set type = v_new where type = v_old;
    end if;
  elsif p_kind = 'STUFFING' then
    if not exists (select 1 from public.stuffing_classes where shipping_line_code = p_line and code = v_old) then raise exception 'Không tìm thấy phân loại %.', v_old; end if;
    if exists (select 1 from public.stuffing_classes where shipping_line_code = p_line and code = v_new) then raise exception 'Phân loại % đã tồn tại.', v_new; end if;
    update public.stuffing_classes set code = v_new where shipping_line_code = p_line and code = v_old;
    update public.containers set stuffing_class = v_new where shipping_line_code = p_line and stuffing_class = v_old;
    update public.gate_in_orders set stuffing_class = v_new where shipping_line_code = p_line and stuffing_class = v_old;
  else
    raise exception 'Loại danh mục không hợp lệ: %.', p_kind;
  end if;
  perform public.write_audit('ADMIN_RENAME_SYMBOL', 'CATALOG', v_new,
    format('[Admin Danh mục chung] Đổi ký hiệu %s: %s → %s', p_kind, v_old, v_new));
end $$;

-- 4) CHUẨN 4 CỘT (người dùng 2026-12-06): Mã | Tên viết tắt (= ký hiệu) | Tên đầy đủ | Mô tả — bổ sung cột còn thiếu
alter table public.partners add column description text not null default '';
alter table public.container_sizes add column name text not null default '', add column description text not null default '';
alter table public.container_types add column name text not null default '', add column description text not null default '';
alter table public.stuffing_classes add column name text not null default '';

-- Sửa Tên đầy đủ / Mô tả (Admin). Hãng tàu / khách: tên đầy đủ bắt buộc.
create or replace function public.catalog_update_info(p_kind text, p_symbol text, p_name text, p_description text, p_line text default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_name text := trim(coalesce(p_name, ''));
  v_desc text := trim(coalesce(p_description, ''));
begin
  perform public.assert_admin();
  if p_kind in ('LINE', 'CUSTOMER') then
    if v_name = '' then raise exception 'Vui lòng nhập Tên đầy đủ.'; end if;
    update public.partners set name = v_name, description = v_desc, updated_at = now() where code = p_symbol;
  elsif p_kind = 'SIZE' then
    update public.container_sizes set name = v_name, description = v_desc where code = p_symbol;
  elsif p_kind = 'TYPE' then
    update public.container_types set name = v_name, description = v_desc where code = p_symbol;
  elsif p_kind = 'STUFFING' then
    update public.stuffing_classes set name = v_name, description = nullif(v_desc, '') where shipping_line_code = p_line and code = p_symbol;
  else
    raise exception 'Loại danh mục không hợp lệ: %.', p_kind;
  end if;
  if not found then raise exception 'Không tìm thấy ký hiệu %.', p_symbol; end if;
  perform public.write_audit('ADMIN_UPDATE_CATALOG_INFO', 'CATALOG', p_symbol,
    format('[Admin Danh mục chung] Sửa thông tin %s %s: %s', p_kind, p_symbol, v_name));
end $$;
revoke execute on function public.catalog_update_info(text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.catalog_update_info(text, text, text, text, text) to authenticated;

revoke execute on function public.catalog_rename_symbol(text, text, text, text) from public, anon, authenticated;
grant execute on function public.catalog_rename_symbol(text, text, text, text) to authenticated;
revoke execute on function public.next_catalog_code(text, regclass) from public, anon, authenticated;
