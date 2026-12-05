-- ============================================================================
-- LẤY MÃ CODE CEDEX ĐÃ NHẬP TRONG APP GIÁM ĐỊNH (giamdinhMTD) → NẠP VÀO MATRAN DEPOT (hãng MSK) — DEC-209
--
-- BƯỚC 1: mở Supabase của APP GIÁM ĐỊNH → SQL Editor → dán TOÀN BỘ file này → Run.
--         Kết quả: 1 ô "sql_nap_vao_matran_depot" — bấm vào ô, copy hết nội dung.
-- BƯỚC 2: mở Supabase của MATRAN DEPOT (matrandepot - staging) → SQL Editor → New query → dán nội dung vừa copy → Run.
--         Cuối cùng ra bảng đếm COMPONENT / DAMAGE / METHOD.
--
-- Chỉ ĐỌC ở app giám định (không sửa gì). Ở MATRAN DEPOT: mã đã có thì cập nhật, chạy lại được.
-- Cần MATRAN DEPOT đã chạy migration 20261205000002_cedex_components và có hãng tàu MSK.
-- Mã hư app giám định không có loại eEIR tương ứng → gán: 17 Xước → 16 Khác, 18 Cong vênh → 13 Cong, 100 Cong → 13, 101 Kẹt → 16, mã khác → 16.
-- ============================================================================
with s as (
  select
    (select value::jsonb from public.app_settings where key = 'damage_types' and value like '[%') as dt,
    (select value::jsonb from public.app_settings where key = 'repairs' and value like '[%') as rp,
    (select value::jsonb from public.app_settings where key = 'parts' and value like '[%') as pt
),
dmg as (
  select coalesce(jsonb_agg(jsonb_build_object(
    'code', upper(trim(t->>'key')), 'name', trim(t->>'label'),
    'eeirType', case when (t->>'code')::int in (1,2,3,4,5,6,7,8,9,10,11,12,13,14,16) then (t->>'code')::int
                     when (t->>'code')::int in (18, 100) then 13 else 16 end)), '[]'::jsonb) j
  from s, jsonb_array_elements(coalesce(s.dt, '[]')) t
  where coalesce(trim(t->>'key'), '') <> ''
),
mth as (
  select coalesce(jsonb_agg(jsonb_build_object('code', upper(trim(r->>'code')), 'name', trim(coalesce(r->>'name', '')))), '[]'::jsonb) j
  from s, jsonb_array_elements(coalesce(s.rp, '[]')) r
  where coalesce(trim(r->>'code'), '') <> ''
),
cmp as (
  select coalesce(jsonb_agg(jsonb_build_object(
    'code', upper(trim(p->>'code')), 'name', trim(coalesce(p->>'name', '')),
    'sides', coalesce(p->'sides', '[]'), 'rows', coalesce(p->'rows', '[]'), 'cols', coalesce(p->'cols', '[]'),
    'methods', coalesce(p->'repairs', '[]'),
    -- mã hư của bộ phận lưu bằng số → đổi sang mã chữ (BR, DT…) theo damage_types
    'damageCodes', coalesce((select jsonb_agg(upper(trim(t->>'key')))
                             from jsonb_array_elements(coalesce(p->'types', '[]')) n
                             join jsonb_array_elements(coalesce(s.dt, '[]')) t on (t->>'code') = n #>> '{}'), '[]'))), '[]'::jsonb) j
  from s, jsonb_array_elements(coalesce(s.pt, '[]')) p
  where coalesce(trim(p->>'code'), '') <> ''
)
select
  (select jsonb_array_length(j) from cmp) as so_bo_phan,
  (select jsonb_array_length(j) from dmg) as so_ma_hu,
  (select jsonb_array_length(j) from mth) as so_pp_sua,
  format($sql$
-- NẠP MÃ TỪ APP GIÁM ĐỊNH VÀO MATRAN DEPOT (hãng MSK) — chạy ở SQL Editor của MATRAN DEPOT
do $do$
declare r jsonb;
begin
  if not exists (select 1 from public.partners where code = 'MSK' and is_shipping_line) then
    raise exception 'Chưa có hãng tàu MSK trong Danh mục — thêm hãng trước rồi chạy lại.';
  end if;
  for r in select * from jsonb_array_elements(%L::jsonb) loop
    insert into public.cedex_codes (shipping_line_code, kind, code, name, eeir_type)
    values ('MSK', 'DAMAGE', r->>'code', coalesce(nullif(r->>'name', ''), r->>'code'), (r->>'eeirType')::smallint)
    on conflict (shipping_line_code, kind, code) do update set name = excluded.name, eeir_type = excluded.eeir_type, is_active = true, updated_at = now();
  end loop;
  for r in select * from jsonb_array_elements(%L::jsonb) loop
    insert into public.cedex_codes (shipping_line_code, kind, code, name)
    values ('MSK', 'METHOD', r->>'code', coalesce(nullif(r->>'name', ''), r->>'code'))
    on conflict (shipping_line_code, kind, code) do update set name = excluded.name, is_active = true, updated_at = now();
  end loop;
  for r in select * from jsonb_array_elements(%L::jsonb) loop
    insert into public.cedex_codes (shipping_line_code, kind, code, name, side_codes, row_codes, col_codes, damage_codes, methods)
    values ('MSK', 'COMPONENT', r->>'code', coalesce(nullif(r->>'name', ''), r->>'code'), public.cedex_text_array(r->'sides'), public.cedex_text_array(r->'rows'),
      public.cedex_text_array(r->'cols'), public.cedex_text_array(r->'damageCodes'), public.cedex_text_array(r->'methods'))
    on conflict (shipping_line_code, kind, code) do update set name = excluded.name, side_codes = excluded.side_codes, row_codes = excluded.row_codes,
      col_codes = excluded.col_codes, damage_codes = excluded.damage_codes, methods = excluded.methods, is_active = true, updated_at = now();
  end loop;
end $do$;
select kind, count(*) from public.cedex_codes where shipping_line_code = 'MSK' and kind in ('COMPONENT', 'DAMAGE', 'METHOD') group by kind order by kind;
$sql$, (select j::text from dmg), (select j::text from mth), (select j::text from cmp)) as sql_nap_vao_matran_depot;
