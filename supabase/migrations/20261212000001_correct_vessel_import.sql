-- Người dùng 2026-12-12 (bổ sung DEC-231): SỬA SAI hồ sơ NHẬP TÀU — chỉ Số xe kéo (dòng danh sách tàu + cont NT-).
--   Văn phòng / Quản lý (VESSEL_LIST_MANAGE), bắt buộc lý do, ghi Hồ sơ container + audit. Cùng quy tắc correction.ts.
create or replace function public.correct_vessel_import_info(p_item_id uuid, p_truck_no text, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me public.staff;
  i public.vessel_list_items;
  l public.vessel_lists;
  v_reason text := trim(coalesce(p_reason, ''));
  v_truck text := upper(trim(coalesce(p_truck_no, '')));
  v_text text;
begin
  me := public.assert_permission('VESSEL_LIST_MANAGE', 'chỉ Văn phòng / Quản lý được sửa hồ sơ Nhập tàu.');
  if v_reason = '' then raise exception 'Bắt buộc nhập lý do sửa hồ sơ.'; end if;
  select * into i from public.vessel_list_items where id = p_item_id for update;
  if i.id is null then raise exception 'Không tìm thấy cont trong danh sách Nhập tàu.'; end if;
  select * into l from public.vessel_lists where id = i.list_id;
  if l.mode <> 'NHAP_TAU' then raise exception 'Không tìm thấy cont trong danh sách Nhập tàu.'; end if;
  if i.dossier_code is null then raise exception 'Cont % chưa có hồ sơ NT- (chưa giám định) — sửa trong danh sách tàu.', i.container_no; end if;
  if v_truck = '' then raise exception 'Số xe không được để trống.'; end if;
  if v_truck is not distinct from i.truck_no then raise exception 'Không có thông tin nào thay đổi.'; end if;
  update public.vessel_list_items set truck_no = v_truck where id = i.id;
  update public.containers set truck_no = v_truck where dossier_code = i.dossier_code;
  v_text := format('Số xe: %s → %s — Lý do: %s', coalesce(nullif(i.truck_no, ''), '—'), v_truck, v_reason);
  insert into public.container_events (dossier_code, dept, task, action, detail, staff_name) values (i.dossier_code, 'Văn phòng', 'Sửa sai hồ sơ Nhập tàu', 'SỬA', v_text, me.full_name);
  perform public.write_audit('VESSEL_IMPORT_CORRECTED', 'VESSEL', i.dossier_code, format('[Hồ sơ %s] Sửa sai: %s', i.dossier_code, v_text), i.dossier_code);
  return jsonb_build_object('id', i.id);
end $$;
revoke all on function public.correct_vessel_import_info(uuid, text, text) from public, anon;
grant execute on function public.correct_vessel_import_info(uuid, text, text) to authenticated;
