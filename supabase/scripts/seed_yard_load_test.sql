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
  v_stuffs text[];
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
  -- Hãng có mã Phân loại (đóng hàng) trước — cột Phân loại ở Tồn vỏ có dữ liệu
  select p.code into v_line from public.partners p where p.is_shipping_line and p.is_active
    order by exists (select 1 from public.stuffing_classes s where s.shipping_line_code = p.code) desc, p.is_priority desc, p.code limit 1;
  if v_line is null then raise exception 'Chưa có hãng tàu trong Danh mục.'; end if;
  v_stuffs := array(select code from public.stuffing_classes where shipping_line_code = v_line order by sort_order);
  if coalesce(array_length(v_stuffs, 1), 0) = 0 then raise notice 'Hãng % chưa có mã Phân loại trong Danh mục — cột Phân loại sẽ trống.', v_line; end if;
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
    v_stuffing := v_stuffs[1 + n % greatest(coalesce(array_length(v_stuffs, 1), 1), 1)]; -- chia đều các mã Phân loại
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

-- ============================================================================
-- PHẦN 2 — VIỆC ĐANG CHỜ ở mọi bộ phận (5–10 việc mỗi loại), tạo bằng CHÍNH CÁC HÀM NGHIỆP VỤ của app
-- (chạy dưới tài khoản Admin như thao tác thật — đủ mã HV- / CV- / NT- / XT-, chứng từ, nhật ký, hàng chờ).
-- Số cont mới: TSTG… (Hạ vỏ), TSTN… (Nhập tàu). Cấp vỏ / Xuất tàu lấy cont TSTU đang tồn.
--   Hạ vỏ  : 8 chờ Văn phòng xác nhận · 6 chờ thanh toán · 8 chờ Xe nâng hạ (4 trong đó chờ Vệ sinh trước)
--   Cấp vỏ : 6 chờ thanh toán · 8 chờ Xe nâng nâng · 6 đã ra cổng chờ trả chứng từ
--   Tàu    : 1 danh sách NHẬP TÀU 10 cont chờ Giám định · 1 danh sách XUẤT TÀU 10 cont chờ Xe nâng
-- Ảnh cửa chỉ là đường dẫn giả (không có file) — nút XEM ẢNH của các hồ sơ này sẽ không hiện ảnh.
-- ============================================================================
do $$
declare
  v_line text;
  v_stuffing text;
  v_stuffs text[];
  v_staff uuid;
  v_fee20 uuid; v_fee40 uuid;
  v_gi uuid;
  v_go uuid;
  v_no text;
  v_size text;
  v_type text;
  n int;
  v_ids uuid[];
  rc record;
