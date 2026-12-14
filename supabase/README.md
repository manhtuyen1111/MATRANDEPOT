# Supabase — MATRAN DEPOT (Giai đoạn 4)

Thiết kế: `docs/DATABASE_SCHEMA.md`. **Agent chỉ viết file. Người dùng tự apply.** Không đưa khóa `service_role` vào frontend hay vào Git.

> **Môi trường hiện tại (05/12/2026):** project **`matrandepot - staging`** (`mfyrbxkvnlewoxuvajie`) dùng với nhánh `develop` — đã `db push` đủ **40/40 migration** (tới `20261128000001`), deploy 3 Edge Function, tạo Admin. Database `matran-test` nhắc trong bảng dưới **không dùng nữa** (chỉ còn là nhật ký). Hướng dẫn nối: `docs/HUONG_DAN_DB_DEVELOP.md`. Migration mới từ nay: `db push` lên staging trước, production sau.

## Trạng thái các migration

| Bước | File | Nội dung | Trạng thái |
|---|---|---|---|
| 1 | `20261027000001` → `000005` | enum, nhân viên, danh mục, bộ đếm mã, nhật ký, chống bấm lặp, quyền, RPC Danh mục / nhân viên, RLS nền | **Đã chạy thử local 2026-10-27: apply OK, pgTAP 18/18** |
| 2 | `20261028000001` → `000002` | Bảng Hạ vỏ, lượt lưu bãi, K80, lịch sử vị trí (partition tháng), vệ sinh / báo giá / sửa chữa; RPC Giám định (W-SURVEY), giám định trên kệ, hạ vỏ, đảo chuyển, sửa vị trí, vệ sinh, báo giá 2 bước, sửa chữa, khóa, ghi chú | **Đã chạy thử local 2026-10-27: pgTAP 32/32** (cộng bước 1: 50/50). Văn phòng Hạ vỏ + GATE IN OK chuyển sang bước 3 (cần chứng từ) |
| 3 | `20261029000001` → `000002` | Văn phòng Hạ vỏ, chứng từ, thanh toán TT / TTS / TTR, chuyển khoản (callback + xác nhận tay), GATE IN OK, phiếu thu, in phiếu, phiếu thu trả trước, hóa đơn | **Đã chạy thử local 2026-10-27: pgTAP 57/57** (tổng 107/107) |
| 4 | `20261030000001` → `000002` | Booking, lệnh cấp vỏ, thanh toán cấp vỏ + K80, hủy lệnh (chưa thu tiền), xuất bãi 5 điều kiện; Nhập / Xuất tàu (lập / sửa / thêm / bỏ / xóa danh sách, Giám định nhập tàu, xuất tàu, duyệt khi chưa đủ, tự khóa DEC-131) | **Đã chạy thử local 2026-10-27: pgTAP 40/40** (tổng 147/147) |
| 5a | `20261031000001` | Lịch tự động (pg_cron): tạo partition trước 2 tháng, dọn request_log; kho ảnh riêng tư door-photos (Giám định tải lên, nhân viên xem); liệt kê / đánh dấu ảnh quá hạn (2 tháng — DEC-159) | **Đã chạy thử local 2026-10-27: pgTAP 11/11** (tổng 158/158) |
| 5b | `supabase/functions/*` | Edge Function `admin-create-staff`, `admin-reset-password`, `purge-expired-photos` (+ `_shared/auth.ts`) | **Đã chạy thử local 2026-10-27: 16/16** (`supabase/tests/edge-functions.local.cjs`) |
| 6 | `20261102000001` | Đồng bộ phần thay đổi: cột `sync_at` + trigger cho 20 bảng app tải, `sync_deletions`, `server_now()` (DEC-158) | **Đã chạy thử local 2026-10-27: pgTAP 10/10** (tổng 180/180) |
| 7 | `20261103000001` | Sửa `catalog_add_fee`: không chọn hãng tàu (THU GOM RÁC / KHÁC) bị báo sai "Hãng tàu không có" | **pgTAP 184/184 local 2026-10-28** — chờ bạn `db push` lên `matran-test` |
| 8 | `20261104000001` | DEC-166: bảng `stuffing_classes` (phân loại đóng hàng theo hãng, tạo sẵn M / K / E cho hãng đang có), `resolve_stuffing`, `partners.is_priority`; bỏ enum `stuffing_class` → text; Giám định Hạ vỏ nhận hãng tàu; Văn phòng nhận phân loại khi đổi hãng | **pgTAP 201/201 local 2026-10-28** — đã `db push` lên `matran-test` |
| 9 | `20261105000001` | DEC-173 / DEC-174: bậc thợ sửa chữa, gán tổ + bậc, chốt đơn giá lúc sửa xong | **pgTAP 213/213 local 2026-10-28** — đã `db push` lên `matran-test` |
| 10 | `20261106000001` | DEC-175: bảng 1 dòng `repair_overtime_settings` (trên 200 giờ — 3.000 đ / giờ), RPC `catalog_update_repair_overtime`; pgTAP `0010_repair_overtime.test.sql` (8 kiểm tra) | **pgTAP 231/231 local 2026-10-29** — đã `db push` lên `matran-test` |
| 11 | `20261107000001` | DEC-176: kho `repair-photos` (< 200 KB / ảnh), `work_orders.photo_paths`, RPC `complete_repair_with_photos` (1–30 ảnh); **tắt tự xóa ảnh** (`expired_photo_paths` trả rỗng — thay DEC-159); pgTAP `0011_repair_photos.test.sql` (10 kiểm tra) | **pgTAP 231/231 + chạy thật 5/5 local 2026-10-29** — đã `db push` lên `matran-test` |
| 12 | `20261108000001` | DEC-178: RLS bọc `(select …)` cho mọi policy `public` (gọi hàm quyền 1 lần / truy vấn — sửa lỗi quá 8 giây khi dữ liệu lớn), chỉ mục cột lọc khi mở app; pgTAP `0012_rls_initplan.test.sql` | **pgTAP 239/239 local 2026-10-29** — đã `db push` lên `matran-test` 2026-10-29 |
| 13 | `20261109000001` | DEC-178 bước 4b: cột sinh `report_at` + `container_serial` (gate_in_orders / gate_out_orders / work_orders; containers chỉ `container_serial`) + chỉ mục — báo cáo phân trang ở database; chỉ mục giao dịch theo chứng từ; pgTAP `0013_report_paging.test.sql` (10 kiểm tra) | **pgTAP 249/249 + chạy thật 5/5 local 2026-10-29** — đã `db push` lên `matran-test` 2026-10-29 |
| 32 | `20261128000001` | DEC-207: `containers.aems_quote`, `save_aems_quotation` (database tính lại dòng + Preparation + tiền), `set_aems_approval`, trigger `containers_aems_repair_guard` (chỉ Approved mới sang Sửa chữa), `aems_quotation_lines()` = ['MSK']; pgTAP `0030` | **pgTAP 401/401 + chạy thật 5/5 local 2026-11-02** — chờ bạn `db push --linked` |
| 31 | `20261127000001` | DEC-206: bảng `cedex_codes` + `repair_codes`, RPC `catalog_upsert_cedex_codes` / `catalog_upsert_repair_codes` (chỉ Admin, theo lô); pgTAP `0029` | **pgTAP 390/390 + chạy thật 5/5 local 2026-11-02** — chờ bạn `db push --linked` |
| 30 | `20261126000001` | Người dùng 2026-11-02: W-SURVEY hiển thị "GIÁM ĐỊNH SAU" — chép lại `record_gate_in_field_step` + `complete_rack_inspection`, chỉ đổi chữ nhật ký / lỗi (mã dữ liệu giữ W-SURVEY); pgTAP `0028` | **pgTAP 381/381 + chạy thật 4/4 local 2026-11-02** — chờ bạn `db push --linked` |
| 29 | `20261125000001` | DEC-204: `record_rack_survey` — Giám định trên kệ cont MSK ghi tình trạng eEIR (size = size cont, dùng lại `eeir_survey_check`); pgTAP `0027` | **pgTAP 378/378 + chạy thật 4/4 local 2026-11-02** — chờ bạn `db push --linked` |
| 28 | `20261124000001` | DEC-203: trigger `gate_in_survey_size_guard` — Văn phòng không ghi size khác size Giám định chọn (survey.size); pgTAP `0026` | **pgTAP 371/371 + chạy thật 5/5 local 2026-11-01** — chờ bạn `db push --linked` |
| 27 | `20261123000001` | DEC-203: Nhập tàu cont MSK ghi tình trạng eEIR — cột `vessel_list_items.survey`, `eeir_survey_check` (kiểm chung), RPC `record_vessel_import_survey` (size = size dòng danh sách, không ảnh cửa); pgTAP `0025` | **pgTAP 369/369 + chạy thật 5/5 local 2026-11-01** — chờ bạn `db push --linked` |
| 26 | `20261122000001` | DEC-203: `record_gate_in_survey` bắt buộc `survey.size` (20 / 40 / 45), cont 20' chỉ cột 1–5 ở vách / nóc / đáy / sàn; pgTAP `0024` (+ sửa `0022`, `0023`) | **pgTAP 363/363 + chạy thật 5/5 local 2026-11-01** — chờ bạn `db push --linked` |
| 25 | `20261121000001` | DEC-203 bổ sung: `record_gate_in_survey` — không hư ≤ 20 ảnh, thêm mặt E / I / N / X (vị trí cố định <mặt>XXX); pgTAP `0023` | **pgTAP 359/359 local 2026-11-01** — chờ bạn `db push --linked` |
| 24 | `20261120000001` | DEC-203: tình trạng eEIR khi Giám định Hạ vỏ cont MSK — cột `gate_in_orders.survey` (jsonb), `maersk_line_codes()`, RPC `record_gate_in_survey` (kiểm CEDEX / loại hư / bên gây hư / ảnh, có hư ↔ DAMAGE); pgTAP `0022` | **pgTAP 355/355 + chạy thật 5/5 local 2026-11-01** — chờ bạn `db push --linked` |
| 23 | `20261119000001` | DEC-198: ảnh cấp vỏ — cột `gate_out_orders.release_photo_paths / release_photo_container_no / release_photos_*`, `release_photo_lines()` (MSK), `release_photo_missing()`, RPC `record_release_photos`, `mark_documents_returned` chặn cont MSK chưa có ảnh; pgTAP `0021` | **pgTAP 345/345 local 2026-10-30** — chờ bạn `db push --linked` |
| 22 | `20261118000001` | DEC-196: Xuất tàu mã cảng đến — cột `vessel_lists.destination_port`, `vessel_destination_port()`, `create_vessel_list` / `update_vessel_list` thêm `p_destination_port` (bỏ bản cũ); pgTAP `0020` (+ sửa `0004`) | **pgTAP 334/334 local 2026-10-30** — chờ bạn `db push --linked` |
| 21 | `20261117000001` | DEC-195: mã ISO 6346 — bảng `container_iso_codes` (mặc định 22G1 / 42G1 / 45G1 / L5G1…), cột `containers.iso_code`, RPC `catalog_set_iso_code`; pgTAP `0019` | **pgTAP 334/334 local 2026-10-30** — chờ bạn `db push --linked` |
| 20 | `20261116000001` | DEC-194: cấp vỏ Release for customer / Release for sale — cột `gate_out_orders.release_purpose`, `sale_code` (+ ràng buộc), `create_release_order` thêm `p_purpose`, `p_sale_code` (bỏ bản 7 tham số cũ để không trùng hàm); pgTAP `0018_release_purpose.test.sql` (8 kiểm tra) | **pgTAP 320/320 local 2026-10-30** — chờ bạn `db push --linked` |
| 19 | `20261115000001` | DEC-192: `swap_gate_out_container` đổi được cả khi CHƯA NÂNG HẠ (lệnh PENDING_FORKLIFT — cont cũ giữ chỗ, hư hỏng → Chờ báo giá ngay); pgTAP `0015` (35 kiểm tra) | **pgTAP 312/312 local 2026-10-30** — chờ bạn `db push --linked` |
| 18 | `20261114000001` | DEC-191: thông tin chi tiết nhân viên — cột `staff.gender / id_number / birth_year / hometown / department` (CCCD duy nhất), RPC `admin_update_staff_profile`; khôi phục `assert_admin()` bản gốc (sửa lỗi bản đầu 17 ghi đè); pgTAP `0017_staff_profile.test.sql` (13 kiểm tra) | **pgTAP 304/304 local 2026-10-29** — chờ bạn `db push --linked` |
| 17 | `20261113000001` | DEC-189: sức khỏe database — bảng `db_health_settings` (giới hạn dung lượng, 1 dòng), RPC `db_health` (chỉ Admin, chỉ số kỹ thuật — không lộ đăng nhập / khóa / câu truy vấn), `set_db_health_limits`, `assert_admin`; pgTAP `0016_db_health.test.sql` (12 kiểm tra) | **pgTAP 291/291 local 2026-10-29** — chờ bạn `db push --linked` |
| 16 | `20261112000001` | DEC-186: `execute_gate_out` chặn cấp cont thay thế khi cont đổi chưa được Xe nâng hạ lại; pgTAP `0015` thêm 1 kiểm tra (27) | **pgTAP 279/279 local 2026-10-29** — chờ bạn `db push --linked` |
| 15 | `20261111000001` | DEC-185: ĐỔI CONTAINER khi chờ trả chứng từ cấp vỏ — RPC `swap_gate_out_container`; `update_container_location` thêm nhánh hạ lại (`SWAP_RETURN`, hư hỏng → việc Báo giá); cột `containers.swap_return` / `release_damage`, `gate_out_orders.swaps` + chỉ mục GIN; pgTAP `0015_gate_out_swap.test.sql` (26 kiểm tra) | **pgTAP 278/278 local 2026-10-29** — chờ bạn `db push --linked` |
| 14 | `20261110000001` | DEC-179: chỉ mục báo cáo theo bộ phận — `gate_in_orders.field_at` (Giám định), `location_history.performed_at` / `action` (Xe nâng); pgTAP `0014_department_reports.test.sql` | **pgTAP 252/252 + chạy thật 5/5 local 2026-10-29** — chờ bạn `db push --linked` |
| — | — | Chuyển kho > 36 tháng | Làm khi có dữ liệu đủ 3 năm (2029) |
| — | — | Nhận báo có ngân hàng (callback) | Chờ Q-032 chọn ngân hàng; hiện Văn phòng xác nhận tay |

