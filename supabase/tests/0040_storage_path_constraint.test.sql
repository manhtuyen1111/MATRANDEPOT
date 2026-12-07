-- pgTAP — SEC-009: upload ảnh chỉ nhận đường dẫn đúng mẫu app tạo (src/services/photo.ts).
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000008a1', 'gd.anh@matrandepot.local'),
  ('00000000-0000-0000-0000-0000000008a2', 'sc.anh@matrandepot.local');
insert into public.staff (id, staff_code, username, full_name) values
  ('00000000-0000-0000-0000-0000000008a1', 'Y1', 'gd.anh', 'Giám định ảnh'),
  ('00000000-0000-0000-0000-0000000008a2', 'Y2', 'sc.anh', 'Sửa chữa ảnh');
insert into public.staff_roles values ('00000000-0000-0000-0000-0000000008a1', 'INSPECTOR'), ('00000000-0000-0000-0000-0000000008a2', 'REPAIR_STAFF');
update public.staff set must_change_password = false; -- SEC-005: nhân viên giả lập đã đổi mật khẩu

create or replace function pg_temp.login(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;

set local role authenticated;
select pg_temp.login('00000000-0000-0000-0000-0000000008a1');
select lives_ok($$ insert into storage.objects (bucket_id, name) values ('door-photos', 'ANH-GATE-IN/2026/12/07/HV-261207-0001-a1b2c3d4.jpg') $$, 'Ảnh cửa đúng mẫu: được');
select lives_ok($$ insert into storage.objects (bucket_id, name) values ('door-photos', 'ANH-CAP-VO/2026/12/07/CV-261207-0001-a1b2c3d4-01.jpg') $$, 'Ảnh cấp vỏ đúng mẫu: được');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('door-photos', 'tuy-y/abc.html') $$, '42501', null, 'Đường dẫn / đuôi tùy ý: bị chặn');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('door-photos', 'ANH-GATE-IN/2026/12/07/../x.jpg') $$, '42501', null, 'Chèn ../: bị chặn');

select pg_temp.login('00000000-0000-0000-0000-0000000008a2');
select lives_ok($$ insert into storage.objects (bucket_id, name) values ('repair-photos', 'ANH-SUA-CHUA/2026/12/07/TO-SC-01/MSKU1234567/MSKU1234567-080509-01.jpg') $$, 'Ảnh sửa chữa đúng mẫu: được');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('repair-photos', 'ANH-SUA-CHUA/x.jpg') $$, '42501', null, 'Ảnh sửa chữa sai mẫu: bị chặn');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('door-photos', 'ANH-GATE-IN/2026/12/07/HV-1-a1b2c3d4.jpg') $$, '42501', null, 'Sửa chữa không tải vào kho ảnh cửa (quyền giữ nguyên)');
reset role;

select * from finish();
rollback;
