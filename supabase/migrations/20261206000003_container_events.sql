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
  update public.containers set condition_class = 'AV', damage_remarks = '{}', needs_quotation = false where id = c.id;
  update public.work_orders set work_status = 'CANCELLED', completed_at = now(), completed_by = me.id, completed_by_name = me.full_name
  where dossier_code = c.dossier_code and category in ('INSPECTION', 'REPAIR') and work_status not in ('COMPLETED', 'CANCELLED');
  perform public.write_audit('YARD_SET_AV', 'CONTAINER', c.dossier_code,
    format('[Hồ sơ %s] Tồn vỏ cập nhật trạng thái %s: DAMAGE → AV — Lý do: %s', c.dossier_code, c.container_no, v_reason), c.dossier_code);
  return public.idem_put(p_request_id, 'yard_set_condition_av', jsonb_build_object('id', c.id));
end $$;
revoke execute on function public.yard_set_condition_av(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.yard_set_condition_av(uuid, uuid, text) to authenticated;
