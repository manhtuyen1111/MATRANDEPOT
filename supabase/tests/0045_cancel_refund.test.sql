-- pgTAP — DEC-229: hủy lệnh Cấp vỏ / hồ sơ Hạ vỏ đã thanh toán + phiếu hoàn PHT-.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000ee01', 'vp.cxl@matrandepot.local'),
  ('00000000-0000-0000-0000-00000000ee02', 'xn.cxl@matrandepot.local');
insert into public.staff (id, staff_code, username, full_name) values
  ('00000000-0000-0000-0000-00000000ee01', 'E1', 'vp.cxl', 'Văn phòng cxl'),
  ('00000000-0000-0000-0000-00000000ee02', 'E2', 'xn.cxl', 'Xe nâng cxl');
update public.staff set must_change_password = false;
insert into public.staff_roles values ('00000000-0000-0000-0000-00000000ee01', 'OFFICE'), ('00000000-0000-0000-0000-00000000ee02', 'FORKLIFT');
insert into public.container_sizes (code) values ('20') on conflict do nothing;
insert into public.container_types (code) values ('DC') on conflict do nothing;
insert into public.yard_blocks (code, name, max_bay, max_row, max_tier, capacity) values ('BLOCK-CXL', 'Khu thử', 5, 5, 5, 125) on conflict do nothing;
insert into public.release_bookings (booking_no, requester_name, receiver_name, size, type, status) values ('BKCXL1', 'A', 'B', '20', 'DC', 'COMPLETED');

-- Cont + lệnh cấp ĐÃ OUT (TT tiền mặt, có phiếu thu) chưa trả chứng từ
create or replace function pg_temp.cont(no text, st public.container_status, blk text) returns uuid language sql as $$
  insert into public.containers (dossier_code, container_no, size, type, manufacture_year, condition_class, stuffing_class, cleaning_items, active_qr_code, status, current_block, gate_in_at)
  values ('HV-' || no, no, '20', 'DC', 2019, 'AV', 'E', array['KHÔNG VỆ SINH'], 'QR-HV-' || no, st, blk, now()) returning id;
$$;
create or replace function pg_temp.voucher(no text, st public.voucher_status, cat public.payment_category) returns uuid language sql as $$
  insert into public.vouchers (voucher_no, service_type, dossier_code, container_no, payer_name, amount, payment_category, direct_method, status, created_by_name)
  values (no, 'GATE_OUT', no, 'X', 'Khách A', 500000, cat, case when cat = 'TTTT' then 'CASH'::public.direct_method end, st, 'VP') returning id;
$$;
create temp table t as select
  pg_temp.cont('CXLU0000011', 'GATED_OUT', null) as c_out,
  pg_temp.cont('CXLU0000022', 'ALLOCATED', 'BLOCK-CXL') as c_tts,
  pg_temp.voucher('CV-CXL-1', 'CONFIRMED', 'TTTT') as v_out,
  pg_temp.voucher('CV-CXL-2', 'DEFERRED', 'TTS') as v_tts;
grant select on t to authenticated;
insert into public.payment_transactions (payment_ref, purpose, voucher_id, payer_name, method, payment_category, amount, status, created_by_name)
  select 'CV-CXL-1', 'VOUCHER', v_out, 'Khách A', 'CASH', 'TTTT', 500000, 'SUCCEEDED', 'VP' from t;
insert into public.payment_receipts (receipt_no, transaction_id, purpose, operation, amount, method, payment_category, voucher_id, payer_name, issued_by_name, invoice_secret)
  select 'PT-TT-261211-9001', x.id, 'VOUCHER', 'CAP_VO', 500000, 'CASH', 'TTTT', t.v_out, 'Khách A', 'VP', 'AbCdEf123456' from t, public.payment_transactions x where x.voucher_id = t.v_out;
insert into public.gate_out_orders (code, booking_id, booking_no, container_id, dossier_code, container_no, truck_no, receiver_name, created_by_name, voucher_id, status)
  select 'CV-CXL-1', b.id, 'BKCXL1', t.c_out, 'HV-CXLU0000011', 'CXLU0000011', '51C-1', 'B', 'VP', t.v_out, 'GATE_OUT_OK' from t, public.release_bookings b where b.booking_no = 'BKCXL1';
insert into public.gate_out_orders (code, booking_id, booking_no, container_id, dossier_code, container_no, truck_no, receiver_name, created_by_name, voucher_id, status)
  select 'CV-CXL-2', b.id, 'BKCXL1', t.c_tts, 'HV-CXLU0000022', 'CXLU0000022', '51C-2', 'B', 'VP', t.v_tts, 'PENDING_FORKLIFT' from t, public.release_bookings b where b.booking_no = 'BKCXL1';
create temp table g as select (select id from public.gate_out_orders where code = 'CV-CXL-1') as o_out, (select id from public.gate_out_orders where code = 'CV-CXL-2') as o_tts;
grant select on g to authenticated;

create or replace function pg_temp.login(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;

select ok(not has_function_privilege('anon', 'public.cancel_release_order(uuid, text)', 'EXECUTE'), 'anon không gọi được hủy lệnh');
select ok(not has_function_privilege('authenticated', 'public.cancel_settle_voucher(uuid, text, text, uuid, text)', 'EXECUTE'), 'hàm xử lý tiền không gọi trực tiếp');

set local role authenticated;
select pg_temp.login('00000000-0000-0000-0000-00000000ee02');
select throws_ok($$ select public.cancel_release_order((select o_out from g), 'x') $$, null, null, 'Xe nâng không hủy được');

select pg_temp.login('00000000-0000-0000-0000-00000000ee01');
select throws_like($$ select public.cancel_release_order((select o_out from g), '  ') $$, '%lý do%', 'Bắt buộc lý do');
select ok((public.cancel_release_order((select o_out from g), 'Khách hủy chuyến')->>'refundNo') ~ '^PHT-[0-9]{6}-[0-9]{4}$', 'TT đã OUT → phiếu hoàn PHT-');
reset role;
select is((select status::text from public.vouchers where voucher_no = 'CV-CXL-1'), 'REFUNDED', 'Chứng từ ĐÃ HOÀN');
select is((select refund_no is not null from public.payment_receipts where receipt_no = 'PT-TT-261211-9001'), true, 'Phiếu thu gốc ghi mã hoàn');
select is((select amount from public.refunds where voucher_no = 'CV-CXL-1'), 500000::bigint, 'Hoàn toàn bộ');
select is((select status::text || '|' || (swap_return->>'reason') from public.containers where container_no = 'CXLU0000011'), 'WAITING_PLACEMENT|CANCEL', 'Cont chờ Xe nâng hạ lại');
select is((select status::text from public.release_bookings where booking_no = 'BKCXL1'), 'OPEN', 'Booking mở lại');
set local role authenticated;
select pg_temp.login('00000000-0000-0000-0000-00000000ee01');
select throws_like($$ select public.cancel_release_order((select o_out from g), 'x') $$, '%đã hủy%', 'Không hủy 2 lần');
select is(public.cancel_release_order((select o_tts from g), 'Hãng đổi booking')->>'refundNo', null, 'TTS → không PHT-');
reset role;
select is((select status::text from public.vouchers where voucher_no = 'CV-CXL-2'), 'CANCELLED', 'TTS → hủy công nợ');
select is((select status::text from public.containers where container_no = 'CXLU0000022'), 'IN_YARD', 'Chưa nâng → cont về trong bãi');

select * from finish();
rollback;
