-- DEC-229 (2026-12-11): HỦY lệnh Cấp vỏ / hồ sơ Hạ vỏ ĐÃ THANH TOÁN + phiếu hoàn tiền PHT-.
--   Cùng quy tắc src/services/cancellation.ts:
--   - Văn phòng / Quản lý tự hủy, bắt buộc lý do. Hủy là cuối cùng (DEC-231).
--   - Cấp vỏ: PAYMENT_PENDING / PENDING_FORKLIFT / GATE_OUT_OK chưa trả chứng từ; đã lên xe → cont chờ Xe nâng hạ lại (swap_return reason CANCEL).
--   - Hạ vỏ: GATE_IN_OK mà cont chưa hạ bãi (WAITING_PLACEMENT, chưa có block).
--   - Tiền: TT → PHT- hoàn toàn bộ (phiếu thu gốc ĐÃ HOÀN); TTR → cộng lại phiếu trả trước (đánh dấu dòng trừ đã hoàn);
--     TTS → hủy công nợ; chưa thu → hủy giao dịch chờ + chứng từ.
--   Không ghi đè hàm dùng chung (next_code…) — tạo hàm riêng.

alter type public.voucher_status add value if not exists 'REFUNDED';

alter table public.payment_receipts add column if not exists refund_no text, add column if not exists refunded_at timestamptz;
-- Dòng trừ trả trước được hoàn lại (app hiển thị thêm 1 dòng cộng lại)
alter table public.prepaid_deductions
  add column if not exists reversed_at timestamptz,
  add column if not exists reversed_by_name text,
  add column if not exists reversed_balance_after bigint;

create table if not exists public.refunds (
  id uuid primary key default gen_random_uuid(),
  refund_no text not null unique check (refund_no ~ '^PHT-[0-9]{6}-[0-9]{4}$'),
  receipt_id uuid references public.payment_receipts (id),
  receipt_no text,
  voucher_id uuid not null unique references public.vouchers (id), -- 1 chứng từ chỉ hoàn 1 lần
  voucher_no text not null,
  dossier_code text not null,
  container_no text not null,
  payer_name text not null,
  amount bigint not null check (amount > 0),
  method public.direct_method,
  reason text not null check (length(trim(reason)) > 0),
  issued_by uuid references public.staff (id),
  issued_by_name text not null,
  issued_at timestamptz not null default now(),
  sync_at timestamptz not null default now()
);
create index if not exists refunds_issued on public.refunds (issued_at desc);
create index if not exists refunds_sync_at on public.refunds (sync_at);
create trigger refunds_sync_touch before update on public.refunds for each row execute function public.touch_sync_at();
alter table public.refunds enable row level security;
create policy receipt_read on public.refunds for select to authenticated using (public.has_permission('RECEIPT_VIEW'));
revoke insert, update, delete, truncate on public.refunds from anon, authenticated;
revoke all on public.refunds from anon;

-- Mã PHT-YYMMDD-NNNN (giờ Việt Nam) — dùng chung bảng bộ đếm
create or replace function public.next_refund_code() returns text
language plpgsql security definer set search_path = public as $$
declare
  v_period text := to_char(now() at time zone 'Asia/Ho_Chi_Minh', 'YYMMDD');
  v_no int;
begin
  insert into public.code_counters as c (prefix, period, last_no) values ('PHT', v_period, 1)
  on conflict on constraint code_counters_pkey do update set last_no = c.last_no + 1
  returning c.last_no into v_no;
  if v_no >= 10000 then raise exception 'Đã hết số mã PHT trong ngày %.', v_period; end if;
  return 'PHT-' || v_period || '-' || lpad(v_no::text, 4, '0');
end $$;

-- Xử lý tiền của 1 chứng từ khi hủy — trả về mã PHT- (nếu hoàn tiền mặt / chuyển khoản)
create or replace function public.cancel_settle_voucher(p_voucher_id uuid, p_reason text, p_dossier text, p_actor uuid, p_actor_name text)
returns text
language plpgsql security definer set search_path = public as $$
declare
  v public.vouchers;
  r public.payment_receipts;
  d public.prepaid_deductions;
  p public.prepaid_receipts;
  v_tx uuid;
  v_no text;
