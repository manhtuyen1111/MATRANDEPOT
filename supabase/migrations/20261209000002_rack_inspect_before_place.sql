-- 2026-12-09 (người dùng): Giám định sau — cont CHỜ GIÁM ĐỊNH chưa có vị trí (Xe nâng chưa hạ) vẫn giám định được.
--   Định nghĩa lại complete_rack_inspection (bản 20261207000005): bỏ chặn "chưa được Xe nâng hạ lên kệ";
--   cont chưa hạ → bỏ yêu cầu HẠ KỆ GIÁM ĐỊNH (forklift_task = NONE) → Xe nâng hạ vào vị trí thường.
--   Cùng quy tắc completeRackInspection (depotOperations.ts).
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
    manufacture_year = p_manufacture_year, needs_quotation = v_damage,
    forklift_task = case when c.status = 'WAITING_PLACEMENT' then 'NONE'::public.forklift_task else forklift_task end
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

