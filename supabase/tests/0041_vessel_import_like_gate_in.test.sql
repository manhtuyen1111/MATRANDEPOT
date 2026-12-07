-- pgTAP — DEC-224: Giám định NHẬP TÀU y hệt Hạ vỏ (hãng tàu đổi được, ảnh cửa bắt buộc, GIÁM ĐỊNH SAU → kệ).
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000009a1', 'gd.nt@matrandepot.local'),
  ('00000000-0000-0000-0000-0000000009a2', 'vp.nt@matrandepot.local');
insert into public.staff (id, staff_code, username, full_name) values
  ('00000000-0000-0000-0000-0000000009a1', 'Z1', 'gd.nt', 'Giám định NT'),
  ('00000000-0000-0000-0000-0000000009a2', 'Z2', 'vp.nt', 'Văn phòng NT');
update public.staff set must_change_password = false; -- SEC-005: nhân viên giả lập coi như đã đổi mật khẩu
insert into public.staff_roles values ('00000000-0000-0000-0000-0000000009a1', 'INSPECTOR'), ('00000000-0000-0000-0000-0000000009a2', 'OFFICE');
insert into public.container_sizes (code) values ('20'), ('40') on conflict do nothing;
insert into public.container_types (code) values ('DC'), ('HC') on conflict do nothing;
insert into public.partners (code, name, is_shipping_line) values ('MSK', 'MSK', true), ('ONE', 'ONE', true) on conflict do nothing;
insert into public.stuffing_classes (shipping_line_code, code, sort_order) values ('MSK', 'E', 1), ('ONE', 'E', 1) on conflict do nothing;
insert into public.yard_blocks (code, name, max_bay, max_row, max_tier, is_inspection_rack) values ('BLOCK-KE', 'Kệ', 10, 4, 3, true);

create or replace function pg_temp.login(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;
select pg_temp.login('00000000-0000-0000-0000-0000000009a2');
select public.create_vessel_list('NHAP_TAU', 'ONE BETA', now(), array['15C-9'], 'MSK',
  '[{"container_no":"ONEU3000001","size":"20","type":"DC"},{"container_no":"ONEU3000002","size":"40","type":"HC"},{"container_no":"ONEU3000003","size":"20","type":"DC"}]'::jsonb) as nt \gset

select pg_temp.login('00000000-0000-0000-0000-0000000009a1');
select throws_like(format($$ select public.inspect_vessel_import_item(gen_random_uuid(), %L, (select id from public.vessel_list_items where container_no = 'ONEU3000001'),
  'ONEU3000001', '15C-9', 'AV', 'E', array['KHÔNG VỆ SINH'], 2019) $$, :'nt'), '%ảnh cửa%', 'Thiếu ảnh cửa: chặn');
select throws_like(format($$ select public.inspect_vessel_import_item(gen_random_uuid(), %L, (select id from public.vessel_list_items where container_no = 'ONEU3000001'),
  'ONEU3000001', '15C-9', 'AV', 'E', array['KHÔNG VỆ SINH'], 2019, '{}', 'ANH-GATE-IN/2026/12/07/NT-1-a1b2c3d4.jpg', 'XXX') $$, :'nt'), '%HÃNG TÀU%', 'Hãng tàu ngoài Danh mục: chặn');

-- Giám định trực tiếp, đổi hãng tàu
select public.inspect_vessel_import_item(gen_random_uuid(), :'nt', (select id from public.vessel_list_items where container_no = 'ONEU3000001'),
  'ONEU3000001', '15C-9', 'AV', 'E', array['KHÔNG VỆ SINH'], 2019, '{}', 'ANH-GATE-IN/2026/12/07/NT-1-a1b2c3d4.jpg', 'ONE') is not null as ok1;
select is((select shipping_line_code from public.containers where container_no = 'ONEU3000001'), 'ONE', 'Hãng tàu Giám định chọn được ghi vào cont');
select is((select door_photo_path from public.vessel_list_items where container_no = 'ONEU3000001'), 'ANH-GATE-IN/2026/12/07/NT-1-a1b2c3d4.jpg', 'Lưu ảnh cửa vào dòng Nhập tàu');

-- GIÁM ĐỊNH SAU: không cần Đóng hàng / AGE, cont đi hạ kệ
select public.inspect_vessel_import_item(gen_random_uuid(), :'nt', (select id from public.vessel_list_items where container_no = 'ONEU3000002'),
  'ONEU3000002', '15C-9', 'W-SURVEY', null, array['KHÔNG VỆ SINH'], null, '{}', 'ANH-GATE-IN/2026/12/07/NT-2-a1b2c3d4.jpg') is not null as ok2;
select is((select forklift_task::text from public.containers where container_no = 'ONEU3000002'), 'HA_KE_GIAM_DINH', 'Giám định sau → Xe nâng hạ kệ');
select is((select condition_class::text || '/' || coalesce(manufacture_year::text, '-') from public.vessel_list_items where container_no = 'ONEU3000002'), 'W-SURVEY/-', 'Dòng Nhập tàu ghi W-SURVEY, chưa AGE');

-- Giám định bổ sung trên kệ (giả lập đã hạ kệ) → cập nhật cả dòng Nhập tàu
reset role;
update public.containers set status = 'IN_YARD', current_block = 'BLOCK-KE', current_bay = '01', current_row = '01', current_tier = '01'
where container_no = 'ONEU3000002';
select pg_temp.login('00000000-0000-0000-0000-0000000009a1');
select lives_ok($$ select public.complete_rack_inspection(gen_random_uuid(), (select id from public.containers where container_no = 'ONEU3000002'), 'AV', 'E', 2020) $$,
  'Giám định trên kệ cont Nhập tàu');
select is((select condition_class::text || '/' || manufacture_year::text from public.vessel_list_items where container_no = 'ONEU3000002'), 'AV/2020', 'Kết quả trên kệ ghi vào dòng Nhập tàu');
select is((select condition_class::text from public.containers where container_no = 'ONEU3000002'), 'AV', 'Cont hết W-SURVEY');
select lives_ok($$ select public.record_rack_survey((select id from public.containers where container_no = 'ONEU3000002'),
  '{"size":"40","noDamagePhotos":["ANH-GATE-IN/a.jpg"],"wearTearPhotos":[],"damages":[]}') $$, 'eEIR trên kệ cont Nhập tàu ghi vào dòng danh sách tàu');
-- DEC-225: SIZE thực tế sửa được (danh sách 20 → thực tế 40)
select public.inspect_vessel_import_item(gen_random_uuid(), :'nt', (select id from public.vessel_list_items where container_no = 'ONEU3000003'),
  'ONEU3000003', '15C-9', 'AV', 'E', array['KHÔNG VỆ SINH'], 2019, '{}', 'ANH-GATE-IN/2026/12/07/NT-3-a1b2c3d4.jpg', null, '40') is not null as ok3;
select is((select c.size || '/' || i.size from public.containers c join public.vessel_list_items i on i.container_id = c.id where c.container_no = 'ONEU3000003'), '40/40', 'Size thực tế ghi vào cont + dòng Nhập tàu');
select is((select size from public.containers where container_no = 'ONEU3000001'), '20', 'Không sửa size → theo danh sách tàu');

select * from finish();
rollback;
