-- ============================================================================
-- MATRAN DEPOT — DEC-224 (người dùng 2026-12-07): Giám định NHẬP TÀU làm y hệt Giám định Hạ vỏ
--   • HÃNG TÀU: mặc định hãng của danh sách, Giám định đổi được (p_shipping_line)
--   • TIẾN TRÌNH GIÁM ĐỊNH: trực tiếp (AV / DAMAGE) hoặc GIÁM ĐỊNH SAU (W-SURVEY → Xe nâng hạ kệ → giám định bổ sung trên kệ)
--   • Ảnh cửa bắt buộc (bỏ DEC-156), tính vào KHÔNG HƯ của eEIR
-- Kết quả vẫn ghi vào danh sách Nhập tàu (vessel_list_items, mã NT-). Hợp đồng: inspectVesselImportItem (src/services/vessel.ts).
-- Thay: inspect_vessel_import_item (20261104000001), complete_rack_inspection (20261126000001),
--       record_rack_survey + record_vessel_import_survey (20261205000004). Không xóa / sửa dữ liệu. Chạy lại được.
-- ============================================================================

drop function if exists public.inspect_vessel_import_item(uuid, uuid, uuid, text, text, public.condition_class, text, text[], int, text[], text);

create or replace function public.inspect_vessel_import_item(
  p_request_id uuid, p_list_id uuid, p_item_id uuid, p_actual_container_no text, p_truck_no text,
  p_condition public.condition_class, p_stuffing text, p_cleaning_items text[], p_manufacture_year int,
  p_damage_remarks text[] default '{}', p_door_photo_path text default null, p_shipping_line text default null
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
  if v_door is null then raise exception 'Bắt buộc phải chụp 1 ảnh cửa container nhìn rõ số container.'; end if;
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
  values (v_code, v_actual, i.size, i.type, v_year, v_line, '', v_truck, 'WAITING_PLACEMENT',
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
  update public.vessel_list_items set status = 'INSPECTED', dossier_code = v_code, container_id = v_cid, truck_no = v_truck,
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

revoke execute on function public.inspect_vessel_import_item(uuid, uuid, uuid, text, text, public.condition_class, text, text[], int, text[], text, text) from public, anon;
grant execute on function public.inspect_vessel_import_item(uuid, uuid, uuid, text, text, public.condition_class, text, text[], int, text[], text, text) to authenticated;

-- Giám định bổ sung trên kệ: thêm ghi kết quả vào dòng NHẬP TÀU (cont NT- giám định sau). Phần còn lại giữ nguyên 20261126000001.
create or replace function public.complete_rack_inspection(
  p_request_id uuid, p_container_id uuid, p_condition public.condition_class,
  p_stuffing text, p_manufacture_year int, p_damage_remarks text[] default '{}'
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me public.staff;
  v_prev jsonb := public.idem_get(p_request_id);
  c public.containers;
  v_remarks text[];
  v_damage boolean := p_condition = 'DAMAGE';
  v_stuffing text;
begin
  if v_prev is not null then return v_prev; end if;
  me := public.assert_permission('GATE_IN_FIELD', 'chỉ Bộ phận Giám định / Hiện trường / Quản lý mới được giám định bổ sung trên kệ.');
  c := public.lock_container_by_id(p_container_id);
  if c.id is null or c.status = 'GATED_OUT' then raise exception 'Không tìm thấy container đang lưu bãi.'; end if;
  if c.condition_class <> 'W-SURVEY' then raise exception 'Container % không ở trạng thái GIÁM ĐỊNH SAU (đã giám định).', c.container_no; end if;
  if c.status <> 'IN_YARD' then raise exception 'Container % chưa được Xe nâng hạ lên kệ — chưa giám định bổ sung được.', c.container_no; end if;
  if p_condition not in ('AV', 'DAMAGE') then raise exception 'Vui lòng chọn TRẠNG THÁI AV hoặc DAMAGE.'; end if;
  v_stuffing := public.resolve_stuffing(c.shipping_line_code, p_stuffing); -- DEC-166
  if p_manufacture_year is null or p_manufacture_year < 1980 or p_manufacture_year > extract(year from now())::int + 1 then
    raise exception 'Năm sinh container (AGE) phải theo định dạng 4 chữ số hợp lệ (VD: 2001, 2002...).';
  end if;
  v_remarks := case when v_damage then array(select trim(x) from unnest(coalesce(p_damage_remarks, '{}')) x where trim(x) <> '') else '{}' end;
  if v_damage and coalesce(array_length(v_remarks, 1), 0) = 0 then
    raise exception 'Container DAMAGE: chọn ít nhất 1 lỗi hư hỏng hoặc nhập ghi chú.';
  end if;

  update public.containers set condition_class = p_condition, damage_remarks = v_remarks, stuffing_class = v_stuffing,
    manufacture_year = p_manufacture_year, needs_quotation = v_damage
  where id = c.id;
  update public.gate_in_orders set condition_class = p_condition, damage_remarks = v_remarks, stuffing_class = v_stuffing,
    manufacture_year = p_manufacture_year, rack_inspected_by = me.id, rack_inspected_by_name = me.full_name, rack_inspected_at = now()
  where code = c.dossier_code;
  update public.k80_tickets set condition_class = p_condition, damage_remarks = v_remarks, stuffing_class = v_stuffing, manufacture_year = p_manufacture_year
  where dossier_code = c.dossier_code;
  -- DEC-224: cont NHẬP TÀU giám định sau
  update public.vessel_list_items set condition_class = p_condition, damage_remarks = v_remarks, stuffing_class = v_stuffing,
    manufacture_year = p_manufacture_year
  where container_id = c.id;
  if v_damage then
    insert into public.work_orders (code, container_id, dossier_code, container_no, category, items, assigned_to)
    values ('INSP-' || c.dossier_code, c.id, c.dossier_code, c.container_no, 'INSPECTION', v_remarks, 'Bộ phận Báo giá');
  end if;
  perform public.write_audit('GIAM_DINH_TREN_KE', 'GATE_IN', c.dossier_code,
    format('[Hồ sơ %s] Giám định bổ sung trên kệ %s: Trạng thái %s%s, Đóng hàng %s, AGE %s%s', c.dossier_code, c.container_no, p_condition,
      case when v_damage then ' (' || array_to_string(v_remarks, ', ') || ')' else '' end, coalesce(v_stuffing, '-'), p_manufacture_year,
      case when v_damage then ' → BÁO GIÁ - CHỜ BÁO GIÁ' else '' end), c.dossier_code);
  return public.idem_put(p_request_id, 'complete_rack_inspection', jsonb_build_object('id', c.id));
end $$;

-- eEIR giám định trên kệ: cont Hạ vỏ ghi vào gate_in_orders (như cũ); cont NHẬP TÀU ghi vào vessel_list_items (DEC-224)
create or replace function public.record_rack_survey(p_container_id uuid, p_survey jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  me public.staff;
  c public.containers;
  g public.gate_in_orders;
  i public.vessel_list_items;
begin
  me := public.assert_permission('GATE_IN_FIELD', 'chỉ Bộ phận Giám định / Quản lý được ghi tình trạng giám định.');
  select * into c from public.containers where id = p_container_id;
  if c.id is null then raise exception 'Không tìm thấy container.'; end if;
  if jsonb_typeof(p_survey) <> 'object' then raise exception 'Tình trạng giám định không hợp lệ.'; end if;
  if coalesce(p_survey->>'size', '') <> c.size then raise exception 'Size phải theo container (%).', c.size; end if;
  select * into g from public.gate_in_orders where code = c.dossier_code for update;
  if g.id is null then
    select * into i from public.vessel_list_items where container_id = c.id for update;
    if i.id is null then raise exception 'Container % không phải cont giám định trên kệ.', c.container_no; end if;
    if c.condition_class = 'W-SURVEY' then raise exception 'Container % chưa giám định bổ sung trên kệ.', c.container_no; end if;
    if i.survey is not null then raise exception 'Container % đã ghi tình trạng giám định.', c.container_no; end if;
    perform public.eeir_survey_check(p_survey, c.condition_class::text, 1);
    update public.vessel_list_items set survey = p_survey where id = i.id;
    perform public.write_audit('VESSEL_IMPORT_SURVEY', 'VESSEL', c.dossier_code,
      format('[Hồ sơ %s] Giám định trên kệ ghi tình trạng: %s ảnh không hư, %s ảnh hao mòn, %s chỗ hư bên thứ 3', c.dossier_code,
        1 + coalesce(jsonb_array_length(p_survey->'noDamagePhotos'), 0), coalesce(jsonb_array_length(p_survey->'wearTearPhotos'), 0),
        coalesce(jsonb_array_length(p_survey->'damages'), 0)), c.dossier_code);
    return;
  end if;
  if not g.to_inspection_rack then raise exception 'Container % không phải cont giám định trên kệ.', c.container_no; end if;
  if g.rack_inspected_at is null then raise exception 'Container % chưa giám định bổ sung trên kệ.', c.container_no; end if;
  if g.survey is not null then raise exception 'Container % đã ghi tình trạng giám định.', c.container_no; end if;
  perform public.eeir_survey_check(p_survey, c.condition_class::text, 1);
  update public.gate_in_orders set survey = p_survey where id = g.id;
  perform public.write_audit('GATE_IN_SURVEY', 'GATE_IN', g.code,
    format('[Hồ sơ %s] Giám định trên kệ ghi tình trạng: %s ảnh không hư, %s ảnh hao mòn, %s chỗ hư bên thứ 3', g.code,
      1 + coalesce(jsonb_array_length(p_survey->'noDamagePhotos'), 0), coalesce(jsonb_array_length(p_survey->'wearTearPhotos'), 0),
      coalesce(jsonb_array_length(p_survey->'damages'), 0)), g.code);
end $$;

-- eEIR Nhập tàu: ảnh cửa (nay bắt buộc) tính vào KHÔNG HƯ như Hạ vỏ; dòng cũ không có ảnh cửa giữ cách đếm cũ
create or replace function public.record_vessel_import_survey(p_item_id uuid, p_survey jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  me public.staff;
  i public.vessel_list_items;
  l public.vessel_lists;
  v_door int;
begin
  me := public.assert_permission('VESSEL_IMPORT_INSPECT', 'chỉ Bộ phận Giám định / Quản lý được ghi tình trạng giám định.');
  select * into i from public.vessel_list_items where id = p_item_id for update;
  if i.id is null then raise exception 'Không tìm thấy container trong danh sách tàu.'; end if;
  select * into l from public.vessel_lists where id = i.list_id;
  if l.mode <> 'NHAP_TAU' then raise exception 'Chỉ danh sách NHẬP TÀU ghi tình trạng giám định.'; end if;
  if i.status <> 'INSPECTED' then raise exception 'Container % chưa Giám định nhập tàu hoặc đã hạ bãi.', i.container_no; end if;
  if i.condition_class = 'W-SURVEY' then raise exception 'Cont GIÁM ĐỊNH SAU ghi tình trạng khi giám định trên kệ.'; end if;
  if coalesce(p_survey->>'size', '') <> i.size then raise exception 'Size phải theo danh sách tàu (%).', i.size; end if;
  v_door := case when i.door_photo_path is not null then 1 else 0 end;
  perform public.eeir_survey_check(p_survey, i.condition_class::text, v_door);
  update public.vessel_list_items set survey = p_survey where id = i.id;
  perform public.write_audit('VESSEL_IMPORT_SURVEY', 'VESSEL', coalesce(i.dossier_code, i.container_no),
    format('[Hồ sơ %s] Giám định nhập tàu ghi tình trạng: %s ảnh không hư, %s ảnh hao mòn, %s chỗ hư bên thứ 3', i.dossier_code,
      v_door + coalesce(jsonb_array_length(p_survey->'noDamagePhotos'), 0), coalesce(jsonb_array_length(p_survey->'wearTearPhotos'), 0),
      coalesce(jsonb_array_length(p_survey->'damages'), 0)), i.dossier_code);
end $$;
