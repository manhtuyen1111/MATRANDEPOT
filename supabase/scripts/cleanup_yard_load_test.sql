-- ============================================================================
-- MATRAN DEPOT — XÓA DỮ LIỆU THỬ TẢI do seed_yard_load_test.sql tạo (CHỈ STAGING)
-- Chỉ xóa: cont TSTU / TSTG / TSTN…, danh sách tàu "THỬ TẢI…", booking BKTT…, hồ sơ / chứng từ / phiếu thu / K80 / lịch sử của các cont đó, Block BLOCK-TT1 … TT4.
-- Dữ liệu thật giữ nguyên. Nếu cont thử đã được tác nghiệp thêm (cấp vỏ, đảo chuyển, sửa chữa…) thì các bản ghi đó cũng bị xóa.
-- ============================================================================

begin;

-- Cont thử: TSTU (tồn bãi), TSTG (Hạ vỏ đang chờ), TSTN (Nhập tàu) — gộp lại thành 1 điều kiện
create temp table tt_codes on commit drop as
  select dossier_code as code, id as container_id from public.containers where container_no ~ '^TST[UGN]'
  union select code, null from public.gate_in_orders where container_no ~ '^TST[UGN]' or initial_container_hint ~ '^TST[UGN]'
  union select code, null from public.gate_out_orders where container_no ~ '^TST[UGN]'
  union select dossier_code, null from public.vessel_list_items i join public.vessel_lists l on l.id = i.list_id
    where l.vessel_name like 'THỬ TẢI%' and i.dossier_code is not null;

-- Danh sách tàu thử (bỏ liên kết cont xuất tàu + khóa XUẤT TÀU trước)
update public.containers set vessel_export_item_id = null, is_on_hold = false, hold_source = null, hold_reason = null, office_note = null
  where vessel_export_item_id in (select i.id from public.vessel_list_items i join public.vessel_lists l on l.id = i.list_id where l.vessel_name like 'THỬ TẢI%');
delete from public.vessel_list_items where list_id in (select id from public.vessel_lists where vessel_name like 'THỬ TẢI%');
delete from public.vessel_lists where vessel_name like 'THỬ TẢI%';

delete from public.receipt_prints where receipt_id in (
  select r.id from public.payment_receipts r where r.container_no ~ '^TST[UGN]' or r.dossier_code in (select code from tt_codes));
delete from public.payment_receipts where container_no ~ '^TST[UGN]' or dossier_code in (select code from tt_codes);
delete from public.payment_transactions where container_no ~ '^TST[UGN]' or dossier_code in (select code from tt_codes);
delete from public.work_order_members where work_order_id in (select id from public.work_orders where container_no ~ '^TST[UGN]');
delete from public.work_orders where container_no ~ '^TST[UGN]';
delete from public.k80_tickets where container_no ~ '^TST[UGN]';
delete from public.location_history where container_no ~ '^TST[UGN]';
delete from public.container_events where dossier_code in (select code from tt_codes);
update public.containers set allocated_gate_out_id = null where container_no ~ '^TST[UGN]';
delete from public.gate_out_orders where container_no ~ '^TST[UGN]';
delete from public.release_bookings where booking_no like 'BKTT%';
delete from public.containers where container_no ~ '^TST[UGN]';
delete from public.gate_in_orders where container_no ~ '^TST[UGN]' or initial_container_hint ~ '^TST[UGN]';
delete from public.fee_lines where owner_type = 'VOUCHER' and owner_id in (select id from public.vouchers where container_no ~ '^TST[UGN]');
delete from public.vouchers where container_no ~ '^TST[UGN]' or dossier_code in (select code from tt_codes);
delete from public.yard_blocks b where b.code like 'BLOCK-TT_' and not exists (select 1 from public.containers c where c.current_block = b.code);

commit;

select count(*) as con_lai from public.containers where container_no ~ '^TST[UGN]';
