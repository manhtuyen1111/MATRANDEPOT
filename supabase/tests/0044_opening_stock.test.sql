-- pgTAP — DEC-227: Import TỒN VỎ ĐẦU KỲ (Admin, tất cả hoặc không) + sửa AGE ở Tồn vỏ.
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000cc01', 'ad.open@matrandepot.local'),
  ('00000000-0000-0000-0000-00000000cc02', 'vp.open@matrandepot.local');
insert into public.staff (id, staff_code, username, full_name) values
  ('00000000-0000-0000-0000-00000000cc01', 'C1', 'ad.open', 'Admin open'),
  ('00000000-0000-0000-0000-00000000cc02', 'C2', 'vp.open', 'Văn phòng open');
update public.staff set must_change_password = false;
insert into public.staff_roles values ('00000000-0000-0000-0000-00000000cc01', 'ADMIN'), ('00000000-0000-0000-0000-00000000cc02', 'OFFICE');
insert into public.container_sizes (code) values ('20'), ('40') on conflict do nothing;
insert into public.container_types (code) values ('DC'), ('HC') on conflict do nothing;
insert into public.partners (code, name, is_shipping_line) values ('TOPL', 'Hãng thử', true) on conflict do nothing;
insert into public.stuffing_classes (shipping_line_code, code, is_active) values ('TOPL', 'A', true) on conflict do nothing;

create or replace function pg_temp.login(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;
create or replace function pg_temp.row(no text, extra jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('containerNo', no, 'size', '40', 'type', 'HC', 'shippingLineCode', 'TOPL',
    'gateInAt', '2026-11-15T01:30:00Z', 'conditionClass', 'AV') || extra;
$$;

select ok(public.iso6346_valid('TOPU1000017') and not public.iso6346_valid('TOPU1000010'), 'Chữ số kiểm tra ISO 6346');
select ok(not has_function_privilege('anon', 'public.import_opening_stock(jsonb)', 'EXECUTE'), 'anon không gọi được import');
select ok(not has_function_privilege('authenticated', 'public.next_code_on(text, timestamptz)', 'EXECUTE'), 'next_code_on không gọi trực tiếp');

set local role authenticated;
select pg_temp.login('00000000-0000-0000-0000-00000000cc02');
select throws_ok($$ select public.import_opening_stock(jsonb_build_array(pg_temp.row('TOPU1000017'))) $$, null, null, 'Văn phòng không import được');

select pg_temp.login('00000000-0000-0000-0000-00000000cc01');
select throws_like($$ select public.import_opening_stock(jsonb_build_array(pg_temp.row('TOPU1000017'), pg_temp.row('TOPU1000010'))) $$,
  '%Dòng 2%chữ số kiểm tra%', 'Sai chữ số kiểm tra → báo dòng');
select is((select count(*)::int from public.containers where container_no = 'TOPU1000017'), 0, 'Tất cả hoặc không: dòng 1 không được ghi');
select throws_like($$ select public.import_opening_stock(jsonb_build_array(pg_temp.row('TOPU1000017', '{"type":"XX"}'))) $$, '%Type%', 'Type ngoài Danh mục');
select throws_like($$ select public.import_opening_stock(jsonb_build_array(pg_temp.row('TOPU1000017', '{"stuffingClass":"Z"}'))) $$, '%Phân loại%', 'Phân loại ngoài Danh mục hãng');
select throws_like($$ select public.import_opening_stock(jsonb_build_array(pg_temp.row('TOPU1000017', '{"gateInAt":"2099-01-01T00:00:00Z"}'))) $$, '%sau thời điểm%', 'Ngày vào bãi tương lai');
select throws_like($$ select public.import_opening_stock(jsonb_build_array(pg_temp.row('TOPU1000017'), pg_temp.row('TOPU1000017'))) $$, '%trùng%', 'Trùng trong file');

select is(public.import_opening_stock(jsonb_build_array(
  pg_temp.row('TOPU1000017', '{"manufactureYear":2015,"stuffingClass":"A","bookingNo":"BK1","inspectionNote":"Móp cửa"}'),
  pg_temp.row('TOPU1000022', '{"conditionClass":"DAMAGE","size":"20","type":"DC"}')
))->>'count', '2', 'Admin import 2 cont');
select is((select status::text || '|' || coalesce(current_block, '-') || '|' || opening_stock::text || '|' || inspection_note
  from public.containers where container_no = 'TOPU1000017'), 'IN_YARD|-|true|Móp cửa', 'Trong bãi, vị trí trống, tồn đầu kỳ');
select ok((select dossier_code from public.containers where container_no = 'TOPU1000022') ~ '^HV-261115-[0-9]{3}$', 'Mã HV- theo ngày vào bãi (giờ VN)');
select throws_like($$ select public.import_opening_stock(jsonb_build_array(pg_temp.row('TOPU1000022'))) $$, '%đang có trong bãi%', 'Không import cont đang trong bãi');

select pg_temp.login('00000000-0000-0000-0000-00000000cc02');
select lives_ok($$ select public.update_opening_stock_age((select id from public.containers where container_no = 'TOPU1000022'), 2018) $$, 'Văn phòng sửa AGE');
select throws_like($$ select public.update_opening_stock_age((select id from public.containers where container_no = 'TOPU1000022'), 1970) $$, '%AGE%', 'AGE sai năm');

select * from finish();
rollback;
