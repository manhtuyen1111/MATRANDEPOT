-- ============================================================================
-- MATRAN DEPOT — DEC-211 (người dùng 2026-12-05): MỌI HÃNG TÀU giám định bằng ẢNH THỰC TẾ theo nhóm như app giám định
--   (Ảnh cửa → Không hư → Hao mòn → Hư bên thứ 3 theo từng mặt), bỏ màn "Chọn lỗi hư hỏng hoặc nhập ghi chú".
--   Bỏ chặn "Chỉ cont hãng Maersk ghi tình trạng eEIR" ở 3 hàm (giữ chữ ký + quyền + các kiểm tra khác).
--   GỬI eEIR cho Maersk vẫn chỉ cont MSK DRY (app — isEeirContainer, DEC-201).
-- Thay nội dung: record_gate_in_survey (20261205000001), record_rack_survey (20261125000001), record_vessel_import_survey (20261123000001).
-- Hợp đồng: usesInspectionSurvey (src/services/inspectionSurvey.ts). Chạy lại được.
-- ============================================================================

create or replace function public.record_gate_in_survey(p_gate_in_id uuid, p_survey jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  me public.staff;
  g public.gate_in_orders;
begin
  me := public.assert_permission('GATE_IN_FIELD', 'chỉ Bộ phận Giám định / Quản lý được ghi tình trạng giám định.');
  select * into g from public.gate_in_orders where id = p_gate_in_id for update;
  if g.id is null then raise exception 'Không tìm thấy hồ sơ Hạ vỏ.'; end if;
  if g.status <> 'FIELD_RECORDED' then raise exception 'Hồ sơ % đã chuyển Văn phòng — không sửa tình trạng giám định.', g.code; end if;
  if g.condition_class = 'W-SURVEY' then raise exception 'Cont W-SURVEY (lên kệ) chưa ghi tình trạng giám định.'; end if;
  perform public.eeir_survey_check(p_survey, g.condition_class::text, 1); -- ảnh cửa cont tính vào KHÔNG HƯ
  update public.gate_in_orders set survey = p_survey where id = g.id;
  perform public.write_audit('GATE_IN_SURVEY', 'GATE_IN', g.code,
    format('[Hồ sơ %s] Giám định ghi tình trạng: %s ảnh không hư, %s ảnh hao mòn, %s chỗ hư bên thứ 3', g.code,
      1 + coalesce(jsonb_array_length(p_survey->'noDamagePhotos'), 0), coalesce(jsonb_array_length(p_survey->'wearTearPhotos'), 0),
      coalesce(jsonb_array_length(p_survey->'damages'), 0)), g.code);
end $$;

create or replace function public.record_rack_survey(p_container_id uuid, p_survey jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  me public.staff;
  c public.containers;
  g public.gate_in_orders;
begin
  me := public.assert_permission('GATE_IN_FIELD', 'chỉ Bộ phận Giám định / Quản lý được ghi tình trạng giám định.');
  select * into c from public.containers where id = p_container_id;
  if c.id is null then raise exception 'Không tìm thấy container.'; end if;
  select * into g from public.gate_in_orders where code = c.dossier_code for update;
  if g.id is null or not g.to_inspection_rack then raise exception 'Container % không phải cont giám định trên kệ.', c.container_no; end if;
  if g.rack_inspected_at is null then raise exception 'Container % chưa giám định bổ sung trên kệ.', c.container_no; end if;
  if g.survey is not null then raise exception 'Container % đã ghi tình trạng giám định.', c.container_no; end if;
  if jsonb_typeof(p_survey) <> 'object' then raise exception 'Tình trạng giám định không hợp lệ.'; end if;
  if coalesce(p_survey->>'size', '') <> c.size then raise exception 'Size phải theo container (%).', c.size; end if;
  perform public.eeir_survey_check(p_survey, c.condition_class::text, 1);
  update public.gate_in_orders set survey = p_survey where id = g.id;
  perform public.write_audit('GATE_IN_SURVEY', 'GATE_IN', g.code,
    format('[Hồ sơ %s] Giám định trên kệ ghi tình trạng: %s ảnh không hư, %s ảnh hao mòn, %s chỗ hư bên thứ 3', g.code,
      1 + coalesce(jsonb_array_length(p_survey->'noDamagePhotos'), 0), coalesce(jsonb_array_length(p_survey->'wearTearPhotos'), 0),
      coalesce(jsonb_array_length(p_survey->'damages'), 0)), g.code);
end $$;

create or replace function public.record_vessel_import_survey(p_item_id uuid, p_survey jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  me public.staff;
  i public.vessel_list_items;
  l public.vessel_lists;
begin
  me := public.assert_permission('VESSEL_IMPORT_INSPECT', 'chỉ Bộ phận Giám định / Quản lý được ghi tình trạng giám định.');
  select * into i from public.vessel_list_items where id = p_item_id for update;
  if i.id is null then raise exception 'Không tìm thấy container trong danh sách tàu.'; end if;
  select * into l from public.vessel_lists where id = i.list_id;
  if l.mode <> 'NHAP_TAU' then raise exception 'Chỉ danh sách NHẬP TÀU ghi tình trạng giám định.'; end if;
  if i.status <> 'INSPECTED' then raise exception 'Container % chưa Giám định nhập tàu hoặc đã hạ bãi.', i.container_no; end if;
  if coalesce(p_survey->>'size', '') <> i.size then raise exception 'Size phải theo danh sách tàu (%).', i.size; end if;
  perform public.eeir_survey_check(p_survey, i.condition_class::text, 0);
  update public.vessel_list_items set survey = p_survey where id = i.id;
  perform public.write_audit('VESSEL_IMPORT_SURVEY', 'VESSEL', coalesce(i.dossier_code, i.container_no),
    format('[Hồ sơ %s] Giám định nhập tàu ghi tình trạng: %s ảnh không hư, %s ảnh hao mòn, %s chỗ hư bên thứ 3', i.dossier_code,
      coalesce(jsonb_array_length(p_survey->'noDamagePhotos'), 0), coalesce(jsonb_array_length(p_survey->'wearTearPhotos'), 0),
      coalesce(jsonb_array_length(p_survey->'damages'), 0)), i.dossier_code);
end $$;
