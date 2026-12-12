-- ============================================================================
-- MATRAN DEPOT — DEC-235 (người dùng 2026-12-12): GIÁM ĐỊNH SAU (W-SURVEY) ở Giám định Hạ vỏ / Nhập tàu
--   KHÔNG bắt buộc ảnh mặt cửa — chỉ chọn TÌNH TRẠNG VỆ SINH rồi LƯU HỒ SƠ. Giám định trực tiếp vẫn bắt buộc ảnh cửa.
--   Chép nguyên 2 hàm từ bản mới nhất (20261126000001_deferred_label.sql, 20261207000006_vessel_import_size.sql),
--   chỉ đổi điều kiện ảnh cửa; cùng chữ ký → quyền giữ nguyên.
-- Hợp đồng: recordGateInFieldStep (depotOperations.ts), inspectVesselImportItem (vessel.ts).
-- ============================================================================

create or replace function public.record_gate_in_field_step(
  p_request_id uuid,
  p_door_photo_path text,
  p_condition public.condition_class,
  p_cleaning_items text[],
  p_damage_remarks text[] default '{}',
  p_stuffing text default null,
  p_manufacture_year int default null,
  p_container_hint text default null,
  p_shipping_line_code text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me public.staff;
  v_prev jsonb := public.idem_get(p_request_id);
  v_deferred boolean := p_condition = 'W-SURVEY';
  v_remarks text[];
  v_cleaning text[];
  v_hint text := upper(trim(coalesce(p_container_hint, '')));
  v_code text;
  v_line text := upper(trim(coalesce(p_shipping_line_code, '')));
  v_stuffing text;
  g public.gate_in_orders;
begin
  if v_prev is not null then return v_prev; end if;
  me := public.assert_permission('GATE_IN_FIELD', 'chỉ Bộ phận Giám định / Hiện trường / Quản lý mới được xác nhận tác nghiệp Hạ vỏ.');
  if not v_deferred and trim(coalesce(p_door_photo_path, '')) = '' then -- DEC-235: GIÁM ĐỊNH SAU không bắt buộc ảnh cửa
    raise exception 'Bắt buộc phải chụp 1 ảnh cửa container nhìn rõ số container.';
  end if;
  -- DEC-166: Giám định chọn HÃNG TÀU trước → kiểm Phân loại đóng hàng theo Danh mục của hãng
  if not exists (select 1 from public.partners where is_shipping_line and is_active and code = v_line) then
    raise exception 'Vui lòng chọn HÃNG TÀU theo Danh mục chung.';
  end if;
  if not v_deferred then
    v_stuffing := public.resolve_stuffing(v_line, p_stuffing);
    if p_manufacture_year is null or p_manufacture_year < 1980 or p_manufacture_year > extract(year from now())::int + 1 then
      raise exception 'Năm sinh container (AGE) phải theo định dạng 4 chữ số hợp lệ (VD: 2001, 2002...).';
    end if;
  end if;
  -- normalizeCleaningItems: rỗng → KHÔNG VỆ SINH; có mục khác thì bỏ KHÔNG VỆ SINH; bỏ trùng
  v_cleaning := array(select distinct x from unnest(coalesce(p_cleaning_items, '{}')) x where trim(x) <> '');
  if coalesce(array_length(v_cleaning, 1), 0) = 0 then v_cleaning := array['KHÔNG VỆ SINH']; end if;
  if array_length(v_cleaning, 1) > 1 then v_cleaning := array_remove(v_cleaning, 'KHÔNG VỆ SINH'); end if;
  if not public.valid_cleaning_items(v_cleaning) then raise exception 'Hạng mục vệ sinh không hợp lệ.'; end if;
  v_remarks := case when p_condition = 'DAMAGE'
    then array(select trim(x) from unnest(coalesce(p_damage_remarks, '{}')) x where trim(x) <> '') else '{}' end;

  v_code := public.next_code('HV');
  insert into public.gate_in_orders (
    code, door_photo_path, photo_expires_at, initial_container_hint, shipping_line_code, condition_class, damage_remarks,
    stuffing_class, cleaning_items, manufacture_year, to_inspection_rack, field_by, field_by_name
  ) values (
    v_code, nullif(trim(coalesce(p_door_photo_path, '')), ''), (current_date + interval '2 months')::date,
    case when v_hint <> '' and v_hint !~ '^(HS|GD|IN)-' then v_hint end, v_line,
    p_condition, v_remarks, v_stuffing, v_cleaning,
    case when v_deferred then null else p_manufacture_year end, v_deferred, me.id, me.full_name
  ) returning * into g;

  perform public.write_audit('GIAM_DINH_HA_VO', 'GATE_IN', v_code,
    case when v_deferred
      then format('[Hồ sơ %s] Giám định xác nhận Hạ vỏ: GIÁM ĐỊNH SAU (LÊN KỆ), Vệ sinh [%s] — HẠ KỆ GIÁM ĐỊNH', v_code, array_to_string(v_cleaning, ', '))
      else format('[Hồ sơ %s] Giám định xác nhận Hạ vỏ: Trạng thái %s%s, Hãng %s, Đóng hàng %s, Vệ sinh [%s], AGE %s', v_code, p_condition,
        case when array_length(v_remarks, 1) > 0 then ' (' || array_to_string(v_remarks, ', ') || ')' else '' end,
        v_line, coalesce(v_stuffing, '-'), array_to_string(v_cleaning, ', '), p_manufacture_year)
    end, v_code);
  return public.idem_put(p_request_id, 'record_gate_in_field_step', jsonb_build_object('id', g.id, 'code', g.code));
end $$;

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
