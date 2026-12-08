-- pgTAP — DEC-226: Admin sửa cấu hình vị trí; không thu nhỏ dưới ô đang có cont; người khác / anon bị chặn.
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000bb01', 'ad.blk@matrandepot.local'),
  ('00000000-0000-0000-0000-00000000bb02', 'vp.blk@matrandepot.local');
insert into public.staff (id, staff_code, username, full_name) values
  ('00000000-0000-0000-0000-00000000bb01', 'B1', 'ad.blk', 'Admin blk'),
  ('00000000-0000-0000-0000-00000000bb02', 'B2', 'vp.blk', 'Văn phòng blk');
update public.staff set must_change_password = false;
insert into public.staff_roles values ('00000000-0000-0000-0000-00000000bb01', 'ADMIN'), ('00000000-0000-0000-0000-00000000bb02', 'OFFICE');
insert into public.yard_blocks (code, name, max_bay, max_row, max_tier, capacity) values ('BLOCK-TBLK', 'Khu thử', 20, 6, 5, 600);
insert into public.container_sizes (code) values ('20') on conflict do nothing;
insert into public.container_types (code) values ('DC') on conflict do nothing;
insert into public.containers (dossier_code, container_no, size, type, manufacture_year, condition_class, stuffing_class, cleaning_items, active_qr_code,
  status, current_block, current_bay, current_row, current_tier, gate_in_at)
values ('HV-TBLK-1', 'TBLU0000001', '20', 'DC', 2019, 'AV', 'E', array['KHÔNG VỆ SINH'], 'QR-HV-TBLK-1', 'IN_YARD', 'BLOCK-TBLK', '12', '03', '02', now());

create or replace function pg_temp.login(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;

select ok(not has_function_privilege('anon', 'public.catalog_update_yard_block(text, text, text, int, int, int, text, boolean)', 'EXECUTE'), 'anon không gọi được');

set local role authenticated;
select pg_temp.login('00000000-0000-0000-0000-00000000bb02');
select throws_ok($$ select public.catalog_update_yard_block('TBLK', null, null, 20, 6, 5, null, null) $$, null, null, 'Văn phòng không sửa được');

select pg_temp.login('00000000-0000-0000-0000-00000000bb01');
select throws_like($$ select public.catalog_update_yard_block('TBLK', null, null, 10, 6, 5, null, null) $$, '%Bay%', 'Không thu nhỏ Bay dưới cont ở Bay 12');
select throws_like($$ select public.catalog_update_yard_block('TBLK', null, null, 20, 6, 0, null, null) $$, '%Tier%', 'Không bỏ Tier khi cont đang dùng');
select throws_like($$ select public.catalog_update_yard_block('KHONGCO', null, null, 1, 1, 1, null, null) $$, '%Không tìm thấy%', 'Mã không tồn tại');
select is((public.catalog_update_yard_block('TBLK', null, 'Khu mới', 25, 6, 5, 'mô tả', true)).capacity, 750, 'Sửa được: sức chứa 25 × 6 × 5');
select is((select name || '|' || is_inspection_rack::text from public.yard_blocks where code = 'BLOCK-TBLK'), 'Khu mới|true', 'Lưu tên + kệ giám định');

select ok((select catalog_code from public.yard_blocks where code = 'BLOCK-TBLK') ~ '^V1[0-9]{3}$', 'Mã tự sinh V1xxx');
reset role; -- sửa thẳng bảng (bỏ qua RLS) để thử trigger
select throws_like($$ update public.yard_blocks set catalog_code = 'V9999' where code = 'BLOCK-TBLK' $$, '%không sửa được%', 'Mã tự sinh không sửa được');
select is((public.catalog_update_yard_block('TBLK', 'TBLK2', null, 25, 6, 5, null, null)).code, 'BLOCK-TBLK2', 'Đổi Mã Vị trí');
select is((select current_block from public.containers where container_no = 'TBLU0000001'), 'BLOCK-TBLK2', 'Cont đang đứng tự đổi theo mã mới');
select * from finish();
rollback;
