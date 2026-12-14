-- ============================================================================
-- MATRAN DEPOT — SỬA LỖI 2026-12-14 (người dùng: lưu Mẫu in báo "UPDATE requires a WHERE clause").
--   Supabase bật pg_safeupdate: cấm UPDATE không có WHERE. company_profile chỉ có 1 dòng (id = true) →
--   2 hàm cập nhật thiếu WHERE bị chặn: catalog_update_print_formats (DEC-242) và catalog_update_company_bank (DEC-210).
--   Thay lại 2 hàm (cùng tham số, cùng kiểm tra) + WHERE id = true. Hàm riêng của Danh mục — không phải hàm dùng chung. Chạy lại được.
-- ============================================================================

create or replace function public.catalog_update_print_formats(p_formats jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  v jsonb := coalesce(p_formats, '{}'::jsonb);
begin
  perform public.assert_admin();
  if not public.print_formats_valid(v) then raise exception 'Mẫu in không hợp lệ (chỉ K80 / A5 / A4 cho các loại phiếu đã có).'; end if;
  if not exists (select 1 from public.company_profile) then raise exception 'Lưu THÔNG TIN CÔNG TY trước.'; end if;
  update public.company_profile set print_formats = v where id = true;
  perform public.write_audit('ADMIN_UPDATE_COMPANY', 'CATALOG', 'COMPANY', format('[Admin Danh mục chung] Mẫu in: %s', v::text));
end $$;
revoke execute on function public.catalog_update_print_formats(jsonb) from public, anon, authenticated;
grant execute on function public.catalog_update_print_formats(jsonb) to authenticated;

create or replace function public.catalog_update_company_bank(p_bank_bin text, p_account_no text, p_account_name text) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_bin text := trim(coalesce(p_bank_bin, ''));
  v_no text := upper(regexp_replace(coalesce(p_account_no, ''), '\s', '', 'g'));
  v_name text := upper(trim(coalesce(p_account_name, '')));
begin
  perform public.assert_admin();
  if v_bin <> '' and v_bin !~ '^\d{6}$' then raise exception 'Mã ngân hàng (BIN NAPAS) gồm 6 chữ số.'; end if;
  if v_no <> '' and v_no !~ '^[0-9A-Z]{4,19}$' then raise exception 'Số tài khoản gồm 4–19 chữ số / chữ.'; end if;
  if (v_bin = '') <> (v_no = '') then raise exception 'QR chuyển khoản cần cả NGÂN HÀNG và SỐ TÀI KHOẢN (hoặc bỏ trống cả hai).'; end if;
  if length(v_name) > 100 then raise exception 'Tên chủ tài khoản tối đa 100 ký tự.'; end if;
  if not exists (select 1 from public.company_profile) then raise exception 'Lưu THÔNG TIN CÔNG TY trước.'; end if;
  update public.company_profile set bank_bin = v_bin, bank_account_no = v_no, bank_account_name = v_name where id = true;
  perform public.write_audit('ADMIN_UPDATE_COMPANY', 'CATALOG', 'COMPANY',
    format('[Admin Danh mục chung] Tài khoản nhận QR chuyển khoản: %s', case when v_bin = '' then 'bỏ trống' else v_bin || ' - ' || v_no end));
end $$;
revoke execute on function public.catalog_update_company_bank(text, text, text) from public, anon, authenticated;
grant execute on function public.catalog_update_company_bank(text, text, text) to authenticated;
