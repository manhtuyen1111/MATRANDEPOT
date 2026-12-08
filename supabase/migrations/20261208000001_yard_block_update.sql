-- DEC-226 (2026-12-08): Admin SỬA cấu hình vị trí bãi (tên, mô tả, Bay / Row / Tier, kệ giám định). Mã không đổi.
-- Hàm riêng (không ghi đè catalog_upsert_yard_block): không cho thu nhỏ / bỏ chiều mà cont tồn bãi trong block đang dùng.
create or replace function public.catalog_update_yard_block(
  p_code text, p_name text, p_max_bay int, p_max_row int, p_max_tier int, p_description text, p_is_inspection_rack boolean
) returns public.yard_blocks
language plpgsql security definer set search_path = public as $$
declare
  v_code text := upper(trim(p_code));
  v_bay int := coalesce(p_max_bay, 0);
  v_row int := coalesce(p_max_row, 0);
  v_tier int := coalesce(p_max_tier, 0);
  v_used_bay int; v_used_row int; v_used_tier int;
  v_dims int[];
  v_out public.yard_blocks;
begin
  perform public.assert_admin();
  if v_code !~ '^BLOCK-' then v_code := 'BLOCK-' || v_code; end if;
  if not exists (select 1 from public.yard_blocks where code = v_code and is_active) then
    raise exception 'Không tìm thấy Vị trí %.', v_code;
  end if;
  if least(v_bay, v_row, v_tier) < 0 or greatest(v_bay, v_row, v_tier) > 999 then
    raise exception 'Số Bay / Row / Tier tối đa phải là số nguyên 1 → 999, hoặc để trống nếu không dùng.';
  end if;
  select coalesce(max(nullif(regexp_replace(coalesce(current_bay, ''), '\D', '', 'g'), '')::int), 0),
         coalesce(max(nullif(regexp_replace(coalesce(current_row, ''), '\D', '', 'g'), '')::int), 0),
         coalesce(max(nullif(regexp_replace(coalesce(current_tier, ''), '\D', '', 'g'), '')::int), 0)
    into v_used_bay, v_used_row, v_used_tier
    from public.containers where current_block = v_code and status <> 'GATED_OUT';
  if v_used_bay > 0 and (v_bay = 0 or v_used_bay > v_bay) then
    raise exception 'Không thể đặt Bay tối đa = %: đang có container tồn bãi ở Bay % trong %.', coalesce(nullif(v_bay, 0)::text, 'không dùng'), lpad(v_used_bay::text, 2, '0'), v_code;
  end if;
  if v_used_row > 0 and (v_row = 0 or v_used_row > v_row) then
    raise exception 'Không thể đặt Row tối đa = %: đang có container tồn bãi ở Row % trong %.', coalesce(nullif(v_row, 0)::text, 'không dùng'), lpad(v_used_row::text, 2, '0'), v_code;
  end if;
  if v_used_tier > 0 and (v_tier = 0 or v_used_tier > v_tier) then
    raise exception 'Không thể đặt Tier tối đa = %: đang có container tồn bãi ở Tier % trong %.', coalesce(nullif(v_tier, 0)::text, 'không dùng'), lpad(v_used_tier::text, 2, '0'), v_code;
  end if;
  v_dims := array_remove(array[v_bay, v_row, v_tier], 0);
  update public.yard_blocks set
    name = coalesce(nullif(trim(p_name), ''), name),
    max_bay = v_bay, max_row = v_row, max_tier = v_tier,
    capacity = case when cardinality(v_dims) = 0 then 0 else greatest(v_bay, 1) * greatest(v_row, 1) * greatest(v_tier, 1) end,
    description = coalesce(p_description, description),
    is_inspection_rack = coalesce(p_is_inspection_rack, is_inspection_rack)
  where code = v_code
  returning * into v_out;
  perform public.write_audit('ADMIN_UPDATE_YARD_BLOCK', 'CATALOG', v_code, format('[Admin Danh mục chung] Sửa vị trí %s (Bay %s / Row %s / Tier %s)', v_code, v_bay, v_row, v_tier));
  return v_out;
end $$;

revoke all on function public.catalog_update_yard_block(text, text, int, int, int, text, boolean) from public, anon;
grant execute on function public.catalog_update_yard_block(text, text, int, int, int, text, boolean) to authenticated;
