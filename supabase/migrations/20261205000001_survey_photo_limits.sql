-- ============================================================================
-- MATRAN DEPOT — DEC-208 (người dùng 2026-12-05): số ảnh giám định theo app giám định (giamdinhMTD)
--   - KHÔNG HƯ tối đa 60 ảnh (tính cả ảnh cửa cont), HAO MÒN tối đa 60 ảnh (trước 20 / 20 theo app eEIR)
--   - mỗi chỗ hư bên thứ 3: 1–5 ảnh (trước 1–3)
--   Gửi eEIR Maersk vẫn theo giới hạn của Maersk: app tự lấy 20 ảnh chung đầu + 3 ảnh đầu / chỗ hư (src/services/carriers/maersk/eeir.ts).
-- Thay nội dung:
--   - eeir_survey_check (20261123000001) — dùng chung Nhập tàu / Trên kệ (record_rack_survey) / Hạ vỏ
--   - record_gate_in_survey (20261122000001) — giữ chữ ký + quyền, phần kiểm tra chuyển sang eeir_survey_check (p_door = 1)
-- Hợp đồng: validateSurvey / damageItemProblem (src/services/inspectionSurvey.ts). Chạy lại được.
-- ============================================================================

create or replace function public.eeir_survey_check(p_survey jsonb, p_condition text, p_door int) returns void
language plpgsql immutable set search_path = public as $$
declare
  d jsonb;
  v_no int := coalesce(jsonb_array_length(p_survey->'noDamagePhotos'), 0);
  v_wt int := coalesce(jsonb_array_length(p_survey->'wearTearPhotos'), 0);
  v_dmg int := coalesce(jsonb_array_length(p_survey->'damages'), 0);
  v_loc text;
  v_side text;
  v_photos int;
begin
  if jsonb_typeof(p_survey) <> 'object' then raise exception 'Tình trạng eEIR không hợp lệ.'; end if;
  if coalesce(p_survey->>'size', '') not in ('20', '40', '45') then raise exception 'Vui lòng chọn SIZE CONT (20 / 40 / 45) trước khi giám định.'; end if;
  if v_no + p_door > 60 then
    raise exception 'KHÔNG HƯ: tối đa 60 ảnh%.', case when p_door > 0 then ' (tính cả ảnh cửa cont)' else '' end;
  end if;
  if v_wt > 60 then raise exception 'HAO MÒN: tối đa 60 ảnh.'; end if;
  if exists (
    select 1 from jsonb_array_elements_text(coalesce(p_survey->'noDamagePhotos', '[]') || coalesce(p_survey->'wearTearPhotos', '[]')) p
    where p not like 'ANH-GATE-IN/%'
  ) then raise exception 'Đường dẫn ảnh tình trạng eEIR không hợp lệ.'; end if;
  for d in select * from jsonb_array_elements(coalesce(p_survey->'damages', '[]')) loop
    v_side := d->>'side';
    v_loc := upper(coalesce(d->>'location', ''));
    v_photos := coalesce(jsonb_array_length(d->'photos'), 0);
    if v_side is null or v_side not in ('D', 'F', 'L', 'R', 'T', 'U', 'B', 'E', 'I', 'N', 'X') then raise exception 'Chỗ hư: mặt container không hợp lệ.'; end if;
    if v_side in ('E', 'I', 'N', 'X') and v_loc <> v_side || 'XXX' then raise exception 'Chỗ hư: mặt % có vị trí cố định %XXX.', v_side, v_side; end if;
    if v_loc !~ '^[A-Z0-9]{4}$' or left(v_loc, 1) <> v_side then raise exception 'Chỗ hư %: vị trí CEDEX phải 4 ký tự, bắt đầu bằng %.', v_loc, v_side; end if;
    if p_survey->>'size' = '20' and v_side in ('L', 'R', 'T', 'U', 'B') and v_loc !~ '^.{2}[1-5][1-5N]$' then
      raise exception 'Chỗ hư %: cont 20'' chỉ có 5 ô (cột 1–5).', v_loc;
    end if;
    if (d->>'damageType')::int not in (1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 16) then raise exception 'Chỗ hư %: loại hư không hợp lệ.', v_loc; end if;
    if (d->>'source')::int not between 1 and 4 then raise exception 'Chỗ hư %: bên gây hư không hợp lệ.', v_loc; end if;
    if length(coalesce(d->>'description', '')) > 255 then raise exception 'Chỗ hư %: mô tả tối đa 255 ký tự.', v_loc; end if;
    if v_photos < 1 or v_photos > 5 then raise exception 'Chỗ hư %: cần 1–5 ảnh.', v_loc; end if;
    if exists (select 1 from jsonb_array_elements_text(d->'photos') p where p not like 'ANH-GATE-IN/%') then
      raise exception 'Đường dẫn ảnh chỗ hư % không hợp lệ.', v_loc;
    end if;
  end loop;
  if (v_dmg > 0) <> (p_condition = 'DAMAGE') then
    raise exception 'Trạng thái phải là % theo tình trạng eEIR (có hư do bên thứ 3 → DAMAGE, còn lại → AV).', case when v_dmg > 0 then 'DAMAGE' else 'AV' end;
  end if;
end $$;

create or replace function public.record_gate_in_survey(p_gate_in_id uuid, p_survey jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  me public.staff;
  g public.gate_in_orders;
begin
  me := public.assert_permission('GATE_IN_FIELD', 'chỉ Bộ phận Giám định / Quản lý được ghi tình trạng eEIR.');
  select * into g from public.gate_in_orders where id = p_gate_in_id for update;
  if g.id is null then raise exception 'Không tìm thấy hồ sơ Hạ vỏ.'; end if;
  if g.status <> 'FIELD_RECORDED' then raise exception 'Hồ sơ % đã chuyển Văn phòng — không sửa tình trạng eEIR.', g.code; end if;
  if g.condition_class = 'W-SURVEY' then raise exception 'Cont W-SURVEY (lên kệ) chưa ghi tình trạng eEIR.'; end if;
  if coalesce(g.shipping_line_code, '') <> all (public.maersk_line_codes()) then raise exception 'Chỉ cont hãng Maersk ghi tình trạng eEIR.'; end if;
  perform public.eeir_survey_check(p_survey, g.condition_class::text, 1); -- ảnh cửa cont tính vào KHÔNG HƯ
  update public.gate_in_orders set survey = p_survey where id = g.id;
  perform public.write_audit('GATE_IN_SURVEY', 'GATE_IN', g.code,
    format('[Hồ sơ %s] Giám định ghi tình trạng eEIR: %s ảnh không hư, %s ảnh hao mòn, %s chỗ hư bên thứ 3', g.code,
      1 + coalesce(jsonb_array_length(p_survey->'noDamagePhotos'), 0), coalesce(jsonb_array_length(p_survey->'wearTearPhotos'), 0),
      coalesce(jsonb_array_length(p_survey->'damages'), 0)), g.code);
end $$;