## Chạy thử trên máy (khuyên làm trước khi đưa lên Supabase thật)

Cần Docker Desktop. Agent sẽ hỏi trước khi cài bất cứ gì.

```bash
npx supabase start          # dựng Supabase local bằng Docker
npx supabase db reset       # chạy toàn bộ migration + seed.sql
npx supabase test db        # chạy test pgTAP trong supabase/tests/

# Edge Function: mở 1 cửa sổ chạy máy chủ hàm, cửa sổ khác chạy test
npx supabase functions serve
node supabase/tests/edge-functions.local.cjs .
```

## Xóa dữ liệu tác nghiệp (reset về ban đầu, giữ tài khoản + Danh mục)

File `supabase/scripts/reset_operational_data.sql` (không phải migration). Người dùng tự chạy: Dashboard → **SQL Editor** → dán cả file → **Run** → bảng kiểm tra cuối file: dữ liệu tác nghiệp = 0, nhân viên / hãng tàu > 0. Ảnh: Dashboard → **Storage** → `door-photos` và `repair-photos` → **Empty bucket**. Sau đó mọi máy bấm **Tải lại** / F5. Đã thử trên local 2026-11-02 (có dữ liệu → về 0, giữ nhân viên + Danh mục, bộ đếm mã về 0).

## Đưa lên project thật (bạn tự làm)

