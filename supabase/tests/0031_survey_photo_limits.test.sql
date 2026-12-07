-- pgTAP — DEC-208: số ảnh giám định theo app giám định — 60 không hư / 60 hao mòn / 1–5 ảnh mỗi chỗ hư (Hạ vỏ + Nhập tàu / Trên kệ dùng chung eeir_survey_check).
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000e1', 'gd8@matrandepot.local');
insert into public.staff (id, staff_code, username, full_name) values ('00000000-0000-0000-0000-0000000000e1', 'S8', 'gd.e', 'Giám định E');
update public.staff set must_change_password = false; -- SEC-005: nhân viên giả lập coi như đã đổi mật khẩu
insert into public.staff_roles values ('00000000-0000-0000-0000-0000000000e1', 'INSPECTOR');
insert into public.partners (code, name, is_shipping_line) values ('MSK', 'MSK', true) on conflict do nothing;
insert into public.stuffing_classes (shipping_line_code, code, sort_order) values ('MSK', 'E', 1) on conflict do nothing;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000e1', 'role', 'authenticated')::text, true);

create temp table t as select
  (public.record_gate_in_field_step(gen_random_uuid(), 'ANH-GATE-IN/door.jpg', 'AV', array['KHÔNG VỆ SINH'], '{}', 'E', 2019, p_shipping_line_code => 'MSK')->>'id')::uuid as av,
  (public.record_gate_in_field_step(gen_random_uuid(), 'ANH-GATE-IN/door.jpg', 'DAMAGE', array['KHÔNG VỆ SINH'], array['XXXX Bẩn'], 'E', 2019, p_shipping_line_code => 'MSK')->>'id')::uuid as dmg;
grant select on t to authenticated;

create temp table p as select
  (select jsonb_agg('ANH-GATE-IN/d' || g || '.jpg') from generate_series(1, 5) g) as five,
  (select jsonb_agg('ANH-GATE-IN/d' || g || '.jpg') from generate_series(1, 6) g) as six,
  (select jsonb_agg('ANH-GATE-IN/w' || g || '.jpg') from generate_series(1, 60) g) as wt60,
  (select jsonb_agg('ANH-GATE-IN/w' || g || '.jpg') from generate_series(1, 61) g) as wt61;
grant select on p to authenticated;

select lives_ok($$ select public.record_gate_in_survey((select dmg from t), jsonb_build_object('size', '40', 'noDamagePhotos', '[]'::jsonb, 'wearTearPhotos', '[]'::jsonb,
  'damages', jsonb_build_array(jsonb_build_object('side', 'L', 'location', 'LT89', 'damageType', 5, 'source', 2, 'photos', (select five from p))))) $$,
  'Chỗ hư: 5 ảnh → lưu được');
select throws_like($$ select public.record_gate_in_survey((select dmg from t), jsonb_build_object('size', '40', 'noDamagePhotos', '[]'::jsonb, 'wearTearPhotos', '[]'::jsonb,
  'damages', jsonb_build_array(jsonb_build_object('side', 'L', 'location', 'LT89', 'damageType', 5, 'source', 2, 'photos', (select six from p))))) $$,
  '%1–5 ảnh%', 'Chỗ hư: 6 ảnh → chặn');
select lives_ok($$ select public.record_gate_in_survey((select av from t), jsonb_build_object('size', '40', 'noDamagePhotos', '[]'::jsonb, 'wearTearPhotos', (select wt60 from p), 'damages', '[]'::jsonb)) $$,
  'Hao mòn: 60 ảnh → lưu được');
select throws_like($$ select public.record_gate_in_survey((select av from t), jsonb_build_object('size', '40', 'noDamagePhotos', '[]'::jsonb, 'wearTearPhotos', (select wt61 from p), 'damages', '[]'::jsonb)) $$,
  '%HAO MÒN: tối đa 60 ảnh%', 'Hao mòn: 61 ảnh → chặn');
-- Nhập tàu (không có ảnh cửa, p_door = 0): 60 ảnh không hư được, 61 chặn
select lives_ok($$ select public.eeir_survey_check(jsonb_build_object('size', '20', 'noDamagePhotos', (select wt60 from p), 'wearTearPhotos', '[]'::jsonb, 'damages', '[]'::jsonb), 'AV', 0) $$,
  'Nhập tàu: 60 ảnh không hư → được');
select throws_like($$ select public.eeir_survey_check(jsonb_build_object('size', '20', 'noDamagePhotos', (select wt61 from p), 'wearTearPhotos', '[]'::jsonb, 'damages', '[]'::jsonb), 'AV', 0) $$,
  '%KHÔNG HƯ: tối đa 60 ảnh%', 'Nhập tàu: 61 ảnh không hư → chặn');

select * from finish();
rollback;
