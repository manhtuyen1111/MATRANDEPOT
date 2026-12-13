-- ============================================================================
-- MATRAN DEPOT — DEC-242 (người dùng 2026-12-13): MẪU IN — khổ K80 / A5 / A4 cho từng loại phiếu.
--   company_profile.print_formats (jsonb) = { "EEIR_HA_VO": "A5", ... } — thiếu khóa = K80.
--   RPC catalog_update_print_formats — CHỈ ADMIN; kiểm tra khóa + giá trị; ghi nhật ký.
-- Hợp đồng: updatePrintFormats (src/services/printFormats.ts). Chạy lại được. Không sửa hàm dùng chung.
-- ============================================================================

alter table public.company_profile add column if not exists print_formats jsonb not null default '{}'::jsonb;

create or replace function public.print_formats_valid(p jsonb) returns boolean
language sql immutable set search_path = public as $$
  select jsonb_typeof(coalesce(p, '{}'::jsonb)) = 'object'
     and not exists (
       select 1 from jsonb_each(coalesce(p, '{}'::jsonb)) e
       where e.key not in ('EEIR_HA_VO', 'EEIR_CAP_VO', 'EEIR_NHAP_TAU', 'EEIR_XUAT_TAU', 'CUSTOMER_SLIP', 'RECEIPT')
          or jsonb_typeof(e.value) <> 'string'
          or (e.value #>> '{}') not in ('K80', 'A5', 'A4')
     )
$$;

alter table public.company_profile drop constraint if exists company_profile_print_formats_check;
alter table public.company_profile add constraint company_profile_print_formats_check check (public.print_formats_valid(print_formats));

create or replace function public.catalog_update_print_formats(p_formats jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  v jsonb := coalesce(p_formats, '{}'::jsonb);
begin
  perform public.assert_admin();
  if not public.print_formats_valid(v) then raise exception 'Mẫu in không hợp lệ (chỉ K80 / A5 / A4 cho các loại phiếu đã có).'; end if;
  if not exists (select 1 from public.company_profile) then raise exception 'Lưu THÔNG TIN CÔNG TY trước.'; end if;
  update public.company_profile set print_formats = v;
  perform public.write_audit('ADMIN_UPDATE_COMPANY', 'CATALOG', 'COMPANY', format('[Admin Danh mục chung] Mẫu in: %s', v::text));
end $$;

revoke execute on function public.catalog_update_print_formats(jsonb) from public, anon, authenticated;
grant execute on function public.catalog_update_print_formats(jsonb) to authenticated;