begin
  if p_voucher_id is null then return null; end if;
  select * into v from public.vouchers where id = p_voucher_id for update;
  if v.id is null then return null; end if;
  if v.status = 'DEFERRED' then
    update public.vouchers set status = 'CANCELLED' where id = v.id;                -- TTS: hủy công nợ
    return null;
  end if;
  if v.status <> 'CONFIRMED' then                                                  -- chưa thu
    select id into v_tx from public.payment_transactions where voucher_id = v.id and status = 'PENDING';
    if v_tx is not null then perform public.cancel_pending_transaction(v_tx, p_reason); end if;
    update public.vouchers set status = 'CANCELLED' where id = v.id;
    return null;
  end if;
  if v.payment_category = 'TTT' then                                               -- TTR: cộng lại phiếu trả trước
    select * into d from public.prepaid_deductions where voucher_id = v.id for update;
    if d.id is null then raise exception 'Không tìm thấy dòng trừ phiếu thu trả trước của chứng từ %.', v.voucher_no; end if;
    select * into p from public.prepaid_receipts where id = d.prepaid_id for update;
    update public.prepaid_receipts set remaining_amount = p.remaining_amount + d.amount, status = 'ACTIVE' where id = p.id;
    update public.prepaid_deductions set reversed_at = now(), reversed_by_name = p_actor_name, reversed_balance_after = p.remaining_amount + d.amount where id = d.id;
    update public.vouchers set status = 'REFUNDED' where id = v.id;
    return null;
  end if;
  -- TT: hoàn toàn bộ bằng PHT-
  select * into r from public.payment_receipts where voucher_id = v.id and purpose = 'VOUCHER' order by issued_at desc limit 1;
  v_no := public.next_refund_code();
  insert into public.refunds (refund_no, receipt_id, receipt_no, voucher_id, voucher_no, dossier_code, container_no, payer_name, amount, method, reason, issued_by, issued_by_name)
  values (v_no, r.id, r.receipt_no, v.id, v.voucher_no, p_dossier, v.container_no, v.payer_name, v.amount, coalesce(r.method, v.direct_method), p_reason, p_actor, p_actor_name);
  if r.id is not null then update public.payment_receipts set refund_no = v_no, refunded_at = now() where id = r.id; end if;
  update public.vouchers set status = 'REFUNDED' where id = v.id;
  return v_no;
end $$;

