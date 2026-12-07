-- ============================================================================
-- CHẨN ĐOÁN load_working_snapshot chậm (CHỈ ĐỌC — chạy ở SQL Editor của STAGING, kết thúc bằng rollback)
-- Chạy từng bước của hàm dưới quyền 1 tài khoản Admin (như app gọi), in thời gian từng bước ở tab "Messages / Notices"
-- và bảng kết quả cuối. Gửi lại bảng kết quả cho người phát triển.
-- ============================================================================
begin;
set local statement_timeout = '120s';
create temp table diag (step text, ms numeric, n bigint) on commit drop;
grant all on diag to authenticated;
select set_config('request.jwt.claims', json_build_object('sub',
  (select s.id from public.staff s join public.staff_roles r on r.staff_id = s.id where r.role = 'ADMIN' and s.is_active and not s.must_change_password limit 1),
  'role', 'authenticated')::text, true);
set local role authenticated;

do $$
declare
  p_since timestamptz := now() - interval '2 days';
  t timestamptz;
  n bigint;
  c_ids uuid[]; deep_ids uuid[]; deep_codes text[]; deep_gi uuid[]; go_ids uuid[]; go_bk uuid[]; go_ct uuid[];
  gi_ids uuid[]; vc_ids uuid[]; tx_ids uuid[]; rc_ids uuid[]; wo_ids uuid[]; ls_ids uuid[];
  voucher_of uuid[];
  j jsonb;
