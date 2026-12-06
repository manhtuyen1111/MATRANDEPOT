-- ============================================================================
-- MATRAN DEPOT — DEC-220 (người dùng 2026-12-06): GIÁM ĐỊNH HẠ VỎ cont ĐANG TỒN BÃI → GỘP vào hồ sơ đang tồn
--   (không tạo HV- mới): gộp ảnh (cửa + bộ ảnh giám định) + cập nhật kết quả AV / DAMAGE, hư hỏng, đóng hàng, AGE;
--   AV → DAMAGE: vào hàng chờ Báo giá. DAMAGE → AV bị chặn (AV sau khi sửa chữa xong). Không thu phí / K80 / Văn phòng.
--   Cont W-SURVEY: app gọi complete_rack_inspection (Giám định sau) — hàm này từ chối.
-- Hợp đồng: src/services/stockReinspection.ts (reinspectStockContainer), src/services/api.ts.
-- Chỉ THÊM hàm mới (không sửa hàm cũ).
-- ============================================================================

create or replace function public.reinspect_stock_container(
  p_request_id uuid, p_container_id uuid, p_condition public.condition_class, p_stuffing text, p_manufacture_year int,
  p_damage_remarks text[] default '{}', p_door_photo_path text default null, p_survey jsonb default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me public.staff;
  v_prev jsonb := public.idem_get(p_request_id);
  c public.containers;
  g public.gate_in_orders;
  v_damage boolean := p_condition = 'DAMAGE';
  v_became boolean;
  v_stuffing text;
  v_new text[];
  v_remarks text[];
  v_survey jsonb;
  v_photos int := 0;
begin
  if v_prev is not null then return v_prev; end if;
  me := public.assert_permission('GATE_IN_FIELD', 'chỉ Bộ phận Giám định / Hiện trường / Quản lý mới được giám định.');
  c := public.lock_container_by_id(p_container_id);
  if c.id is null or c.status = 'GATED_OUT' then raise exception 'Không tìm thấy container đang tồn bãi.'; end if;
  if c.condition_class = 'W-SURVEY' then raise exception 'Container % là GIÁM ĐỊNH SAU — dùng giám định trên kệ.', c.container_no; end if;
  if p_condition not in ('AV', 'DAMAGE') then raise exception 'Cont đang tồn bãi: chọn TRẠNG THÁI AV hoặc DAMAGE.'; end if;
  if c.condition_class = 'DAMAGE' and p_condition = 'AV' then
    raise exception 'Container % đang DAMAGE (chờ báo giá / sửa chữa) — không chuyển AV bằng giám định; AV sau khi sửa chữa xong.', c.container_no;
  end if;
  if p_manufacture_year is null or p_manufacture_year < 1980 or p_manufacture_year > extract(year from now())::int + 1 then
    raise exception 'Năm sinh container (AGE) phải theo định dạng 4 chữ số hợp lệ (VD: 2001, 2002...).';
  end if;
  if p_door_photo_path is not null and p_door_photo_path not like 'ANH-GATE-IN/%' then raise exception 'Đường dẫn ảnh cửa không hợp lệ.'; end if;
  v_stuffing := public.resolve_stuffing(c.shipping_line_code, p_stuffing);

  select * into g from public.gate_in_orders where code = c.dossier_code for update;
  if p_survey is not null then
    if coalesce(p_survey->>'size', '') <> c.size then raise exception 'Size phải theo container (%).', c.size; end if;
    perform public.eeir_survey_check(p_survey,
      case when coalesce(jsonb_array_length(p_survey->'damages'), 0) > 0 then 'DAMAGE' else 'AV' end, 0);
    v_photos := coalesce(jsonb_array_length(p_survey->'noDamagePhotos'), 0) + coalesce(jsonb_array_length(p_survey->'wearTearPhotos'), 0)
      + coalesce((select sum(coalesce(jsonb_array_length(d->'photos'), 0)) from jsonb_array_elements(coalesce(p_survey->'damages', '[]')) d), 0)::int;
  end if;
  v_photos := v_photos + case when p_door_photo_path is not null then 1 else 0 end;

  v_new := array(select trim(x) from unnest(coalesce(p_damage_remarks, '{}')) x where trim(x) <> '');
  v_remarks := case when v_damage then array(select distinct x from unnest(coalesce(c.damage_remarks, '{}') || v_new) x) else '{}' end;
  if v_damage and coalesce(array_length(v_remarks, 1), 0) = 0 then raise exception 'Container DAMAGE: chụp ít nhất 1 chỗ hư hoặc nhập ghi chú.'; end if;
  v_became := v_damage and c.condition_class <> 'DAMAGE';

  -- Gộp ảnh: nối vào bộ ảnh giám định cũ
  if p_survey is not null or p_door_photo_path is not null then
    v_survey := jsonb_build_object(
      'size', coalesce(g.survey->>'size', c.size),
      'noDamagePhotos', coalesce(g.survey->'noDamagePhotos', '[]') || case when p_door_photo_path is null then '[]'::jsonb else jsonb_build_array(p_door_photo_path) end
                        || coalesce(p_survey->'noDamagePhotos', '[]'),
      'wearTearPhotos', coalesce(g.survey->'wearTearPhotos', '[]') || coalesce(p_survey->'wearTearPhotos', '[]'),
      'damages', coalesce(g.survey->'damages', '[]') || coalesce(p_survey->'damages', '[]'));
  end if;

  update public.containers set condition_class = p_condition, damage_remarks = v_remarks, stuffing_class = v_stuffing,
    manufacture_year = p_manufacture_year, needs_quotation = case when v_became then true else needs_quotation end
  where id = c.id;
  update public.gate_in_orders set condition_class = p_condition, damage_remarks = v_remarks, stuffing_class = v_stuffing,
    manufacture_year = p_manufacture_year, survey = coalesce(v_survey, survey)
  where code = c.dossier_code;
  update public.k80_tickets set condition_class = p_condition, damage_remarks = v_remarks, stuffing_class = v_stuffing, manufacture_year = p_manufacture_year
  where dossier_code = c.dossier_code;
  if v_became then
    insert into public.work_orders (code, container_id, dossier_code, container_no, category, items, assigned_to)
    values ('INSP-' || c.dossier_code || '-' || to_char(now(), 'YYYYMMDD'), c.id, c.dossier_code, c.container_no, 'INSPECTION', v_remarks, 'Bộ phận Báo giá');
  end if;
  perform public.write_audit('GIAM_DINH_GOP_TON_BAI', 'GATE_IN', c.dossier_code,
    format('[Hồ sơ %s] Giám định cont đang tồn bãi %s: gộp %s ảnh, Trạng thái %s%s, Đóng hàng %s, AGE %s%s', c.dossier_code, c.container_no,
      v_photos, p_condition, case when v_damage then ' (' || array_to_string(v_remarks, ', ') || ')' else '' end,
      coalesce(v_stuffing, '-'), p_manufacture_year, case when v_became then ' → BÁO GIÁ - CHỜ BÁO GIÁ' else '' end), c.dossier_code);
  return public.idem_put(p_request_id, 'reinspect_stock_container', jsonb_build_object('id', c.id));
end $$;

revoke execute on function public.reinspect_stock_container(uuid, uuid, public.condition_class, text, int, text[], text, jsonb) from public, anon, authenticated;
grant execute on function public.reinspect_stock_container(uuid, uuid, public.condition_class, text, int, text[], text, jsonb) to authenticated;
