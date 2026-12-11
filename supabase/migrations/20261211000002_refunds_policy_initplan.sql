-- Sửa 20261211000001 (pgTAP 0012): policy bảng refunds phải bọc hàm quyền trong (select …) — chạy 1 lần / truy vấn, không mỗi dòng.
drop policy if exists receipt_read on public.refunds;
create policy receipt_read on public.refunds for select to authenticated using ((select public.has_permission('RECEIPT_VIEW')));
