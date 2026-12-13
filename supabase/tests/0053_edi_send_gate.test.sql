-- pgTAP — DEC-244 D: tự động gửi TẮT → file tạo tay không bị lấy gửi; bấm Gửi (manual) → được lấy; BẬT → lấy.
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);
insert into public.edi_settings (carrier, sftp_host, sftp_port, sftp_username, sftp_remote_dir, auto_send)
  values ('MSK', 'sftp.x.com', 22, 'u', '/in', false)
  on conflict (carrier) do update set auto_send = false;
delete from public.edi_files where carrier = 'MSK';
insert into public.edi_files (carrier, file_name, stamp, content, msg_count, event_keys, status, created_by_name)
  values ('MSK', '202612130100.txt', now() - interval '2 hour', 'UNB', 1, array['g1'], 'PENDING', 'test');
select is((select count(*)::int from public.edi_claim_due('MSK')), 0, 'Tự động gửi TẮT: file tạo tay không bị gửi');
update public.edi_files set attempts = jsonb_build_array(jsonb_build_object('at', now(), 'by', 'VP', 'ok', false, 'manual', true)) where file_name = '202612130100.txt';
select is((select count(*)::int from public.edi_claim_due('MSK')), 1, 'Bấm Gửi (manual) → được gửi dù tự động TẮT');
insert into public.edi_files (carrier, file_name, stamp, content, msg_count, event_keys, status, created_by_name)
  values ('MSK', '202612130200.txt', now() - interval '1 hour', 'UNB', 1, array['g2'], 'PENDING', 'test');
select is((select count(*)::int from public.edi_claim_due('MSK')), 0, 'File mới chưa bấm Gửi vẫn chờ khi TẮT');
update public.edi_settings set auto_send = true where carrier = 'MSK';
select is((select count(*)::int from public.edi_claim_due('MSK')), 1, 'Tự động gửi BẬT → file được gửi');
select * from finish();
rollback;
