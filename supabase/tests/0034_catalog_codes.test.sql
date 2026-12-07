-- pgTAP — DEC-219: mã danh mục tự sinh (không sửa) + đổi ký hiệu (Admin) cập nhật dữ liệu liên quan.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000b1', 'ad9@matrandepot.local'), ('00000000-0000-0000-0000-0000000000b2', 'vp9@matrandepot.local');
insert into public.staff (id, staff_code, username, full_name) values
  ('00000000-0000-0000-0000-0000000000b1', 'A9', 'ad.z', 'Admin Z'), ('00000000-0000-0000-0000-0000000000b2', 'V9', 'vp.z', 'Van phong Z');
update public.staff set must_change_password = false; -- SEC-005: nhân viên giả lập coi như đã đổi mật khẩu
insert into public.staff_roles values ('00000000-0000-0000-0000-0000000000b1', 'ADMIN'), ('00000000-0000-0000-0000-0000000000b2', 'OFFICE');

insert into public.partners (code, name, is_shipping_line) values ('ZZL', 'Hang tau test', true);
select matches((select catalog_code from public.partners where code = 'ZZL'), '^HT[0-9]{2,}$', 'Hãng tàu mới tự có mã HTxx');
insert into public.partners (code, name, is_customer) values ('ZZC', 'Khach test', true);
select matches((select catalog_code from public.partners where code = 'ZZC'), '^KH[0-9]{2,}$', 'Khách hàng mới tự có mã KHxx');
select throws_like($$ update public.partners set catalog_code = 'HT99' where code = 'ZZL' $$, '%không sửa được%', 'Mã tự sinh không sửa được');

insert into public.stuffing_classes (shipping_line_code, code) values ('ZZL', 'E');
insert into public.container_sizes (code) values ('99');
select matches((select catalog_code from public.container_sizes where code = '99'), '^SZ[0-9]{2,}$', 'Size mới tự có mã SZxx');

select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000b2', 'role', 'authenticated')::text, true);
select throws_like($$ select public.catalog_rename_symbol('LINE', 'ZZL', 'ZZN') $$, '%Admin%', 'Không phải Admin → chặn');

select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000b1', 'role', 'authenticated')::text, true);
select lives_ok($$ select public.catalog_rename_symbol('LINE', 'ZZL', 'ZZN') $$, 'Admin đổi ký hiệu hãng tàu');
select is((select shipping_line_code from public.stuffing_classes where code = 'E' and shipping_line_code like 'ZZ%'), 'ZZN', 'Phân loại theo hãng tự đổi ký hiệu (ON UPDATE CASCADE)');
select throws_like($$ select public.catalog_rename_symbol('LINE', 'ZZN', 'ZZC') $$, '%đã tồn tại%', 'Ký hiệu trùng → chặn');
select lives_ok($$ select public.catalog_rename_symbol('SIZE', '99', '98') $$, 'Đổi ký hiệu size (giữ mã SZxx)');
select lives_ok($$ select public.catalog_update_info('SIZE', '98', 'Container 98 feet', 'Thử') $$, 'Sửa Tên đầy đủ / Mô tả size');
select is((select name from public.container_sizes where code = '98'), 'Container 98 feet', 'Lưu Tên đầy đủ');
select throws_like($$ select public.catalog_update_info('LINE', 'ZZN', '', '') $$, '%Tên đầy đủ%', 'Hãng tàu thiếu tên → chặn');

select * from finish();
rollback;
