-- ============================================================================
-- MATRAN DEPOT — DEC-236: LÁI XE đăng ký cont NHẬP TÀU
--   • staff.vehicles: các xe Admin gán [{truckNo (đầu kéo), trailerNo (rơ moóc)}] — admin_set_driver_vehicles.
--     Đọc theo RLS staff_self_or_admin sẵn có (Admin + chính lái xe).
--   • vessel_list_items.registered_*: lái xe đăng ký xe nhận cont (trước Giám định) — register / cancel_vessel_import_truck.
--   • inspect_vessel_import_item: cont đã đăng ký → lấy số xe đăng ký (Giám định không nhập lại).
--     Chép nguyên từ 20261212000002_deferred_no_door_photo.sql, chỉ đổi dòng v_truck.
-- Hợp đồng: src/services/driver.ts, inspectVesselImportItem (vessel.ts).
-- ============================================================================

insert into public.role_permissions (permission, role) values ('VESSEL_TRUCK_REGISTER', 'DRIVER') on conflict do nothing;

alter table public.staff add column if not exists vehicles jsonb not null default '[]'::jsonb;
alter table public.vessel_list_items
  add column if not exists registered_truck_no text,
  add column if not exists registered_by uuid references public.staff (id),
  add column if not exists registered_by_name text,
  add column if not exists registered_at timestamptz;

-- Admin gán xe cho lái xe (cùng quy tắc updateDriverVehicles)
create or replace function public.admin_set_driver_vehicles(p_staff_id uuid, p_vehicles jsonb) returns public.staff
language plpgsql security definer set search_path = public as $$
declare
  me public.staff := public.assert_admin();
  v_row public.staff;
  v jsonb;
  v_clean jsonb := '[]'::jsonb;
  v_truck text;
  v_trailer text;
  v_owner public.staff;
begin
  if not exists (select 1 from public.staff_roles where staff_id = p_staff_id and role = 'DRIVER') then
    raise exception 'Nhân viên không có vai trò Lái xe.';
  end if;
  for v in select * from jsonb_array_elements(coalesce(p_vehicles, '[]'::jsonb)) loop
    v_truck := nullif(upper(regexp_replace(coalesce(v->>'truckNo', ''), '\s', '', 'g')), '');
    v_trailer := nullif(upper(regexp_replace(coalesce(v->>'trailerNo', ''), '\s', '', 'g')), '');
    if v_truck is null and v_trailer is null then continue; end if;
    if v_truck is null then raise exception 'Xe rơ moóc % thiếu SỐ ĐẦU KÉO.', v_trailer; end if;
    if v_clean @> jsonb_build_array(jsonb_build_object('truckNo', v_truck)) then raise exception 'Số đầu kéo % bị trùng.', v_truck; end if;
    v_clean := v_clean || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('truckNo', v_truck, 'trailerNo', v_trailer)));
  end loop;
  if jsonb_array_length(v_clean) = 0 then raise exception 'Lái xe phải có ít nhất 1 xe (số đầu kéo).'; end if;
  select s.* into v_owner from public.staff s, jsonb_array_elements(s.vehicles) x
    where s.id <> p_staff_id and s.is_active and v_clean @> jsonb_build_array(jsonb_build_object('truckNo', x->>'truckNo')) limit 1;
  if v_owner.id is not null then raise exception 'Đầu kéo đã gán cho %.', v_owner.full_name; end if;
  update public.staff set vehicles = v_clean where id = p_staff_id returning * into v_row;
  if v_row.id is null then raise exception 'Không tìm thấy nhân viên.'; end if;
  perform public.write_audit('ADMIN_UPDATE_DRIVER_VEHICLES', 'STAFF', v_row.username,
    format('Admin gán xe cho Lái xe %s (%s): %s', v_row.full_name, v_row.staff_code,
      (select string_agg(concat_ws(' / ', x->>'truckNo', x->>'trailerNo'), ', ') from jsonb_array_elements(v_clean) x)));
  return v_row;
