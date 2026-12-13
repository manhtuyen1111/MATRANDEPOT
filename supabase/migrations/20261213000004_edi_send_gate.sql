-- ============================================================================
-- MATRAN DEPOT — DEC-244 D (người dùng 2026-12-13): CHỈ GỬI file EDI khi TỰ ĐỘNG GỬI đang BẬT,
--   hoặc khi người dùng đã bấm GỬI / GỬI LẠI file đó (attempts có manual = true).
--   File tạo tay lúc tự động gửi đang TẮT (chạy song song app cũ) nằm ở CHỜ GỬI, không tự gửi → tránh gửi trùng Maersk.
-- Chỉ thay hàm riêng của EDI (edi_claim_due) — không sửa hàm dùng chung. Chạy lại được.
-- ============================================================================
create or replace function public.edi_claim_due(p_carrier text) returns setof public.edi_files
language plpgsql security definer set search_path = public as $$
declare s public.edi_settings;
begin
  select * into s from public.edi_settings where carrier = p_carrier;
  -- File ĐANG GỬI quá 15 phút (máy chủ chết giữa chừng) → trả về hàng chờ
  update public.edi_files set status = 'PENDING' where carrier = p_carrier and status = 'SENDING'
    and coalesce((attempts -> -1 ->> 'at')::timestamptz, created_at) < now() - interval '15 minutes';
  return query
  update public.edi_files f set status = 'SENDING'
  where f.id in (
    select id from public.edi_files
    where carrier = p_carrier and status = 'PENDING'
      -- DEC-244 D: tự động gửi BẬT, hoặc đã có người bấm Gửi file này
      and (coalesce(s.auto_send, false) or attempts @> '[{"manual": true}]'::jsonb)
      and (jsonb_array_length(attempts) = 0 or (attempts -> -1 ->> 'manual')::boolean is true
           or (attempts -> -1 ->> 'at')::timestamptz <= now() - make_interval(mins => coalesce(s.retry_minutes, 5)))
    order by stamp
    for update skip locked
  ) returning f.*;
end $$;

revoke execute on function public.edi_claim_due(text) from public, anon, authenticated;
grant execute on function public.edi_claim_due(text) to service_role;
