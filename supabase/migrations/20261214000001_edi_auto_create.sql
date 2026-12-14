-- ============================================================================
-- MATRAN DEPOT — DEC-247 (người dùng 2026-12-14): TÁCH "TỰ ĐỘNG TẠO FILE" khỏi "TỰ ĐỘNG GỬI".
--   edi_settings.auto_create: máy chủ (edi-send) tạo file mỗi giờ khi auto_create HOẶC auto_send bật.
--   Chỉ gửi khi auto_send bật / người dùng bấm Gửi (edi_claim_due — DEC-244 D, không đổi).
--   → Chạy song song app cũ: bật Tự động tạo, tắt Tự động gửi → file tự có mỗi giờ để so, không gửi trùng Maersk.
-- RPC edi_save_auto_create — chỉ Admin, không cần SFTP. Hàm riêng của EDI, không sửa hàm dùng chung. Chạy lại được.
-- ============================================================================
alter table public.edi_settings add column if not exists auto_create boolean not null default false;

create or replace function public.edi_save_auto_create(p_carrier text, p_on boolean)
returns void language plpgsql security definer set search_path = public as $$
declare me public.staff := public.assert_admin();
begin
  insert into public.edi_settings (carrier, auto_create, updated_by_name, updated_at)
  values (p_carrier, coalesce(p_on, false), me.full_name, now())
  on conflict (carrier) do update set auto_create = excluded.auto_create, updated_by_name = excluded.updated_by_name, updated_at = excluded.updated_at;
  perform public.write_audit('EDI_SETTINGS', 'EDI', p_carrier,
    format('%s tự động tạo file EDI hãng %s (không gửi)', case when coalesce(p_on, false) then 'BẬT' else 'TẮT' end, p_carrier));
end $$;
revoke execute on function public.edi_save_auto_create(text, boolean) from public, anon;
grant execute on function public.edi_save_auto_create(text, boolean) to authenticated;
