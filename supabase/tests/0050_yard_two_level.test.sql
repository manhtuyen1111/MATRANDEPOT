-- pgTAP — DEC-238: vị trí 2 cấp Khu → Dãy.
begin;
create extension if not exists pgtap with schema extensions;
select plan(3);
select is((select count(*)::int from public.yard_blocks where max_row <> 0 or max_tier <> 0), 0, 'Mọi khu bỏ Row / Tier');
select is(public.format_location('BLOCK-A', '05', null, null), 'BLOCK-A-5', 'Khu - Dãy: BLOCK-A-5');
select is(public.format_location('BLOCK-A', '04', '02', '01'), 'BLOCK-A / 04-02-01', 'Dữ liệu cũ đủ 3 chiều giữ nguyên');
select * from finish();
rollback;