begin
  if exists (select 1 from public.gate_in_orders where container_no like 'TSTG%' or initial_container_hint like 'TSTG%') then
    raise exception 'Đã có việc chờ thử (TSTG…). Chạy cleanup_yard_load_test.sql trước rồi nạp lại.';
  end if;
  -- Hãng có mã Phân loại (đóng hàng) trước — cột Phân loại ở Tồn vỏ có dữ liệu
  select p.code into v_line from public.partners p where p.is_shipping_line and p.is_active
    order by exists (select 1 from public.stuffing_classes s where s.shipping_line_code = p.code) desc, p.is_priority desc, p.code limit 1;
  v_stuffs := array(select code from public.stuffing_classes where shipping_line_code = v_line order by sort_order);
  if coalesce(array_length(v_stuffs, 1), 0) = 0 then raise notice 'Hãng % chưa có mã Phân loại trong Danh mục — cột Phân loại sẽ trống.', v_line; end if;
  select s.id into v_staff from public.staff s join public.staff_roles r on r.staff_id = s.id
    where r.role = 'ADMIN' and s.is_active and not s.must_change_password order by s.created_at limit 1;
  if v_staff is null then raise exception 'Cần 1 tài khoản Admin đang hoạt động và đã đổi mật khẩu.'; end if;
  select id into v_fee20 from public.fee_catalog where is_active order by (size = '20') desc, (shipping_line_code = v_line) desc, amount desc limit 1;
  select id into v_fee40 from public.fee_catalog where is_active order by (size = '40') desc, (shipping_line_code = v_line) desc, amount desc limit 1;
  if v_fee20 is null then raise exception 'Danh mục Biểu giá chưa có khoản phí nào đang dùng.'; end if;

  -- Đăng nhập Admin trong phiên SQL (các hàm nghiệp vụ kiểm quyền theo auth.uid())
  perform set_config('request.jwt.claims', json_build_object('sub', v_staff, 'role', 'authenticated')::text, false);

  -- HẠ VỎ: 22 lượt Giám định ghi nhận → 14 Văn phòng xác nhận → 8 thanh toán tiền mặt
  for n in 1 .. 22 loop
    v_no := 'TSTG' || lpad(n::text, 7, '0');
    v_stuffing := v_stuffs[1 + n % greatest(coalesce(array_length(v_stuffs, 1), 1), 1)];
    v_size := case when n % 2 = 0 then '40' else '20' end;
    v_type := case when n % 2 = 0 then 'HC' else 'DC' end;
    v_gi := (public.record_gate_in_field_step(gen_random_uuid(), 'ANH-GATE-IN/2026/01/01/THU-TAI-' || n || '.jpg', 'AV',
      case when n > 14 and n % 2 = 0 then array['WW - RỬA NƯỚC'] else array['KHÔNG VỆ SINH'] end,
      '{}', v_stuffing, 2015 + n % 8, v_no, v_line) ->> 'id')::uuid;
    if n > 8 then
      perform public.verify_gate_in_office(v_gi, v_no, v_size, v_type, '15C-' || lpad((700 + n)::text, 3, '0') || '.' || lpad(n::text, 2, '0'),
        '0900000' || lpad(n::text, 3, '0'), 'KHÁCH THỬ TẢI', v_line, 'LENH-TT-' || n,
        array[case when v_size = '20' then v_fee20 else v_fee40 end], v_stuffing);
    end if;
    if n > 14 then
      perform public.confirm_gate_in_payment(gen_random_uuid(), v_gi, 'TTTT', null, null, 'CASH');
    end if;
  end loop;

  -- CẤP VỎ: 20 lệnh từ cont TSTU AV không khóa → 14 thanh toán → 6 Xe nâng đã nâng ra cổng
  n := 0;
  for rc in select container_no, size from public.containers
           where container_no like 'TSTU%' and status = 'IN_YARD' and condition_class = 'AV' and not is_on_hold
           order by container_no desc limit 20 loop
    n := n + 1;
    v_go := (public.create_release_order(gen_random_uuid(), 'BKTT' || lpad(n::text, 6, '0'), 'KHÁCH THỬ TẢI', rc.container_no,
      '15C-' || lpad((800 + n)::text, 3, '0') || '.' || lpad(n::text, 2, '0'), '0910000' || lpad(n::text, 3, '0'),
      array[case when rc.size = '20' then v_fee20 else v_fee40 end]) ->> 'gate_out_id')::uuid;
    if n > 6 then perform public.confirm_release_payment(gen_random_uuid(), v_go, 'TTTT', null, null, 'CASH'); end if;
    if n > 14 then perform public.execute_gate_out(gen_random_uuid(), rc.container_no); end if;
  end loop;

  -- NHẬP TÀU: 10 cont chờ Giám định
  perform public.create_vessel_list('NHAP_TAU', 'THỬ TẢI NHẬP', now(), array['15C-901.01', '15C-902.02'], v_line,
    (select jsonb_agg(jsonb_build_object('container_no', 'TSTN' || lpad(g::text, 7, '0'), 'size', case when g % 2 = 0 then '40' else '20' end,
      'type', case when g % 2 = 0 then 'HC' else 'DC' end)) from generate_series(1, 10) g));

  -- XUẤT TÀU: 10 cont TSTU AV đang tồn (chưa có lệnh cấp) chờ Xe nâng
  select array_agg(id) into v_ids from (
    select id from public.containers where container_no like 'TSTU%' and status = 'IN_YARD' and condition_class = 'AV' and not is_on_hold
    order by container_no limit 10) x;
  perform public.create_vessel_list('XUAT_TAU', 'THỬ TẢI XUẤT', now(), array['15C-911.11', '15C-912.12'], null, null, v_ids, 'VNHPHTM');

  perform set_config('request.jwt.claims', '', false);
  raise notice 'Đã tạo việc chờ: Hạ vỏ 22, Cấp vỏ 20, Nhập tàu 10, Xuất tàu 10.';
end $$;

-- Kiểm tra nhanh
select
  (select count(*) from public.gate_in_orders where container_no like 'TSTG%' or initial_container_hint like 'TSTG%') as ha_vo_cho,
  (select count(*) from public.gate_out_orders where container_no like 'TSTU%') as cap_vo_cho,
  (select count(*) from public.vessel_list_items i join public.vessel_lists l on l.id = i.list_id where l.vessel_name like 'THỬ TẢI%') as tau_cho;
select count(*) as cont_thu_dang_ton,
  count(*) filter (where condition_class = 'DAMAGE') as damage,
  count(*) filter (where is_on_hold) as dang_khoa
from public.containers where container_no like 'TSTU%' and status = 'IN_YARD';
