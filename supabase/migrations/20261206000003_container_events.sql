-- ============================================================================
-- MATRAN DEPOT — DEC-221 (người dùng 2026-12-06):
--   1) "Tất cả các cập nhật đối với 1 container trong bãi đều ghi trong hồ sơ container theo dòng thời gian"
--      → bảng container_events (mọi nhân viên đọc được theo hồ sơ; chỉ database ghi).
--      Nguồn: trigger trên audit_logs — các thao tác cont trong bãi (khóa / mở khóa, ghi chú, đổi trạng thái, giám định gộp)
--      tự chép thành 1 dòng sự kiện → không sửa các hàm cũ.
--   2) "Trạng thái DAMAGE cập nhật thành AV tại Tồn vỏ, phải điền Lý do" → RPC yard_set_condition_av.
-- Hợp đồng: src/services/yardEvents.ts, src/services/api.ts, src/services/remote/loadWorking.ts (loadDossierState).
-- Chỉ THÊM bảng / hàm / trigger.
-- ============================================================================

create table public.container_events (
  id bigint generated always as identity primary key,
  dossier_code text not null,
  at timestamptz not null default now(),
  dept text not null,
  task text not null,
  action text not null check (action in ('TẠO MỚI', 'SỬA', 'XÓA')),
  detail text not null default '',
  staff_name text not null default ''
);
create index container_events_dossier on public.container_events (dossier_code, at);
alter table public.container_events enable row level security;
create policy container_events_read on public.container_events for select to authenticated using ((select public.is_active_staff()));
revoke insert, update, delete, truncate on public.container_events from anon, authenticated;

-- Chép thao tác cont trong bãi từ nhật ký sang sự kiện hồ sơ
create or replace function public.audit_to_container_event() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_dept text;
  v_task text;
  v_action text := 'SỬA';
  v_detail text;
begin
  if new.dossier_code is null then return new; end if;
  case new.action_code
    when 'CONTAINER_LOCK' then v_dept := 'Văn phòng'; v_task := 'Khóa container';
    when 'CONTAINER_UNLOCK' then v_dept := 'Văn phòng'; v_task := 'Mở khóa container';
    when 'UPDATE_TON_VO_NOTE' then v_dept := 'Văn phòng'; v_task := 'Ghi chú';
      if new.summary like '%xóa Ghi chú%' then v_action := 'XÓA'; end if;
    when 'YARD_SET_AV' then v_dept := 'Văn phòng'; v_task := 'Cập nhật trạng thái';
    when 'GIAM_DINH_GOP_TON_BAI' then v_dept := 'Giám định'; v_task := 'Giám định cont tồn bãi';
    else return new;
  end case;
  v_detail := regexp_replace(coalesce(new.summary, ''), '^\[Hồ sơ [^]]*\]\s*', '');
  insert into public.container_events (dossier_code, at, dept, task, action, detail, staff_name)
  values (new.dossier_code, new.created_at, v_dept, v_task, v_action, v_detail, coalesce(new.actor_name, ''));
  return new;
end $$;
revoke execute on function public.audit_to_container_event() from public, anon, authenticated;
create trigger audit_container_event after insert on public.audit_logs for each row execute function public.audit_to_container_event();

