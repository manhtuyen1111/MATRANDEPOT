-- 2026-12-09 (người dùng): Giám định sau — SIZE CONT chọn sẵn theo cont, đổi được (theo Danh mục Size).
--   Định nghĩa lại record_rack_survey (bản 20261207000005): bỏ "Size phải theo container"; size khác → cập nhật
--   containers.size + gate_in_orders.size (hoặc vessel_list_items.size). Cùng quy tắc completeRackInspection (depotOperations.ts).
-- eEIR giám định trên kệ: cont Hạ vỏ ghi vào gate_in_orders (như cũ); cont NHẬP TÀU ghi vào vessel_list_items (DEC-224)
create or replace function public.record_rack_survey(p_container_id uuid, p_survey jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  me public.staff;
  c public.containers;
  g public.gate_in_orders;
  i public.vessel_list_items;
  v_size text;
begin
  me := public.assert_permission('GATE_IN_FIELD', 'chỉ Bộ phận Giám định / Quản lý được ghi tình trạng giám định.');
  select * into c from public.containers where id = p_container_id;
  if c.id is null then raise exception 'Không tìm thấy container.'; end if;
  if jsonb_typeof(p_survey) <> 'object' then raise exception 'Tình trạng giám định không hợp lệ.'; end if;
  v_size := coalesce(nullif(p_survey->>'size', ''), c.size);
  if v_size <> c.size then
    if not exists (select 1 from public.container_sizes where code = v_size) then raise exception 'Size % không có trong Danh mục.', v_size; end if;
    update public.containers set size = v_size where id = c.id;
    update public.gate_in_orders set size = v_size where code = c.dossier_code;
    update public.vessel_list_items set size = v_size where container_id = c.id;
    perform public.write_audit('RACK_SURVEY_SIZE', 'CONTAINER', c.dossier_code, format('[Hồ sơ %s] Giám định sau đổi size %s: %s → %s', c.dossier_code, c.container_no, c.size, v_size), c.dossier_code);
  end if;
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

