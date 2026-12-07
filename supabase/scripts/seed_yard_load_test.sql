-- ============================================================================
-- MATRAN DEPOT — NẠP CONT TỒN BÃI ĐỂ THỬ TẢI (CHỈ STAGING)
-- Người dùng tự chạy ở Supabase Dashboard → SQL Editor của project STAGING. KHÔNG chạy trên production.
--
-- Tạo v_total cont (mặc định 3.000) ĐANG TỒN BÃI, mỗi cont đủ hồ sơ Hạ vỏ như thật:
--   hồ sơ Hạ vỏ (GATE_IN_OK) → chứng từ + dòng phí → giao dịch tiền mặt → phiếu thu PT-TT → phiếu K80
--   → cont IN_YARD có vị trí Block / Bay / Row / Tier → lịch sử vị trí "Xe nâng hạ vỏ".
--   ~15% DAMAGE (chờ báo giá), ~5% đang khóa, ngày hạ rải đều 120 ngày gần nhất.
-- Nhận biết dữ liệu thử: số cont TSTU + 7 số, mã hồ sơ HV-yymmdd-Tnnnn, khách "KHÁCH THỬ TẢI", Block BLOCK-TT1 … TT4.
-- Xóa: supabase/scripts/cleanup_yard_load_test.sql (chỉ xóa dữ liệu thử, giữ dữ liệu thật).
-- Chạy lại khi đã có dữ liệu thử → dừng, báo xóa trước.
-- ============================================================================

do $$
declare
  v_total int := 3000;               -- ĐỔI SỐ LƯỢNG Ở ĐÂY (tối đa 4.000 = 4 block × 1.000 ô)
  v_line text;
  v_stuffing text;
  v_staff uuid;
  v_staff_name text;
  v_sizes text[] := array['20', '40', '40', '45'];
  v_types text[] := array['DC', 'HC', 'DC', 'HC'];
  v_fee int[] := array[800000, 1200000, 1200000, 1500000];
  n int;
  k int;
  v_at timestamptz;
  v_no text;
  v_code text;
  v_size text;
  v_type text;
  v_amount int;
  v_damage boolean;
  v_cond public.condition_class;
  v_remarks text[];
  v_block text;
  v_slot int;
  v_bay text; v_row text; v_tier text;
  v_gi uuid; v_ci uuid; v_vi uuid; v_ti uuid;
  m date;