> **Chuyển sang production: dùng checklist đầy đủ `docs/PRODUCTION_CHECKLIST.md`** (bảo mật, Edge Function, Vercel, ngày chốt sổ).

1. Tạo project trên supabase.com, vùng **Singapore**. Làm cho đủ 3 project: dev, staging, production. Bật PITR cho production (DEC-152).
2. **Authentication → Providers → Email:**
   - tắt "Confirm email";
   - độ dài mật khẩu tối thiểu giữ **6** (giới hạn của Supabase). App tự ghép chuỗi cố định để nhân viên đặt mật khẩu ngắn hơn được (DEC-153).
3. Apply migration theo thứ tự tên file:
   - dùng `npx supabase link` rồi `npx supabase db push`;
   - hoặc dán từng file vào SQL Editor.
4. **Tạo Admin đầu tiên:**
   - Vào **Authentication → Users → Add user**: email `admin@matrandepot.local`, mật khẩu **`<mật khẩu>::matran`** (bắt buộc thêm `::matran` — DEC-153), tích Auto Confirm.
   - Chạy `supabase/test-data/02_admin_dau_tien.sql` trong SQL Editor (tự lấy id, chạy lại được).
5. Từ đó Admin tạo nhân viên khác trên app (Edge Function `admin-create-staff`).
6. Project TEST: chạy thêm `supabase/test-data/01_danh_muc_test.sql` (danh mục giống bản Demo). Production **không** chạy file này.

