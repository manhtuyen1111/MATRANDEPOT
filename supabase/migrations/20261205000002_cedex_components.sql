-- ============================================================================
-- MATRAN DEPOT — DEC-209 (người dùng 2026-12-05): Giám định nhập chỗ hư theo 5 bước lấy mã từ CODE CEDEX (DEC-206)
--   ① Bộ phận (MÃ BỘ PHẬN — mới) → ② Mã hư hỏng (MÃ HƯ HỎNG, tự suy loại hư eEIR) → ③ PP sửa chữa (MÃ PP SỬA CHỮA — mới)
--   → ④ Kích thước → ⑤ Số lượng → tự ghép mô tả BỘPHẬN/PP/KÍCHTHƯỚC/SL (VD PAA/GS/30X20/1). Báo giá AEMS nhận sẵn Damage Code + Loc + Pcs.
--   cedex_codes thêm:
--     kind COMPONENT (MÃ BỘ PHẬN): side_codes / row_codes / col_codes = mặt / hàng / cột xuất hiện; damage_codes / methods = mã hư / PP sửa dùng được (trống = tất cả)
--     kind METHOD (MÃ PP SỬA CHỮA)
--     kind DAMAGE: eeir_type = loại hư eEIR Maersk (1–14, 16) tự gán khi Giám định chọn mã
--   RPC catalog_upsert_cedex_codes nhận thêm các trường trên (giữ chữ ký). Mọi nhân viên đang làm được đọc (RLS cũ) — máy Giám định tải.
-- Hợp đồng: src/services/cedexCatalog.ts (upsertCedexCodes). Chạy lại được.
-- ============================================================================

alter table public.cedex_codes drop constraint if exists cedex_codes_kind_check;
alter table public.cedex_codes add constraint cedex_codes_kind_check check (kind in ('LOCATION', 'DAMAGE', 'MATERIAL', 'COMPONENT', 'METHOD'));
alter table public.cedex_codes add column if not exists side_codes text[] not null default '{}';
alter table public.cedex_codes add column if not exists row_codes text[] not null default '{}';
alter table public.cedex_codes add column if not exists col_codes text[] not null default '{}';
alter table public.cedex_codes add column if not exists damage_codes text[] not null default '{}';
alter table public.cedex_codes add column if not exists methods text[] not null default '{}';
alter table public.cedex_codes add column if not exists eeir_type smallint;
alter table public.cedex_codes drop constraint if exists cedex_codes_eeir_type_check;
alter table public.cedex_codes add constraint cedex_codes_eeir_type_check check (eeir_type is null or eeir_type in (1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 16));

-- Mảng chữ hoa, bỏ trống / trùng
create or replace function public.cedex_text_array(p jsonb) returns text[]
language sql immutable set search_path = public as $$
  select coalesce(array_agg(distinct v order by v), '{}')
  from (select upper(trim(x)) v from jsonb_array_elements_text(case when jsonb_typeof(p) = 'array' then p else '[]'::jsonb end) x) s
  where v <> '';
$$;

create or replace function public.catalog_upsert_cedex_codes(p_shipping_line_code text, p_kind text, p_rows jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare
  v_line text := upper(trim(coalesce(p_shipping_line_code, '')));
  r jsonb;
  v_code text;
  v_name text;
  v_note text;
  v_sides text[];
  v_rows text[];
  v_cols text[];
  v_dmg text[];
  v_methods text[];
  v_eeir smallint;
  n int := 0;
begin
  perform public.assert_admin();
  if not exists (select 1 from public.partners where is_shipping_line and is_active and code = v_line) then
    raise exception 'Vui lòng chọn HÃNG TÀU theo Danh mục chung.';
  end if;
  if coalesce(p_kind, '') not in ('LOCATION', 'DAMAGE', 'MATERIAL', 'COMPONENT', 'METHOD') then raise exception 'Loại mã không hợp lệ.'; end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 then raise exception 'Không có dòng nào để lưu.'; end if;
  if (select count(distinct upper(trim(x->>'code'))) from jsonb_array_elements(p_rows) x) <> jsonb_array_length(p_rows) then
    raise exception 'Mã bị trùng trong danh sách lưu.';
  end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    n := n + 1;
    v_code := upper(trim(coalesce(r->>'code', '')));
    v_name := trim(coalesce(r->>'name', ''));
    v_note := nullif(trim(coalesce(r->>'note', '')), '');
    if v_code !~ '^[A-Z0-9]{1,10}$' then raise exception 'Dòng % (%): Mã gồm 1–10 chữ / số (không dấu cách).', n, coalesce(v_code, '-'); end if;
    if v_name = '' then raise exception 'Dòng % (%): Thiếu tên.', n, v_code; end if;
    if length(v_name) > 255 or length(coalesce(v_note, '')) > 255 then raise exception 'Dòng % (%): Tên / ghi chú tối đa 255 ký tự.', n, v_code; end if;
    v_sides := '{}'; v_rows := '{}'; v_cols := '{}'; v_dmg := '{}'; v_methods := '{}'; v_eeir := null;
    if p_kind = 'COMPONENT' then
      v_sides := public.cedex_text_array(r->'sides');
      v_rows := public.cedex_text_array(r->'rows');
      v_cols := public.cedex_text_array(r->'cols');
      v_dmg := public.cedex_text_array(r->'damageCodes');
      v_methods := public.cedex_text_array(r->'methods');
      if cardinality(v_sides) = 0 or not v_sides <@ array['D', 'F', 'L', 'R', 'T', 'U', 'B'] then
        raise exception 'Dòng % (%): Mặt xuất hiện gồm D / F / L / R / T / U / B (ít nhất 1).', n, v_code;
      end if;
      if not v_rows <@ array['H', 'T', 'B', 'G', 'L', 'R'] then raise exception 'Dòng % (%): Hàng gồm H / T / B / G / L / R.', n, v_code; end if;
      if not v_cols <@ array['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'] then raise exception 'Dòng % (%): Cột gồm 0–9 (0 = cột 10).', n, v_code; end if;
    elsif p_kind = 'DAMAGE' and coalesce(r->>'eeirType', '') <> '' then
      v_eeir := (r->>'eeirType')::smallint;
      if v_eeir not in (1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 16) then raise exception 'Dòng % (%): Loại hư eEIR không hợp lệ.', n, v_code; end if;
    end if;
    insert into public.cedex_codes (shipping_line_code, kind, code, name, note, is_active, side_codes, row_codes, col_codes, damage_codes, methods, eeir_type)
    values (v_line, p_kind, v_code, v_name, v_note, coalesce((r->>'isActive')::boolean, true), v_sides, v_rows, v_cols, v_dmg, v_methods, v_eeir)
    on conflict (shipping_line_code, kind, code) do update
      set name = excluded.name, note = excluded.note, is_active = excluded.is_active, side_codes = excluded.side_codes, row_codes = excluded.row_codes,
          col_codes = excluded.col_codes, damage_codes = excluded.damage_codes, methods = excluded.methods, eeir_type = excluded.eeir_type, updated_at = now();
  end loop;
  perform public.write_audit('ADMIN_UPSERT_CEDEX', 'CATALOG', v_line || '-' || p_kind,
    format('[Admin Danh mục chung] CODE CEDEX %s hãng %s: lưu %s mã', p_kind, v_line, n));
  return n;
end $$;
