-- DEC-227 (2026-12-08): IMPORT TỒN VỎ ĐẦU KỲ — chỉ Admin, tất cả hoặc không (1 giao dịch).
--   Mỗi cont: hồ sơ HV- (mã theo NGÀY VÀO BÃI), TRONG BÃI, vị trí trống, không chứng từ / phiếu thu / K80 / việc chờ / CODECO.
--   AGE được trống riêng cho cont tồn đầu kỳ (ngoại lệ DEC-147); Văn phòng / Quản lý sửa AGE ở Tồn vỏ.
--   Cùng quy tắc với src/services/openingStock.ts. Không ghi đè hàm dùng chung (next_code…) — tạo hàm riêng.

alter table public.gate_in_orders add column if not exists opening_stock boolean not null default false;
alter table public.containers add column if not exists opening_stock boolean not null default false;
alter table public.containers add column if not exists inspection_note text;

-- AGE: cont tồn đầu kỳ được trống
alter table public.gate_in_orders drop constraint gate_in_orders_age_required;
alter table public.gate_in_orders add constraint gate_in_orders_age_required
  check (condition_class = 'W-SURVEY' or manufacture_year is not null or opening_stock);
alter table public.containers drop constraint containers_age_required;
alter table public.containers add constraint containers_age_required
  check (condition_class = 'W-SURVEY' or manufacture_year is not null or opening_stock);

-- Vị trí: cont tồn đầu kỳ TRONG BÃI được chưa có vị trí (ràng buộc không tên ở yard_tables → tìm theo nội dung)
do $$
declare r record;
begin
  for r in
    select conname from pg_constraint
    where contype = 'c' and conrelid = 'public.containers'::regclass
      and pg_get_constraintdef(oid) ilike '%current_block IS NOT NULL%'
  loop
    execute format('alter table public.containers drop constraint %I', r.conname);
  end loop;
end $$;
alter table public.containers add constraint containers_location_required
  check (status in ('WAITING_PLACEMENT', 'GATED_OUT') or current_block is not null or opening_stock);

-- Chữ số kiểm tra ISO 6346 (như containerOcr.ts isValidContainerNo)
create or replace function public.iso6346_valid(p_no text) returns boolean
language plpgsql immutable set search_path = public as $$
declare
  v_letters text := 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  v_vals int[] := '{}';
  v int := 10;
  v_sum int := 0;
  i int;
  ch text;
begin
  if p_no !~ '^[A-Z]{3}[UJZ][0-9]{7}$' then return false; end if;
  for i in 1..26 loop
    if v % 11 = 0 then v := v + 1; end if;
    v_vals := v_vals || v;
    v := v + 1;
  end loop;
  for i in 0..9 loop
    ch := substr(p_no, i + 1, 1);
    v_sum := v_sum + (case when i < 4 then v_vals[position(ch in v_letters)] else ch::int end) * (2 ^ i)::int;
  end loop;
  return (v_sum % 11) % 10 = substr(p_no, 11, 1)::int;
end $$;

-- Mã HV- theo ngày chỉ định (giờ Việt Nam) — dùng chung bảng bộ đếm với next_code
create or replace function public.next_code_on(p_prefix text, p_at timestamptz) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_period text := to_char(p_at at time zone 'Asia/Ho_Chi_Minh', 'YYMMDD');
  v_no int;
begin
  if p_prefix <> 'HV' then raise exception 'Loại mã không hợp lệ: %', p_prefix; end if;
  insert into public.code_counters as c (prefix, period, last_no) values (p_prefix, v_period, 1)
  on conflict on constraint code_counters_pkey do update set last_no = c.last_no + 1
  returning c.last_no into v_no;
  if v_no >= 1000 then raise exception 'Đã hết số mã % trong ngày %.', p_prefix, v_period; end if;
  return p_prefix || '-' || v_period || '-' || lpad(v_no::text, 3, '0');
end $$;