Hướng dẫn đầy đủ cho môi trường test nhiều người (kèm đưa app lên Cloudflare Pages): `docs/HUONG_DAN_TEST_NHIEU_NGUOI.md`.

## Lưu ý

- Migration nào đã apply ở bất kỳ môi trường nào thì **không sửa nữa**; thay đổi viết thành file mới.
- **Từ 2026-10-27 toàn bộ migration đã apply lên project `matran-test`** → không sửa file cũ nữa; mọi thay đổi database viết thành file migration MỚI.
- **Đăng nhập:** tên đăng nhập `tuan.lv` ứng với email `tuan.lv@matrandepot.local` (DEC-151).

## Lịch xóa ảnh hết hạn (làm sau khi tạo project thật)

Edge Function `purge-expired-photos` cần được gọi mỗi đêm. Khóa `service_role` **không** ghi vào migration hay Git — bạn lưu trong **Vault** của project:

1. **Project Settings → Edge Functions:** deploy 3 hàm. Dùng `npx supabase functions deploy`, hoặc làm trên trang quản trị.
2. **Database → Vault:** thêm 2 secret:
   - `project_url` = `https://<mã-project>.supabase.co`
   - `service_role_key` = khóa service_role của project. Dùng khóa dạng **JWT** (Project Settings → API Keys → tab *Legacy API keys* → `service_role`, bắt đầu bằng `eyJ`), **không** dùng khóa `sb_secret_…` — Edge Function mặc định kiểm JWT.
