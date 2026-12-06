-- pgTAP — DEC-221: nhật ký cập nhật cont trong bãi (container_events) + Tồn vỏ DAMAGE → AV (yard_set_condition_av).
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000f1', 'vp21@matrandepot.local'),
  ('00000000-0000-0000-0000-0000000000f2', 'gd21@matrandepot.local');
insert into public.staff (id, staff_code, username, full_name) values
  ('00000000-0000-0000-0000-0000000000f1', 'T1', 'vp.t', 'Văn phòng T'),
  ('00000000-0000-0000-0000-0000000000f2', 'T2', 'gd.t', 'Giám định T');
insert into public.staff_roles values ('00000000-0000-0000-0000-0000000000f1', 'OFFICE'), ('00000000-0000-0000-0000-0000000000f2', 'INSPECTOR');
insert into public.container_sizes (code) values ('20') on conflict do nothing;
insert into public.container_types (code) values ('DC') on conflict do nothing;
insert into public.partners (code, name, is_shipping_line) values ('TTL', 'TTL', true) on conflict do nothing;
insert into public.yard_blocks (code, name) values ('BLOCK-TT', 'TT') on conflict do nothing;
insert into public.gate_in_orders (code, condition_class, cleaning_items, shipping_line_code, field_by, field_by_name, size, manufacture_year, damage_remarks)
values ('HV-TTLU0000001', 'DAMAGE', array['KHÔNG VỆ SINH'], 'TTL', '00000000-0000-0000-0000-0000000000f2', 'Giám định T', '20', 2018, array['Móp']);
insert into public.containers (dossier_code, container_no, size, type, shipping_line_code, status, condition_class, damage_remarks, cleaning_items, active_qr_code, forklift_task, manufacture_year, current_block, needs_quotation)
values ('HV-TTLU0000001', 'TTLU0000001', '20', 'DC', 'TTL', 'IN_YARD', 'DAMAGE', array['Móp'], array['KHÔNG VỆ SINH'], 'QR-HV-TTLU0000001', 'NONE', 2018, 'BLOCK-TT', true);
create temp table t as select id from public.containers where container_no = 'TTLU0000001';
grant select on t to authenticated;
insert into public.work_orders (code, container_id, dossier_code, container_no, category, items, assigned_to)
select 'INSP-HV-TTLU0000001', id, 'HV-TTLU0000001', 'TTLU0000001', 'INSPECTION', array['Móp'], 'Bộ phận Báo giá' from t;

create or replace function pg_temp.login(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;

select pg_temp.login('00000000-0000-0000-0000-0000000000f2');
select throws_like($$ select public.yard_set_condition_av(gen_random_uuid(), (select id from t), 'x') $$, '%chỉ Văn phòng%', 'Giám định không chuyển AV ở Tồn vỏ');

select pg_temp.login('00000000-0000-0000-0000-0000000000f1');
select throws_like($$ select public.yard_set_condition_av(gen_random_uuid(), (select id from t), '  ') $$, '%LÝ DO%', 'Thiếu lý do → chặn');
select public.update_container_office_note((select id from t), 'GIỮ CHO KHÁCH');
select public.toggle_container_hold('TTLU0000001', true, 'CHỜ HÃNG');
select public.toggle_container_hold('TTLU0000001', false, 'HÃNG ĐỒNG Ý');
select lives_ok($$ select public.yard_set_condition_av(gen_random_uuid(), (select id from t), 'Hãng xác nhận không sửa') $$, 'Văn phòng chuyển AV có lý do');
select is((select condition_class::text from public.containers where id = (select id from t)), 'AV', 'Cont thành AV');
select is((select work_status::text from public.work_orders where code = 'INSP-HV-TTLU0000001'), 'CANCELLED', 'Đóng hàng chờ Báo giá');
select ok(not (select needs_repair from public.containers where id = (select id from t)), 'Hết chờ sửa chữa');
select throws_like($$ select public.yard_set_condition_av(gen_random_uuid(), (select id from t), 'x') $$, '%không ở trạng thái DAMAGE%', 'Không còn DAMAGE → chặn');

select is((select array_agg(task order by id) from public.container_events where dossier_code = 'HV-TTLU0000001'),
  array['Ghi chú', 'Khóa container', 'Mở khóa container', 'Cập nhật trạng thái'], 'Mọi cập nhật ghi theo thứ tự');
select ok((select detail from public.container_events where dossier_code = 'HV-TTLU0000001' and task = 'Cập nhật trạng thái' order by id limit 1) like '%Lý do: Hãng xác nhận không sửa%', 'Ghi lý do');
select ok(exists (select 1 from public.container_events where dossier_code = 'HV-TTLU0000001' and staff_name = 'Văn phòng T'), 'Ghi người làm');

update public.containers set status = 'ALLOCATED' where id = (select id from t);
select pg_temp.login('00000000-0000-0000-0000-0000000000f2');
select lives_ok($$ select public.reinspect_stock_container(gen_random_uuid(), (select id from t), 'DAMAGE', null, 2018, array['Móp']) $$, 'Cont đã lập lệnh cấp vẫn giám định ra DAMAGE');
select ok((select release_damage from public.containers where id = (select id from t)), 'Gắn PHÁT SINH CẤP VỎ');
select pg_temp.login('00000000-0000-0000-0000-0000000000f1');
select * from finish();
rollback;
