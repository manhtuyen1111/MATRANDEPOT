-- DEC-231 (2026-12-11): SỬA SAI hồ sơ Hạ vỏ đã GATE IN OK / lệnh Cấp vỏ đã lập — Văn phòng / Quản lý, bắt buộc lý do.
--   Sửa: Khách hàng, Số xe, SĐT lái xe, Số lệnh (Hạ vỏ). Không sửa số cont / size / type / hãng / tiền.
--   Tham số null = giữ nguyên; '' = xóa (SĐT / số xe Hạ vỏ / số lệnh). Ghi container_events (Hồ sơ container) + audit.
--   Cùng quy tắc src/services/correction.ts.

create or replace function public.correct_gate_in_info(
  p_gate_in_id uuid, p_customer text, p_truck_no text, p_driver_phone text, p_order_doc_no text, p_reason text
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me public.staff;
  g public.gate_in_orders;
  v_reason text := trim(coalesce(p_reason, ''));
  v_customer text := case when p_customer is null then null else trim(p_customer) end;
  v_truck text := case when p_truck_no is null then null else upper(trim(p_truck_no)) end;
  v_phone text := case when p_driver_phone is null then null when trim(p_driver_phone) = '' then '' else public.normalize_driver_phone(p_driver_phone) end;
  v_doc text := case when p_order_doc_no is null then null else trim(p_order_doc_no) end;
  v_changes text[] := '{}';
  v_text text;
begin
  me := public.assert_permission('GATE_IN_OFFICE', 'chỉ Văn phòng / Quản lý được sửa hồ sơ Hạ vỏ.');
  if v_reason = '' then raise exception 'Bắt buộc nhập lý do sửa hồ sơ.'; end if;
  select * into g from public.gate_in_orders where id = p_gate_in_id for update;
  if g.id is null then raise exception 'Không tìm thấy hồ sơ Hạ vỏ.'; end if;
  if g.status <> 'GATE_IN_OK' then raise exception 'Hồ sơ % chưa GATE IN OK hoặc đã hủy — sửa ở bước Văn phòng.', g.code; end if;
  if v_customer is not null and v_customer = '' then raise exception 'Khách hàng không được để trống.'; end if;
  if v_customer is not null and v_customer is distinct from coalesce(g.customer_name, '') then v_changes := v_changes || format('Khách hàng: %s → %s', coalesce(nullif(g.customer_name, ''), '—'), v_customer); end if;
  if v_truck is not null and v_truck is distinct from coalesce(g.truck_no, '') then v_changes := v_changes || format('Số xe: %s → %s', coalesce(nullif(g.truck_no, ''), '—'), coalesce(nullif(v_truck, ''), '—')); end if;
  if v_phone is not null and v_phone is distinct from coalesce(g.driver_phone, '') then v_changes := v_changes || format('SĐT lái xe: %s → %s', coalesce(nullif(g.driver_phone, ''), '—'), coalesce(nullif(v_phone, ''), '—')); end if;
  if v_doc is not null and v_doc is distinct from coalesce(g.order_doc_no, '') then v_changes := v_changes || format('Số lệnh: %s → %s', coalesce(nullif(g.order_doc_no, ''), '—'), coalesce(nullif(v_doc, ''), '—')); end if;
  if cardinality(v_changes) = 0 then raise exception 'Không có thông tin nào thay đổi.'; end if;
  update public.gate_in_orders set
    customer_name = coalesce(v_customer, customer_name),
    truck_no = case when v_truck is null then truck_no else nullif(v_truck, '') end,
    driver_phone = case when v_phone is null then driver_phone else nullif(v_phone, '') end,
    order_doc_no = case when v_doc is null then order_doc_no else nullif(v_doc, '') end
  where id = g.id;
  update public.containers set
    customer_name = coalesce(v_customer, customer_name),
    truck_no = case when v_truck is null then truck_no else nullif(v_truck, '') end,
    driver_phone = case when v_phone is null then driver_phone else nullif(v_phone, '') end
  where dossier_code = g.code;
  update public.k80_tickets set
    customer_name = coalesce(v_customer, customer_name),
    truck_no = case when v_truck is null then truck_no else nullif(v_truck, '') end,
    driver_phone = case when v_phone is null then driver_phone else nullif(v_phone, '') end
  where dossier_code = g.code and operation_mode = 'HA_VO';
  v_text := array_to_string(v_changes, '; ') || ' — Lý do: ' || v_reason;
  insert into public.container_events (dossier_code, dept, task, action, detail, staff_name) values (g.code, 'Văn phòng', 'Sửa sai hồ sơ Hạ vỏ', 'SỬA', v_text, me.full_name);
  perform public.write_audit('GATE_IN_CORRECTED', 'GATE_IN', g.code, format('[Hồ sơ %s] Sửa sai: %s', g.code, v_text), g.code);
  return jsonb_build_object('id', g.id);
end $$;

create or replace function public.correct_release_order_info(
  p_gate_out_id uuid, p_receiver text, p_truck_no text, p_driver_phone text, p_reason text
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me public.staff;
  o public.gate_out_orders;
  v_reason text := trim(coalesce(p_reason, ''));
  v_receiver text := case when p_receiver is null then null else trim(p_receiver) end;
  v_truck text := case when p_truck_no is null then null else upper(trim(p_truck_no)) end;
  v_phone text := case when p_driver_phone is null then null when trim(p_driver_phone) = '' then '' else public.normalize_driver_phone(p_driver_phone) end;
  v_changes text[] := '{}';
  v_text text;
begin
  me := public.assert_permission('RELEASE_ORDER', 'chỉ Văn phòng / Quản lý được sửa lệnh Cấp vỏ.');
  if v_reason = '' then raise exception 'Bắt buộc nhập lý do sửa lệnh.'; end if;
  select * into o from public.gate_out_orders where id = p_gate_out_id for update;
  if o.id is null then raise exception 'Không tìm thấy lệnh Cấp vỏ.'; end if;
  if o.status = 'CANCELLED' then raise exception 'Lệnh % đã hủy.', o.code; end if;
  if v_truck is not null and v_truck = '' then raise exception 'Số xe không được để trống.'; end if;
  if v_receiver is not null and v_receiver = '' then raise exception 'Khách hàng không được để trống.'; end if;
  if v_receiver is not null and v_receiver is distinct from o.receiver_name then v_changes := v_changes || format('Khách hàng: %s → %s', o.receiver_name, v_receiver); end if;
  if v_truck is not null and v_truck is distinct from o.truck_no then v_changes := v_changes || format('Số xe: %s → %s', o.truck_no, v_truck); end if;
  if v_phone is not null and v_phone is distinct from coalesce(o.driver_phone, '') then v_changes := v_changes || format('SĐT lái xe: %s → %s', coalesce(nullif(o.driver_phone, ''), '—'), coalesce(nullif(v_phone, ''), '—')); end if;
  if cardinality(v_changes) = 0 then raise exception 'Không có thông tin nào thay đổi.'; end if;
  update public.gate_out_orders set
    receiver_name = coalesce(v_receiver, receiver_name),
    truck_no = coalesce(v_truck, truck_no),
    driver_phone = case when v_phone is null then driver_phone else nullif(v_phone, '') end
  where id = o.id;
  update public.k80_tickets set
    customer_name = coalesce(v_receiver, customer_name),
    truck_no = coalesce(v_truck, truck_no),
    driver_phone = case when v_phone is null then driver_phone else nullif(v_phone, '') end
  where out_dossier_code = o.code;
  v_text := array_to_string(v_changes, '; ') || ' — Lý do: ' || v_reason;
  insert into public.container_events (dossier_code, dept, task, action, detail, staff_name) values (o.dossier_code, 'Văn phòng', 'Sửa sai lệnh ' || o.code, 'SỬA', v_text, me.full_name);
  perform public.write_audit('RELEASE_ORDER_CORRECTED', 'GATE_OUT', o.code, format('[Hồ sơ %s] Sửa sai: %s', o.code, v_text), o.dossier_code);
  return jsonb_build_object('id', o.id);
end $$;

revoke all on function public.correct_gate_in_info(uuid, text, text, text, text, text) from public, anon;
revoke all on function public.correct_release_order_info(uuid, text, text, text, text) from public, anon;
grant execute on function public.correct_gate_in_info(uuid, text, text, text, text, text) to authenticated;
grant execute on function public.correct_release_order_info(uuid, text, text, text, text) to authenticated;