3. **SQL Editor**, chạy 1 lần:

   ```sql
   create extension if not exists pg_net;
   select cron.schedule('matran-purge-photos', '0 19 * * *', $$
     select net.http_post(
       url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/purge-expired-photos',
       headers := jsonb_build_object('Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key'))
     );
   $$);
   ```

## EDI gửi hãng tàu — tự động mỗi giờ (DEC-240)

Edge Function `edi-send` tạo file CODECO lúc xx:00 (khi Admin bật **Tự động gửi**) và upload SFTP, tự thử lại khi lỗi.

- **DEC-244:** chỉ gửi file khi *Tự động gửi* BẬT hoặc người dùng đã bấm **Gửi** file đó (`edi_claim_due`, migration `20261213000004`, pgTAP 0053). Lượt chưa gửi gom tối đa **30 ngày**; mỗi lần nâng cont = 1 tin OUT; hủy hồ sơ Hạ vỏ đã gửi IN → OUT bù. Chỉ cont hãng **MSK**.
- **2026-12-14 Sửa chữa:** RPC `catalog_delete_repair_team` (chặn khi tổ đã có phiếu), `catalog_delete_repair_grade` (chặn khi đang gán), `catalog_delete_cedex_code`, `catalog_delete_repair_code` — migration `20261214000004`, pgTAP 0056 (chưa chạy local).
- **DEC-248:** biểu giá mã **BG0001** (sequence `fee_code_seq`), `valid_from` / `valid_to`, RPC `catalog_add_fee_v2` / `catalog_update_fee` / `catalog_set_fee_active` / `catalog_delete_fee`, trigger `fee_lines_usable` (migration `20261214000003`, pgTAP 0055 — chưa chạy trên local).
- **DEC-247:** công tắc **Tự động TẠO file** (`edi_settings.auto_create`, RPC `edi_save_auto_create`, migration `20261214000001`, pgTAP 0054) — máy chủ tạo file mỗi giờ nhưng không gửi; chỉ dựng trong 15 phút đầu giờ khi file giờ đó chưa có.
- **Mẫu in (DEC-242):** `company_profile.print_formats` + RPC `catalog_update_print_formats` (migration `20261213000003`, pgTAP 0052).

