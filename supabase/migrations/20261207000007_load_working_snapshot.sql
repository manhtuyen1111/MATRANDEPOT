-- ============================================================================
-- MATRAN DEPOT — MỞ APP BƯỚC 1 TRONG 1 LƯỢT GỌI (2026-12-07, thử tải 3.000 cont: bước 1 dao động 2,3 – 6 giây vì ~25 lượt gọi / 5–6 đợt nối tiếp)
-- load_working_snapshot(p_since, p_payments) trả 1 gói jsonb đúng bằng dữ liệu bước 1 của app (fetchRaw + expand, activeOnly —
-- src/services/remote/loadWorking.ts). Dòng trả về = to_jsonb(dòng bảng) — giống PostgREST select('*').
-- AN TOÀN: SECURITY INVOKER — chạy với quyền người đăng nhập, RLS áp như đọc bảng trực tiếp (Xe nâng vẫn không đọc phiếu thu…).
-- Chỉ đọc. Không đổi dữ liệu. Chạy lại được.
-- ============================================================================

create or replace function public.load_working_snapshot(p_since timestamptz, p_payments boolean default true) returns jsonb
language plpgsql stable security invoker set search_path = public as $$
declare
  v_out_since timestamptz := now() - interval '30 days';
  c_ids uuid[]; deep_ids uuid[]; deep_codes text[]; deep_gi uuid[];
  go_ids uuid[]; go_bk uuid[]; go_ct uuid[];
  gi_ids uuid[]; pp_ids uuid[]; ls_ids uuid[]; vc_ids uuid[]; tx_ids uuid[]; rc_ids uuid[]; wo_ids uuid[]; grp_ids uuid[];
  voucher_of uuid[];
