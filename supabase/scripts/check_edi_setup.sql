-- ============================================================================
-- KIỂM TRA CÀI ĐẶT EDI TỰ ĐỘNG (DEC-240, DEC-247) — CHỈ ĐỌC, không sửa dữ liệu.
-- Cách chạy: Supabase Dashboard → đúng project → SQL Editor → dán toàn bộ → Run. Xem cột "ket_qua".
-- ============================================================================
select '1. Migration 20261214000001 (cột auto_create)' as muc,
  case when exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'edi_settings' and column_name = 'auto_create')
       then 'OK' else 'THIẾU — chạy migration 20261214000001_edi_auto_create' end as ket_qua
union all
select '2. Hàm lưu Tự động TẠO file',
  case when exists (select 1 from pg_proc where proname = 'edi_save_auto_create') then 'OK' else 'THIẾU — chạy migration 20261214000001' end
union all
select '3. Đã BẬT Tự động TẠO / GỬI (MSK)',
  coalesce((select format('auto_create = %s · auto_send = %s · lưu bởi %s lúc %s', auto_create, auto_send, coalesce(updated_by_name, '?'), to_char(updated_at at time zone 'Asia/Ho_Chi_Minh', 'DD/MM/YYYY HH24:MI:SS'))
            from public.edi_settings where carrier = 'MSK'), 'CHƯA CÓ dòng thiết lập MSK — vào Cài đặt chung → EDI Maersk bấm Lưu')
union all
select '4. Lịch Cron matran-edi-send',
  coalesce((select format('%s · lịch "%s" · %s', case when active then 'ĐANG BẬT' else 'ĐANG TẮT' end, schedule, left(command, 120))
            from cron.job where jobname = 'matran-edi-send'), 'KHÔNG CÓ lịch tên matran-edi-send')
union all
select '5. Lần chạy Cron gần nhất',
  coalesce((select format('%s · %s · %s', to_char(d.start_time at time zone 'Asia/Ho_Chi_Minh', 'DD/MM/YYYY HH24:MI:SS'), d.status, left(coalesce(d.return_message, ''), 120))
            from cron.job_run_details d join cron.job j on j.jobid = d.jobid
            where j.jobname = 'matran-edi-send' order by d.start_time desc limit 1), 'CHƯA chạy lần nào')
union all
select '6. Gọi hàm edi-send gần nhất (pg_net)',
  coalesce((select format('%s · HTTP %s · %s', to_char(created at time zone 'Asia/Ho_Chi_Minh', 'DD/MM/YYYY HH24:MI:SS'), status_code, left(coalesce(content::text, error_msg, ''), 150))
            from net._http_response order by created desc limit 1), 'Không có phản hồi (pg_net chưa gọi / đã dọn)')
union all
select '7. File EDI tự động gần nhất',
  coalesce((select format('%s · %s · %s tin · tạo lúc %s', file_name, status, msg_count, to_char(created_at at time zone 'Asia/Ho_Chi_Minh', 'DD/MM/YYYY HH24:MI:SS'))
            from public.edi_files where created_by_name = 'Tự động' order by created_at desc limit 1), 'CHƯA có file tự động');
