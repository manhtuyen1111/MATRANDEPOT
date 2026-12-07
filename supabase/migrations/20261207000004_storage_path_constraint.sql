-- SEC-009: ảnh upload phải đúng mẫu đường dẫn app tạo (src/services/photo.ts — DEC-176, DEC-198).
-- Chặn đặt file tùy ý / chiếm tên / rác kho. Quyền upload giữ nguyên; không đụng ảnh đã có.
--   door-photos  : ANH-GATE-IN/yyyy/mm/dd/<mã>-<uuid8>.jpg | ANH-CAP-VO/yyyy/mm/dd/<mã>-<uuid8>-NN.jpg
--   repair-photos: ANH-SUA-CHUA/yyyy/mm/dd/<tổ>/<số cont>/<số cont>-HHMMSS-NN.jpg

drop policy if exists door_photos_upload on storage.objects;
create policy door_photos_upload on storage.objects for insert to authenticated
  with check (
    bucket_id = 'door-photos'
    and name ~ '^ANH-(GATE-IN|CAP-VO)/[0-9]{4}/[0-9]{2}/[0-9]{2}/[A-Za-z0-9-]{1,80}\.jpg$'
    and (public.has_permission('GATE_IN_FIELD') or public.has_permission('VESSEL_IMPORT_INSPECT'))
  );

drop policy if exists repair_photos_upload on storage.objects;
create policy repair_photos_upload on storage.objects for insert to authenticated
  with check (
    bucket_id = 'repair-photos'
    and name ~ '^ANH-SUA-CHUA/[0-9]{4}/[0-9]{2}/[0-9]{2}/[A-Z0-9-]{1,60}/[A-Z0-9-]{1,20}/[A-Z0-9-]{1,40}\.jpg$'
    and public.has_permission('REPAIR')
  );