begin
  if v_total < 1 or v_total > 4000 then raise exception 'v_total phải từ 1 đến 4000.'; end if;
  if exists (select 1 from public.containers where container_no like 'TSTU%') then
    raise exception 'Đã có dữ liệu thử (cont TSTU…). Chạy cleanup_yard_load_test.sql trước rồi nạp lại.';
  end if;

  -- Danh mục có sẵn trên staging
  select code into v_line from public.partners where is_shipping_line and is_active order by is_priority desc, code limit 1;
  if v_line is null then raise exception 'Chưa có hãng tàu trong Danh mục.'; end if;
  select code into v_stuffing from public.stuffing_classes where shipping_line_code = v_line order by sort_order limit 1;
  select s.id, s.full_name into v_staff, v_staff_name
    from public.staff s join public.staff_roles r on r.staff_id = s.id where r.role = 'ADMIN' and s.is_active order by s.created_at limit 1;
  if v_staff is null then raise exception 'Chưa có tài khoản Admin đang hoạt động.'; end if;
  if exists (select 1 from unnest(array['20', '40', '45']) x where x not in (select code from public.container_sizes)) then
    raise exception 'Danh mục Size cần có 20 / 40 / 45.';
  end if;
  if exists (select 1 from unnest(array['DC', 'HC']) x where x not in (select code from public.container_types)) then
    raise exception 'Danh mục Type cần có DC / HC.';
  end if;

  -- 4 block thử (25 bay × 8 row × 5 tier = 1.000 ô / block)
  insert into public.yard_blocks (code, name, max_bay, max_row, max_tier, description)
  select 'BLOCK-TT' || b, 'Block thử tải ' || b, 25, 8, 5, 'Dữ liệu thử tải — xóa bằng cleanup_yard_load_test.sql'
  from generate_series(1, 4) b
  on conflict (code) do nothing;

  -- Partition lịch sử vị trí cho 5 tháng gần nhất
  for m in select generate_series(date_trunc('month', now() - interval '125 days'), date_trunc('month', now()), interval '1 month')::date loop
    perform public.ensure_location_partition(m);
  end loop;

  for n in 1 .. v_total loop
    k := (n - 1) % 4 + 1;
    v_size := v_sizes[k];
    v_type := v_types[k];
    v_amount := v_fee[k];
    v_at := now() - ((n * 120.0 / v_total) || ' days')::interval - ((n % 600) || ' minutes')::interval;
    v_no := 'TSTU' || lpad(n::text, 7, '0');
    v_code := 'HV-' || to_char(v_at, 'YYMMDD') || '-T' || lpad(n::text, 4, '0');
    v_damage := n % 7 = 3;
    v_cond := case when v_damage then 'DAMAGE' else 'AV' end;
    v_remarks := case when v_damage then array['Móp vách trái'] else '{}' end;
    v_slot := n - 1;
    v_block := 'BLOCK-TT' || (v_slot / 1000 + 1);
    v_bay := lpad((v_slot % 1000 / 40 + 1)::text, 2, '0');
    v_row := lpad((v_slot % 40 / 5 + 1)::text, 2, '0');
    v_tier := lpad((v_slot % 5 + 1)::text, 2, '0');
    v_gi := gen_random_uuid(); v_ci := gen_random_uuid(); v_vi := gen_random_uuid(); v_ti := gen_random_uuid();

    insert into public.vouchers (id, voucher_no, service_type, dossier_code, container_no, shipping_line_code, payer_name, amount,
      payment_category, direct_method, status, confirmed_by, confirmed_by_name, confirmed_at, created_by, created_by_name, created_at)
    values (v_vi, v_code, 'GATE_IN', v_code, v_no, v_line, 'KHÁCH THỬ TẢI', v_amount,
      'TTTT', 'CASH', 'CONFIRMED', v_staff, v_staff_name, v_at, v_staff, v_staff_name, v_at);
    insert into public.fee_lines (owner_type, owner_id, catalog_code, name, unit_amount, amount)
    values ('VOUCHER', v_vi, 'TT-' || v_size || v_type, 'NÂNG HẠ ' || v_size || v_type, v_amount, v_amount);
    insert into public.gate_in_orders (id, code, gate_in_type, status, condition_class, damage_remarks, stuffing_class, cleaning_items, manufacture_year,
      field_by, field_by_name, field_at, container_no, size, type, truck_no, customer_name, shipping_line_code,
      office_by, office_by_name, office_at, fee_amount, voucher_id, gate_in_ok_by, gate_in_ok_by_name, gate_in_ok_at,
      documents_returned_by, documents_returned_by_name, documents_returned_at, created_at)
    values (v_gi, v_code, 'CUSTOMER_RETURN', 'GATE_IN_OK', v_cond, v_remarks, v_stuffing, array['KHÔNG VỆ SINH'], 2010 + n % 14,
      v_staff, v_staff_name, v_at, v_no, v_size, v_type, '15C-' || lpad((n % 1000)::text, 3, '0') || '.' || lpad((n % 100)::text, 2, '0'),
      'KHÁCH THỬ TẢI', v_line, v_staff, v_staff_name, v_at, v_amount, v_vi, v_staff, v_staff_name, v_at,
      v_staff, v_staff_name, v_at + interval '30 minutes', v_at);
    insert into public.payment_transactions (id, payment_ref, purpose, voucher_id, dossier_code, container_no, payer_name, method, payment_category,
      amount, status, created_by, created_by_name, created_at, confirmed_by, confirmed_by_name, confirmed_at)
    values (v_ti, 'TT' || lpad(n::text, 10, '0'), 'VOUCHER', v_vi, v_code, v_no, 'KHÁCH THỬ TẢI', 'CASH', 'TTTT',
      v_amount, 'SUCCEEDED', v_staff, v_staff_name, v_at, v_staff, v_staff_name, v_at);
    insert into public.payment_receipts (receipt_no, transaction_id, purpose, operation, amount, method, payment_category, voucher_id, voucher_no,
      dossier_code, container_no, payer_name, issued_by, issued_by_name, issued_at, invoice_secret)
    values ('PT-TT-' || to_char(v_at, 'YYMMDD') || '-T' || lpad(n::text, 4, '0'), v_ti, 'VOUCHER', 'HA_VO', v_amount, 'CASH', 'TTTT', v_vi, v_code,
      v_code, v_no, 'KHÁCH THỬ TẢI', v_staff, v_staff_name, v_at, 'TT' || lpad(n::text, 10, '0'));
    insert into public.containers (id, dossier_code, gate_in_id, container_no, size, type, manufacture_year, shipping_line_code, customer_name, truck_no,
      status, condition_class, damage_remarks, stuffing_class, cleaning_items, active_qr_code, is_paid,
      current_block, current_bay, current_row, current_tier, needs_quotation, is_on_hold, hold_reason, hold_by_name, hold_at,
      office_note, office_note_by_name, office_note_at, gate_in_at)
    values (v_ci, v_code, v_gi, v_no, v_size, v_type, 2010 + n % 14, v_line, 'KHÁCH THỬ TẢI',
      '15C-' || lpad((n % 1000)::text, 3, '0') || '.' || lpad((n % 100)::text, 2, '0'),
      'IN_YARD', v_cond, v_remarks, v_stuffing, array['KHÔNG VỆ SINH'], 'QR-' || v_code, true,
      v_block, v_bay, v_row, v_tier, v_damage, n % 20 = 7,
      case when n % 20 = 7 then 'KHÓA THỬ TẢI' end, case when n % 20 = 7 then v_staff_name end, case when n % 20 = 7 then v_at end,
      case when n % 20 = 7 then 'KHÓA THỬ TẢI' end, case when n % 20 = 7 then v_staff_name end, case when n % 20 = 7 then v_at end,
      v_at);
    insert into public.k80_tickets (code, dossier_code, qr_code, operation_mode, is_paid, payment_label, container_no, size, type,
      condition_class, damage_remarks, stuffing_class, cleaning_items, manufacture_year, truck_no, customer_name, target_block,
      issued_by, issued_by_name, issued_at)
    values ('K80-' || v_code, v_code, 'QR-' || v_code, 'HA_VO', true, 'TT', v_no, v_size, v_type,
      v_cond, v_remarks, v_stuffing, array['KHÔNG VỆ SINH'], 2010 + n % 14, '15C-' || lpad((n % 1000)::text, 3, '0') || '.' || lpad((n % 100)::text, 2, '0'),
      'KHÁCH THỬ TẢI', v_block, v_staff, v_staff_name, v_at);
    insert into public.location_history (performed_at, container_id, dossier_code, container_no, from_location, to_location, action, reason, performed_by, performed_by_name)
    values (v_at + interval '20 minutes', v_ci, v_code, v_no, 'Chờ hạ vỏ (GATE IN)', public.format_location(v_block, v_bay, v_row, v_tier),
      'INITIAL_BLOCK', 'Xe nâng hạ vỏ (thử tải)', v_staff, v_staff_name);
    if v_damage then
      insert into public.work_orders (code, container_id, dossier_code, container_no, category, items, assigned_to, created_at)
      values ('INSP-' || v_code, v_ci, v_code, v_no, 'INSPECTION', v_remarks, 'Bộ phận Báo giá', v_at);
    end if;
  end loop;

  raise notice 'Đã nạp % cont thử (TSTU…) vào BLOCK-TT1…TT4, hãng %.', v_total, v_line;
end $$;

-- Kiểm tra nhanh
select count(*) as cont_thu_dang_ton,
  count(*) filter (where condition_class = 'DAMAGE') as damage,
  count(*) filter (where is_on_hold) as dang_khoa
from public.containers where container_no like 'TSTU%' and status = 'IN_YARD';