end $$;
revoke execute on function public.admin_set_driver_vehicles(uuid, jsonb) from public, anon;
grant execute on function public.admin_set_driver_vehicles(uuid, jsonb) to authenticated;

create or replace function public.register_vessel_import_truck(p_list_id uuid, p_item_id uuid, p_truck_no text) returns void
language plpgsql security definer set search_path = public as $$
declare
  me public.staff := public.assert_permission('VESSEL_TRUCK_REGISTER', 'chỉ Lái xe được đăng ký nhận cont Nhập tàu.');
  v_truck text := upper(regexp_replace(coalesce(p_truck_no, ''), '\s', '', 'g'));
  l public.vessel_lists;
  i public.vessel_list_items;
begin
  if not (me.vehicles @> jsonb_build_array(jsonb_build_object('truckNo', v_truck))) then
    raise exception 'Số xe % không được gán cho bạn — liên hệ Admin.', v_truck;
  end if;
  select * into l from public.vessel_lists where id = p_list_id and mode = 'NHAP_TAU';
  select * into i from public.vessel_list_items where id = p_item_id and list_id = p_list_id for update;
  if l.id is null or i.id is null then raise exception 'Không tìm thấy cont trong danh sách Nhập tàu.'; end if;
  if not (v_truck = any (l.truck_nos)) then raise exception 'Xe % không có trong danh sách xe nhập tàu %.', v_truck, l.vessel_name; end if;
  if l.approved_at is not null then raise exception 'Danh sách tàu % đã duyệt.', l.vessel_name; end if;
  if i.status <> 'PENDING' then raise exception 'Cont % đã giám định — không đăng ký được.', i.container_no; end if;
  if i.registered_truck_no is not null then raise exception 'Cont % đã có xe % đăng ký.', i.container_no, i.registered_truck_no; end if;
  update public.vessel_list_items set registered_truck_no = v_truck, registered_by = me.id, registered_by_name = me.full_name, registered_at = now()
  where id = i.id;
  perform public.write_audit('VESSEL_TRUCK_REGISTER', 'VESSEL', i.container_no,
    format('Lái xe %s đăng ký xe %s nhận cont %s (Nhập tàu %s)', me.full_name, v_truck, i.container_no, l.vessel_name));
end $$;
revoke execute on function public.register_vessel_import_truck(uuid, uuid, text) from public, anon;
grant execute on function public.register_vessel_import_truck(uuid, uuid, text) to authenticated;

