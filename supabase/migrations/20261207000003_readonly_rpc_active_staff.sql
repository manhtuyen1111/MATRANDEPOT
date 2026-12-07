-- SEC-010: 2 hàm chỉ-đọc security definer cấp cho authenticated phải kiểm nhân viên đang hoạt động.
-- Người gọi có đăng nhập (auth.uid() có giá trị) mà không phải nhân viên đang hoạt động → từ chối.
-- Gọi nội bộ không có phiên (trang hóa đơn anon, webhook, postgres) giữ nguyên hành vi.
-- Thân hàm giữ nguyên bản 20261029000002_payment_rpc.sql, chỉ thêm dòng kiểm tra đầu.

create or replace function public.gate_in_container_conflict(p_container_no text, p_gate_in_id uuid default null) returns text
language plpgsql stable security definer set search_path = public as $$
declare
  v_no text := upper(trim(coalesce(p_container_no, '')));
  c public.containers;
  v_dup text;
begin
  if auth.uid() is not null and not public.is_active_staff() then
    raise exception 'Tài khoản không còn hoạt động.' using errcode = '42501';
  end if;
  if v_no !~ '^[A-Z]{4}[0-9]{7}$' then return null; end if;
  select * into c from public.containers where container_no = v_no and status <> 'GATED_OUT';
  if c.id is not null then
    return format('Container %s đang có trong TỒN VỎ (hồ sơ %s, vị trí %s) — không thể Hạ vỏ trùng.', v_no, c.dossier_code,
      public.format_location(c.current_block, c.current_bay, c.current_row, c.current_tier));
  end if;
  select code into v_dup from public.gate_in_orders
  where container_no = v_no and status in ('FIELD_RECORDED', 'PAYMENT_PENDING') and id is distinct from p_gate_in_id limit 1;
  if v_dup is not null then
    return format('Container %s đang có hồ sơ Hạ vỏ khác chưa hoàn tất (%s) (GIN-006).', v_no, v_dup);
  end if;
  return null;
end $$;

create or replace function public.receipt_invoice_status(p_receipt_id uuid) returns public.invoice_status
language plpgsql stable security definer set search_path = public as $$
declare
  r public.payment_receipts;
  v_lots int;
  v_done int;
begin
  if auth.uid() is not null and not public.is_active_staff() then
    raise exception 'Tài khoản không còn hoạt động.' using errcode = '42501';
  end if;
  select * into r from public.payment_receipts where id = p_receipt_id;
  if r.purpose <> 'PREPAID_TOPUP' or r.prepaid_id is null then return r.invoice_status; end if;
  if exists (select 1 from public.invoice_groups where receipt_id = r.id and status = 'YEU_CAU_XHD') then return 'YEU_CAU_XHD'; end if;
  select count(*) into v_lots from public.prepaid_deductions where prepaid_id = r.prepaid_id;
  select count(*) into v_done from public.prepaid_deductions d join public.invoice_group_items i on i.deduction_id = d.id
    join public.invoice_groups g on g.id = i.group_id and g.status = 'DA_XHD' where d.prepaid_id = r.prepaid_id;
  return case when v_lots > 0 and v_done = v_lots then 'DA_XHD'::public.invoice_status else 'CHUA_XHD' end;
end $$;