create or replace function public.cancel_release_order(p_gate_out_id uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me public.staff;
  o public.gate_out_orders;
  c public.containers;
  v_reason text := trim(coalesce(p_reason, ''));
  v_lifted boolean;
  v_pht text;
begin
  me := public.assert_permission('RELEASE_ORDER', 'chỉ Văn phòng / Quản lý được hủy lệnh cấp vỏ.');
  if v_reason = '' then raise exception 'Bắt buộc nhập lý do hủy lệnh cấp vỏ.'; end if;
  select * into o from public.gate_out_orders where id = p_gate_out_id for update;
  if o.id is null then raise exception 'Không tìm thấy lệnh cấp vỏ.'; end if;
  if o.status = 'CANCELLED' then raise exception 'Lệnh % đã hủy.', o.code; end if;
  if o.status = 'GATE_OUT_OK' and o.documents_returned_at is not null then
    raise exception 'Lệnh % đã trả chứng từ — không hủy được.', o.code;
  end if;
  v_lifted := o.status = 'GATE_OUT_OK';
  c := public.lock_container_by_id(o.container_id);
  if c.id is null or c.status <> (case when v_lifted then 'GATED_OUT' else 'ALLOCATED' end)::public.container_status then
    raise exception 'Không tìm thấy container % của lệnh %.', o.container_no, o.code;
  end if;
  v_pht := public.cancel_settle_voucher(o.voucher_id, v_reason, o.code, me.id, me.full_name);
  update public.gate_out_orders set status = 'CANCELLED', cancel_reason = v_reason, cancelled_by_name = me.full_name, cancelled_at = now() where id = o.id;
  update public.release_bookings set status = 'OPEN' where id = o.booking_id and status in ('FULLY_ALLOCATED', 'COMPLETED');
  if v_lifted then
    update public.containers set status = 'WAITING_PLACEMENT', gate_out_at = null, active_qr_code = 'QR-' || c.dossier_code,
      out_dossier_code = null, allocated_gate_out_id = null,
      swap_return = jsonb_build_object('gateOutCode', o.code, 'reason', 'CANCEL', 'note', v_reason, 'toContainerNo', '',
        'requestedBy', me.full_name, 'requestedAt', now())
    where id = c.id;
  else
    update public.containers set status = 'IN_YARD', active_qr_code = 'QR-' || c.dossier_code, out_dossier_code = null, allocated_gate_out_id = null
    where id = c.id;
  end if;
  perform public.write_audit('RELEASE_ORDER_CANCELLED', 'GATE_OUT', o.code,
    format('[Hồ sơ %s] HỦY LỆNH CẤP %s%s%s. Lý do: %s', o.code, c.container_no,
      case when v_lifted then ' (đã lên xe → Xe nâng hạ lại)' else '' end,
      case when v_pht is not null then ' — hoàn tiền ' || v_pht else '' end, v_reason), c.dossier_code);
  return jsonb_build_object('id', o.id, 'refundNo', v_pht);
end $$;

create or replace function public.cancel_gate_in(p_gate_in_id uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me public.staff;
  g public.gate_in_orders;
  c public.containers;
  v_reason text := trim(coalesce(p_reason, ''));
  v_pht text;
begin
  me := public.assert_permission('GATE_IN_OFFICE', 'chỉ Văn phòng / Quản lý được hủy hồ sơ Hạ vỏ.');
  if v_reason = '' then raise exception 'Bắt buộc nhập lý do hủy hồ sơ Hạ vỏ.'; end if;
  select * into g from public.gate_in_orders where id = p_gate_in_id for update;
  if g.id is null then raise exception 'Không tìm thấy hồ sơ Hạ vỏ.'; end if;
  if g.status = 'CANCELLED' then raise exception 'Hồ sơ % đã hủy.', g.code; end if;
  if g.status <> 'GATE_IN_OK' then raise exception 'Hồ sơ % chưa GATE IN OK — dùng xóa / hủy thường.', g.code; end if;
  select * into c from public.containers where dossier_code = g.code and status <> 'GATED_OUT' for update;
  if c.id is null or c.status <> 'WAITING_PLACEMENT' or c.current_block is not null or c.swap_return is not null then
    raise exception 'Container % đã được Xe nâng hạ bãi — không hủy hồ sơ Hạ vỏ được.', g.container_no;
  end if;
  v_pht := public.cancel_settle_voucher(g.voucher_id, v_reason, g.code, me.id, me.full_name);
  update public.gate_in_orders set status = 'CANCELLED', cancel_reason = v_reason where id = g.id;
  update public.work_orders set work_status = 'CANCELLED' where dossier_code = g.code and work_status = 'OPEN';
  update public.containers set status = 'GATED_OUT', gate_out_at = now(), needs_cleaning = false, needs_quotation = false,
    needs_repair = false, forklift_task = 'NONE'
  where id = c.id;
  perform public.write_audit('GATE_IN_CANCELLED', 'GATE_IN', g.code,
    format('[Hồ sơ %s] HỦY HỒ SƠ HẠ VỎ %s (chưa hạ bãi)%s. Lý do: %s', g.code, g.container_no,
      case when v_pht is not null then ' — hoàn tiền ' || v_pht else '' end, v_reason), g.code);
  return jsonb_build_object('id', g.id, 'refundNo', v_pht);
end $$;

revoke all on function public.next_refund_code() from public, anon, authenticated;
revoke all on function public.cancel_settle_voucher(uuid, text, text, uuid, text) from public, anon, authenticated;
revoke all on function public.cancel_release_order(uuid, text) from public, anon;
revoke all on function public.cancel_gate_in(uuid, text) from public, anon;
grant execute on function public.cancel_release_order(uuid, text) to authenticated;
grant execute on function public.cancel_gate_in(uuid, text) to authenticated;