-- Tồn vỏ: DAMAGE → AV bằng tay, bắt buộc lý do; đóng Báo giá / Sửa chữa đang mở của lượt
create or replace function public.yard_set_condition_av(p_request_id uuid, p_container_id uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me public.staff;
  v_prev jsonb := public.idem_get(p_request_id);
  c public.containers;
  v_reason text := trim(coalesce(p_reason, ''));
begin
  if v_prev is not null then return v_prev; end if;
  me := public.assert_permission('CONTAINER_LOCK', 'chỉ Văn phòng / Quản lý được cập nhật trạng thái container.');
  if v_reason = '' then raise exception 'Bắt buộc nhập LÝ DO khi cập nhật trạng thái sang AV.'; end if;
  c := public.lock_container_by_id(p_container_id);
  if c.id is null or c.status = 'GATED_OUT' then raise exception 'Không tìm thấy container đang tồn bãi.'; end if;
  if c.condition_class <> 'DAMAGE' then raise exception 'Container % không ở trạng thái DAMAGE.', c.container_no; end if;
  update public.containers set condition_class = 'AV', damage_remarks = '{}', needs_quotation = false, needs_repair = false where id = c.id;
  update public.work_orders set work_status = 'CANCELLED', completed_at = now(), completed_by = me.id, completed_by_name = me.full_name
  where dossier_code = c.dossier_code and category in ('INSPECTION', 'REPAIR') and work_status not in ('COMPLETED', 'CANCELLED');
  perform public.write_audit('YARD_SET_AV', 'CONTAINER', c.dossier_code,
    format('[Hồ sơ %s] Tồn vỏ cập nhật trạng thái %s: DAMAGE → AV — Lý do: %s', c.dossier_code, c.container_no, v_reason), c.dossier_code);
  return public.idem_put(p_request_id, 'yard_set_condition_av', jsonb_build_object('id', c.id));
end $$;
revoke execute on function public.yard_set_condition_av(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.yard_set_condition_av(uuid, uuid, text) to authenticated;

-- 3) Người dùng 2026-12-06 (DEC-220): cont ĐÃ LẬP LỆNH CẤP giám định ra DAMAGE → vẫn chuyển DAMAGE, gắn release_damage (PHÁT SINH CẤP VỎ);
--    Xe nâng không xuất được, Văn phòng đổi container khác (DEC-185 / DEC-192). Thay nội dung hàm của migration 20261206000002 (giữ chữ ký + quyền).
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
  v_out text; -- lệnh cấp đã ra cổng, chưa trả chứng từ (người dùng 2026-12-06: cont vừa cấp ra Giám định chụp lại → gộp)
begin
  if v_prev is not null then return v_prev; end if;
  me := public.assert_permission('GATE_IN_FIELD', 'chỉ Bộ phận Giám định / Hiện trường / Quản lý mới được giám định.');
  c := public.lock_container_by_id(p_container_id);
  if c.id is not null and c.status = 'GATED_OUT' then
    select code into v_out from public.gate_out_orders where container_id = c.id and status = 'GATE_OUT_OK' and documents_returned_at is null limit 1;
  end if;
  if c.id is null or (c.status = 'GATED_OUT' and v_out is null) then raise exception 'Không tìm thấy container đang tồn bãi.'; end if;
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
    manufacture_year = p_manufacture_year, needs_quotation = case when v_became and v_out is null then true else needs_quotation end,
    release_damage = case when v_became and (c.status = 'ALLOCATED' or v_out is not null) then true else release_damage end -- đã lập lệnh cấp → PHÁT SINH CẤP VỎ, Văn phòng đổi cont
  where id = c.id;
  update public.gate_in_orders set condition_class = p_condition, damage_remarks = v_remarks, stuffing_class = v_stuffing,
    manufacture_year = p_manufacture_year, survey = coalesce(v_survey, survey)
  where code = c.dossier_code;
  update public.k80_tickets set condition_class = p_condition, damage_remarks = v_remarks, stuffing_class = v_stuffing, manufacture_year = p_manufacture_year
  where dossier_code = c.dossier_code;
  if v_became and v_out is null then -- cont đã ra cổng: đổi container (lý do hư) đưa về bãi + Chờ báo giá
    insert into public.work_orders (code, container_id, dossier_code, container_no, category, items, assigned_to)
    values ('INSP-' || c.dossier_code || '-' || to_char(now(), 'YYYYMMDD'), c.id, c.dossier_code, c.container_no, 'INSPECTION', v_remarks, 'Bộ phận Báo giá');
  end if;
  perform public.write_audit('GIAM_DINH_GOP_TON_BAI', 'GATE_IN', c.dossier_code,
    format('[Hồ sơ %s] Giám định cont đang tồn bãi %s: gộp %s ảnh, Trạng thái %s%s, Đóng hàng %s, AGE %s%s', c.dossier_code, c.container_no,
      v_photos, p_condition, case when v_damage then ' (' || array_to_string(v_remarks, ', ') || ')' else '' end,
      coalesce(v_stuffing, '-'), p_manufacture_year, case when v_became then ' → BÁO GIÁ - CHỜ BÁO GIÁ' else '' end), c.dossier_code);
  return public.idem_put(p_request_id, 'reinspect_stock_container', jsonb_build_object('id', c.id));
end $$;

-- 4) Lệnh cấp (không sửa execute_gate_out / mark_documents_returned / hàm đổi cont — kiểm tra khi lệnh cập nhật):
--    a) cont PHÁT SINH CẤP VỎ đang DAMAGE: không xuất bãi, không trả chứng từ (phải đổi container)
--    b) đổi container: cont thay thế phải AV
create or replace function public.gate_out_damage_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare c public.containers;
begin
  if new.status = 'GATE_OUT_OK' and old.status is distinct from 'GATE_OUT_OK' then
    select * into c from public.containers where id = new.container_id;
    if c.release_damage and c.condition_class = 'DAMAGE' and c.status <> 'GATED_OUT' then
      raise exception 'Container % bị phát hiện HƯ HỎNG khi giám định — không xuất; Văn phòng đổi container khác cho lệnh %.', c.container_no, new.code;
    end if;
  end if;
  -- cont vừa cấp ra bị Giám định phát hiện hư → không trả chứng từ
  if new.documents_returned_at is not null and old.documents_returned_at is null then
    select * into c from public.containers where id = new.container_id;
    if c.release_damage and c.condition_class = 'DAMAGE' then
      raise exception 'Container % bị Giám định phát hiện HƯ HỎNG — không trả chứng từ; đổi container khác cho lệnh %.', c.container_no, new.code;
    end if;
  end if;
  -- đổi container: cont thay thế phải AV (người dùng 2026-12-06)
  if new.container_id is distinct from old.container_id then
    select * into c from public.containers where id = new.container_id;
    if c.condition_class <> 'AV' then raise exception 'Đổi container: chỉ chọn cont AV (% đang %).', c.container_no, c.condition_class; end if;
  end if;
  return new;
end $$;
revoke execute on function public.gate_out_damage_guard() from public, anon, authenticated;
create trigger gate_out_damage_guard before update on public.gate_out_orders for each row execute function public.gate_out_damage_guard();