create or replace function public.cancel_vessel_import_truck(p_list_id uuid, p_item_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  me public.staff := public.assert_permission('VESSEL_TRUCK_REGISTER', 'chỉ Lái xe được hủy đăng ký cont Nhập tàu.');
  i public.vessel_list_items;
begin
  select * into i from public.vessel_list_items where id = p_item_id and list_id = p_list_id for update;
  if i.id is null then raise exception 'Không tìm thấy cont trong danh sách Nhập tàu.'; end if;
  if i.registered_by is distinct from me.id then raise exception 'Bạn chưa đăng ký cont %.', i.container_no; end if;
  if i.status <> 'PENDING' then raise exception 'Cont % đã giám định — không hủy đăng ký được.', i.container_no; end if;
  update public.vessel_list_items set registered_truck_no = null, registered_by = null, registered_by_name = null, registered_at = null where id = i.id;
  perform public.write_audit('VESSEL_TRUCK_CANCEL', 'VESSEL', i.container_no,
    format('Lái xe %s hủy đăng ký xe %s cho cont %s', me.full_name, i.registered_truck_no, i.container_no));
end $$;
revoke execute on function public.cancel_vessel_import_truck(uuid, uuid) from public, anon;
grant execute on function public.cancel_vessel_import_truck(uuid, uuid) to authenticated;

create or replace function public.inspect_vessel_import_item(
  p_request_id uuid, p_list_id uuid, p_item_id uuid, p_actual_container_no text, p_truck_no text,
  p_condition public.condition_class, p_stuffing text, p_cleaning_items text[], p_manufacture_year int,
  p_damage_remarks text[] default '{}', p_door_photo_path text default null, p_shipping_line text default null, p_size text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me public.staff;
  v_prev jsonb := public.idem_get(p_request_id);
  l public.vessel_lists;
  i public.vessel_list_items;
  v_actual text := upper(trim(coalesce(p_actual_container_no, '')));
  v_truck text := upper(trim(coalesce(p_truck_no, '')));
  v_line text;
  v_door text := nullif(trim(coalesce(p_door_photo_path, '')), '');
  v_deferred boolean := p_condition = 'W-SURVEY';
  v_year int;
  v_cleaning text[];
  v_remarks text[];
  v_conflict text;
  v_code text;
  v_cid uuid;
  v_damage boolean := p_condition = 'DAMAGE';
  v_clean boolean;
  v_stuffing text;
  v_size text;
begin
  if v_prev is not null then return v_prev; end if;
  me := public.assert_permission('VESSEL_IMPORT_INSPECT', 'chỉ Bộ phận Giám định / Quản lý được xác nhận container NHẬP TÀU.');
  l := public.lock_open_vessel_list(p_list_id, 'NHAP_TAU');
  select * into i from public.vessel_list_items where id = p_item_id and list_id = l.id for update;
  if i.id is null then raise exception 'Không tìm thấy container trong danh sách.'; end if;
  if i.status <> 'PENDING' then raise exception 'Container % đã được Giám định xác nhận.', i.container_no; end if;
  if v_actual !~ '^[A-Z]{4}[0-9]{7}$' then raise exception 'SỐ CONTAINER không hợp lệ (chuẩn 4 chữ cái + 7 chữ số, ví dụ MSKU4089123).'; end if;
  if v_actual <> i.container_no then
    raise exception 'Số cont thực tế % không khớp danh sách (%). Kiểm tra lại hoặc báo Văn phòng sửa danh sách.', v_actual, i.container_no;
  end if;
  v_truck := coalesce(i.registered_truck_no, v_truck); -- DEC-236: cont đã có Lái xe đăng ký → lấy số xe đăng ký
  if not (v_truck = any (l.truck_nos)) then raise exception 'Bắt buộc chọn SỐ XE trong danh sách xe nhập tàu.'; end if;
  if p_condition not in ('AV', 'DAMAGE', 'W-SURVEY') then raise exception 'Bắt buộc chọn TRẠNG THÁI: DAMAGE / AV, hoặc GIÁM ĐỊNH SAU.'; end if;
  -- DEC-224: hãng tàu — mặc định của danh sách, Giám định đổi được (phải có trong Danh mục)
  v_line := upper(trim(coalesce(nullif(trim(p_shipping_line), ''), l.shipping_line_code, '')));
  if not exists (select 1 from public.partners where code = v_line and is_shipping_line) then
    raise exception 'Vui lòng chọn HÃNG TÀU theo Danh mục chung.';
  end if;
  -- DEC-225: SIZE thực tế — mặc định theo danh sách tàu, Giám định sửa được (phải có trong Danh mục)
  v_size := coalesce(nullif(trim(p_size), ''), i.size);
  if not exists (select 1 from public.container_sizes where code = v_size) then raise exception 'SIZE CONT % không có trong Danh mục.', v_size; end if;
  if v_door is null and not v_deferred then raise exception 'Bắt buộc phải chụp 1 ảnh cửa container nhìn rõ số container.'; end if; -- DEC-235
  v_cleaning := array(select distinct x from unnest(coalesce(p_cleaning_items, '{}')) x where trim(x) <> '');
  if coalesce(array_length(v_cleaning, 1), 0) = 0 then raise exception 'Bắt buộc chọn TÌNH TRẠNG VỆ SINH (1 hoặc nhiều phương án).'; end if;
  if array_length(v_cleaning, 1) > 1 then v_cleaning := array_remove(v_cleaning, 'KHÔNG VỆ SINH'); end if;
  if not public.valid_cleaning_items(v_cleaning) then raise exception 'Hạng mục vệ sinh không hợp lệ.'; end if;
  if not v_deferred then
    v_stuffing := public.resolve_stuffing(v_line, p_stuffing); -- DEC-166
    if p_manufacture_year is null or p_manufacture_year < 1980 or p_manufacture_year > extract(year from now())::int + 1 then
      raise exception 'Năm sinh container (AGE) phải theo định dạng 4 chữ số hợp lệ (VD: 2001, 2002...).';
    end if;
    v_year := p_manufacture_year;
  end if;
  v_conflict := public.gate_in_container_conflict(v_actual);
  if v_conflict is not null then raise exception '%', v_conflict; end if;

  v_code := public.next_code('NT');
  v_remarks := case when v_damage then array(select trim(x) from unnest(coalesce(p_damage_remarks, '{}')) x where trim(x) <> '') else '{}' end;
  v_clean := exists (select 1 from unnest(v_cleaning) x where x <> 'KHÔNG VỆ SINH');
  insert into public.containers (dossier_code, container_no, size, type, manufacture_year, shipping_line_code, customer_name, truck_no, status,
    condition_class, damage_remarks, stuffing_class, cleaning_items, active_qr_code, is_paid, needs_cleaning, needs_quotation, forklift_task)
  values (v_code, v_actual, v_size, i.type, v_year, v_line, '', v_truck, 'WAITING_PLACEMENT',
    p_condition, v_remarks, v_stuffing, v_cleaning, 'QR-' || v_code, false, v_clean, v_damage,
    case when v_deferred then 'HA_KE_GIAM_DINH' else 'NONE' end::public.forklift_task) -- DEC-147: giám định sau → hạ kệ
  returning id into v_cid;
  if v_damage then
    insert into public.work_orders (code, container_id, dossier_code, container_no, category, items, assigned_to)
    values ('INSP-' || v_code, v_cid, v_code, v_actual, 'INSPECTION',
      case when array_length(v_remarks, 1) > 0 then v_remarks else array['Hư hỏng ghi nhận khi Nhập tàu'] end, 'Bộ phận Báo giá');
  end if;
  if v_clean then
    insert into public.work_orders (code, container_id, dossier_code, container_no, category, items, assigned_to)
    values ('CLN-' || v_code, v_cid, v_code, v_actual, 'CLEANING', v_cleaning, 'Bộ phận Vệ sinh');
  end if;
  update public.vessel_list_items set status = 'INSPECTED', size = v_size, dossier_code = v_code, container_id = v_cid, truck_no = v_truck,
    condition_class = p_condition, stuffing_class = v_stuffing, cleaning_items = v_cleaning, damage_remarks = v_remarks,
    manufacture_year = v_year, door_photo_path = v_door,
    inspected_by = me.id, inspected_by_name = me.full_name, inspected_at = now()
  where id = i.id;
  perform public.write_audit('NHAP_TAU_GIAM_DINH', 'VESSEL', v_code,
    format('[Hồ sơ %s] Giám định xác nhận NHẬP TÀU %s (tàu %s, xe %s, hãng %s): %s%s, Đóng hàng %s, Vệ sinh [%s], AGE %s -> %s', v_code, v_actual,
      l.vessel_name, v_truck, v_line, case when v_deferred then 'GIÁM ĐỊNH SAU (LÊN KỆ)' else p_condition::text end,
      case when array_length(v_remarks, 1) > 0 then ' (' || array_to_string(v_remarks, ', ') || ')' else '' end,
      coalesce(v_stuffing, '-'), array_to_string(v_cleaning, ', '), coalesce(v_year::text, '-'),
      case when v_clean then 'Chờ vệ sinh' else 'Chờ hạ vỏ' end), v_code);
  return public.idem_put(p_request_id, 'inspect_vessel_import_item', jsonb_build_object('container_id', v_cid, 'code', v_code));
end $$;
