-- ============================================================================
-- MATRAN DEPOT — DEC-238 (người dùng 2026-12-13): VỊ TRÍ 2 CẤP  KHU (Block) → DÃY (Bay), VD 📍A-5.
--   • Bỏ Row / Tier: mọi khu đặt max_row = max_tier = 0 → hàm kiểm vị trí tự bỏ 2 chiều này;
--     không chặn trùng (chỉ chặn khi đủ Bay + Row + Tier) → nhiều cont chung 1 dãy là bình thường.
--   • Cont đang tồn bãi giữ nguyên dữ liệu cũ (có Row / Tier) — chỉ lượt hạ / đảo chuyển mới là 2 cấp.
--   • format_location: chỉ có Dãy → "BLOCK-A-5" (bỏ số 0 đầu), khớp formatLocation (src/services/core.ts).
-- ============================================================================

update public.yard_blocks set max_row = 0, max_tier = 0 where max_row <> 0 or max_tier <> 0;

create or replace function public.format_location(p_block text, p_bay text, p_row text, p_tier text) returns text
language sql immutable as $$
  select case
    when p_block is null then '-'
    when p_bay is not null and p_row is null and p_tier is null
      then p_block || '-' || case when p_bay ~ '^[0-9]+$' then (p_bay::int)::text else p_bay end -- DEC-238
    when p_bay is not null and p_row is not null and p_tier is not null then p_block || ' / ' || p_bay || '-' || p_row || '-' || p_tier
    when coalesce(p_bay, p_row, p_tier) is null then p_block
    else p_block || ' / ' || concat_ws(' • ', 'Bay ' || p_bay, 'Row ' || p_row, 'Tier ' || p_tier)
  end;
$$;
