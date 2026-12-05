-- ============================================================================
-- MATRAN DEPOT — DEC-216: BẮT BUỘC CHỤP ẢNH CẤP VỎ cấu hình THEO HÃNG TÀU (Danh mục chung → Hãng tàu)
-- Hợp đồng: src/services/releasePhoto.ts (lineRequiresReleasePhoto), src/services/depotOperations.ts (setShippingLineReleasePhoto),
--           src/services/api.ts (catalog_set_partner_release_photo), src/services/remote/loadState.ts (cột release_photo_required).
--   - partners.release_photo_required: NULL = mặc định (MSK bắt buộc — như DEC-198), true / false = Admin đã đặt.
--   - release_photo_lines() đọc từ partners (stable) → release_photo_missing / record_release_photos / mark_documents_returned
--     (migration 20261119000001) tự áp dụng theo cấu hình, không phải viết lại các hàm đó.
-- Chỉ THÊM cột + hàm mới; thay nội dung release_photo_lines() (giữ chữ ký).
-- ============================================================================

alter table public.partners add column release_photo_required boolean;

create or replace function public.release_photo_lines() returns text[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(code), '{}'::text[])
    from public.partners
   where is_shipping_line and coalesce(release_photo_required, code = 'MSK')
$$;

create or replace function public.catalog_set_partner_release_photo(p_code text, p_required boolean) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_code text := upper(trim(coalesce(p_code, '')));
begin
  perform public.assert_admin();
  if not exists (select 1 from public.partners where is_shipping_line and is_active and code = v_code) then
    raise exception 'Không tìm thấy HÃNG TÀU trong Danh mục chung.';
  end if;
  update public.partners set release_photo_required = coalesce(p_required, false) where code = v_code;
  perform public.write_audit('ADMIN_SET_LINE_RELEASE_PHOTO', 'CATALOG', v_code,
    format('[Admin Danh mục chung] %s BẮT BUỘC CHỤP ẢNH CẤP VỎ hãng tàu %s', case when p_required then 'Bật' else 'Tắt' end, v_code));
end $$;

revoke execute on function public.catalog_set_partner_release_photo(text, boolean) from public, anon, authenticated;
grant execute on function public.catalog_set_partner_release_photo(text, boolean) to authenticated;