-- p_rows: [{containerNo, size, type, shippingLineCode, gateInAt, conditionClass, manufactureYear?, stuffingClass?, bookingNo?, inspectionNote?}]
create or replace function public.import_opening_stock(p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me public.staff;
  r jsonb;
  n int := 0;
  v_no text; v_size text; v_type text; v_line text; v_cond text; v_stuff text; v_book text; v_note text;
  v_at timestamptz; v_age int;
  v_code text;
  v_gin uuid;
  v_seen text[] := '{}';
begin
  me := public.assert_admin();
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 then
    raise exception 'Không có dòng nào để import.';
  end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    n := n + 1;
    v_no := upper(trim(coalesce(r->>'containerNo', '')));
    v_size := upper(trim(coalesce(r->>'size', '')));
    v_type := upper(trim(coalesce(r->>'type', '')));
    v_line := upper(trim(coalesce(r->>'shippingLineCode', '')));
    v_cond := upper(trim(coalesce(r->>'conditionClass', '')));
    v_stuff := nullif(upper(trim(coalesce(r->>'stuffingClass', ''))), '');
    v_book := nullif(trim(coalesce(r->>'bookingNo', '')), '');
    v_note := nullif(trim(coalesce(r->>'inspectionNote', '')), '');
    v_age := nullif(r->>'manufactureYear', '')::int;
    begin
      v_at := (r->>'gateInAt')::timestamptz;
    exception when others then
      raise exception 'Dòng % (%): Ngày vào bãi sai định dạng.', n, v_no;
    end;
    if v_no !~ '^[A-Z]{4}[0-9]{7}$' then raise exception 'Dòng % (%): Số container sai định dạng.', n, v_no; end if;
    if not public.iso6346_valid(v_no) then raise exception 'Dòng % (%): Số container sai chữ số kiểm tra (ISO 6346).', n, v_no; end if;
    if v_no = any (v_seen) then raise exception 'Dòng % (%): trùng trong danh sách.', n, v_no; end if;
    v_seen := v_seen || v_no;
    if not exists (select 1 from public.container_sizes where code = v_size) then raise exception 'Dòng % (%): Size "%" không có trong Danh mục.', n, v_no, v_size; end if;
    if not exists (select 1 from public.container_types where code = v_type) then raise exception 'Dòng % (%): Type "%" không có trong Danh mục.', n, v_no, v_type; end if;
    if not exists (select 1 from public.partners where code = v_line and is_shipping_line) then
      raise exception 'Dòng % (%): Hãng tàu "%" không có trong Danh mục.', n, v_no, v_line;
    end if;
    if v_at is null or v_at > now() then raise exception 'Dòng % (%): Ngày vào bãi trống hoặc sau thời điểm import.', n, v_no; end if;
    if v_cond not in ('AV', 'DAMAGE') then raise exception 'Dòng % (%): Trạng thái chỉ nhận AV hoặc DAMAGE.', n, v_no; end if;
    if v_age is not null and (v_age < 1980 or v_age > extract(year from now())::int) then
      raise exception 'Dòng % (%): AGE phải là năm 1980 → %.', n, v_no, extract(year from now())::int;
    end if;
    if v_stuff is not null and not exists (
      select 1 from public.stuffing_classes where shipping_line_code = v_line and code = v_stuff and is_active
    ) then
      raise exception 'Dòng % (%): Phân loại "%" không có trong Danh mục của hãng %.', n, v_no, v_stuff, v_line;
    end if;
    if exists (select 1 from public.containers where container_no = v_no and status <> 'GATED_OUT') then
      raise exception 'Dòng % (%): Container đang có trong bãi.', n, v_no;
    end if;

    v_code := public.next_code_on('HV', v_at);
    insert into public.gate_in_orders (
      code, gate_in_type, status, condition_class, damage_remarks, stuffing_class, cleaning_items, manufacture_year,
      field_by, field_by_name, field_at, container_no, size, type, shipping_line_code, order_doc_no,
      office_by, office_by_name, office_at, gate_in_ok_by, gate_in_ok_by_name, gate_in_ok_at, opening_stock
    ) values (
      v_code, 'CUSTOMER_RETURN', 'GATE_IN_OK', v_cond::public.condition_class, '{}', v_stuff, array['KHÔNG VỆ SINH'], v_age,
      me.id, me.full_name, v_at, v_no, v_size, v_type, v_line, v_book,
      me.id, me.full_name, now(), me.id, me.full_name, v_at, true
    ) returning id into v_gin;
    insert into public.containers (
      dossier_code, gate_in_id, container_no, size, type, manufacture_year, shipping_line_code, status, condition_class,
      stuffing_class, cleaning_items, active_qr_code, is_paid, gate_in_at, opening_stock, inspection_note
    ) values (
      v_code, v_gin, v_no, v_size, v_type, v_age, v_line, 'IN_YARD', v_cond::public.condition_class,
      v_stuff, array['KHÔNG VỆ SINH'], 'QR-' || v_code, false, v_at, true, v_note
    );
  end loop;
  perform public.write_audit('ADMIN_IMPORT_OPENING_STOCK', 'CONTAINER', n::text, format('[Admin] Import TỒN ĐẦU KỲ: %s container', n));
  return jsonb_build_object('count', n);
end $$;

-- Sửa AGE ở Tồn vỏ — chỉ cont tồn đầu kỳ đang trong bãi
create or replace function public.update_opening_stock_age(p_container_id uuid, p_year int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me public.staff;
  c public.containers;
begin
  me := public.assert_permission('OFFICE_NOTE', 'chỉ Văn phòng / Quản lý được sửa AGE ở Tồn vỏ.');
  c := public.lock_container_by_id(p_container_id);
  if c.id is null or c.status = 'GATED_OUT' then raise exception 'Không tìm thấy container đang trong bãi.'; end if;
  if not c.opening_stock then raise exception 'Chỉ sửa AGE cho container TỒN ĐẦU KỲ.'; end if;
  if p_year is not null and (p_year < 1980 or p_year > extract(year from now())::int) then
    raise exception 'AGE phải là năm 1980 → %.', extract(year from now())::int;
  end if;
  update public.containers set manufacture_year = p_year where id = c.id;
  perform public.write_audit('UPDATE_AGE', 'CONTAINER', c.container_no,
    format('[Tồn vỏ] %s: AGE %s → %s', c.container_no, coalesce(c.manufacture_year::text, '—'), coalesce(p_year::text, '—')), c.dossier_code);
  return jsonb_build_object('id', c.id);
end $$;

revoke all on function public.iso6346_valid(text) from public, anon;
revoke all on function public.next_code_on(text, timestamptz) from public, anon, authenticated;
revoke all on function public.import_opening_stock(jsonb) from public, anon;
revoke all on function public.update_opening_stock_age(uuid, int) from public, anon;
grant execute on function public.iso6346_valid(text) to authenticated;
grant execute on function public.import_opening_stock(jsonb) to authenticated;
grant execute on function public.update_opening_stock_age(uuid, int) to authenticated;

-- Cont tồn đầu kỳ chưa có vị trí: Văn phòng SỬA VỊ TRÍ / Xe nâng ĐẢO CHUYỂN để xếp vào ô (định nghĩa lại — chỉ đổi điều kiện vị trí)
create or replace function public.shift_container(
  p_request_id uuid, p_container_id uuid, p_block text, p_bay text default null, p_row text default null,
  p_tier text default null, p_note text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_prev jsonb := public.idem_get(p_request_id);
  c public.containers;
  s record;
  v_from text;
  v_to text;
begin
  if v_prev is not null then return v_prev; end if;
  perform public.assert_permission('FORKLIFT_OPS', 'chỉ Bộ phận Xe nâng / Hiện trường / Văn phòng / Quản lý mới được đảo chuyển.');
  c := public.lock_container_by_id(p_container_id);
  if c.id is null then raise exception 'Không tìm thấy container đang tồn bãi.'; end if;
  if c.status not in ('IN_YARD', 'ALLOCATED') or (c.current_block is null and not c.opening_stock) then
    raise exception 'Container % chưa có vị trí chính thức trong bãi.', c.container_no;
  end if;
  select * into s from public.validate_target_slot(c.id, p_block, p_bay, p_row, p_tier);
  v_from := public.format_location(c.current_block, c.current_bay, c.current_row, c.current_tier);
  v_to := public.format_location(s.slot_block, s.slot_bay, s.slot_row, s.slot_tier);
  if v_from = v_to then raise exception 'Vị trí mới trùng với vị trí hiện tại.'; end if;
  update public.containers set current_block = s.slot_block, current_bay = s.slot_bay, current_row = s.slot_row, current_tier = s.slot_tier,
    forklift_task = 'NONE'
  where id = c.id;
  perform public.add_location_history(c, v_from, v_to, 'YARD_SHIFT', coalesce(nullif(trim(p_note), ''), 'ĐẢO CHUYỂN'));
  perform public.write_audit('YARD_SHIFT', 'CONTAINER', c.dossier_code,
    format('[Hồ sơ %s] ĐẢO CHUYỂN %s: %s -> %s', c.dossier_code, c.container_no, v_from, v_to), c.dossier_code);
  return public.idem_put(p_request_id, 'shift_container', jsonb_build_object('id', c.id, 'location', v_to));
end $$;

create or replace function public.correct_container_location(
  p_container_id uuid, p_block text, p_bay text default null, p_row text default null, p_tier text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  c public.containers;
  s record;
  v_from text;
  v_to text;
begin
  perform public.assert_permission('YARD_LOCATION_CORRECT', 'chỉ Văn phòng / Quản lý được sửa vị trí bãi.');
  c := public.lock_container_by_id(p_container_id);
  if c.id is null then raise exception 'Không tìm thấy container đang tồn bãi.'; end if;
  if c.status not in ('IN_YARD', 'ALLOCATED') or (c.current_block is null and not c.opening_stock) then
    raise exception 'Container % chưa có vị trí chính thức trong bãi.', c.container_no;
  end if;
  select * into s from public.validate_target_slot(c.id, p_block, p_bay, p_row, p_tier);
  v_from := public.format_location(c.current_block, c.current_bay, c.current_row, c.current_tier);
  v_to := public.format_location(s.slot_block, s.slot_bay, s.slot_row, s.slot_tier);
  if v_from = v_to then raise exception 'Vị trí mới trùng với vị trí hiện tại.'; end if;
  update public.containers set current_block = s.slot_block, current_bay = s.slot_bay, current_row = s.slot_row, current_tier = s.slot_tier
  where id = c.id;
  -- CR-02: chỉ nhật ký hệ thống, không phải lịch sử tác nghiệp Xe nâng
  perform public.write_audit('YARD_LOCATION_CORRECTION', 'CONTAINER', c.dossier_code,
    format('[Hồ sơ %s] Văn phòng SỬA VỊ TRÍ %s: %s -> %s', c.dossier_code, c.container_no, v_from, v_to), c.dossier_code);
  return jsonb_build_object('id', c.id, 'location', v_to);
end $$;
