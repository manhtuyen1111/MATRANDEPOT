-- pgTAP — DEC-209: CODE CEDEX thêm MÃ BỘ PHẬN (mặt / hàng / cột + mã hư / PP) và MÃ PP SỬA CHỮA; MÃ HƯ HỎNG có loại hư eEIR.
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000f1', 'ad9@matrandepot.local'), ('00000000-0000-0000-0000-0000000000f2', 'vp9@matrandepot.local');
insert into public.staff (id, staff_code, username, full_name) values
  ('00000000-0000-0000-0000-0000000000f1', 'A9', 'ad.f', 'Admin F'), ('00000000-0000-0000-0000-0000000000f2', 'V9', 'vp.f', 'Văn phòng F');
update public.staff set must_change_password = false; -- SEC-005: nhân viên giả lập coi như đã đổi mật khẩu
insert into public.staff_roles values ('00000000-0000-0000-0000-0000000000f1', 'ADMIN'), ('00000000-0000-0000-0000-0000000000f2', 'OFFICE');
insert into public.partners (code, name, is_shipping_line) values ('MSK', 'MSK', true) on conflict do nothing;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000f1', 'role', 'authenticated')::text, true);

select is(public.catalog_upsert_cedex_codes('MSK', 'COMPONENT',
  '[{"code":"paa","name":"Tole ngoài","sides":["l","R","D"],"rows":["T","B"],"cols":[],"damageCodes":["dt","CU"],"methods":["GS"]}]'::jsonb), 1, 'Lưu MÃ BỘ PHẬN');
select is((select side_codes from public.cedex_codes where kind = 'COMPONENT' and code = 'PAA'), array['D', 'L', 'R'], 'Mặt chữ hoa, sắp xếp');
select is((select damage_codes from public.cedex_codes where kind = 'COMPONENT' and code = 'PAA'), array['CU', 'DT'], 'Mã hư được dùng');
select throws_like($$ select public.catalog_upsert_cedex_codes('MSK', 'COMPONENT', '[{"code":"X1","name":"x","sides":[]}]'::jsonb) $$, '%Mặt xuất hiện%', 'Bộ phận thiếu mặt → chặn');
select is(public.catalog_upsert_cedex_codes('MSK', 'DAMAGE', '[{"code":"DT","name":"Móp","eeirType":5}]'::jsonb), 1, 'MÃ HƯ HỎNG kèm loại eEIR');
select throws_like($$ select public.catalog_upsert_cedex_codes('MSK', 'DAMAGE', '[{"code":"DT","name":"Móp","eeirType":15}]'::jsonb) $$, '%eEIR không hợp lệ%', 'Loại eEIR 15 → chặn');
select is(public.catalog_upsert_cedex_codes('MSK', 'METHOD', '[{"code":"GS","name":"Nắn"}]'::jsonb), 1, 'Lưu MÃ PP SỬA CHỮA');
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000f2', 'role', 'authenticated')::text, true);
select throws_like($$ select public.catalog_upsert_cedex_codes('MSK', 'METHOD', '[{"code":"RP","name":"Thay"}]'::jsonb) $$, '%Admin%', 'Văn phòng không sửa danh mục');

select * from finish();
rollback;
