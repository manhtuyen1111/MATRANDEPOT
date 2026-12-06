-- ============================================================================
-- PHÂN LOẠI ĐÓNG HÀNG MSK (người dùng 2026-12-06): Giám định chỉ chọn S / M / K / E / Q (ngừng dùng N)
-- + ghi Ý NGHĨA từng mã (hiện ở nút "Ý nghĩa" màn Giám định). Người dùng tự chạy ở SQL Editor (database staging).
-- Có thể làm tương đương bằng tay: Danh mục chung → Phân loại.
-- ============================================================================
update public.stuffing_classes set is_active = false where shipping_line_code = 'MSK' and code = 'N';

update public.stuffing_classes as s set description = v.d, is_active = true, sort_order = v.o
from (values
  ('S', 1, 'Super / Premium Food & Flexitank — cấp cao nhất: thực phẩm cao cấp, flexi-bag. Không miếng vá / tấm lót sửa chữa, không móp vách sóng (thường ≤ 3 sóng), sạch, không mùi lạ.'),
  ('M', 2, 'Food Grade — hàng thực phẩm thông thường. Thường tuổi vỏ ≤ 7 năm; lòng cont sạch, khô, không mùi lạ / dấu hiệu nhiễm bẩn.'),
  ('K', 3, 'Clean General Cargo — hàng bách hóa sạch. Vỏ sạch, không vết bẩn / rỉ sét có thể bám sang hàng.'),
  ('E', 4, 'General Cargo — hàng bách hóa thông thường. Chấp nhận hao mòn tự nhiên, trầy xước, bẩn / rỉ nhẹ không ảnh hưởng an toàn, kín nước.'),
  ('Q', 5, 'Scrap / Heavy or Dirty Cargo — cấp thấp nhất: phế liệu, hàng bẩn / hao mòn cao. Thường vỏ tuổi lớn (≥ 10 năm) hoặc nội thất kém sạch, vẫn phải an toàn kết cấu, kín nước / kín gió.')
) as v(c, o, d)
where s.shipping_line_code = 'MSK' and s.code = v.c;

select code, is_active, left(description, 40) as mo_ta from public.stuffing_classes where shipping_line_code = 'MSK' order by sort_order, code;
