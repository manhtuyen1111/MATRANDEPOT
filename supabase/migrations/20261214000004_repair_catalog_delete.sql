-- ============================================================================
-- 2026-12-14 (người dùng): Cài đặt chung → Sửa chữa — Admin XÓA được mọi mã.
--   Tổ sửa chữa: chỉ xóa khi CHƯA có phiếu sửa chữa nào (theo id / mã tổ / thợ của tổ) — đã có → chỉ Ngưng.
--   Bậc thợ: chỉ xóa khi CHƯA gán cho thợ nào.
--   Mã CEDEX / mã sửa chữa: xóa được (không bảng nào trỏ tới).
--   Sửa tên tổ dùng lại catalog_upsert_repair_team (lưu theo mã tổ).
-- Nghiệp vụ tương ứng: src/services/repairCatalog.ts, src/services/cedexCatalog.ts. Hàm riêng — không sửa hàm dùng chung.
-- Agent chỉ viết file — người dùng tự apply.
-- ============================================================================

create or replace function public.catalog_delete_repair_team(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  t public.repair_teams;
begin
  perform public.assert_admin();
  select * into t from public.repair_teams where id = p_id for update;
  if t.id is null then raise exception 'Không tìm thấy tổ sửa chữa.'; end if;
  if exists (select 1 from public.work_orders where repair_team_id = t.id or repair_team_code = t.code)
     or exists (select 1 from public.work_order_members wm join public.repair_team_members m on m.id = wm.member_id where m.team_id = t.id) then
    raise exception 'Tổ % đã có phiếu sửa chữa — không xóa được (giữ sản lượng). Hãy bấm Ngưng.', t.code;
  end if;
  delete from public.repair_teams where id = t.id; -- thợ của tổ xóa theo (on delete cascade)
  perform public.write_audit('ADMIN_DELETE_REPAIR_TEAM', 'CATALOG', t.code, format('[Admin Cài đặt chung] Xóa TỔ SỬA CHỮA [%s] %s', t.code, t.name));
end $$;

create or replace function public.catalog_delete_repair_grade(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  g public.repair_grades;
begin
  perform public.assert_admin();
  select * into g from public.repair_grades where id = p_id for update;
  if g.id is null then raise exception 'Không tìm thấy bậc thợ.'; end if;
  if exists (select 1 from public.repair_team_members where grade_id = g.id) then
    raise exception 'Bậc thợ % đang gán cho thợ — đổi bậc cho thợ trước, hoặc bấm Ngưng.', g.name;
  end if;
  delete from public.repair_grades where id = g.id;
  perform public.write_audit('ADMIN_DELETE_REPAIR_GRADE', 'CATALOG', g.code, format('[Admin Cài đặt chung] Xóa BẬC THỢ %s', g.name));
end $$;

create or replace function public.catalog_delete_cedex_code(p_shipping_line_code text, p_kind text, p_code text) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_name text;
begin
  perform public.assert_admin();
  delete from public.cedex_codes
  where shipping_line_code = p_shipping_line_code and kind = p_kind and code = upper(trim(p_code))
  returning name into v_name;
  if v_name is null then raise exception 'Không tìm thấy mã %.', upper(trim(p_code)); end if;
  perform public.write_audit('ADMIN_DELETE_CEDEX', 'CATALOG', p_shipping_line_code || '-' || p_kind,
    format('[Admin Cài đặt chung] Xóa mã %s %s (%s) — hãng %s', p_kind, upper(trim(p_code)), v_name, p_shipping_line_code));
end $$;

create or replace function public.catalog_delete_repair_code(p_shipping_line_code text, p_item_name text) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_name text;
begin
  perform public.assert_admin();
  delete from public.repair_codes
  where shipping_line_code = p_shipping_line_code and item_name = upper(trim(p_item_name))
  returning repair_name into v_name;
  if v_name is null then raise exception 'Không tìm thấy mã sửa chữa %.', upper(trim(p_item_name)); end if;
  perform public.write_audit('ADMIN_DELETE_REPAIR_CODE', 'CATALOG', p_shipping_line_code || '-REPAIR',
    format('[Admin Cài đặt chung] Xóa MÃ SỬA CHỮA %s (%s) — hãng %s', upper(trim(p_item_name)), v_name, p_shipping_line_code));
end $$;

revoke execute on function public.catalog_delete_repair_team(uuid) from public, anon;
revoke execute on function public.catalog_delete_repair_grade(uuid) from public, anon;
revoke execute on function public.catalog_delete_cedex_code(text, text, text) from public, anon;
revoke execute on function public.catalog_delete_repair_code(text, text) from public, anon;
grant execute on function public.catalog_delete_repair_team(uuid) to authenticated;
grant execute on function public.catalog_delete_repair_grade(uuid) to authenticated;
grant execute on function public.catalog_delete_cedex_code(text, text, text) to authenticated;
grant execute on function public.catalog_delete_repair_code(text, text) to authenticated;
