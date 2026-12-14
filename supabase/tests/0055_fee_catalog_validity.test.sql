-- pgTAP — DEC-248: Biểu giá mã BG0001, thời gian sử dụng, chặn trùng, dừng / xóa, chi phí chỉ từ biểu giá đang dùng.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000b601', 'vp.bg@matrandepot.local'),
  ('00000000-0000-0000-0000-00000000b602', 'ad.bg@matrandepot.local');
insert into public.staff (id, staff_code, username, full_name) values
  ('00000000-0000-0000-0000-00000000b601', 'BG1', 'vp.bg', 'VP biểu giá'),
  ('00000000-0000-0000-0000-00000000b602', 'BG2', 'ad.bg', 'AD biểu giá');
update public.staff set must_change_password = false where id in ('00000000-0000-0000-0000-00000000b601', '00000000-0000-0000-0000-00000000b602');
insert into public.staff_roles values ('00000000-0000-0000-0000-00000000b601', 'OFFICE'), ('00000000-0000-0000-0000-00000000b602', 'ADMIN');
create or replace function pg_temp.login(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;
set local role authenticated;

select pg_temp.login('00000000-0000-0000-0000-00000000b601');
select throws_ok($$ select public.catalog_add_fee_v2('KHAC', 1000, 'PHÍ THỬ BG') $$, null, null, 'Văn phòng không thêm được biểu giá');

select pg_temp.login('00000000-0000-0000-0000-00000000b602');
select matches((public.catalog_add_fee_v2('KHAC', 1000, 'PHÍ THỬ BG', p_valid_from => '2026-01-01', p_valid_to => '2026-06-30')).code, '^BG\d{4}$', 'Mã tự nhảy BGNNNN');
select throws_ok($$ select public.catalog_add_fee_v2('KHAC', 2000, 'PHÍ THỬ BG', p_valid_from => '2026-06-01') $$, null, null, 'Trùng thời gian cùng phạm vi bị chặn');
select lives_ok($$ select public.catalog_add_fee_v2('KHAC', 2000, 'PHÍ THỬ BG', p_valid_from => '2026-07-01') $$, 'Nối tiếp sau Đến ngày thì được');
select throws_ok($$ select public.catalog_add_fee_v2('KHAC', 2000, 'PHÍ THỬ BG 2', p_valid_from => '2026-07-01', p_valid_to => '2026-07-01') $$, null, null, 'Đến phải sau Từ');

select throws_ok($$ select public.catalog_update_fee((select id from public.fee_catalog where name = $q$PHÍ THỬ BG$q$ and amount = 1000), $q$PHÍ THỬ BG$q$, $q$2026-01-01$q$, null) $$, null, null, $q$Sửa bỏ Đến ngày → trùng biểu giá sau → chặn$q$);
select lives_ok($$ select public.catalog_set_fee_active((select id from public.fee_catalog where name = $q$PHÍ THỬ BG$q$ and amount = 1000), false) $$, $q$Dừng sử dụng được$q$);
select lives_ok($$ select public.catalog_delete_fee((select id from public.fee_catalog where name = $q$PHÍ THỬ BG$q$ and amount = 1000)) $$, $q$Chưa dùng trong chứng từ → xóa được$q$);
reset role;
-- biểu giá còn lại đã nằm trong chứng từ → không xóa được, chỉ dừng
update public.fee_catalog set valid_from = now() - interval $q$1 day$q$ where name = $q$PHÍ THỬ BG$q$ and amount = 2000;
select lives_ok($$ insert into public.fee_lines (owner_type, owner_id, catalog_code, name, quantity, unit_amount, amount, sort_order)
  select $q$PREPAID$q$, gen_random_uuid(), code, name, 1, amount, amount, 1 from public.fee_catalog where name = $q$PHÍ THỬ BG$q$ and amount = 2000 $$, $q$Biểu giá đang dùng → lập chi phí được$q$);
set local role authenticated;
select pg_temp.login($q$00000000-0000-0000-0000-00000000b602$q$);
select throws_ok($$ select public.catalog_delete_fee((select id from public.fee_catalog where name = $q$PHÍ THỬ BG$q$ and amount = 2000)) $$, null, null, $q$Đã dùng → không xóa được$q$);
select lives_ok($$ select public.catalog_set_fee_active((select id from public.fee_catalog where name = $q$PHÍ THỬ BG$q$ and amount = 2000), false) $$, $q$Đã dùng → dừng sử dụng được$q$);
reset role;
select throws_ok($$ insert into public.fee_lines (owner_type, owner_id, catalog_code, name, quantity, unit_amount, amount, sort_order)
  select $q$PREPAID$q$, gen_random_uuid(), code, name, 1, amount, amount, 1 from public.fee_catalog where name = $q$PHÍ THỬ BG$q$ and amount = 2000 $$, null, null, $q$Đã dừng → không lập chi phí được$q$);
select * from finish();
rollback;