begin
  t := clock_timestamp();
  select array_agg(id), array_agg(booking_id), array_agg(container_id) into go_ids, go_bk, go_ct from public.gate_out_orders
  where status in ('PAYMENT_PENDING', 'PENDING_FORKLIFT') or (status = 'GATE_OUT_OK' and documents_returned_at is null and created_at >= now() - interval '30 days') or created_at >= p_since;
  insert into diag values ('1 gate_out_orders', extract(epoch from clock_timestamp() - t) * 1000, coalesce(array_length(go_ids, 1), 0)); t := clock_timestamp();
  select array_agg(id) into c_ids from public.containers where status <> 'GATED_OUT' or gate_in_at >= p_since or id = any (coalesce(go_ct, '{}'));
  insert into diag values ('2 containers id', extract(epoch from clock_timestamp() - t) * 1000, coalesce(array_length(c_ids, 1), 0)); t := clock_timestamp();
  select array_agg(id), array_agg(dossier_code), array_agg(gate_in_id) into deep_ids, deep_codes, deep_gi from public.containers
  where id = any (coalesce(c_ids, '{}')) and (status <> 'IN_YARD' or needs_cleaning or needs_quotation or needs_repair or condition_class = 'W-SURVEY'
    or forklift_task <> 'NONE' or allocated_gate_out_id is not null or vessel_export_item_id is not null
    or (swap_return is not null and swap_return <> 'null'::jsonb) or release_damage or gate_in_at >= p_since);
  insert into diag values ('3 cont đang có việc', extract(epoch from clock_timestamp() - t) * 1000, coalesce(array_length(deep_ids, 1), 0)); t := clock_timestamp();
  select array_agg(id) into gi_ids from public.gate_in_orders where status in ('FIELD_RECORDED', 'PAYMENT_PENDING') or created_at >= p_since or id = any (coalesce(deep_gi, '{}'));
  insert into diag values ('4 gate_in_orders', extract(epoch from clock_timestamp() - t) * 1000, coalesce(array_length(gi_ids, 1), 0)); t := clock_timestamp();
  select array_agg(id) into ls_ids from public.vessel_lists where status = 'OPEN' or created_at >= p_since;
  select array_agg(id) into wo_ids from public.work_orders where container_id = any (coalesce(deep_ids, '{}'));
  insert into diag values ('5 vessel_lists + work_orders', extract(epoch from clock_timestamp() - t) * 1000, coalesce(array_length(wo_ids, 1), 0)); t := clock_timestamp();
  voucher_of := array(select voucher_id from public.gate_in_orders where id = any (coalesce(gi_ids, '{}')) and voucher_id is not null
                union select voucher_id from public.gate_out_orders where id = any (coalesce(go_ids, '{}')) and voucher_id is not null);
  select array_agg(id) into vc_ids from public.vouchers where id = any (voucher_of) or created_at >= p_since or dossier_code = any (coalesce(deep_codes, '{}'));
  insert into diag values ('6 vouchers', extract(epoch from clock_timestamp() - t) * 1000, coalesce(array_length(vc_ids, 1), 0)); t := clock_timestamp();
  select array_agg(id) into tx_ids from public.payment_transactions where created_at >= p_since or status = 'PENDING'
    or dossier_code = any (coalesce(deep_codes, '{}')) or voucher_id = any (coalesce(vc_ids, '{}'));
  insert into diag values ('7 payment_transactions', extract(epoch from clock_timestamp() - t) * 1000, coalesce(array_length(tx_ids, 1), 0)); t := clock_timestamp();
  select array_agg(id) into rc_ids from public.payment_receipts where issued_at >= p_since or dossier_code = any (coalesce(deep_codes, '{}')) or transaction_id = any (coalesce(tx_ids, '{}'));
  insert into diag values ('8 payment_receipts', extract(epoch from clock_timestamp() - t) * 1000, coalesce(array_length(rc_ids, 1), 0)); t := clock_timestamp();

  select coalesce(jsonb_agg(to_jsonb(x)), '[]') into j from public.containers x where x.id = any (coalesce(c_ids, '{}'));
  insert into diag values ('9 JSON containers', extract(epoch from clock_timestamp() - t) * 1000, length(j::text) / 1024); t := clock_timestamp();
  select coalesce(jsonb_agg(to_jsonb(x)), '[]') into j from public.fee_lines x where x.owner_id = any (coalesce(vc_ids, '{}'));
  insert into diag values ('10 JSON fee_lines', extract(epoch from clock_timestamp() - t) * 1000, length(j::text) / 1024); t := clock_timestamp();
  select coalesce(jsonb_agg(to_jsonb(x)), '[]') into j from public.k80_tickets x where x.issued_at >= p_since or x.dossier_code = any (coalesce(deep_codes, '{}'));
  insert into diag values ('11 JSON k80_tickets', extract(epoch from clock_timestamp() - t) * 1000, length(j::text) / 1024); t := clock_timestamp();
  select coalesce(jsonb_agg(to_jsonb(x)), '[]') into j from public.location_history x where x.container_id = any (coalesce(deep_ids, '{}'));
  insert into diag values ('12 JSON location_history', extract(epoch from clock_timestamp() - t) * 1000, length(j::text) / 1024); t := clock_timestamp();
  select coalesce(jsonb_agg(to_jsonb(x)), '[]') into j from public.vessel_list_items x where x.list_id = any (coalesce(ls_ids, '{}'));
  insert into diag values ('13 JSON vessel_list_items', extract(epoch from clock_timestamp() - t) * 1000, length(j::text) / 1024); t := clock_timestamp();
  select coalesce(jsonb_agg(to_jsonb(x)), '[]') into j from public.feedbacks x where x.created_at >= p_since;
  insert into diag values ('14 JSON feedbacks', extract(epoch from clock_timestamp() - t) * 1000, length(j::text) / 1024);
end $$;

reset role;
select step, round(ms) as ms, n as so_dong_hoac_kb from diag order by step::text collate "C";
select relname as bang, n_live_tup as so_dong from pg_stat_user_tables where schemaname = 'public'
  and relname in ('containers', 'gate_in_orders', 'vouchers', 'payment_transactions', 'payment_receipts', 'fee_lines', 'k80_tickets', 'work_orders', 'feedbacks', 'vessel_list_items')
  or relname like 'location_history%' order by n_live_tup desc limit 15;
rollback;