begin
  -- Đợt 1: theo trạng thái / thời gian
  select array_agg(id), array_agg(booking_id), array_agg(container_id) into go_ids, go_bk, go_ct from public.gate_out_orders
  where status in ('PAYMENT_PENDING', 'PENDING_FORKLIFT')
     or (status = 'GATE_OUT_OK' and documents_returned_at is null and created_at >= v_out_since)
     or created_at >= p_since;
  select array_agg(id) into c_ids from public.containers
  where status <> 'GATED_OUT' or gate_in_at >= p_since or id = any (coalesce(go_ct, '{}'));
  -- Cont ĐANG CÓ VIỆC (= isActiveContainer ở app): chỉ các cont này tải kèm hồ sơ
  select array_agg(id), array_agg(dossier_code), array_agg(gate_in_id) into deep_ids, deep_codes, deep_gi from public.containers
  where id = any (coalesce(c_ids, '{}'))
    and (status <> 'IN_YARD' or needs_cleaning or needs_quotation or needs_repair or condition_class = 'W-SURVEY'
      or forklift_task <> 'NONE' or allocated_gate_out_id is not null or vessel_export_item_id is not null
      or (swap_return is not null and swap_return <> 'null'::jsonb) or release_damage or gate_in_at >= p_since);
  select array_agg(id) into gi_ids from public.gate_in_orders
  where status in ('FIELD_RECORDED', 'PAYMENT_PENDING') or created_at >= p_since or id = any (coalesce(deep_gi, '{}'));
  if p_payments then
    select array_agg(id) into pp_ids from public.prepaid_receipts where status in ('PENDING_PAYMENT', 'ACTIVE') or created_at >= p_since;
  end if;
  select array_agg(id) into ls_ids from public.vessel_lists where status = 'OPEN' or created_at >= p_since;
  select array_agg(id) into wo_ids from public.work_orders where container_id = any (coalesce(deep_ids, '{}'));

  -- Chứng từ: theo thời gian + mã hồ sơ cont đang có việc (có quyền thu tiền) + chứng từ của hồ sơ Hạ vỏ / lệnh cấp
  voucher_of := case when p_payments
    then array(select voucher_id from public.gate_in_orders where id = any (coalesce(gi_ids, '{}')) and voucher_id is not null
               union select voucher_id from public.gate_out_orders where id = any (coalesce(go_ids, '{}')) and voucher_id is not null)
    else array(select voucher_id from public.gate_in_orders where id = any (coalesce(gi_ids, '{}')) and status in ('FIELD_RECORDED', 'PAYMENT_PENDING') and voucher_id is not null
               union select voucher_id from public.gate_out_orders where id = any (coalesce(go_ids, '{}')) and status in ('PAYMENT_PENDING', 'PENDING_FORKLIFT') and voucher_id is not null)
    end;
  select array_agg(id) into vc_ids from public.vouchers
  where id = any (voucher_of)
     or (p_payments and (created_at >= p_since or dossier_code = any (coalesce(deep_codes, '{}'))));
  if p_payments then
    select array_agg(id) into tx_ids from public.payment_transactions
    where created_at >= p_since or status = 'PENDING' or prepaid_id = any (coalesce(pp_ids, '{}'))
       or dossier_code = any (coalesce(deep_codes, '{}')) or voucher_id = any (coalesce(vc_ids, '{}'));
    select array_agg(id) into rc_ids from public.payment_receipts
    where issued_at >= p_since or dossier_code = any (coalesce(deep_codes, '{}')) or transaction_id = any (coalesce(tx_ids, '{}'));
    select array_agg(id) into grp_ids from public.invoice_groups where receipt_id = any (coalesce(rc_ids, '{}'));
  end if;

  return jsonb_build_object(
    'containers', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.containers x where x.id = any (coalesce(c_ids, '{}'))),
    'gateIns', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.gate_in_orders x where x.id = any (coalesce(gi_ids, '{}'))),
    'gateOuts', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.gate_out_orders x where x.id = any (coalesce(go_ids, '{}'))),
    'bookings', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.release_bookings x where x.created_at >= p_since or x.id = any (coalesce(go_bk, '{}'))),
    'prepaids', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.prepaid_receipts x where x.id = any (coalesce(pp_ids, '{}'))),
    'vouchers', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.vouchers x where x.id = any (coalesce(vc_ids, '{}'))),
    'txs', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.payment_transactions x where x.id = any (coalesce(tx_ids, '{}'))),
    'receipts', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.payment_receipts x where x.id = any (coalesce(rc_ids, '{}'))),
    'deductions', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.prepaid_deductions x
                   where p_payments and (x.performed_at >= p_since or x.prepaid_id = any (coalesce(pp_ids, '{}')))),
    'prints', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.receipt_prints x where x.receipt_id = any (coalesce(rc_ids, '{}'))),
    'groups', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.invoice_groups x where x.id = any (coalesce(grp_ids, '{}'))),
    'groupItems', (select coalesce(jsonb_agg(jsonb_build_object('group_id', x.group_id, 'deduction_id', x.deduction_id)), '[]')
                   from public.invoice_group_items x where x.group_id = any (coalesce(grp_ids, '{}'))),
    'fees', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.fee_lines x
             where x.owner_id = any (coalesce(vc_ids, '{}')) or x.owner_id = any (coalesce(pp_ids, '{}'))),
    'tickets', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.k80_tickets x
                where x.issued_at >= p_since or x.dossier_code = any (coalesce(deep_codes, '{}'))),
    'works', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.work_orders x where x.id = any (coalesce(wo_ids, '{}'))),
    'members', (select coalesce(jsonb_agg(jsonb_build_object('work_order_id', x.work_order_id, 'member_name', x.member_name,
                  'grade_name', x.grade_name, 'hourly_rate', x.hourly_rate)), '[]')
                from public.work_order_members x where x.work_order_id = any (coalesce(wo_ids, '{}'))),
    'history', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.location_history x where x.container_id = any (coalesce(deep_ids, '{}'))),
    'lists', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.vessel_lists x where x.id = any (coalesce(ls_ids, '{}'))),
    'items', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.vessel_list_items x where x.list_id = any (coalesce(ls_ids, '{}'))),
    'feedbacks', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.feedbacks x where x.created_at >= p_since)
  );
end $$;

revoke execute on function public.load_working_snapshot(timestamptz, boolean) from public, anon;
grant execute on function public.load_working_snapshot(timestamptz, boolean) to authenticated;

-- Chỉ mục cho lọc theo mã hồ sơ (chứng từ / giao dịch / phiếu thu) — tạo nếu chưa có
create index if not exists vouchers_dossier_code_idx on public.vouchers (dossier_code);
create index if not exists payment_transactions_dossier_code_idx on public.payment_transactions (dossier_code);
create index if not exists payment_receipts_dossier_code_idx on public.payment_receipts (dossier_code);