1. **Build + deploy:** `npm run build:edge` (tạo `supabase/functions/edi-send/codeco.bundle.js` từ code app — test sẽ báo nếu quên), rồi `npx supabase functions deploy edi-send`.
2. **Mật khẩu SFTP** (không bao giờ vào app / database), 1 trong 2:
   `npx supabase secrets set EDI_MSK_SFTP_PASSWORD=…` hoặc `npx supabase secrets set EDI_MSK_SFTP_KEY="$(cat khoa_rieng)"`.
3. Trong app: Cài đặt chung → EDI Maersk → **Thiết lập SFTP** (máy chủ, cổng, tài khoản, thư mục) → **Thử kết nối** → tab **Tự động gửi** bật. Theo dõi file / gửi lại / **Đối chiếu**: Điều hành → EDI Maersk (DEC-243, DEC-244).
4. **SQL Editor**, chạy 1 lần (dùng 2 secret Vault `project_url` / `service_role_key` như lịch xóa ảnh ở trên) — chạy mỗi 5 phút (lúc xx:00 tạo file; các lần sau gửi lại file lỗi theo thời gian chờ):

   ```sql
   select cron.schedule('matran-edi-send', '*/5 * * * *', $$
     select net.http_post(
       url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/edi-send',
       headers := jsonb_build_object('Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key'), 'Content-Type', 'application/json'),
       body := jsonb_build_object('action', 'tick')
     );
   $$);
   ```

## Mật khẩu (DEC-153)

- App **luôn ghép `::matran`** vào cuối mật khẩu người dùng gõ trước khi gửi Supabase. Áp dụng cho đăng nhập, đổi mật khẩu, đặt lại.
- Hằng số nằm ở `supabase/functions/_shared/auth.ts` (`PASSWORD_SUFFIX`, `toAuthPassword`). Frontend phải dùng đúng hằng này.
- Đây không phải bí mật. Đổi hằng số thì mọi mật khẩu cũ sẽ không đăng nhập được.
