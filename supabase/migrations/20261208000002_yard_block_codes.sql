-- DEC-226 (bổ sung 2026-12-08): Vị trí bãi theo chuẩn danh mục DEC-219
--   • Mã tự sinh V1001, V1002… (catalog_code) — duy nhất, không sửa.
--   • Mã Vị trí (code = BLOCK-…) sửa được, không trùng → cập nhật cont đang đứng (FK ON UPDATE CASCADE) + K80 target_block.
--     Lịch sử vị trí (location_history) giữ nguyên chữ cũ — là lịch sử.

alter table public.yard_blocks add column if not exists catalog_code text unique;

create or replace function public.next_yard_block_code() returns text
language sql security definer set search_path = public as $$
  select 'V' || (greatest(coalesce(max(substring(catalog_code from 2)::int), 1000), 1000) + 1)::text
  from public.yard_blocks where catalog_code ~ '^V[0-9]+$';
$$;

do $$
declare r record;
begin
  for r in select code from public.yard_blocks where catalog_code is null order by code loop
    update public.yard_blocks set catalog_code = public.next_yard_block_code() where code = r.code;
  end loop;
end $$;

create or replace function public.yard_block_code_assign() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    if old.catalog_code is not null and new.catalog_code is distinct from old.catalog_code then
      raise exception 'Mã danh mục % không sửa được.', old.catalog_code;
    end if;
    return new;
  end if;
  if new.catalog_code is null then new.catalog_code := public.next_yard_block_code(); end if;
  return new;
end $$;
drop trigger if exists yard_blocks_catalog_code on public.yard_blocks;
create trigger yard_blocks_catalog_code before insert or update on public.yard_blocks for each row execute function public.yard_block_code_assign();

-- containers.current_block → ON UPDATE CASCADE
do $$
declare r record;
begin
  for r in select conname from pg_constraint
    where conrelid = 'public.containers'::regclass and contype = 'f' and confrelid = 'public.yard_blocks'::regclass loop
    execute format('alter table public.containers drop constraint %I', r.conname);
  end loop;
  alter table public.containers add constraint containers_current_block_fkey
    foreign key (current_block) references public.yard_blocks (code) on update cascade;
end $$;

-- Sửa cấu hình + đổi Mã Vị trí (thay hàm 7 tham số của 20261208000001)
drop function if exists public.catalog_update_yard_block(text, text, int, int, int, text, boolean);
create or replace function public.catalog_update_yard_block(
  p_code text, p_new_code text, p_name text, p_max_bay int, p_max_row int, p_max_tier int, p_description text, p_is_inspection_rack boolean
) returns public.yard_blocks
language plpgsql security definer set search_path = public as $$
declare
  v_code text := upper(trim(p_code));
  v_new text := upper(regexp_replace(trim(coalesce(nullif(p_new_code, ''), p_code)), '\s+', '-', 'g'));
  v_bay int := coalesce(p_max_bay, 0);
  v_row int := coalesce(p_max_row, 0);
  v_tier int := coalesce(p_max_tier, 0);
  v_used_bay int; v_used_row int; v_used_tier int;
  v_out public.yard_blocks;
begin
  perform public.assert_admin();
  if v_code !~ '^BLOCK-' then v_code := 'BLOCK-' || v_code; end if;
  if v_new !~ '^BLOCK-' then v_new := 'BLOCK-' || v_new; end if;
  if v_new !~ '^BLOCK-[A-Z0-9-]{1,20}$' then
    raise exception 'Mã Vị trí chỉ gồm chữ, số, dấu gạch ngang (VD: A, B1, KHO-2).';
  end if;
  if not exists (select 1 from public.yard_blocks where code = v_code and is_active) then
    raise exception 'Không tìm thấy Vị trí %.', v_code;
  end if;
  if v_new <> v_code and exists (select 1 from public.yard_blocks where code = v_new) then
    raise exception 'Mã Vị trí "%" đã tồn tại trong Danh mục chung.', v_new;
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
  update public.yard_blocks set
    code = v_new, -- containers.current_block cập nhật theo (ON UPDATE CASCADE)
    name = coalesce(nullif(trim(p_name), ''), name),
    max_bay = v_bay, max_row = v_row, max_tier = v_tier,
    capacity = case when v_bay + v_row + v_tier = 0 then 0 else greatest(v_bay, 1) * greatest(v_row, 1) * greatest(v_tier, 1) end,
    description = coalesce(p_description, description),
    is_inspection_rack = coalesce(p_is_inspection_rack, is_inspection_rack)
  where code = v_code
  returning * into v_out;
  if v_new <> v_code then
    update public.k80_tickets set target_block = v_new where target_block = v_code;
  end if;
  perform public.write_audit('ADMIN_UPDATE_YARD_BLOCK', 'CATALOG', v_new,
    format('[Admin Danh mục chung] Sửa vị trí %s%s (Bay %s / Row %s / Tier %s)', v_code, case when v_new <> v_code then ' → ' || v_new else '' end, v_bay, v_row, v_tier));
  return v_out;
end $$;

revoke all on function public.catalog_update_yard_block(text, text, text, int, int, int, text, boolean) from public, anon;
grant execute on function public.catalog_update_yard_block(text, text, text, int, int, int, text, boolean) to authenticated;
revoke all on function public.next_yard_block_code() from public, anon;
revoke all on function public.yard_block_code_assign() from public, anon, authenticated;
