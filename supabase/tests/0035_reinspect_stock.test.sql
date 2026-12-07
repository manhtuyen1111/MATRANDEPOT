-- pgTAP — DEC-220: Giám định Hạ vỏ cont đang tồn bãi → gộp vào hồ sơ đang tồn (reinspect_stock_container).
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000e1', 'gd20@matrandepot.local'),
  ('00000000-0000-0000-0000-0000000000e2', 'vp20@matrandepot.local');
insert into public.staff (id, staff_code, username, full_name) values
  ('00000000-0000-0000-0000-0000000000e1', 'R1', 'gd.r', 'Giám định R'),
  ('00000000-0000-0000-0000-0000000000e2', 'R2', 'vp.r', 'Văn phòng R');
update public.staff set must_change_password = false; -- SEC-005: nhân viên giả lập coi như đã đổi mật khẩu
insert into public.staff_roles values ('00000000-0000-0000-0000-0000000000e1', 'INSPECTOR'), ('00000000-0000-0000-0000-0000000000e2', 'OFFICE');
insert into public.container_sizes (code) values ('20') on conflict do nothing;
insert into public.container_types (code) values ('DC') on conflict do nothing;
insert into public.partners (code, name, is_shipping_line) values ('RRL', 'RRL', true) on conflict do nothing;
insert into public.stuffing_classes (shipping_line_code, code, sort_order) values ('RRL', 'E', 1) on conflict do nothing;
insert into public.yard_blocks (code, name) values ('BLOCK-RR', 'RR') on conflict do nothing;

create or replace function pg_temp.stock(no text, cond public.condition_class) returns uuid language sql as $$
  insert into public.gate_in_orders (code, condition_class, cleaning_items, shipping_line_code, field_by, field_by_name, size, manufacture_year, stuffing_class, to_inspection_rack, survey)
  values ('HV-' || no, cond, array['KHÔNG VỆ SINH'], 'RRL', '00000000-0000-0000-0000-0000000000e1', 'Giám định R', '20',
          case when cond = 'W-SURVEY' then null else 2018 end, case when cond = 'W-SURVEY' then null else 'E' end, cond = 'W-SURVEY',
          '{"size":"20","noDamagePhotos":["ANH-GATE-IN/old.jpg"],"wearTearPhotos":[],"damages":[]}'::jsonb);
  insert into public.containers (dossier_code, container_no, size, type, shipping_line_code, status, condition_class, cleaning_items, active_qr_code, forklift_task, manufacture_year, stuffing_class, current_block)
  values ('HV-' || no, no, '20', 'DC', 'RRL', 'IN_YARD', cond, array['KHÔNG VỆ SINH'], 'QR-HV-' || no, 'NONE',
          case when cond = 'W-SURVEY' then null else 2018 end, case when cond = 'W-SURVEY' then null else 'E' end, 'BLOCK-RR')
  returning id;
$$;
create temp table t as select pg_temp.stock('RRLU0000001', 'AV') as av, pg_temp.stock('RRLU0000002', 'W-SURVEY') as ws;
grant select on t to authenticated;
create or replace function pg_temp.login(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;

select pg_temp.login('00000000-0000-0000-0000-0000000000e2');
select throws_like($$ select public.reinspect_stock_container(gen_random_uuid(), (select av from t), 'AV', 'E', 2018) $$, '%chỉ Bộ phận Giám định%', 'Văn phòng không được giám định');

select pg_temp.login('00000000-0000-0000-0000-0000000000e1');
select throws_like($$ select public.reinspect_stock_container(gen_random_uuid(), (select ws from t), 'AV', 'E', 2018) $$, '%GIÁM ĐỊNH SAU%', 'W-SURVEY → dùng giám định trên kệ');
select lives_ok($$ select public.reinspect_stock_container(gen_random_uuid(), (select av from t), 'DAMAGE', 'E', 2018, array['Móp vách'],
  'ANH-GATE-IN/new-door.jpg',
  '{"size":"20","noDamagePhotos":[],"wearTearPhotos":[],"damages":[{"id":"d1","side":"L","location":"LT34","damageType":5,"source":2,"photos":["ANH-GATE-IN/d.jpg"]}]}'::jsonb) $$,
  'Cont AV tồn bãi → gộp DAMAGE');
select is((select count(*)::int from public.gate_in_orders where container_no is null and code like 'HV-RRLU%'), 2, 'Không tạo hồ sơ HV- mới');
select is((select condition_class::text from public.containers where id = (select av from t)), 'DAMAGE', 'Cont thành DAMAGE');
select ok((select needs_quotation from public.containers where id = (select av from t)), 'Vào hàng chờ Báo giá');
select is((select jsonb_array_length(survey->'noDamagePhotos') from public.gate_in_orders where code = 'HV-RRLU0000001'), 2, 'Gộp ảnh: giữ ảnh cũ + ảnh cửa mới');
select is((select jsonb_array_length(survey->'damages') from public.gate_in_orders where code = 'HV-RRLU0000001'), 1, 'Gộp chỗ hư mới');
select throws_like($$ select public.reinspect_stock_container(gen_random_uuid(), (select av from t), 'AV', 'E', 2018) $$, '%đang DAMAGE%', 'DAMAGE → AV bị chặn');

select * from finish();
rollback;
