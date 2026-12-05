-- ============================================================================
-- MATRAN DEPOT — DEC-210 (người dùng 2026-12-05): QR chuyển khoản chuẩn VietQR (NAPAS) có số tiền + nội dung.
--   company_profile thêm tài khoản nhận: bank_bin (BIN NAPAS 6 số), bank_account_no, bank_account_name.
--   RPC catalog_update_company_bank — chỉ Admin; app gọi sau catalog_update_company (không sửa hàm cũ).
--   QR được dựng trên app (src/services/vietQr.ts) từ số tiền + mã tham chiếu của giao dịch PENDING.
--   Tạo QR KHÔNG phải đã thu tiền (DEC-031). Kết nối SePay / API ngân hàng: làm sau (Q-032).
-- Hợp đồng: updateCompanyProfile (src/services/depotOperations.ts). Chạy lại được.
-- ============================================================================

alter table public.company_profile add column if not exists bank_bin text not null default '';
alter table public.company_profile add column if not exists bank_account_no text not null default '';
alter table public.company_profile add column if not exists bank_account_name text not null default '';
alter table public.company_profile drop constraint if exists company_profile_bank_bin_check;
alter table public.company_profile add constraint company_profile_bank_bin_check check (bank_bin = '' or bank_bin ~ '^\d{6}$');
alter table public.company_profile drop constraint if exists company_profile_bank_account_no_check;
alter table public.company_profile add constraint company_profile_bank_account_no_check check (bank_account_no = '' or bank_account_no ~ '^[0-9A-Z]{4,19}$');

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
  update public.company_profile set bank_bin = v_bin, bank_account_no = v_no, bank_account_name = v_name;
  perform public.write_audit('ADMIN_UPDATE_COMPANY', 'CATALOG', 'COMPANY',
    format('[Admin Danh mục chung] Tài khoản nhận QR chuyển khoản: %s', case when v_bin = '' then 'bỏ trống' else v_bin || ' - ' || v_no end));
end $$;

revoke execute on function public.catalog_update_company_bank(text, text, text) from public, anon, authenticated;
grant execute on function public.catalog_update_company_bank(text, text, text) to authenticated;
