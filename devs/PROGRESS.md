# PROGRESS — Theo dõi tiến độ MATRAN DEPOT

> Agent cập nhật file này sau mỗi việc (skill `matran-docs-sync`). Bạn chỉ cần đọc mục A, B và F.

**▶ ĐIỂM DỪNG 2026-12-14 (tối) — BÀN GIAO PHIÊN SAU** (Claude Code, nhánh `develop`)

- **Staging (đã kiểm `migration list --linked`):** đã chạy đến `20261214000003` (biểu giá). **Còn chờ người dùng:** `20261214000004_repair_catalog_delete` (`npx supabase db push --remote`) + deploy lại `edi-send` (bản EDI nhanh — commit 106868f).
- **EDI tự động trên staging đã chạy** (2026-12-14 15:25): bật pg_net, 2 khóa Vault `project_url` / `service_role_key` (phải có tên), lịch `matran-edi-send` */5, máy chủ trả 200. Kiểm tra bằng `supabase/scripts/check_edi_setup.sql` (chỉ đọc). Hướng dẫn: `docs/EDI_SEND_SETUP.md`.
- **Xong hôm nay:** DEC-248 biểu giá (BG0001, thời gian, dừng / xóa) · DEC-249 quét QR hiện trường + hướng dẫn bộ phận kế · DEC-250 Sửa chữa thêm / sửa / xóa, tổ SC001, Excel 1 icon · DEC-251 đổi mật khẩu chính mình · Cài đặt chung 5 màn cùng khung + nút "+ Thêm" · hồ sơ cont tồn đầu kỳ 1 dòng (DEC-227 bổ sung) · sửa lỗi: hồ sơ bị bản tải cũ đè (Trả chứng từ), Mẫu in A5 / A4 bị bóp 350px, EDI Maersk không tải thiết lập đã lưu, biểu thức thiếu dấu gạch chéo ngược (mã BG, ô AGE) · EDI `codecoEvents` 4,1 s → 57 ms · bàn phím Giám định + · nút copy số cont · Giám định + cont tồn bãi (thời gian / ghi chú 1 dòng) · PWA `matran-v2`.
- **Chưa kiểm thử:** pgTAP 0055 / 0056 và bài thử tải `tests/load.edi.local.test.ts` (Supabase local chưa bật đủ — lệnh ở CHANGELOG); bàn phím Giám định + chưa thử trên điện thoại thật (chờ người dùng báo iPhone / Android).
- **Câu hỏi mở:** mẫu A5 / A4; hỏi Maersk tin OUT bù dùng mã HV- trong RFF+BN; Q-048 / Q-051.

**▶ ĐIỂM DỪNG 2026-12-13 (tối) — BÀN GIAO PHIÊN SAU** (Claude Code)

- **Trạng thái:** `develop` = GitHub, Vercel tự deploy. `npm test` 430 đạt, build đạt. **Staging CHƯA có 2 migration mới** — người dùng chạy: `migration up` local → `test db` (pgTAP **0052**, **0053**) → `npx supabase db push --remote`:
  - `20261213000003_print_formats` (DEC-242 Mẫu in)
  - `20261213000004_edi_send_gate` (DEC-244 D — chỉ gửi khi Tự động gửi bật / bấm Gửi)
  - Sau đó **`npx supabase functions deploy edi-send`** (bundle CODECO đã build lại — gom 30 ngày, lượt bù, OUT mỗi lần nâng).
- **Đã xong (chiều / tối 2026-12-13):**
  - **Bảng toàn app đồng bộ Tồn vỏ:** tiêu đề cột 1 kiểu, số cont `font-mono text-sm font-bold`, cỡ chữ gốc 12px; Văn phòng Cấp vỏ thêm cột Mã hồ sơ, tách Size / Type.
  - **`ScrollTable`** (chỉ danh sách cuộn, tiêu đề cột đứng yên, mép dưới = dòng phân trang, thanh cuộn mảnh navy): Tồn vỏ, Cấp vỏ, Báo giá, Phiếu thu, Trả chứng từ, EDI Đối chiếu. Tồn vỏ thu gọn cột Vị trí / Thanh toán (bảng 1640 → 1340px).
  - **Trả chứng từ (DEC-241):** Hạ vỏ hiện ngay khi Văn phòng thu phí xong; 1 icon việc đang chờ (vàng) / chứng từ tích xanh (lên đầu); thẻ 2 dòng; nút nhỏ 2 × 2 (`miniBtn`); tìm 7 số seri + 4–5 số cuối biển số; phân trang.
  - **DEC-242 Mẫu in** K80 / A5 / A4 cho 6 loại phiếu (Cài đặt chung → Mẫu in, chỉ Admin) — bố cục A5 / A4 là bản đầu, **chờ mẫu của người dùng**.
  - **DEC-243 Menu:** Danh mục chung → **Cài đặt chung**; Điều hành (luôn mở) = Bảng điều hành · Trả chứng từ · **EDI Maersk** (danh sách file); cài đặt EDI chỉ Admin.
  - **DEC-244 EDI đủ IN / OUT:** OUT mỗi lần nâng cont (đổi cont / hủy lệnh), gom 30 ngày + cảnh báo lượt quá 2 giờ, OUT bù khi hủy hồ sơ Hạ vỏ đã gửi, chỉ gửi khi bật / bấm Gửi, tab **Đối chiếu**. Q-052 / Q-054 / Q-055 đóng (Maersk không có tin hủy / sửa, không trả phản hồi). Giữ mốc IN = GATE IN OK, OUT = Xe nâng nâng (người dùng chốt, không tính từ Trả chứng từ). Chỉ gửi cont hãng MSK.
  - **DEC-245** cột Thanh toán: Tồn vỏ đổi tên, Báo cáo Hạ / Cấp vỏ hiển thị như Tồn vỏ (giữ Mã phiếu thu).
  - **DEC-246** thanh menu: nền `nav` đậm hơn, menu con dạng cây, mục đang mở thẻ trắng nổi.
- **Việc tiếp theo:**
  - Người dùng: 2 migration + deploy `edi-send` (trên) → secrets SFTP → **Thử kết nối** → lịch `matran-edi-send` → chạy song song (file tạo tay không tự gửi) → bật Tự động gửi + tắt EDI app cũ cùng lúc.
  - Agent (khi được đồng ý): `edi-send` bỏ qua dựng file khi file giờ đó đã có (tránh tải 30 ngày mỗi 5 phút).
  - Hỏi Maersk: tin OUT bù ghi mã HV- ở RFF+BN có được không; Q-048 (GRADE / DAM), Q-051 (giờ DTM).
  - Chờ người dùng: mẫu phiếu A5 / A4; cấp vỏ theo loại hay theo số cont; hồ sơ Lái xe mở rộng.

**▶ ĐIỂM DỪNG 2026-12-13 — BÀN GIAO PHIÊN SAU** (Claude Code)

- **Trạng thái:** `develop` = GitHub, Vercel tự deploy. `npm test` 414 đạt, build đạt. **Staging đủ migration đến `20261213000002`** (đã kiểm `migration list`).
- **Đã xong hôm nay:** DEC-238 vị trí 2 cấp Khu → Dãy (hiển thị ghi liền 📍A1 / KEGD1) · DEC-237 ảnh hồ sơ chỉ nhãn + PDF · DEC-239 phiếu EEIR K80 lộ trình gọn + QR to cuối phiếu (phiếu trả khách không QR) · Đã hạ vỏ chỉ cont chờ Văn phòng · Lịch sử nâng hạ lưu mọi tác nghiệp vị trí · Quét QR lọc 7 số seri · **EDI: đối chiếu xong file thật** (cấp sale `++8+4` + SALE…, 40DC/40HC = 4200, 45HC = 4500; Q-047 / Q-050 đóng) · **DEC-240 EDI gửi Maersk** giai đoạn 1 + 2 (màn 4 tab, bảng + RPC, Edge Function `edi-send`, bundle CODECO `npm run build:edge`) · Demo rải hạ / cấp 3 ngày + file EDI thử (khóa lưu v17).
- **Việc tiếp theo — EDI (checklist đầy đủ: `docs/EDI_SEND_SETUP.md` mục 4):** người dùng đã nhập thiết lập SFTP MSK ở app + **đã deploy `edi-send`** (2026-12-13) → còn: `secrets set EDI_MSK_SFTP_PASSWORD` · **Thử kết nối** (thư viện `ssh2-sftp-client` CHƯA kiểm trên Edge Function — lỗi thì đổi cách upload) · đặt lịch `cron.schedule('matran-edi-send', '*/5 * * * *', …)` · chạy song song 1–2 ngày · bật Tự động gửi + tắt EDI app cũ cùng lúc.
- **Chuyển production:** checklist `docs/PRODUCTION_CHECKLIST.md` (người dùng làm; staging giữ để thử).
- **Khác:** khai báo khu / dãy thật ở Danh mục → Vị trí (staging); chờ người dùng quyết: cấp vỏ theo loại (lấy cont trên cùng) hay theo số cont; hồ sơ Lái xe mở rộng; import tồn đầu kỳ thật.
- **Lưu ý:** build Windows chạy từ `D:/…`; agent bị chặn lệnh Supabase ghi; file `supabase/test-data/05_…sql` của người dùng — không commit.

**▶ ĐIỂM DỪNG 2026-12-12 — BÀN GIAO PHIÊN SAU** (Claude Code)

- **Trạng thái:** `develop` = GitHub, Vercel tự deploy. `npm test` 403 đạt, build đạt. **Staging CHƯA có 4 migration mới** — người dùng chạy theo thứ tự: `migration up` local → `test db` (pgTAP 0047–0049) → `npx supabase db push --remote`:
  - `20261212000001_correct_vessel_import` (sửa Số xe hồ sơ Nhập tàu)
  - `20261212000002_deferred_no_door_photo` (DEC-235)
  - `20261212000003_driver_role` (enum DRIVER — file riêng) → `20261212000004_driver_vessel_register` (DEC-236)
- **Đã xong hôm nay:**
  - **DEC-233** nhãn thời gian ghi rõ mốc; Phiếu thu tách Size | Type, thêm Hãng tàu.
  - **DEC-235** Giám định sau: hiện ngay Tình trạng vệ sinh → **LƯU HỒ SƠ** luôn, **không bắt buộc ảnh cửa** (service + RPC).
  - **DEC-236** Vai trò **Lái xe** (vai trò thứ 10): Admin gán xe (đầu kéo + rơ moóc) ở User - Role; màn mobile Lái xe → Nhập tàu đăng ký cont; Giám định Nhập tàu lấy số xe đăng ký (`services/driver.ts`). Hồ sơ lái xe lúc đầu chỉ tài khoản + xe — mở rộng sau.
  - **Mobile đồng bộ toàn app:** ô tìm `ContSearch` (1 kiểu, 7 số seri); thẻ danh sách `cardListCls / cardRowCls / cardLeadCls / cardLine1Cls / cardLine2Cls` (dòng 2 chữ mờ); **chỉ danh sách cuộn** (`mScreenCls / mScrollCls`, tiêu đề / tìm / lọc / phân trang đứng yên); thanh cuộn mảnh.
  - **Vệ sinh** + **M&R** có màn ngoài như Xe nâng (ô vuông + tìm nhanh 7 số): Vệ sinh = VỆ SINH | BÁO CÁO (`CleaningHome.tsx`); M&R = MNR LIST (chỉ chờ sửa chữa) | BÁO CÁO.
  - **Chọn nhiều cont** (chấm vàng → tích xanh, dòng tô xanh, 1 nút Chọn / Hủy chọn tất cả, thanh đáy Đã chọn n/N): Vệ sinh hoàn tất hàng loạt (`bulkCompleteCleaning`), Xe nâng MNR LIST hạ sửa chữa hàng loạt (`bulkPlaceRepair`); nút > mở thông tin (MNR: tình trạng / giờ công / trạng thái sửa chữa / Lưu bãi).
  - Giám định: Xuất tàu bỏ "Chờ xuất" + vị trí icon; Giám định sau thẻ liền + trang chi tiết riêng; Đã giám định cửa sổ ở giữa; Nhập tàu nhãn CHỜ NHẬP TÀU.
  - Hoàn tác theo yêu cầu: bản mobile DEC-234 (tích xanh + hỏi lại mọi nút) đã gỡ (`5e0a6d2`) — các thay đổi sau làm lại theo yêu cầu mới.
  - Sửa lỗi cũ: chế độ database chưa đọc người / thời gian giám định, hạ bãi của dòng Nhập tàu (`loadWorking.ts`).
- **Việc tiếp theo:**
  1. Người dùng chạy 4 migration (trên) + thử trên điện thoại thật: cuộn chỉ danh sách (iPhone), Lái xe đăng ký → Giám định Nhập tàu, Vệ sinh / MNR chọn nhiều, Giám định sau không ảnh.
  2. EDI gửi thật — chờ Q-046 / Q-047 / Q-050 / Q-053 (như phiên 2026-12-11).
  3. Import tồn đầu kỳ thật (DEC-227).
  4. Hồ sơ Lái xe mở rộng (quản lý / vận hành xe) — chờ người dùng mô tả.
- **Lưu ý:** Supabase local cổng **56322**; agent bị chặn lệnh Supabase / psql. File `supabase/test-data/05_ma_cedex_tu_app_giam_dinh_msk.sql` của người dùng — không commit. Build trên Windows: chạy từ đường dẫn `D:/…` (chữ ổ đĩa hoa) — `/d/…` làm Vite lỗi "No matching HTML proxy".

**▶ ĐIỂM DỪNG 2026-12-11 — BÀN GIAO PHIÊN SAU** (Claude Code)

- **Trạng thái:** `develop` = GitHub (`657746f`), Vercel đã deploy. **Staging đủ migration đến `20261211000003`** (đã kiểm `migration list --linked`). pgTAP local 555 test đạt (người dùng chạy). `npm test` 388 đạt, build đạt.
- **Đã xong hôm nay:**
  - **DEC-229** Hủy lệnh Cấp vỏ / hồ sơ Hạ vỏ đã thanh toán + phiếu hoàn **PHT-** (`cancellation.ts`, `CancelPaidModal` ở Trả chứng từ, bảng `refunds`, migration 20261211000001 + 000002).
  - **DEC-231** Sửa sai hồ sơ (`correction.ts`, nút ở Hồ sơ container, `CorrectInfoModal`, migration 20261211000003).
  - **DEC-230** Báo cáo Văn phòng → tab **CÔNG NỢ TTS** + **ĐỐI SOÁT TIỀN** (`finance.ts`, `FinanceReports.tsx`, không migration).
  - **DEC-232** EDI CODECO chạy thử: gate-in Nhập tàu, gate-in lại (`TRA_LAI`) khi hủy lệnh / đổi cont, bỏ tồn đầu kỳ + hồ sơ hủy, không tạo file rỗng, Văn phòng mở được. DAM / GRADE giữ theo file app cũ.
  - Tối ưu giao diện 5 tab (màu token DEC-145), test chặn mọi màu Tailwind cũ, `noUnusedLocals`, `.gitattributes`.
- **Việc tiếp theo (theo thứ tự):**
  1. Người dùng thử trên staging: hủy lệnh đã thu TT → PHT- + nhãn ĐÃ HOÀN; sửa sai hồ sơ; 2 tab báo cáo mới.
  2. **EDI gửi thật** — CHỜ người dùng gửi: Q-046 đặc tả ITG14, **Q-047 bảng mã ISO Maersk**, Q-050 chỗ ghi Sale code (file mẫu cấp sale), Q-053 thông số SFTP (người dùng tự nhập vào `supabase secrets`, không đưa agent). Khi có: Edge Function gửi mỗi giờ + lưu trạng thái đã gửi + đưa lượt nhập muộn vào file giờ kế tiếp (Q-055).
  3. **Import tồn đầu kỳ thật** (DEC-227): người dùng nhập Danh mục thật → xuất Excel phần mềm cũ theo file mẫu 10 cột → import thử staging → đối chiếu.
  4. Nhỏ, chưa làm: dòng riêng "HOÀN TIỀN PHT-" trong bảng LỊCH SỬ HỒ SƠ; số PHT- ở chế độ database hiện số tạm của app tới khi tải lại.
- **Lưu ý môi trường:** Supabase local chạy ở cổng **56322** (Windows giữ 54322) → lệnh có `--db-url "postgresql://postgres:postgres@127.0.0.1:56322/postgres"`. Agent **bị chặn** chạy lệnh Supabase / psql — người dùng tự chạy `migration up` / `test db` / `db push --remote`. File `supabase/test-data/05_ma_cedex_tu_app_giam_dinh_msk.sql` là của người dùng (đang sửa dở) — không commit. Refactor: tách `depotOperations.ts` dần theo mảng khi sửa mảng đó (chưa tách lớn trước go-live).

**▶ ĐIỂM DỪNG 2026-12-09 (2)** (Claude Code): staging **đã có đủ migration** đến `20261209000002` (db push "up to date"); pgTAP local 541 test — sửa 0016 (báo động nhầm tên bảng `staff_password_baseline`) + 0027 (theo DEC-228 đổi size). Giao diện: Báo giá khung mở rộng sang trái che cột Trạng thái (`DetailDrawer coverFrom`); Văn phòng Hạ vỏ hàng chờ rộng vừa nội dung, Hồ sơ chiếm phần còn lại; bảng AEMS tên Repair Code xuống dòng phụ. Đảo chuyển hiện cont tồn đầu kỳ chưa có vị trí; Báo cáo nhãn TỒN ĐẦU KỲ. Dọn code (noUnusedLocals), `.gitattributes`. Test 376 pass, build pass. Hướng refactor: tách `depotOperations.ts` dần theo mảng khi sửa mảng đó (không tách lớn trước khi chạy thật).

**▶ ĐIỂM DỪNG 2026-12-09** (Claude Code): **DEC-228 Giám định sau** — nhãn CHỜ GIÁM ĐỊNH (xanh / vàng theo vị trí), TIẾP TỤC GIÁM ĐỊNH mở thẳng màn chụp ảnh, SIZE đổi được, chưa hạ kệ vẫn giám định được. **Chờ người dùng db push staging 3 migration: `20261208000003_opening_stock`, `20261209000001_rack_survey_size`, `20261209000002_rack_inspect_before_place`** (chưa chạy thử local — lệnh Supabase bị chặn quyền; chạy `npx supabase test db` trước). Test 374 pass, build pass.

**▶ ĐIỂM DỪNG 2026-12-08 (2)** (Claude Code): **DEC-227 Import tồn vỏ đầu kỳ** (Q-044 đã chốt) — Danh mục chung → Import tồn đầu kỳ (chỉ Admin), Tồn vỏ sửa AGE + xếp vị trí cont tồn đầu kỳ. **Migration `20261208000003_opening_stock` + pgTAP `0044` CHƯA chạy thử local** (lệnh bị chặn quyền) → người dùng chạy `npx supabase test db` rồi db push staging. Việc tiếp: người dùng nhập Danh mục thật (hãng, Size/Type, Phân loại) → xuất Excel phần mềm cũ theo file mẫu → import thử staging → đối chiếu.

**▶ ĐIỂM DỪNG 2026-12-08** (Claude Code): **DEC-226** Danh mục Vị trí Thêm – Sửa – Xóa + Mã tự sinh V1001… + Mã Vị trí sửa được (toàn app; **migration `20261208000001_yard_block_update` + `20261208000002_yard_block_codes` chờ người dùng db push TRƯỚC khi deploy** — chưa chạy thử local vì Docker tắt); Demo dùng BLOCK-AV / DAMAGE / GD / SC + tài khoản TCB (bấm Xóa / Nạp dữ liệu Demo để thấy). Sửa lỗi: khung xem Mobile trên PC (vercel.json cho nhúng cùng tên miền) + iPhone màn bị cắt (hiệu ứng chuyển màn chỉ opacity). Giám định → Hạ vỏ → Đã giám định — chi tiết khi bấm dòng làm lại gọn, đủ thông tin (ô có nhãn), thay ảnh cửa cont bằng **Hồ sơ ảnh giám định** (PDF). Commit `f7e6576` trên `develop` (chưa push). Không migration. Chưa có test riêng cho cửa sổ chi tiết.

**▶ KIỂM TOÁN BẢO MẬT 2026-12-07** — `docs/SECURITY/01 → 06`. Đã sửa SEC-001 (CRITICAL: nhân viên khóa được Admin qua view `staff_directory`), SEC-002 (HIGH: đọc nhật ký xuyên RLS qua partition), SEC-003/004 bằng migration **`20261207000001_security_hardening`** (+ pgTAP `0037`) ; SEC-005 (bắt đổi mật khẩu lần đầu kiểm ở database, DEC-222) bằng **`20261207000002_force_password_change`** (+ pgTAP `0038`) — **chờ người dùng `db push` 2 migration lên staging rồi production + deploy lại Edge Function `admin-create-staff` / `admin-reset-password`**. SEC-006: mật khẩu mới ≥ 6 ký tự. SEC-007: `jspdf` 4.2.1, `dompurify` 3.5.1 (0 critical / high). `vercel.json` header bảo mật.

**▶ ĐIỂM DỪNG 2026-12-07 — ĐỌC ĐẦU TIÊN** (Claude Code):
- **Nhánh / commit:** `develop` đã push tới `7d548a6` (Vercel `https://matrandepot.vercel.app/?demo=1`). Database staging đã `db push` đủ tới **`20261206000003_container_events`** — không có migration chờ.
- **Đã làm 06–07/12:**
  - **DEC-219** danh mục chuẩn 4 cột Mã | Tên viết tắt | Tên đầy đủ | Mô tả (mã tự sinh HT/KH/SZ/TY/PL, `StandardCatalogTable`); nhãn **NT / XT** cho Nhập / Xuất tàu.
  - Font như MNR-V3 (Be Vietnam Pro + JetBrains Mono, số 0 có chấm); Tồn vỏ cột Thanh toán chữ đen, TTS chỉ "TTS"; Báo giá / M&R màu đồng bộ Tồn vỏ.
  - Mobile: bỏ nút ☰ (chỉ thanh bộ phận); Giám định màn ô vuông mọi cỡ màn; danh sách chờ 20 / trang, việc chờ lâu lên đầu; Đảo chuyển bấm cont xem lịch sử vị trí. **Đã gỡ** bản lùi nội dung 76px (gây lệch màn) — thanh bộ phận nổi đè, bấm "‹" để ẩn.
  - **DEC-220** giám định cont tồn bãi = gộp hồ sơ cũ (ảnh + kết quả); ô tìm Giám định có kết quả **TỒN BÃI** → màn hiện thẻ thông tin bãi + nút TIẾP TỤC (không chọn hãng / movetype / tiến trình). Cont tồn bãi không chọn giám định sau.
  - **DEC-221** Tồn vỏ DAMAGE → AV bắt buộc lý do (`yard_set_condition_av`); mọi cập nhật cont trong bãi ghi `container_events` → hiện trong hồ sơ.
  - Cont đã lập lệnh cấp mà giám định ra DAMAGE → vẫn DAMAGE + PHÁT SINH CẤP VỎ, chặn xuất, Văn phòng đổi cont. Cont vừa cấp ra (GATE_OUT_OK, chưa trả chứng từ) chụp Hạ vỏ lại → gộp hồ sơ cũ, DAMAGE → chặn trả chứng từ. Đổi cont chỉ chọn cont AV. Thiết kế lại màn Đổi container.
  - Thử tải 4.000 cont tồn / ~270k lượt (kết quả ở `docs/SO_TAY_VAN_HANH.md` mục 8); sổ tay vận hành `docs/SO_TAY_VAN_HANH.md`.
- **Kiểm thử:** vitest 359 pass, build PASS, pgTAP 457 pass (local). Chụp màn Demo bằng Chrome headless. **Chưa thử:** chụp ảnh + lưu sau TIẾP TỤC (giám định cont tồn bãi) trên điện thoại / database thật.
- **Chú ý lần sau:**
  1. Supabase local: tạm đổi port 543xx → 545xx trong `supabase/config.toml` + `supabase/.temp/rest-version` → v16.6; **luôn khôi phục, không commit config.toml**. Tắt Docker sau khi xong.
  2. Migration mới → giữ commit, người dùng `db push --linked` + kiểm `migration list --linked`, rồi mới push develop.
  3. Lệnh cấp chưa trả chứng từ chỉ tải 30 ngày (`loadWorking.ts`) — đừng bỏ giới hạn (mở app từng lên 1,1 GB).
- **Việc còn lại:** (1) script chuyển ảnh năm cũ sang kho lưu trữ + app đọc ảnh kho lưu trữ (trước 11/2027 — sổ tay); (2) giảm tải mở app cho màn hiện trường (chỉ tải cột cần); (3) chờ chốt: chuẩn 4 cột cho Vị trí bãi / Biểu giá / Tổ-bậc sửa chữa / CEDEX; (4) câu hỏi mở Cấp vỏ chuyển khoản đang chờ (mục dưới); (5) SePay; (6) khi ổn → PR `develop` → `main`.

**▶ ĐIỂM DỪNG 2026-12-06** (Claude Code):
- **Đã làm 06/12** (DEC-217, DEC-218, sửa DEC-214; `develop` đã push, Vercel build develop):
  - Mở app nhanh hơn: phiên đọc tại máy, danh mục + dữ liệu làm việc + mốc giờ tải song song, bớt lượt chờ khi tải hồ sơ liên quan.
  - Link **`?demo=1`** (Vercel / localhost) mở bản Demo đủ dữ liệu test, không đụng database (tắt khi `VITE_APP_ENV=production`).
  - Xe nâng + Giám định **tìm cont rồi làm**: ô 7 số → gợi ý việc → bấm mở thẳng màn tác nghiệp (Nhập / Xuất tàu chọn sẵn cont; Xe nâng hiện Ghi chú, báo cont nhập tàu chưa giám định).
  - **DEC-217** trạng thái cont đồng nhất (`ConditionBadge`: AV xanh, DAMAGE đỏ, W-SURVEY vàng).
  - **DEC-218** hồ sơ ảnh giám định = vài ảnh lẻ No damage + … + **icon PDF** (`inspectionPdf.ts`, như app giamdinhMTD, tạo khi bấm); Cấp vỏ hiện Thông tin hình ảnh Gate in + Sửa chữa dạng PDF.
  - **DEC-214 bỏ 4 ảnh bắt buộc**: ảnh không hư đầu tiên = ảnh mặt cửa; Giám định sau có khung Ảnh mặt cửa. Tiến trình giám định: GIÁM ĐỊNH LUÔN / GIÁM ĐỊNH SAU. Phân loại S/M/K/E/Q + nút Ý nghĩa (SQL `supabase/test-data/06_phan_loai_msk.sql` — **người dùng chạy** cho staging).
  - Mobile: thanh bộ phận nổi kiểu mới, icon Vệ sinh giọt nước; Nhập / Xuất tàu thẻ tàu gọn; M&R lọc trạng thái + thời gian (Hôm nay); `CompactSelect`.
  - Văn phòng PC: Hạ vỏ hàng chờ gọn + khu tác nghiệp rộng; Cấp vỏ bỏ danh sách chờ thanh toán (chỉ khung của lệnh vừa lập), phân trang danh sách sẵn sàng; Tài chính chi tiết phiếu thu gọn; Tồn vỏ: dòng có ghi chú nền vàng nhạt, ghi chú chữ đỏ IN HOA, bỏ cột Mã phiếu thu → Phương thức thanh toán + nút mở chứng từ, thanh toán chưa có hiện "-".
- **Database:** không có migration mới từ 05/12 tối (vẫn tới `20261205000005`). Chỉ cần chạy SQL 06 (phân loại MSK) nếu muốn staging giống Demo.
- **Kiểm thử:** vitest 344 pass / 14 bỏ qua, build PASS; chụp màn hình Demo bằng Chrome headless. **Chưa thử trên điện thoại / camera / database thật** cho các màn mới; ảnh Demo là ảnh giả nên PDF / ảnh nhỏ trống.
- **Câu hỏi mở:** Cấp vỏ chuyển khoản đang chờ — nếu đóng khung / rời màn thì chưa có chỗ mở lại lệnh (chọn: khóa không cho rời hay có nút mở lại).
- **Kế hoạch:** anh em test bản Demo (`https://matrandepot.vercel.app/?demo=1`) → gom góp ý; thử thật trên database staging; danh sách chờ Vệ sinh sang thẻ + Pager; nối SePay; khi ổn → PR `develop` → `main`.

**▶ ĐIỂM DỪNG 2026-12-05 (TỐI)** (Claude Code):
- **Đã làm hôm nay** (DEC-208 → DEC-216, `develop` đã push, Vercel `matrandepot.vercel.app` build develop): giám định theo app giamdinhMTD (camera, số cont 4+7 + QUÉT bên phải, 5 bước CEDEX, mọi hãng chụp ảnh thực tế); QR VietQR; **sắp xếp lại app** (DEC-212: Điều hành, ô tìm số cont đầu trang, nhóm M&R, Tài chính); nhãn **W-SURVEY**, chứng từ giao khách gọn (DEC-213); **Hạ vỏ 4 ảnh không hư bắt buộc** — 1 nút CHỤP ẢNH, camera hướng dẫn Mặt cửa → Trong cont → 2 vách (DEC-214); **Xe nâng MNR LIST / CHỜ HẠ SC** (DEC-215); **ảnh cấp vỏ bật theo hãng tàu** ở Danh mục → Hãng tàu (DEC-216).
- **Mobile (chỉ hiện trường):** thanh bộ phận dọc sát trái ẩn / hiện được (Giám định | Xe nâng | Vệ sinh | M&R); Văn phòng / Tài chính / Báo giá / Điều hành chỉ PC. Màn ô vuông + icon tác nghiệp chung (`OpIcons`), nút + 1 vị trí (`fabCls`), danh sách thẻ 2–3 dòng, **phân trang `Pager` gọn dính đáy trên dòng By MT**. Giám định: Hạ vỏ (Đã giám định — lọc thời gian mặc định Hôm nay, nút Excel icon trên thanh tiêu đề | Giám định sau) / Cấp vỏ (ô tìm + Danh sách chờ chụp, không có +). Xe nâng: + → Đảo chuyển (lịch sử đảo chuyển dạng thẻ). M&R: Danh sách M&R + nghiệm thu theo MNR-V3. Máy tính có nút **Web | Mobile** xem thử khung điện thoại.
- **Database staging:** đã `db push` đủ tới **`20261205000005`** (kiểm tra `migration list` 05/12 tối — local = remote). Không có migration chờ.
- **Kiểm thử:** vitest **340 pass / 14 bỏ qua**, build PASS; chụp màn hình bản Demo khổ 390×844 bằng Chrome headless (script ở scratchpad, không commit). **Chưa thử trên điện thoại thật / camera thật / database thật** cho các màn mới; pgTAP chưa chạy cho `20261205000005`.
- **Chú ý:** (1) Cột mới database → phải `db push` TRƯỚC khi push develop (app đọc cột mới). (2) Ô tìm 7 số (Đảo chuyển, Cấp vỏ, MNR) dùng bàn phím số → không gõ được chữ tiếp đầu ngữ. (3) iPhone Safari có thể không tự bật bàn phím khi mở màn (con trỏ đã ở ô). (4) Hạ sửa chữa = đảo chuyển có ghi chú `HẠ SỬA CHỮA` — bắt buộc chọn vị trí (hỏi lại nếu người dùng muốn chỉ xác nhận). (5) `MobileFieldNav` cũ đã bỏ; thanh dọc là `MobileTabBar`.
- **Kế hoạch tiếp:** người dùng thử trên điện thoại (Giám định Hạ vỏ 4 ảnh + camera hướng dẫn, Cấp vỏ, MNR LIST, nghiệm thu M&R, Đảo chuyển) → sửa theo ảnh chụp; danh sách chờ Vệ sinh / Xe nâng Hạ-Cấp / Tàu chuyển sang thẻ + `Pager`; thêm Excel cho các màn mobile khác nếu cần; nối SePay / API ngân hàng (Q-032); khi ổn → PR `develop` → `main` + database production.

**▶ ĐIỂM BẮT ĐẦU MỚI 2026-12-05 (sáng):**
- Database cũ `matran-test` **bỏ**. Database test mới **`matrandepot - staging`** (`mfyrbxkvnlewoxuvajie`): đã `db push` đủ 40/40 migration (tới `20261128000001`), deploy 3 Edge Function, tạo Admin (`admin`, email liên hệ ghi ở `staff.email`).
- Nhánh làm việc: **`develop`** (tạo từ `main` `8b2844e`). Mỗi việc nhánh `agent/claude/<việc>` → PR vào **`develop`**. Sau test xong mới merge `develop` → `main` + dựng database production riêng.
- Hướng dẫn nối database / Vercel: `docs/HUONG_DAN_DB_DEVELOP.md`. Kiểm thử 05/12: vitest 306 pass / 14 bỏ qua, build PASS.
- Việc tồn từ 02/11 vẫn giữ (khối "BÀN GIAO 2026-11-02" ở mục I.5): migration DEC-199, CEDEX hư bên thứ 3 (DEC-200), tab eEIR, OT1–OT3, ảnh đính kèm Báo giá. Người dùng còn phải nhập Excel MÃ SỬA CHỮA + MÃ VỊ TRÍ / MÃ HƯ HỎNG MSK vào database mới.
> Ký hiệu: ✅ Xong • 🔄 Đang làm • ⏸ Chờ bạn • ⏳ Chưa làm • ❌ Lỗi

Cập nhật lần cuối: 2026-11-02 (tối) — DEC-206 **CODE CEDEX** • DEC-207 **Báo giá AEMS** (chỉ Approved mới sửa) • kiến trúc **nhiều hãng tàu** `src/services/carriers/` • CURRENT MOVE trên màn Giám định • sửa lỗi nhập Excel DR373 (làm tròn 2 số lẻ) • Báo giá AEMS: Repair Code gõ số + gợi ý, tự điền giờ / vật liệu • trước đó: DEC-204, W-SURVEY → GIÁM ĐỊNH SAU, DEC-205 PWA, script reset dữ liệu. **Đọc I.5 → các khối "▶ BÀN GIAO 2026-11-02"** — Claude Code
Trạng thái chung (cập nhật 2026-10-27): **GĐ 4 Database ĐANG LÀM** trên nhánh **`agent/claude/p4-database`** (DEC-149 → DEC-153, đã push): Supabase Singapore; thiết kế `docs/DATABASE_SCHEMA.md` đã duyệt; **toàn bộ migration (5 bước + app_support + đồng bộ) + Edge Function xong, chạy thử trên Supabase local (Docker) — pgTAP 180/180, Edge Function 16/16**; **nối app với database N1 → N8 xong phần code** (docs/APP_DB_INTEGRATION.md): đăng nhập, ghi qua hàng chờ RPC, báo cáo theo khoảng lọc (DEC-157), dữ liệu làm việc 7 ngày + chỉ tải phần thay đổi + báo mất mạng (DEC-158), ảnh giữ 2 tháng (DEC-159), Nhập tàu không chụp ảnh (DEC-156) — chạy thật toàn luồng trên local pass; **tiếp theo: bạn thử tay toàn bộ trên database → reset → import tồn vỏ ban đầu (Q-044)**. Bản Demo trước database lưu ở tag `demo-truoc-database-2026-10-26` / nhánh `backup/demo-truoc-database`. — Trước đó: nhánh **`agent/claude/ui-design-v2`** (chứa toàn bộ `agent/claude/p4-prep-xlsx` + DEC-142 → **DEC-148**), **đã push đầy đủ lên GitHub 2026-10-26**, chưa merge vào `main`. Ngày 26/10 (tối): **giao diện mới v2** navy + Be Vietnam Pro, chuẩn ở `docs/DESIGN_SYSTEM.md` (145); bảng chi tiết tàu không gộp cột (146); **W-SURVEY (LÊN KỆ)** + giám định bổ sung trên kệ (147); **dữ liệu test** MSK / 10 khách / công ty MATRAN / biểu giá mới + danh sách lớn (148); hoàn tác đăng nhập Demo, quy tắc tài khoản để GĐ 4 (143, 144). Ngày 25/10: phiếu thu TT / TTR / TTS + mã `PT-TT-` / `PT-TTR-` (097 → 100, 103); Tồn vỏ cột Hình thức TT + MÃ PHIẾU THU có link (099, 104, 105); lọc nhanh thời gian (102); Phiếu thu bỏ chứng từ (107); **dữ liệu test đầy đủ + nút Nạp / Xóa dữ liệu** (106, 108); **Hạ kệ giám định** (109); **Xem trước chứng từ** (110); **xuất hóa đơn từ phiếu thu**: mã bảo mật 12 ký tự, trang khách `#/hoa-don`, trạng thái CHƯA / YÊU CẦU / ĐÃ XHD, **thêm lại vai trò Kế toán**, người thu tiền luôn là nhân viên (111 → 114); **Đảo chuyển mobile 2 dòng**, bỏ ghi chú tác nghiệp (115, 116); **ô nhập mobile chữ 16px** (không tự phóng to vỡ khung — 116); **mọi mã có hồ sơ đều là link, cùng kiểu Mã hồ sơ** (117, 118). Ngày 26/10: **bỏ mã CT-** (số chứng từ = mã hồ sơ — 119); **Góp ý** (nút góc phải + Báo cáo → Góp ý chỉ Admin — 120, 123); phiếu thu trả trước **một mã PT-TTR-** (bỏ PTT- — 124), cột Mã hồ sơ chỉ tóm tắt (121, 122), **hóa đơn theo từng lượt, khách tự gộp** (130); **chọn vị trí từng bước** (125); báo cáo Hạ / Cấp vỏ có Thanh toán + Mã phiếu thu, bỏ ký hiệu (126, 127); Tồn vỏ Phân loại / AGE / Tiến độ, **mỗi cont 1 dòng**, Excel khớp màn hình (128, 129, 132); **Xuất tàu tự khóa + ghi chú, duyệt tàu khi chưa đủ** (131). Ngày 24/10 (phiên 2): EEIR Nhập / Xuất tàu (081); form Giám định dùng chung (UI-02); **vị trí theo cấu hình Block, chỉ chặn trùng khi đủ 4 phần** (082, 087); nhãn + ô tác nghiệp ở Vệ sinh / Xe nâng, số cont thẳng cột (083, 085, 089); **Báo giá**: bảng như Tồn vỏ, 2 bước cập nhật → xác nhận, hàng loạt (084, 086, 088); **Đảo chuyển** gọn: ô trạng thái, vị trí thẳng cột, tiến độ, ghi chú (090 → 096); **khách hàng gõ tay + gợi ý** (093). Tư vấn database: `docs/DATABASE_PLATFORM_ADVICE.md`.

**Điểm dừng 2026-11-02 (tối):** nhánh **`agent/claude/perf-large-data`** (đã push — chứa DEC-175 → **DEC-207** + sửa GOUT-002 + lỗi DR373; **1 PR duy nhất** → `main`). Migration mới nhất **`20261128000001`** (thêm từ lần trước: `20261125000001` rack_survey, `20261126000001` deferred_label, `20261127000001` cedex_catalog, `20261128000001` aems_quotation) — người dùng tự `npx supabase migration list --linked` rồi `npx supabase db push --linked`. Sau đó nhập Excel MÃ SỬA CHỮA + MÃ HƯ HỎNG cho MSK (Danh mục chung → Sửa chữa → CODE CEDEX).
**Lưu ý phiên sau:** (1) **Hãng tàu:** code riêng hãng chỉ trong `src/services/carriers/<hãng>/`, nghiệp vụ chung hỏi `carriers/registry.ts` (`carrierUses` / `linesWith` / `carrierBookingProblem`) — sơ đồ + các bước thêm hãng ở `docs/PROJECT_STRUCTURE.md` mục 5–6; thêm / chuyển file phải cập nhật mục 5. (2) **Báo giá MSK = AEMS** (`AemsQuoteForm`, `services/aemsQuotation.ts`, tính ở `carriers/maersk/aems.ts`; database tính lại ở `save_aems_quotation`): Preparation đọc khoảng giờ từ tên mã PREPARATION, đơn giá giờ = mã "Man hour rate"; chỉ Approved mới sang Sửa chữa (service + trigger). OT1–OT3, Part cost, API AEMS: **chưa làm**. (3) NHẬP EXCEL mã sửa chữa làm tròn 2 số lẻ như Excel hiển thị (báo dòng làm tròn). Form AEMS: Repair Code là ô gõ + `datalist` gợi ý theo Mode (bỏ mã giờ công / PREPARATION), gõ đúng mã → điền Man Hrs/pc + Material cost/pc. MÃ VỊ TRÍ / MÃ HƯ HỎNG MSK: **người dùng tự nhập** ở Danh mục (agent không tự nạp; mã vị trí = ô lưới CEDEX đã đủ, mã hư hỏng thêm dần). (4) W-SURVEY chỉ là mã dữ liệu — hiển thị qua `conditionLabel` (GIÁM ĐỊNH SAU). (5) PWA: `public/sw.js` không lưu dữ liệu Supabase. (6) eEIR: chưa có khóa → chưa gửi (`docs/EDI_MAERSK.md` mục 22). (7) Reset dữ liệu thử: `supabase/scripts/reset_operational_data.sql` (người dùng tự chạy; bảng tác nghiệp mới phải thêm vào script). (8) Docker chỉ bật khi sửa migration, xong `npx supabase stop --no-backup`; không tự push GitHub.
Điểm dừng cũ 2026-10-31: DEC-202 + GOUT-002.
Kiểm thử mới nhất (2026-11-02 tối): `tsc` + `vite build` PASS • vitest **306 pass / 14 bỏ qua** (gồm Repair Code gợi ý) • pgTAP **401/401** + chạy thật **5/5** (local, đã tắt + xóa dữ liệu) • **chưa thử trên database thật** DEC-195 → DEC-207; **chưa thử trên điện thoại / trình duyệt**: Giám định Hạ vỏ mới, giám định trên kệ eEIR, cài PWA, CODE CEDEX nhập Excel thật (đã sửa lỗi DR373), Báo giá AEMS.
Kiểm thử 2026-10-31: vitest 261 pass • pgTAP 345/345.
Kiểm thử cũ (2026-10-27): `npm test` **163 pass, 3 bỏ qua** (test chạy thật cần Supabase local — chạy riêng: pass) • `npm run build` **PASS** • pgTAP 180/180, Edge Function 16/16 (local) • đo tốc độ 45.000 lượt: mở app 6,8 giây, đồng bộ ~2 KB • chưa thử tay trên trình duyệt ở chế độ database.

## A. CẦN BẠN QUYẾT ĐỊNH
| # | Nội dung | Ảnh hưởng |
|---|---|---|
| 0 | ~~DEC-219 chờ db push~~ — đã db push + push develop (07/12). Còn cần chốt: có áp chuẩn 4 cột cho Vị trí bãi / Biểu giá / Tổ - bậc sửa chữa / CEDEX không | Danh mục |
| 1 | Nhánh **`agent/claude/ui-design-v2`** **đã push đầy đủ** (DEC-050 → DEC-148, 2026-10-26 — bao gồm cả `p4-prep-xlsx`). **Thử trên trình duyệt + in giấy thật** (mục F → F5) rồi tạo Pull Request merge vào `main` | https://github.com/manhtuyen1111/MATRANDEPOT/pull/new/agent/claude/ui-design-v2 |
| 1a | ~~Sửa tên hạng mục vệ sinh trong dữ liệu test~~ — đã sửa 2026-10-27 (người dùng đồng ý) | — |
| 1b | ~~Q-042~~ — đã chốt: W-SURVEY không cấp vỏ (DEC-150) | — |
| 1c | ~~Tên khách test / phí rác cont 40~~ — đóng 2026-10-28: danh mục do người dùng tự tạo, **agent không hỏi lại nội dung danh mục** | — |
| 2 | ~~OPEN-003~~ — chốt 2026-10-28: **giữ bộ trạng thái hiện tại** (`docs/STATUS_CATALOG.md`), cần thì bổ sung sau | — |
| 3 | ~~OPEN-008~~ — chốt 2026-10-28: **giữ chặn hủy** lệnh đã thu phí, cần thì bổ sung sau | — |
| 4 | OPEN-004 còn lại: ai được hủy Hạ vỏ / Cấp vỏ đã hoàn tất; Quản lý có làm thay Báo giá / Sửa chữa không | Quyền hủy, ngoại lệ |
| 5 | Điểm A.5 đã xác nhận 2026-10-24 (a, b, d, e đúng; f đã làm — DEC-081). **Còn (c)**: sắp xếp danh sách tàu theo size trước (20 → 40) rồi số cont A→Z — đúng chưa? | Đổi được nhanh nếu bạn muốn khác |
| 6 | **Nền tảng database (Q-040)**: đề xuất **Supabase vùng Singapore, gói Pro + PITR, 3 môi trường dev / staging / production**; hỏi pháp chế có bắt buộc lưu dữ liệu tại Việt Nam không (nếu có → Postgres trên cloud VN, lược đồ dùng lại được). **Sao lưu (Q-039)**: PITR 7 ngày + dump mã hóa hằng đêm ra kho ngoài + diễn tập khôi phục mỗi quý. Còn Q-037 (ảnh), Q-038 (số người dùng cùng lúc) | ⏸ **Tạm hoãn theo quyết định 2026-10-25** — trả lời khi muốn mở GĐ 4. Chi tiết `docs/DATABASE_PLATFORM_ADVICE.md` |

## B. VIỆC TIẾP THEO (đề xuất theo thứ tự)
| Mã | Việc | Giao cho | Ghi chú |
|---|---|---|---|
| P3-T | Bạn chạy `npm run dev`, thử các luồng ở mục F + F2 (**Tồn vỏ hàng loạt, Nhập / Xuất tàu, in EEIR + phiếu thu A4, phiếu thu trước, chi tiết trượt phải**), **in thử giấy thật**, báo lỗi | Bạn | Agent chưa thử được trên trình duyệt |
| P4-01 | Viết lại schema Supabase (bảng, bộ đếm mã, RLS, **index theo bộ lọc, phân trang con trỏ, partition nhật ký**) | Claude Code | ⏸ **Tạm hoãn (2026-10-25)** — người dùng test Demo trước; khi mở lại chờ A.2 (trạng thái) + A.6 (nền tảng); làm theo DEC-066 (DATABASE_CONTRACT mục 10) + DATABASE_PLATFORM_ADVICE (11 tình huống vận hành) |
| P4-02 | RPC Hạ vỏ + thanh toán + pgTAP | Claude Code | Sau P4-01 |
| P7-DB | Bảng `vessel_lists` / `vessel_list_items` + RPC Nhập tàu / Xuất tàu (DATABASE_CONTRACT mục 8) | Claude Code | Làm cùng P4-01 |
| UI-01 | Rà soát giao diện mobile các màn hiện trường | Antigravity | Không đụng `src/services/` |
| DB-OPS | Dựng staging, tác vụ dump hằng đêm ra kho ngoài, diễn tập khôi phục lần đầu | Bạn + Claude Code | Sau khi chốt A.6; agent chỉ viết script / hướng dẫn, bạn tạo project và giữ khóa |

## C. LOGIC ĐÃ CHỐT (tóm tắt — chi tiết ở `docs/DECISIONS.md`)
| Chủ đề | Quy tắc | DEC |
|---|---|---|
| Vai trò | **8 vai trò**: Giám định, Văn phòng, Xe nâng, Vệ sinh, Báo giá, Quản lý, Admin, Sửa chữa. Bỏ Kế toán (Văn phòng thay), nhân viên cổng/hiện trường = Giám định, **bỏ QC Sửa chữa** | 045, 047, 049 |
| Menu | Mỗi vai trò chỉ thấy màn của mình; Văn phòng / Quản lý thấy khối văn phòng, báo cáo, danh mục (xem); Admin thấy tất cả | 045 |
| User | Danh mục chung → User - Phân quyền (Admin): thêm, sửa vai trò, khóa; luôn còn ≥ 1 Admin | 045 |
| Hạ vỏ | Giám định (mobile; được xóa hồ sơ khi Văn phòng chưa thao tác) → Văn phòng (số cont trùng Tồn vỏ bị chặn ngay khi nhập; SĐT lái xe, khách hàng, chi phí từ biểu giá, TTT/TTS/TTTT) → GATE IN OK → (Vệ sinh nếu có) → Xe nâng hạ vỏ → **Văn phòng trả chứng từ** (in EEIR + phiếu thu) | 020–025, 052, 059, 060 |
| Phiếu K80 | Thông tin chung ở đầu → LỘ TRÌNH các bước (ô ☐ tích tay) → QR; lái xe đi theo thứ tự, quét mã tại từng bộ phận; Văn phòng → Trả chứng từ: 1 ô quét chung, danh sách chờ chia **2 cột HẠ VỎ / CẤP VỎ** (có số lượt) | 052, 064 |
| Thanh toán | **TT — TRỰC TIẾP** (đứng đầu, chọn sẵn) / **TTR — TRẢ TRƯỚC** / **TTS — THANH TOÁN SAU** (DEC-097, 100). Chỉ TT mới phát hành phiếu thu `PT-TT-YYMMDD-NNNN`; nạp trước dùng `PT-TTR-…`; TTS chỉ có `CT-`. Tồn vỏ có cột Hình thức TT + MÃ PHIẾU THU, TTS để trống, không hiện chứng từ (098, 099, 104) | 031, 032, 098–100 |
| Phiếu thu | Văn phòng tạo phiếu thu TTT và xác nhận tiền mặt; phiếu thu ghi rõ **tác nghiệp** (Hạ vỏ / Cấp vỏ / Thu trước); hồ sơ container link thẳng về Phiếu thu; **mẫu in thống nhất** (thông tin công ty + tác nghiệp); **đếm số lần in**, in lại phải xác nhận + nhãn BẢN IN LẠI ; **EEIR cùng khung với phiếu thu**, in từ hồ sơ (In EEIR / In EEIR + phiếu thu) ; nút **Tạo phiếu thu TTT** cùng hàng Tra cứu; **in EEIR + phiếu thu = 1 tờ A4** (mỗi phiếu A5), EEIR ghi tình trạng vỏ Giám định ; danh sách full chiều ngang; **phiếu thu trước**: Khách hàng → Chi phí (**biểu giá × số lượng**) → Hình thức; in **PHIẾU THU TRƯỚC (TTT)** có khung PTT- nổi bật ; phiếu thu trả trước hiện **số lượt đã dùng / còn lại** + bảng từng lần trừ (chứng từ, hồ sơ) | 032, 047, 051, 062, 063, 072, 076, 077, 079 |
| DAMAGE | Báo giá (**cập nhật tình trạng sửa chữa + giờ công → xác nhận chờ sửa chữa**, DEC-086) → Sửa chữa (chọn tổ, mặc định chọn hết nhân viên) → **AV** (không có QC) | 040–043, 049 |
| Tổ sửa chữa | Danh mục chung → Sửa chữa: thêm tổ; thêm **user Sửa chữa có sẵn** hoặc nhập tên; ngưng thay vì xóa | 042, 048 |
| Danh mục Công ty | Admin cấu hình tên, MST, địa chỉ, ĐT, email, TK ngân hàng — in ở đầu phiếu thu / EEIR / K80 | 062 |
| Cấp vỏ | Nhập booking (tự đếm), chọn cont (AV mặc định, DAMAGE được), số xe + SĐT, chi phí, thanh toán tại Văn phòng → Xe nâng OUT (khung nổi số cont, size/type, vị trí) → **Văn phòng trả chứng từ** | 027, 033, 034, 052, 061 |
| Vị trí / Khóa / Tồn vỏ | **Vị trí theo cấu hình Block thực tế** (mã BLOCK-…, chiều Bay/Row/Tier để trống = không dùng, có cấu hình thì bắt buộc đủ, **chỉ chặn trùng khi đủ Block – Bay – Row – Tier**, thiếu chiều thì nhiều cont chung 1 vị trí — DEC-082, 087); Đảo chuyển (Xe nâng, có lịch sử); Sửa vị trí = bút ở cột Vị trí (Văn phòng, không lịch sử); **Khóa tại icon cạnh số cont** (đỏ = khóa, xám mờ = không), bắt buộc ghi chú → ghi vào cột **GHI CHÚ** (nền vàng); không có cột Thao tác; cột **DATE IN** (giữa Hãng tàu và Trạng thái) và **LƯU BÃI** = số ngày từ gate in (ngày hạ = 0); **tìm / khóa / ghi chú hàng loạt**; cont khóa vẫn hiện ở Cấp vỏ nhưng phải mở khóa trước; Excel Tồn vỏ đủ cột; Block do Admin cấu hình | 030, 036, 050, 065, 067, 074, 082 |
| Mã hồ sơ / QR | Ký tự đầu = tác nghiệp: **HV-** Hạ vỏ, **CV-** Cấp vỏ, **NT-** Nhập tàu, **XT-** Xuất tàu (`XX-YYMMDD-NNN`), **PT-** Phiếu thu, **PTT-** Phiếu thu trước (`XX-YYYY-…`); mã cũ IN- / OUT- / PTM- tự đổi khi nạp; QR K80 = `QR-<mã hồ sơ>` (duy nhất), **đóng sau khi trả chứng từ** | 037, 057, 068 |
| Hồ sơ container | Đầu: thông tin container (số cont lớn) → bảng **LỊCH SỬ HỒ SƠ** Thời gian / **Bộ phận** / **Tác nghiệp** / Nội dung (TẠO MỚI · SỬA · XÓA) / Chi tiết / Nhân viên, **cũ trên – mới dưới**, **mỗi tác nghiệp 1 dòng, chi tiết ẩn (nút mắt) + MỞ TOÀN BỘ CHI TIẾT**, mỗi việc chờ 1 dòng **ĐANG CHỜ** (icon đồng hồ + bộ phận) | 058, 181, 183, 184, 187, 188 |
| Báo cáo | **Menu chỉ có bộ phận** (DEC-180): Giám định (Chi tiết) · Văn phòng (Hạ vỏ / Cấp vỏ / Xuất vỏ / Nhập vỏ / Tổng hợp) · Vệ sinh (Chi tiết) · Xe nâng (Chi tiết) · Sửa chữa (Chi tiết / Sản lượng) — báo cáo con là tab; **bộ phận xem báo cáo của mình**, Văn phòng / Quản lý / Admin xem tất cả (DEC-179). Bắt buộc lọc, phân trang; **Xuất Excel .xlsx theo bộ lọc**; chọn 20 / 50 / 100 dòng | 044, 046, 050, 055, 080, 179, 180 |
| Thời gian | Toàn app **dd/MM/yyyy HH:mm:ss** (hiển thị, bộ lọc, in, Excel); bộ lọc mặc định **1 ngày trước → hiện tại** | 054, 056 |
| Mobile | **10 màn**: Giám định – Hạ vỏ / Nhập tàu / Xuất tàu, Vệ sinh – Chờ vệ sinh (gồm cont Nhập tàu), Xe nâng (Chờ hạ vỏ / Chờ cấp vỏ / Đảo chuyển / Nhập tàu / Xuất tàu), Sửa chữa: khung mobile, biểu tượng điện thoại trên menu; Xe nâng quét mã: khung nền đậm thống nhất (số cont, size/type, trạng thái/đóng hàng hoặc vị trí) | 012, 049, 061 |
| Dữ liệu lớn | **DEC-178:** mở app chỉ tải tồn bãi + việc đang chờ + việc **hôm nay**, theo vai trò (hiện trường không tải thu tiền); hồ sơ container tải khi bấm mở; **ảnh chỉ tải khi bấm XEM ẢNH**; báo cáo Hạ vỏ / Cấp vỏ / Sửa chữa / Giám định / Vệ sinh / Xe nâng **phân trang ở database** (tối đa 1 năm / lần, Excel theo đợt); Phiếu thu / Sản lượng / Tổng hợp / tàu còn giới hạn 3 tháng; **tìm số cont theo 7 số seri** (chính xác khi đủ, gợi ý theo đầu seri). Giữ dữ liệu 10 năm | 066, 178 |
| Nhập tàu | Văn phòng lập danh sách (tên tàu, thời gian, **hãng tàu**, số xe, cont – size – type) → **Giám định** xác nhận cont thực tế, chọn xe, DAMAGE/AV, M/K/E, vệ sinh, AGE → mã **NT-** → **Vệ sinh → Chờ vệ sinh** (nếu có, chung hàng chờ Hạ vỏ) → Xe nâng hạ + vị trí → **tồn vỏ ngay, cấp vỏ được**; DAMAGE như Hạ vỏ; hết danh sách → Văn phòng / Quản lý **duyệt**. Không thu phí, không K80 | 069, 070 |
| Xuất tàu | Văn phòng lập danh sách **chọn từ Tồn vỏ** (có **Tìm hàng loạt** như Tồn vỏ — DEC-073) (mọi cont tồn bãi trừ cont khóa / đã lập lệnh cấp / đã trong danh sách khác) → mã **XT-** từng cont, cont không cấp vỏ được → **Giám định / Xe nâng** chọn cont + gán xe → OUT → **duyệt**. Không thu phí, không K80 | 069, 070, 073 |
| Danh sách tàu (Văn phòng) | Màn chính = danh sách đang thực hiện, nút **Lập danh sách** bên phải tiêu đề, bấm dòng → chi tiết; **chưa duyệt** thì sửa thông tin (hãng tàu chỉ đổi khi chưa giám định), thêm cont, bỏ cont chờ, **xóa** (khi chưa tác nghiệp cont nào); cont luôn xếp **size 20 → 40, số cont A→Z**; Giám định / Xe nâng tìm cont lọc ngay khi gõ như Tồn vỏ | 070 |
| Màn hiện trường tàu | Giám định / Xe nâng × Nhập / Xuất tàu dùng 1 mẫu: **tiến độ trên cùng** (xong/tổng, chờ làm, chưa tới lượt, **bạn đã làm**, số cont theo xe), tab **Chờ làm / Đã xong / Tất cả**, thẻ ✓ kèm xe + người + giờ, **gõ trúng cont đã làm → báo, không làm lại**, dải "Vừa xong" ; **menu báo việc chờ màu cam nhấp nháy** cho mọi việc hiện trường | 071, 075 |

## D. ĐÃ HOÀN THÀNH
| Mã | Việc | Ngày | Kết quả | Kiểm thử | Nhánh |
|---|---|---|---|---|---|
| P0 | Khảo sát repo | 2026-10-22 | Báo cáo khảo sát | — | — |
| P1 | Quy tắc nghiệp vụ DEC-018 → 040 | 2026-10-22 | `docs/DECISIONS.md` | Đối chiếu code | feature/cr-2026-10-batch1 |
| P2 | Harness: AGENTS, CLAUDE, settings, 6 skill, docs/agents, devs/ | 2026-10-22 | Đủ file | settings.json hợp lệ | feature/cr-2026-10-batch1 |
| P3 | CR-01 → CR-09 (Demo) + sửa lỗi cũ | 2026-10-22 | Xem `docs/CHANGELOG.md` 0.4.0 | 34/34 • build PASS | feature/cr-2026-10-batch1 |
| P3-a | Báo giá chỉ cần remark → Chờ sửa chữa | 2026-10-22 | DEC-040 | pass | feature/cr-2026-10-batch1 |
| P3-b | Biểu tượng điện thoại cho tác nghiệp mobile | 2026-10-22 | Menu + nhãn Mobile | smoke test đếm icon | feature/cr-2026-10-batch1 |
| P3-c | Màn Giám định – Hạ vỏ hiển thị khung mobile | 2026-10-22 | max-w-lg, nút (+) bám khung | build PASS | feature/cr-2026-10-batch1 |
| P3-d | Giờ công, Tổ sửa chữa, chọn nhân viên, BC Sửa chữa chi tiết, số xe/SĐT ở Chờ cấp vỏ, bỏ "Mới nhất" | 2026-10-22 | DEC-041 → 044 | 35/35 | feature/cr-2026-10-batch1 |
| P3-e | Báo cáo Hạ vỏ, User - Phân quyền, menu theo vai trò, đổi nhãn danh mục | 2026-10-22 | DEC-045, 046 | 38/38 | feature/cr-2026-10-batch1 |
| P3-f | Bỏ Kế toán (Văn phòng thay), gộp Cổng/Hiện trường vào Giám định, **QC nghiệm thu** (menu Chờ nghiệm thu), **thêm user có sẵn vào tổ sửa chữa** | 2026-10-22 | DEC-047, 048 | **41/41 • build PASS** | feature/cr-2026-10-batch1 |
| P3-g | **Bỏ vai trò + menu QC Sửa chữa** (Sửa chữa xong → AV); **Đảo chuyển tối ưu mobile** (thẻ, chọn ở trên cùng, Xem thêm, lịch sử thu gọn); thêm Lưu ý chung vào AGENTS.md | 2026-10-22 | DEC-049 | **42/42 • build PASS** | feature/cr-2026-10-batch1 |
| P3-h | Tiêu đề Giám định – Hạ vỏ đồng bộ đơn giản như các màn mobile khác (Bộ phận • tên màn • số đang chờ) | 2026-10-22 | — | 42/42 • build PASS | feature/cr-2026-10-batch1 |
| P4-pre | Xuất Excel .xlsx chuẩn (exceljs, tải khi cần); chốt Block do Admin cấu hình | 2026-10-23 | DEC-050 | **43/43 • build PASS** | agent/claude/p4-prep-xlsx |
| P4-pre2 | Phiếu thu ghi rõ tác nghiệp + lọc; hồ sơ container: khung Thu tiền nổi bật, link về Văn phòng → Phiếu thu | 2026-10-23 | DEC-051 | **45/45 • build PASS** | agent/claude/p4-prep-xlsx |
| P4-pre3 | Phiếu K80 có LỘ TRÌNH; menu Văn phòng → Trả chứng từ (quét QR → in EEIR + phiếu thu); Xe nâng – Chờ cấp vỏ nổi số cont + vị trí | 2026-10-23 | DEC-052, 053 | **48/48 • build PASS** | agent/claude/p4-prep-xlsx |
| P4-pre4 | Thời gian thống nhất dd/MM/yyyy HH:mm:ss (ô nhập chuẩn cho mọi bộ lọc); nút Xuất Excel theo bộ lọc ở Phiếu thu + mọi báo cáo | 2026-10-23 | DEC-054, 055 | **50/50 • build PASS** | agent/claude/p4-prep-xlsx |
| P4-pre5 | Bộ lọc thời gian mặc định 1 ngày trước → hiện tại (Phiếu thu + mọi báo cáo) | 2026-10-23 | DEC-056 | **52/52 • build PASS** | agent/claude/p4-prep-xlsx |
| P4-pre6 | **Sửa lỗi QR trùng** (QR theo mã hồ sơ, đóng sau trả chứng từ); hồ sơ container cấu trúc thống nhất Hạ vỏ – Cấp vỏ | 2026-10-23 | DEC-057, 058 | **53/53 • build PASS** | agent/claude/p4-prep-xlsx |
| P4-pre7 | Giám định xóa hồ sơ khi Văn phòng chưa thao tác; Văn phòng Hạ vỏ báo + chặn trùng Tồn vỏ ngay khi nhập số cont | 2026-10-23 | DEC-059, 060 | **56/56 • build PASS** | agent/claude/p4-prep-xlsx |
| P4-pre8 | Xe nâng Chờ hạ vỏ / Chờ cấp vỏ: khung nổi bật thống nhất, bỏ dòng trùng, tối ưu mobile | 2026-10-23 | DEC-061 | 56/56 • build PASS; **chưa test hiển thị sau khi quét** (cần thử trên điện thoại) | agent/claude/p4-prep-xlsx |
| P4-pre9 | Trả chứng từ 2 phần Hạ vỏ / Cấp vỏ; mẫu in phiếu thu thống nhất + thông tin công ty; đếm số lần in phiếu thu; Danh mục Công ty | 2026-10-23 | DEC-062, 063, 064 | **59/59 • build PASS**; chưa thử in giấy thật | agent/claude/p4-prep-xlsx |
| P4-pre10 | Khóa = Remark Văn phòng; Cấp vỏ hiện cont khóa (phải mở khóa trước); Excel Tồn vỏ | 2026-10-23 | DEC-065 | **60/60 • build PASS** | agent/claude/p4-prep-xlsx |
| P4-pre11 | Tồn vỏ: Lưu bãi, bỏ cột Thao tác (khóa tại icon), bút vị trí canh cột, Ghi chú nền vàng, tìm / khóa / ghi chú hàng loạt, Excel đủ cột | 2026-10-24 | DEC-067 | 62/62 • build PASS | agent/claude/p4-prep-xlsx |
| P4-pre12 | Mã hồ sơ HV- / CV- / PTT- (+ NT- / XT-), đổi mã cũ khi nạp dữ liệu | 2026-10-24 | DEC-068 | 63/63 • build PASS | agent/claude/p4-prep-xlsx |
| P7-01 | **Nhập tàu / Xuất tàu** bản Demo: nghiệp vụ `vessel.ts`, Văn phòng lập / duyệt, mobile Giám định / Vệ sinh / Xe nâng, hồ sơ NT- / XT-, Báo cáo + Tổng hợp | 2026-10-24 | DEC-069 | **68/68 • build PASS**; **chưa thử trên trình duyệt / điện thoại** | agent/claude/p4-prep-xlsx |
| P7-02 | Nhập / Xuất tàu: bỏ menu Vệ sinh → Nhập tàu; Văn phòng danh sách → chi tiết, sửa / thêm cont / xóa khi chưa duyệt; sắp xếp size → số cont; tìm như Tồn vỏ | 2026-10-24 | DEC-070 | **72/72 • build PASS**; chưa thử trên trình duyệt | agent/claude/p4-prep-xlsx |
| P7-03 | Màn hiện trường Nhập / Xuất tàu: theo dõi đã làm / chờ làm, chống làm trùng; Xe nâng Nhập tàu dùng chung mẫu | 2026-10-24 | DEC-071 | **73/73 • build PASS**; chưa thử trên điện thoại | agent/claude/p4-prep-xlsx |
| P7-04 | Sửa In hồ sơ (trang trắng) → In EEIR / EEIR + phiếu thu từng lượt; EEIR và phiếu thu chung 1 khung in; lớp in PrintPortal | 2026-10-24 | DEC-072 | **74/74 • build PASS**; **chưa thử in giấy thật** | agent/claude/p4-prep-xlsx |
| P7-05 | Lập danh sách Xuất tàu / Thêm cont: Tìm hàng loạt như Tồn vỏ | 2026-10-24 | DEC-073 | **75/75 • build PASS** | agent/claude/p4-prep-xlsx |
| P4-pre13 | Tồn vỏ: cột Date in, Excel DATE IN + VÀO BÃI BẰNG, sắp lại độ rộng cột | 2026-10-24 | DEC-074 | **75/75 • build PASS** | agent/claude/p4-prep-xlsx |
| P7-06 | Menu báo việc chờ: số đếm Nhập / Xuất tàu cho Giám định, Xe nâng; việc hiện trường đang chờ tô cam + nhấp nháy | 2026-10-24 | DEC-075 | **75/75 • build PASS** | agent/claude/p4-prep-xlsx |
| P7-07 | Phiếu thu: nút Tạo phiếu thu TTT cùng hàng Tra cứu; in EEIR + phiếu thu khổ A5 trên 1 tờ A4, EEIR thêm tình trạng vỏ Giám định | 2026-10-24 | DEC-076 | **76/76 • build PASS**; **chưa thử in giấy thật** | agent/claude/p4-prep-xlsx |
| P7-08 | Phiếu thu: danh sách full màn hình; phiếu thu trước theo bố cục thanh toán, biểu giá × số lượng, bản in PHIẾU THU TRƯỚC | 2026-10-24 | DEC-077 | **78/78 • build PASS**; chưa thử in giấy | agent/claude/p4-prep-xlsx |
| P7-09 | Menu: biểu tượng mobile + số đếm thẳng hàng (3 cột cố định) | 2026-10-24 | DEC-078 | **78/78 • build PASS** | agent/claude/p4-prep-xlsx |
| P7-10 | Phiếu thu: sắp lại cột (Phương thức TT, Thời gian / Nhân viên, Trạng thái cạnh Đã in); phiếu thu trả trước liên kết từng lần trừ (chứng từ, hồ sơ, số lượt, còn lại) | 2026-10-24 | DEC-079 | **81/81 • build PASS** | agent/claude/p4-prep-xlsx |
| P7-11 | Quy chuẩn trang nhiều dữ liệu (docs/UI_DATA_LIST_STANDARD.md): chi tiết trượt phải, chọn 20 / 50 / 100 dòng; áp dụng Phiếu thu, Tồn vỏ, Nhập / Xuất tàu, Báo cáo, Hồ sơ | 2026-10-24 | DEC-080 | **83/83 • build PASS**; chưa thử trên trình duyệt | agent/claude/p4-prep-xlsx |
| P7-12 | EEIR cho hồ sơ Nhập tàu / Xuất tàu + nút in trong hồ sơ | 2026-10-24 | DEC-081 | **84/84 • build PASS**; chưa thử in giấy | agent/claude/p4-prep-xlsx |
| UI-02 | Form Giám định dùng chung `InspectionFields` (Hạ vỏ + Nhập tàu) | 2026-10-24 | — (chỉ giao diện) | **85/85 • build PASS** | agent/claude/p4-prep-xlsx |
| P4-pre14 | Vị trí theo cấu hình thực tế của Block; form thêm vị trí BLOCK- + mô tả | 2026-10-24 | DEC-082 | **87/87 • build PASS** | agent/claude/p4-prep-xlsx |
| P7-13 | Vệ sinh / Xe nâng: nhãn tác nghiệp (Hạ vỏ / Cấp vỏ / Nhập tàu + tàu / Xuất tàu + tàu) | 2026-10-24 | DEC-083 | **89/89 • build PASS** | agent/claude/p4-prep-xlsx |
| P7-14 | Báo giá → Chờ báo giá: bảng như Tồn vỏ + cửa sổ trượt nhập báo giá | 2026-10-24 | DEC-084 | **90/90 • build PASS** | agent/claude/p4-prep-xlsx |
| P7-15 | Danh sách chờ Vệ sinh / Xe nâng: số cont thẳng cột, nhãn tác nghiệp tầng 2 | 2026-10-24 | DEC-085 | 90/90 • build PASS; **chưa có test hiển thị dòng** (danh sách thu gọn mặc định) | agent/claude/p4-prep-xlsx |
| P7-16 | Báo giá 2 bước: cột Tình trạng sửa chữa / Giờ công / Tác nghiệp; lưu nháp → xác nhận chờ sửa chữa | 2026-10-24 | DEC-086 | **91/91 • build PASS** | agent/claude/p4-prep-xlsx |
| P4-pre15 | Vị trí: chỉ chặn trùng khi đủ 4 phần | 2026-10-24 | DEC-087 | **91/91 • build PASS** | agent/claude/p4-prep-xlsx |
| P7-17 | Chờ báo giá: tìm hàng loạt + xác nhận chờ sửa chữa hàng loạt | 2026-10-24 | DEC-088 | **92/92 • build PASS** | agent/claude/p4-prep-xlsx |
| P7-18 | Danh sách chờ Vệ sinh / Xe nâng: ô tác nghiệp riêng bên trái, tên tàu tách riêng | 2026-10-24 | DEC-089 | **93/93 • build PASS** | agent/claude/p4-prep-xlsx |
| P7-19 | Đảo chuyển: vị trí thẳng cột | 2026-10-24 | DEC-090 | **94/94 • build PASS** | agent/claude/p4-prep-xlsx |
| P7-20 | Đảo chuyển: vị trí tách cột Block / Bay / Row / Tier | 2026-10-24 | DEC-091 | **94/94 • build PASS** | agent/claude/p4-prep-xlsx |
| P7-21 | Đảo chuyển: cont + size/type + vị trí 1 dòng, vị trí thẳng cột | 2026-10-24 | DEC-092 | **94/94 • build PASS** | agent/claude/p4-prep-xlsx |
| P7-22 | Khách hàng gõ tay / chọn + gợi ý; khách ngoài Danh mục chỉ thanh toán trực tiếp | 2026-10-24 | DEC-093 | **96/96 • build PASS** | agent/claude/p4-prep-xlsx |
| P7-23 | Đảo chuyển: ô trạng thái đầu dòng, tiến độ cuối ô | 2026-10-24 | DEC-094 | **96/96 • build PASS** | agent/claude/p4-prep-xlsx |
| P7-24 | Đảo chuyển: tiến độ bên phải vị trí, dòng 2 ghi chú | 2026-10-24 | DEC-095 | **96/96 • build PASS** | agent/claude/p4-prep-xlsx |
| P7-25 | Đảo chuyển: ô AV / DAMAGE đồng bộ kích thước ô tác nghiệp | 2026-10-24 | DEC-096 | **96/96 • build PASS** | agent/claude/p4-prep-xlsx |
| P7-26 | Hình thức thanh toán: TTTT đứng đầu, chọn sẵn | 2026-10-25 | DEC-097 | **97/97 • build PASS** | agent/claude/p4-prep-xlsx |
| P7-27 | Mã phiếu thu PT-TT / PT-TTR; Tồn vỏ có cột thanh toán; ký hiệu TT / TTR / TTS; menu "Sửa chữa" | 2026-10-25 | DEC-098 → 101 | **99/99 • build PASS** | agent/claude/p4-prep-xlsx |
| P7-28 | Ô lọc nhanh thời gian cho mọi bộ lọc (mặc định Hôm nay, tuần từ Thứ Hai) | 2026-10-25 | DEC-102 | **100/100 • build PASS** | agent/claude/p4-prep-xlsx |

## E. TÀI KHOẢN DEMO (đổi ở góc phải)
| User | Vai trò | Màn hình thấy |
|---|---|---|
| Nguyễn Quản Trị | Admin + Quản lý | Tất cả |
| Trần Thị Minh, Đỗ Thị Thu | Văn phòng | Tồn vỏ, Văn phòng (Hạ vỏ / Cấp vỏ / Phiếu thu…), Vệ sinh, Xe nâng, Báo cáo, Danh mục (xem) |
| Lê Hoàng Giám Định | Giám định | Giám định – Hạ vỏ |
| Phạm Hoàng Xe Nâng | Xe nâng | Chờ hạ vỏ, Chờ cấp vỏ, Đảo chuyển |
| Vũ Văn Vệ Sinh | Vệ sinh | Chờ vệ sinh |
| Ngô Thị Báo Giá | Báo giá | Chờ báo giá |
| Đặng Kỹ Thuật Sửa Chữa | Sửa chữa | Chờ sửa chữa |

> Dữ liệu demo cũ trong trình duyệt được tự quy đổi vai trò. Nếu thấy lạ, bấm **Reset demo**.

## F. CÁCH TỰ KIỂM TRA (trên trình duyệt)
Chạy `npm run dev`, đổi người dùng ở góc phải:
1. **Giám định** → (+) tạo hạ vỏ → mã `HV-...`.
2. **Văn phòng** → Hạ vỏ: nhập SĐT lái xe, thêm chi phí, thử TTS / Tiền mặt / Chuyển khoản (bấm "Giả lập ngân hàng").
3. Container có vệ sinh: chưa thấy ở **Xe nâng → Chờ hạ vỏ** cho tới khi **Vệ sinh** xác nhận.
4. DAMAGE: **Báo giá** nhập remark + giờ công → **Sửa chữa** chọn tổ (mặc định chọn hết, bỏ chọn được) → AV.
5. **Admin → Danh mục chung → Sửa chữa**: chọn user Sửa chữa có sẵn để thêm vào tổ. **User - Phân quyền**: thêm user, sửa vai trò, khóa.
6. Đổi sang từng user ở mục E → kiểm tra mỗi người chỉ thấy đúng màn hình của mình.
7. **Tồn vỏ**: Khóa (bắt buộc ghi chú), Sửa vị trí. **Xe nâng → Đảo chuyển** (mở trên điện thoại hoặc thu nhỏ trình duyệt): tìm cont, lọc Chờ sửa chữa, chọn thẻ → vị trí mới.
8. **Văn phòng → Cấp vỏ**: booking, chọn cont, số xe + SĐT, chi phí, thanh toán → xem phiếu K80 (lộ trình) → **Xe nâng → Chờ cấp vỏ** (khung đậm số cont + vị trí, số xe, SĐT) → OUT → **Văn phòng → Trả chứng từ** quét mã → in EEIR (+ phiếu thu).
9. **Văn phòng → Phiếu thu**: tạo phiếu thu TTT tiền mặt → xác nhận → mã `PT-...`, cột **Tác nghiệp**. Mở hồ sơ một container đã thu tiền → bấm link phiếu thu trong khung "Thu tiền" → nhảy thẳng tới phiếu đó.
   - Bấm **In phiếu thu** 2 lần → lần 2 phải xác nhận "In lại", bản in có nhãn BẢN IN LẠI, cột **Đã in** tăng.
   - **Admin → Danh mục chung → Công ty**: nhập thông tin → in lại phiếu thu thấy thông tin công ty ở đầu.
10. **Báo cáo** + **Phiếu thu**: nhập thời gian dạng 23/10/2026 00:00:00 (gõ số liên tục cũng được) → Tra cứu → **Xuất Excel** (toàn bộ kết quả lọc).
## F2. THỬ CÁC TÍNH NĂNG MỚI 2026-10-24
11. **Tồn vỏ**: cột Lưu bãi; bấm icon khóa xám cạnh số cont → khóa (icon đỏ); bút ở cột Vị trí; **Tìm hàng loạt** (dán nhiều số cont) → tick chọn → Khóa / Mở khóa / Ghi chú hàng loạt; Xuất Excel.
12. **Nhập tàu**: Văn phòng → Nhập tàu: bấm **Lập danh sách NHẬP TÀU** (bên phải tiêu đề), nhập tên tàu, hãng tàu, số xe, dán danh sách cont (SỐ CONT  SIZE  TYPE) → Lập → **Giám định → Nhập tàu** (thu nhỏ trình duyệt): nhập số cont, chọn xe, AV/DAMAGE, M/K/E, vệ sinh, AGE → **Vệ sinh → Chờ vệ sinh** (nếu có) → **Xe nâng → Nhập tàu** hạ cont → xem cont trong Tồn vỏ, thử Cấp vỏ → Văn phòng → Nhập tàu: **Duyệt**. Thử bấm vào danh sách → **Sửa thông tin / Thêm cont / Xóa danh sách** trước khi duyệt; ở Giám định gõ vài số cuối để lọc cont.
13. **Xuất tàu**: Văn phòng → Xuất tàu: chọn cont từ tồn vỏ (cont khóa không chọn được) → Lập → **Xe nâng / Giám định → Xuất tàu**: chọn cont, chọn xe → xác nhận → cont OUT → Văn phòng **Duyệt**. Xem **Báo cáo → Nhập tàu / Xuất tàu** và Excel.

## G. NHẬT KÝ CẬP NHẬT
- 2026-10-22 — Claude Code: tạo file; ghi P0 → P3-e.
- 2026-10-22 — Claude Code: P3-f (DEC-047, 048); thêm mục C (logic đã chốt) và E (tài khoản demo).
- 2026-10-22 — Claude Code: P3-g (DEC-049) — bỏ QC, Đảo chuyển mobile, thêm "Lưu ý chung" (AGENTS.md mục 8).
- 2026-10-22 — Claude Code: P3-h (tiêu đề Giám định – Hạ vỏ); đồng bộ ROADMAP, ACCEPTANCE_TESTS, CHANGELOG, README với kết quả 42/42.
- 2026-10-22 — Claude Code: commit 4 nhóm (services / ui / docs / harness) và push nhánh lên GitHub. Chưa merge `main`.
- 2026-10-23 — Claude Code: P4-pre (DEC-050) — Excel .xlsx; chờ danh mục trạng thái để làm P4-01.
- 2026-10-23 — Claude Code: P4-pre2 (DEC-051) — tác nghiệp trên phiếu thu, link từ hồ sơ.
- 2026-10-23 — Claude Code: P4-pre3 (DEC-052, 053) — K80 lộ trình, Trả chứng từ, nổi số cont ở Chờ cấp vỏ.
- 2026-10-23 — Claude Code: P4-pre4 (DEC-054, 055) — định dạng thời gian thống nhất, Xuất Excel mọi báo cáo + Phiếu thu.
- 2026-10-23 — Claude Code: P4-pre5 (DEC-056) — mặc định bộ lọc 24 giờ gần nhất.
- 2026-10-23 — Claude Code: P4-pre6 (DEC-057, 058) — QR duy nhất + đóng mã; hồ sơ container thống nhất.
- 2026-10-23 — Claude Code: P4-pre7 (DEC-059, 060).
- 2026-10-23 — Claude Code: P4-pre8 (DEC-061) — khung nổi bật Xe nâng.
- 2026-10-23 — Claude Code: P4-pre9 (DEC-062, 063, 064).
- 2026-10-23 — Claude Code: P4-pre10 (DEC-065).
- 2026-10-23 — Claude Code: Cấp vỏ — chỉ icon khóa, thêm cột Ghi chú văn phòng (DEC-065).
- 2026-10-23 — Claude Code: cập nhật tiến độ chung; push nhánh agent/claude/p4-prep-xlsx lên GitHub.
- 2026-10-23 — Claude Code: Trả chứng từ 1 ô quét, danh sách chờ 2 cột Hạ vỏ / Cấp vỏ (DEC-064 sửa). 60/60 • build PASS.
- 2026-10-23 — Claude Code: Tồn vỏ — thao tác dạng sổ xuống (UI). 60/60 • build PASS.
- 2026-10-23 — Claude Code: Tồn vỏ — Thao tác chỉ Khóa / Mở khóa; bút sửa vị trí ở cột Vị trí. 60/60 • build PASS.
- 2026-10-23 — Claude Code: chốt DEC-066 (dữ liệu lớn) — DECISIONS + DATABASE_CONTRACT mục 10.
- 2026-10-23 — Claude Code: Tồn vỏ — Thao tác = 1 nút Khóa / Mở khóa. 60/60 • build PASS.
- 2026-10-23 — Claude Code: điểm dừng — cập nhật tiến độ chung, ROADMAP GĐ 4, OPEN_QUESTIONS Q-036 → Q-039; push GitHub.
- 2026-10-24 — Claude Code: P4-pre11 (DEC-067 Tồn vỏ), P4-pre12 (DEC-068 mã hồ sơ), P7-01 (DEC-069 Nhập tàu / Xuất tàu). 68/68 • build PASS. 

## F3. THỬ CÁC TÍNH NĂNG MỚI 2026-10-25
Mở app lần đầu sẽ tự nạp **dữ liệu test** (nút **Nạp dữ liệu test** / **Xóa dữ liệu** ở đầu trang). Cont mẫu: `MSKU1000011` → `MSKU1000122`, cấp vỏ `MSKU2000011/22`, nhập tàu `MSKU4000011/22/33`, xuất tàu `MSKU3000011/22`.
14. **Tồn vỏ**: cột **Hình thức TT** (TT — TRỰC TIẾP / TTR — TRẢ TRƯỚC / TTS — THANH TOÁN SAU) và **Mã phiếu thu** — bấm mã → mở đúng phiếu ở Văn phòng → Phiếu thu; TTS để trống. Xuất Excel kiểm cột.
15. **Văn phòng → Hạ vỏ**: Hình thức thanh toán **TT đứng đầu, chọn sẵn**; thu tiền mặt → phiếu thu `PT-TT-YYMMDD-0001`.
16. **Văn phòng → Phiếu thu**: ô **Lọc nhanh** (Hôm nay … Năm nay / Tùy chọn); cột Số cont cạnh Tác nghiệp; không còn chứng từ; Tạo phiếu thu TTR (trả trước) → `PT-TTR-…`; gọi là **PHIẾU THU TRẢ TRƯỚC**.
17. **Hạ kệ giám định**: Giám định → Hạ vỏ tích **HẠ KỆ GIÁM ĐỊNH** → Văn phòng thu phí → Xe nâng → Chờ hạ vỏ thấy dải vàng, chỉ chọn được Kệ giám định (BLOCK-DAMAGE; Admin đổi ở Danh mục → Vị trí) → Đảo chuyển về bay. Cont mẫu: `MSKU1000111` (đã lên kệ), `MSKU1000122` (chờ vệ sinh rồi hạ kệ).
18. **Văn phòng → Trả chứng từ**: nút **Xem trước** (bên trái Trả chứng từ) — chỉ xem EEIR + phiếu thu, không in, không trả.
19. **Báo cáo → Sửa chữa** (đổi tên từ "Sửa chữa chi tiết").
21. **Mobile (DEC-115, 116)**: Xe nâng → Đảo chuyển trên điện thoại — mỗi cont 2 dòng; chọn cont → không còn ô Ghi chú tác nghiệp. Chạm vào các ô nhập (tìm cont, chọn Block, quét mã) — **màn hình không được tự phóng to**.
23. **Góp ý (DEC-120)**: bấm **Góp ý** góc trên bên phải → chọn menu, nhập nội dung → Gửi → xem "Góp ý của tôi". Đổi sang Admin → **Báo cáo → Góp ý** → Tra cứu → bấm dòng → đổi trạng thái + phản hồi → đổi lại người góp ý xem phản hồi.
22. **Link mã (DEC-117, 118)**: Tồn vỏ bấm Mã hồ sơ / Mã phiếu thu; Phiếu thu bấm Mã phiếu thu, Mã hồ sơ, mã phiếu thu trả trước; Báo giá, Trả chứng từ bấm mã hồ sơ — tất cả cùng kiểu chữ xanh, gạch chân khi rê chuột.
20. **Xuất hóa đơn (DEC-111 → 114)**: Văn phòng → Phiếu thu → mở 1 phiếu → khối **Xuất hóa đơn** có đường link + mã bảo mật; in phiếu → khung "Yêu cầu xuất hóa đơn" + ô ký **Người thu tiền = nhân viên** (kể cả chuyển khoản). Mở link `…/#/hoa-don` (cùng trình duyệt), dán mã → nhập MST / Gmail / Tên công ty / Địa chỉ → Gửi. Đổi người dùng sang **Đỗ Thị Thu (Kế toán)** → Phiếu thu, lọc Hóa đơn = YÊU CẦU XHD → mở phiếu → nhập số HĐ → **Đã xuất hóa đơn**. Dữ liệu test: phiếu của `MSKU1000011` đang YÊU CẦU XHD, `MSKU1000022` ĐÃ XHD.

## H. BÀN GIAO AGENT (2026-10-24 — Claude Code)
- **Nhánh:** `agent/claude/p4-prep-xlsx`. Commit hôm nay: `7adcfd1` Tồn vỏ → `de14560` mã hồ sơ → `1d3745e` nghiệp vụ tàu → `f83fbfa` giao diện tàu → commit tài liệu. Đã push 2026-10-24.
- **Đọc trước khi sửa:** `docs/DECISIONS.md` DEC-067 → DEC-069; `AGENTS.md` mục 8 (lưu ý Nhập tàu / Xuất tàu, mã hồ sơ, Tồn vỏ).
- **File mới:** `src/services/vessel.ts` (toàn bộ nghiệp vụ tàu), `src/features/vessel/*` (Văn phòng, mobile, khối dùng chung), `src/features/reports/VesselReport.tsx`, `tests/vessel.test.ts`.
- **Điểm nối vào luồng cũ (cẩn thận khi sửa):** `updateContainerLocation` gọi `markVesselImportPlaced`; `releaseBlocker` chặn cont có `vesselExportItemId`; `normalizeDepotState` gọi `renameLegacyCodes`; `FieldQueueWorkspaces` có prop `vesselOnly`; `MasterDossierModal` dùng `renderYardSteps` cho cả HV và NT.
- **Chưa làm / chưa kiểm thử:** chưa thử trên trình duyệt và điện thoại; form Giám định Nhập tàu đang lặp lại khối của Hạ vỏ (việc UI-02); chưa có database cho tàu (P7-DB); chưa giới hạn 3 tháng cho bộ lọc báo cáo ở bản Demo (DEC-066 áp dụng khi có database).
- 2026-10-24 — Claude Code: push nhánh agent/claude/p4-prep-xlsx lên GitHub (DEC-067 → DEC-069); cập nhật tiến độ, bàn giao.
- 2026-10-24 — Claude Code: P7-02 (DEC-070) hoàn thiện Nhập tàu / Xuất tàu. 72/72 • build PASS.
- **Bàn giao bổ sung (P7-02):** hàm mới trong `src/services/vessel.ts`: `updateVesselList`, `addVesselListItems`, `deleteVesselList`, `sortVesselItems` (dùng chung `buildImportItems` / `buildExportItems` với `createVesselList`). Màn `OfficeVesselWorkspace` có 3 chế độ LIST / CREATE / DETAIL. Menu `VS_NHAP_TAU` đã gỡ (10 màn mobile). Test xlsx Tổng hợp nâng timeout 20s (trước đây lâu lâu quá 5s).
- 2026-10-24 — Claude Code: P7-03 (DEC-071) theo dõi tác nghiệp hiện trường Nhập / Xuất tàu. 73/73 • build PASS.
- **Bàn giao bổ sung (P7-03):** `VesselFieldMobile` phục vụ 4 menu `GD_NHAP_TAU`, `XN_NHAP_TAU`, `GD_XUAT_TAU`, `XN_XUAT_TAU` (bước `NT_INSPECT` / `NT_PLACE` / `XT_EXPORT`). Trạng thái thẻ lấy từ `vesselStepInfo`; tổng hợp từ `vesselStepSummary` (`src/services/vessel.ts`). Đã gỡ `vesselOnly` khỏi `FieldQueueWorkspaces` và `VesselProgressPanel`.
- 2026-10-24 — Claude Code: P7-04 (DEC-072) sửa in hồ sơ → In EEIR, đồng bộ mẫu in EEIR / phiếu thu. 74/74 • build PASS.
- **Bàn giao bổ sung (P7-04):** mẫu in chung ở `src/components/ReceiptPrint.tsx` (`PrintFrame`, `EeirPrintSheet`, `ReceiptPrintSheet`, `PrintPortal`). Hồ sơ: `DossierPrintBar` trong `MasterDossierModal.tsx` (cần prop `onUpdateState` để đếm lần in phiếu thu). CSS `index.css`: `.print-job` ẩn các vùng in khác khi đang in.
- 2026-10-24 — Claude Code: P7-05 (DEC-073) Tìm hàng loạt ở Lập danh sách Xuất tàu. 75/75 • build PASS.
- 2026-10-24 — Claude Code: P4-pre13 (DEC-074) Tồn vỏ cột Date in. 75/75 • build PASS.
- 2026-10-24 — Claude Code: P7-06 (DEC-075) menu báo việc chờ hiện trường. 75/75 • build PASS.
- 2026-10-24 — Claude Code: P7-07 (DEC-076) nút Tạo phiếu thu TTT; in EEIR + phiếu thu A5 trên 1 tờ A4. 76/76 • build PASS.
- 2026-10-24 — Claude Code: P7-08 (DEC-077) Phiếu thu full màn hình, phiếu thu trước biểu giá × số lượng, bản in riêng. 78/78 • build PASS.
- 2026-10-24 — Claude Code: P7-09 (DEC-078) menu mobile thẳng hàng. 78/78 • build PASS.
- 2026-10-24 — Claude Code: P7-10 (DEC-079) phiếu thu sắp lại cột, phiếu thu trả trước liên kết từng lần trừ. 81/81 • build PASS.
- 2026-10-24 — Claude Code: P7-11 (DEC-080) quy chuẩn trang nhiều dữ liệu + áp dụng. 83/83 • build PASS.
- 2026-10-24 (tối) — Claude Code: kiểm tra cuối (83/83 test, build, typecheck, quét khóa bí mật) → push đầy đủ DEC-050 → DEC-080; cập nhật tiến độ, bàn giao, mục I lưu ý.
- **Bàn giao cuối ngày 2026-10-24:** commit trên nhánh từ `a226e64` → mới nhất, mỗi DEC 2 commit (code + tài liệu). Điểm nối quan trọng xem mục H và các dòng "Bàn giao bổ sung" phía trên. File mới hôm nay: `src/services/vessel.ts`, `src/features/vessel/*`, `src/features/reports/VesselReport.tsx`, `src/components/ReceiptPrint.tsx` (mẫu in chung), `docs/UI_DATA_LIST_STANDARD.md`, `tests/vessel.test.ts`.

## I. LƯU Ý TRƯỚC KHI BẮT ĐẦU VIỆC TIẾP THEO (đọc trước mỗi phiên)

**Cho bạn (người giao việc):**
1. **Lấy đúng nhánh**: code mới nhất ở `agent/claude/p4-prep-xlsx`, **chưa có trên `main`**. Mở dự án trên máy khác → `git pull` nhánh này trước.
2. **Dữ liệu Demo lưu trên trình duyệt** (localStorage). Mã cũ IN- / OUT- / PTM- tự đổi sang HV- / CV- / PTT- khi mở app. Muốn làm lại từ đầu → bấm **Reset demo** (góc phải).
3. **Chưa thử trên trình duyệt / điện thoại / máy in thật**. Ưu tiên thử: in EEIR + phiếu thu trên 1 tờ A4 (có bị cắt nội dung không), màn Nhập / Xuất tàu trên điện thoại, cửa sổ trượt chi tiết. Gửi ảnh nếu lỗi.
4. **Xác nhận mục A.5** (6 điểm agent tự đặt hôm nay) — nếu khác ý thì báo để sửa.
5. Muốn làm **Database (P4-01)** → cần gửi **danh mục trạng thái chính thức (OPEN-003)**; nên trả lời luôn Q-037 (ảnh), Q-038 (số người dùng cùng lúc), Q-039 (sao lưu).
6. Giao việc theo mẫu `devs/GIAO_VIEC.md`; mỗi yêu cầu mới agent sẽ ghi thành 1 DEC (hiện tới **DEC-080**).

**Cho agent (Claude Code / Antigravity) — bắt buộc:**
1. `git status` sạch, đang ở nhánh `agent/claude/p4-prep-xlsx` (hoặc nhánh mới tách từ đây), đã `git pull`.
2. Đọc `AGENTS.md` mục 8 (lưu ý đã chốt) + `docs/DECISIONS.md` DEC liên quan. Trang danh sách / báo cáo → `docs/UI_DATA_LIST_STANDARD.md`.
3. **Sửa file bằng Edit / Write**, không dùng perl / sed với chuỗi có `|`, `||`, `` ` ``, `${…}` — hôm nay đã 3 lần làm hỏng file (chèn nhầm lên đầu file, mất `${…}`), phải khôi phục. Dùng heredoc thì **không** để `;` sau chuỗi lệnh (đã từng chạy nhầm nội dung .md như lệnh shell).
4. Quy tắc nghiệp vụ chỉ ở `src/services/` (vessel.ts, payments.ts, depotOperations.ts…); giao diện chỉ gọi hàm. In giấy tờ chỉ qua `ReceiptPrint.tsx` + `PrintPortal`. Mã hồ sơ chỉ qua `codes.ts`.
5. Màn mobile mới → thêm `mobile: true`, số đếm việc chờ (`badges`), cập nhật smoke test (hiện **10** biểu tượng mobile).
6. Xong việc: `npm test` + `npm run build` pass → ghi DEC + CHANGELOG + PROGRESS (C, D, G) + AGENTS.md mục 8 nếu là lưu ý chung → commit 2 nhóm (code / tài liệu) → **hỏi trước khi push**.
7. Test xlsx Tổng hợp đã nâng timeout 20s; nếu vẫn lỗi lẻ tẻ thì chạy lại trước khi kết luận.
- 2026-10-24 — Claude Code: P7-12 (DEC-081) EEIR Nhập / Xuất tàu; ghi nhận xác nhận A.5. 84/84 • build PASS.
- 2026-10-24 — Claude Code: UI-02 form Giám định dùng chung. 85/85 • build PASS.
- 2026-10-24 — Claude Code: P4-pre14 (DEC-082) vị trí theo cấu hình Block. 87/87 • build PASS.
- 2026-10-24 — Claude Code: P7-13 (DEC-083) nhãn tác nghiệp Vệ sinh / Xe nâng. 89/89 • build PASS.
- 2026-10-24 — Claude Code: P7-14 (DEC-084) Chờ báo giá như Tồn vỏ. 90/90 • build PASS.
- 2026-10-24 — Claude Code: P7-15 (DEC-085) danh sách chờ số cont thẳng cột.
- 2026-10-24 — Claude Code: P7-16 (DEC-086) Báo giá 2 bước. 91/91 • build PASS.
- 2026-10-24 — Claude Code: P4-pre15 (DEC-087) chặn trùng vị trí chỉ khi đủ 4 phần.
- 2026-10-24 — Claude Code: P7-17 (DEC-088) Chờ báo giá hàng loạt. 92/92 • build PASS.
- 2026-10-24 — Claude Code: P7-18 (DEC-089) ô tác nghiệp riêng trong danh sách chờ. 93/93 • build PASS.
- 2026-10-24 — Claude Code: P7-19 (DEC-090) Đảo chuyển vị trí thẳng cột. 94/94 • build PASS.
- 2026-10-24 — Claude Code: P7-20 (DEC-091) Đảo chuyển tách cột vị trí. 94/94 • build PASS.
- 2026-10-24 — Claude Code: P7-21 (DEC-092) Đảo chuyển 1 dòng.
- 2026-10-24 — Claude Code: P7-22 (DEC-093) khách hàng gõ tay + gợi ý.
- 2026-10-24 — Claude Code: P7-23 (DEC-094) Đảo chuyển ô trạng thái + tiến độ.
- 2026-10-24 — Claude Code: P7-24 (DEC-095) Đảo chuyển tiến độ + ghi chú.
- 2026-10-24 — Claude Code: P7-25 (DEC-096) đồng bộ ô trạng thái Đảo chuyển.

### I.5 — DATABASE GĐ 4 (cập nhật 2026-10-29 — đọc trước — mới nhất)

**▶ BÀN GIAO CUỐI PHIÊN 2026-10-30 — DEC-195 → DEC-198 + EDI / eEIR — ĐỌC ĐẦU TIÊN (thay khối "KHUYA" bên dưới):**
- **Code:** nhánh **`agent/claude/perf-large-data`** đã push — chứa DEC-175 → **DEC-201** + sửa lỗi GOUT-002 + eEIR chạy thử (nghiệp vụ). **1 PR duy nhất** → `main`: https://github.com/manhtuyen1111/MATRANDEPOT/compare/main...agent/claude/perf-large-data
- **Database `matran-test`:** đã có tới `20261112000001`. **Bạn phải chạy** `npx supabase migration list --linked` rồi `npx supabase db push --linked` — 7 file (pgTAP local 345/345):
  - `20261113000001` DEC-189 sức khỏe database • `20261114000001` DEC-191 nhân viên • `20261115000001` DEC-192 đổi cont trước nâng hạ
  - `20261116000001` DEC-194 Release for sale • `20261117000001` DEC-195 mã ISO • `20261118000001` DEC-196 mã cảng đến Xuất tàu
  - `20261119000001` **DEC-198 ảnh cấp vỏ** (mới).
  - **Thứ tự:** db push TRƯỚC, merge / deploy code SAU (code mới gọi hàm database mới).
- **Đã làm hôm nay 30/10:**
  - DEC-195 mã ISO 6346 (giữ tên 20DC / 40HC trên màn hình) • DEC-196 Xuất tàu bắt buộc Mã cảng đến (tùy tàu).
  - DEC-197 **EDI CODECO chạy thử** — Danh mục chung → EDI hãng tàu (Admin): tạo file 1 giờ, dựng lại đúng từng ký tự file app cũ; **chưa gửi**.
  - DEC-198 **Giám định → Cấp vỏ** (mobile, menu `GD_CAP_VO`): cont **MSK** sau Xe nâng cấp → Giám định chụp 1–30 ảnh → mới Trả chứng từ (K80 thêm bước GIÁM ĐỊNH; Trả chứng từ icon máy ảnh xám + khóa nút; hồ sơ có dòng + ĐANG CHỜ; đổi cont thì chụp lại). Ảnh `door-photos/ANH-CAP-VO/…`.
  - **Sửa lỗi GOUT-002** (database, cont HASU9182828 / CV-261030-004 — dữ liệu đúng): đồng bộ 30 giây không kéo booking tạo ngày trước được lệnh mới dùng lại → `missingReleaseRefs` tải bù booking / cont. Trước khi có bản sửa: Xe nâng bấm Tải lại.
- **Kho ảnh (3 loại, Storage — database chỉ giữ đường dẫn):** `ANH-GATE-IN/` (Hạ vỏ + Nhập tàu, `door-photos`) • `ANH-CAP-VO/` (DEC-198, `door-photos`) • `ANH-SUA-CHUA/` (`repair-photos`). < 200 KB / ảnh, không tự xóa (DEC-176). Người dùng chọn giữ cỡ ảnh hiện nay.

**▶ CẬP NHẬT CUỐI PHIÊN 2026-10-30 (khuya) — ĐỌC TRƯỚC KHỐI EDI / eEIR BÊN DƯỚI:**
- Đã làm thêm: sửa lỗi **GOUT-002** (đồng bộ 30 giây tải bù booking / cont — `missingReleaseRefs`); **DEC-199** chặn booking cont MSK không phải 9–11 ký tự chữ / số (app — **database CHƯA chặn**, cần migration); **DEC-200** CEDEX chỉ cho hư bên thứ 3 (chưa code); **DEC-201** eEIR chỉ cont MSK **DRY**; **eEIR chạy thử** phần nghiệp vụ `src/services/carriers/maersk/eeir.ts` (chưa có màn hình); `docs/EDI_MAERSK.md` mục 18 (mẫu PDF / email thật — depot **3HY**, Cấp vỏ `OUT-EMPTY-EXP`) + mục 19 (tài liệu v4.3 đọc lại đầy đủ).
- Kiểm thử: vitest **257 pass / 14 bỏ qua** • build PASS. Chưa có migration cho DEC-199 (để phiên sau).
- **Phiên sau làm theo thứ tự:** (1) hỏi người dùng: DEC-198 ảnh cấp vỏ + DEC-199 booking có thu hẹp về cont DRY không; (2) tab **eEIR** ở Danh mục chung → EDI hãng tàu; (3) migration DEC-199 (trigger trước khi thêm `gate_out_orders`: cont MSK + CUSTOMER → booking khớp `^[A-Z0-9]{9,11}$`) + pgTAP, chạy Supabase local rồi tắt; (4) màn Giám định cont MSK DRY có hư: Hao mòn / Bên thứ 3 → CEDEX (DEC-200).
- **Người dùng cần:** db push 7 file `20261113` → `20261119`; merge PR; gửi ticket Maersk (mục 17) xin khóa eEIR staging + JSON mẫu; lấy thông số SFTP từ AutoEDI; dung lượng PDF eEIR + 1 PDF Hạ vỏ (xác nhận IN-EMPTY-IMP); bảng mã vị trí CEDEX depot đang dùng (nếu có).

**▶ BÀN GIAO 2026-11-02 (tối) — VIỆC TIẾP THEO + CẦN NGƯỜI DÙNG (ĐỌC ĐẦU TIÊN):**
- **Người dùng cần:** (1) `db push --linked` tới `20261128000001`; (2) nhập Excel MÃ SỬA CHỮA (đủ DR001 + PREPARATION) + **tự nhập MÃ VỊ TRÍ + MÃ HƯ HỎNG MSK** (người dùng chốt 2026-11-02) — lần đầu báo lỗi DR373 (Material Rate nhiều số lẻ) **đã sửa** (`abb6f2e`), nhập lại; (3) thử Báo giá AEMS trên database: lưu phiếu → Approved → Xác nhận chờ sửa chữa; (4) merge PR; (5) eEIR: gửi ticket xin khóa staging (`docs/EDI_MAERSK.md` mục 17, 22).
- **Việc tiếp theo đề xuất:** OT1–OT3 khi có cont lạnh / quy tắc; ảnh đính kèm phiếu Báo giá (AEMS cho 20 file); API sửa chữa Maersk (AEMS) khi có tài liệu; Edge Function eEIR + tab eEIR khi có khóa; Cấp vỏ dùng form eEIR (DEC-198) — hỏi người dùng.
- **Đã làm thêm cuối phiên:** Báo giá AEMS — ô Repair Code gõ số + gợi ý theo Mode, gõ đúng mã tự điền Man Hrs/pc + Material cost/pc (`748e01c`).
- **Lỗi đã sửa phiên này:** nhập bảng mã sửa chữa "Dòng 374: DR373: Material Rate là số ≥ 0, tối đa 2 số lẻ" — ô Excel lưu số đầy đủ / công thức, chỉ hiển thị 2 số lẻ → NHẬP EXCEL làm tròn 2 số lẻ như hiển thị + báo dòng đã làm tròn (`parseRepairGrid`, test dựng file thật có ô công thức).

**▶ BÀN GIAO 2026-11-02 — DEC-207 BÁO GIÁ AEMS (ĐỌC TRƯỚC):** cont MSK báo giá theo dòng AEMS (tạo sẵn từ Giám định), Preparation tự tính (DR002–DR006), tiền công × DR001, VND / VAT 0, trạng thái Maersk nhập tay + Work Order; **chỉ Approved mới sang Sửa chữa**. Migration `20261128000001_aems_quotation` (pgTAP `0030`). Kiểm thử: vitest **305 pass / 14 bỏ qua** • build PASS • pgTAP **401/401** • chạy thật **5/5**. **Người dùng cần:** `db push --linked` (thêm `20261127000001` + `20261128000001`); nhập bảng MÃ SỬA CHỮA + MÃ HƯ HỎNG MSK (Excel) — thiếu mã "Man hour rate" / PREPARATION thì không lưu được phiếu. **Còn chờ:** OT1–OT3, API sửa chữa Maersk (AEMS), Part cost, ảnh đính kèm phiếu.

**▶ BÀN GIAO 2026-11-02 — KIẾN TRÚC NHIỀU HÃNG TÀU + CODE CEDEX + CURRENT MOVE (ĐỌC TRƯỚC):**
- **Cấu trúc mới `src/services/carriers/`** (người dùng yêu cầu: sau này nhiều hãng, nhiều API): `types.ts` (CarrierProfile) · `registry.ts` (CARRIERS + `carrierOf` / `carrierUses` / `linesWith` / `carrierBookingProblem`) · `equipment.ts` (ex `equipmentInfo.ts`) · `standards/codeco.ts` (ex `edi/codeco.ts`, chuẩn chung) · `maersk/` (`profile.ts`, `rules.ts` ex `edi/maersk.ts`, `config.ts` = MAERSK_CODECO + MAERSK_EEIR, `eeir.ts` ex `edi/eeir.ts`). Thư mục `services/edi/` đã bỏ. Nghiệp vụ chung (Giám định eEIR, ảnh cấp vỏ, booking) hỏi registry, không kiểm tra cứng MSK. **Sơ đồ đầy đủ + các bước thêm hãng: `docs/PROJECT_STRUCTURE.md` mục 5–6** — thêm / chuyển file phải cập nhật mục 5.
- **DEC-206 CODE CEDEX** (Danh mục chung → Sửa chữa): mã vị trí / hư hỏng / vật liệu + mã sửa chữa mẫu AEMS theo hãng, nhập Excel (xem trước lỗi) / xuất Excel / Admin sửa. Migration `20261127000001_cedex_catalog` (pgTAP `0029`). Chỉ tải cho người xem được Danh mục Sửa chữa (đọc theo trang 1000 dòng).
- **CURRENT MOVE • LOCATION** chỉ đọc trên màn Giám định cont MSK (Hạ vỏ, trên kệ, Nhập tàu, Cấp vỏ) — nguồn `EEIR_SOURCE_MOVE` (`carriers/maersk/eeir.ts`).
- **Báo giá theo AEMS:** đã phân tích ảnh người dùng gửi — `docs/design/BAO_GIA_AEMS.md` mục 4 có **7 câu cần chốt** trước khi nối Giám định → Báo giá → Sửa chữa.
- Kiểm thử: vitest **298 pass / 14 bỏ qua** • build PASS • pgTAP **390/390** • chạy thật local **5/5**. **Người dùng cần:** `db push --linked` (thêm `20261127000001`); nhập bảng mã sửa chữa MSK bằng NHẬP EXCEL; trả lời 7 câu Báo giá AEMS.

**▶ BÀN GIAO 2026-11-02 — RESET DỮ LIỆU SUPABASE (người dùng yêu cầu):** đã viết `supabase/scripts/reset_operational_data.sql` (không phải migration). Xóa toàn bộ dữ liệu tác nghiệp (Hạ / Cấp vỏ, tồn bãi, K80, chứng từ, phiếu thu, hóa đơn, tàu, báo giá / sửa chữa, nhật ký, góp ý, chống bấm lặp, đồng bộ xóa) + bộ đếm mã về 0; **giữ** nhân viên / vai trò / quyền / Danh mục. `truncate … restart identity` không CASCADE (bảng giữ lại còn trỏ tới → báo lỗi, không xóa gì). Ảnh: Dashboard → Storage → `door-photos`, `repair-photos` → Empty bucket. Thử local: có dữ liệu → 0, giữ nhân viên + Danh mục. Chế độ database không lưu dữ liệu trên trình duyệt → sau reset chỉ cần Tải lại / F5. **Người dùng cần:** tự chạy (agent không chạm database thật); muốn giữ bản sao thì `npx supabase db dump --linked --data-only -f backup_truoc_reset.sql` trước.

**▶ BÀN GIAO 2026-11-02 — W-SURVEY → "GIÁM ĐỊNH SAU":** chỉ đổi chữ hiển thị (`conditionLabel`), mã dữ liệu giữ W-SURVEY. Migration mới `20261126000001_deferred_label` (pgTAP `0028`). vitest 287 pass • build PASS • pgTAP 381/381 • chạy thật 4/4. **Người dùng cần:** `db push --linked` (thêm `20261125000001` + `20261126000001`).

**▶ BÀN GIAO 2026-11-02 — DEC-205 PWA:** cài lên điện thoại như ứng dụng (Quản trị hệ thống → Cài ứng dụng; iPhone: Safari → Chia sẻ → Thêm vào Màn hình chính). `public/sw.js` chỉ lưu vỏ ứng dụng cùng tên miền; Supabase đi thẳng mạng. Kiểm thử: vitest 287 pass • build PASS • `vite preview` phục vụ đúng manifest / sw.js / icon. **Chưa thử cài trên điện thoại thật** (cần bản trên Vercel — HTTPS). Đổi `VERSION` trong `sw.js` khi muốn xóa bộ nhớ đệm cũ.

**▶ BÀN GIAO 2026-11-02 — DEC-204 SỐ CONT + API HÃNG TÀU + GIÁM ĐỊNH TRỰC TIẾP / SAU (ĐỌC TRƯỚC):**
- **Đã làm:** Giám định → Hạ vỏ 3 bước: (1) **SỐ CONT** (mọi hãng, bỏ trống được) + Hãng tàu + nút **LẤY THÔNG TIN TỪ HÃNG TÀU** + ảnh cửa; (2) **GIÁM ĐỊNH TRỰC TIẾP** (form eEIR / AV-DAMAGE) hoặc **GIÁM ĐỊNH SAU** (W-SURVEY, chỉ Vệ sinh); (3) Xác nhận. Văn phòng Hạ vỏ được điền sẵn số cont. Tab Chờ giám định trên kệ: cont MSK dùng form eEIR (size theo cont). Danh mục Phân loại MSK (Demo) đủ M / S / K / E / Q / N.
- **API hãng tàu:** `src/services/carriers/equipment.ts` — nguồn API khai báo trong hồ sơ hãng (`carriers/maersk/profile.ts` → `equipment`), MSK "chưa kết nối" (chưa có khóa). Khi có khóa staging: Edge Function gọi `getEquipmentDetails` → đặt `connected: true` + `fetch` trong hồ sơ. Không có dữ liệu giả.
- **Migration mới `20261125000001_rack_survey`** (`record_rack_survey`, pgTAP `0027`). Kiểm thử: vitest **284 pass / 14 bỏ qua** • build PASS • pgTAP **378/378** • chạy thật local **4/4**. Chưa thử trên điện thoại; luồng trên kệ qua database chưa có bài chạy thật riêng.
- **Người dùng cần:** `db push --linked` (thêm file `20261125000001`); thêm phân loại S / Q / N cho MSK ở Danh mục chung → Phân loại (database); merge PR.
- **Phiên sau:** gọi API thật khi có khóa; lưu ISO / hạng từ API vào hồ sơ; cảnh báo `stBlock` / cont bán; Cấp vỏ dùng form eEIR (DEC-198).

**▶ BÀN GIAO 2026-11-01 — DEC-203 GIÁM ĐỊNH HẠ VỎ THEO eEIR (ĐỌC TRƯỚC):**
- **Đã làm:** Giám định → Hạ vỏ, hãng **MSK**: mục 1 thay bằng 3 phần như app eEIR Maersk (User Guide v3.3): **Không hư** (≤ 10 ảnh gồm ảnh cửa) • **Hao mòn** (≤ 20 ảnh) • **Hư do bên thứ 3 / xếp dỡ** (7 mặt D F L R T U B; mỗi chỗ hư: CEDEX 4 ký tự — chữ đầu tự điền + gõ 3 ký tự, loại hư 15 mã, bên gây hư 4 mã, mô tả, 1–3 ảnh). AV / DAMAGE tự suy (có hư bên thứ 3 → DAMAGE, remark = "vị trí + loại hư" → Báo giá như cũ). W-SURVEY giữ nguyên. Bước Xác nhận có tóm tắt eEIR; hồ sơ container có dòng "Giám định — Tình trạng eEIR" (ảnh bấm XEM ẢNH). Phiếu eEIR chạy thử dùng đúng `damages[]`.
- **Người dùng đã chốt:** không bắt Giám định nhập số cont (Văn phòng nhập); AV/DAMAGE tự suy; CEDEX tạm gõ tay (sơ đồ lưới làm khi người dùng gửi **ảnh chụp sơ đồ 7 mặt** trong app Maersk); bỏ chữ ký lái xe.
- **Database:** migration mới **`20261120000001_gate_in_survey.sql`** (cột `gate_in_orders.survey`, RPC `record_gate_in_survey`) — pgTAP **355/355**, chạy thật **5/5** (đã sửa 2 bài thử thật cũ: thêm phần eEIR + booking 9–11 ký tự; bài N7 cập nhật theo việc luôn tải lệnh chưa trả chứng từ — từ bản sửa GOUT-002 30/10). Đã tắt + xóa Supabase local. **DB push giờ là 8 file `20261113` → `20261120`.**
- Kiểm thử: vitest **268 pass / 14 bỏ qua** • build PASS. **Chưa thử trên điện thoại thật** (camera nhiều ảnh, form chi tiết hư).
- **Bổ sung (ảnh app eEIR thật):** Không hư 20 ảnh, 11 mặt (thêm E / I / N / X cố định <mặt>XXX), mặc định Bẩn + Khách hàng, 3 ô ảnh, Hạ vỏ = IN-EMPTY-IMPORT_RETURN. Migration **`20261121000001`** (pgTAP 359/359). **DB push giờ là 9 file `20261113` → `20261121`.** Đối chiếu từng màn: `docs/design/EEIR_GIAM_DINH.md` mục 5b.
- **Lưới CEDEX đã làm** theo mô tả người dùng (chạm ô, mã tự điền; nhiều hàng = X, cột trái → phải — đã xác nhận). **Chọn SIZE CONT trước khi giám định** (20' 5 ô / 40' 45' 10 ô) — migration **`20261122000001`** (pgTAP 363/363, chạy thật 5/5). **Nhập tàu dùng cùng form eEIR** (size theo danh sách tàu, không ảnh cửa) — migration **`20261123000001`** (pgTAP 369/369). Current Move đã chốt (Q-058 xong: Nhập tàu IN-EMPTY-POSITION, Xuất tàu / Cấp sale OUT-EMPTY-POSITION); phiếu eEIR gồm Nhập tàu + Xuất tàu. **Size do Giám định chọn** → Văn phòng tự điền + khóa, trigger database (migration **`20261124000001`**, pgTAP 371/371). **DB push giờ là 12 file `20261113` → `20261124`.** Xuất tàu: **tạm chưa gửi eEIR** (người dùng chốt — chưa chụp ảnh). **Chờ người dùng:** Nhập tàu dùng form này + Current Move của tàu.
- **Việc tiếp:** (1) sơ đồ lưới CEDEX khi có ảnh; (2) Giám định bổ sung trên kệ (W-SURVEY → eEIR) và Cấp vỏ (DEC-198) dùng cùng `EeirSurveyFields`; (3) 4 câu cũ còn treo: Cấp vỏ 1–30 → 1–20 ảnh?, DEC-198/199 chỉ DRY?; (4) tab eEIR ở EDI hãng tàu; (5) EDI tự động (chờ thông số SFTP).

**▶ BÀN GIAO 2026-10-31 — DEC-202 TRẠNG THÁI & TIẾN ĐỘ CONT (ĐỌC TRƯỚC):**
- **Đã làm:** Tồn vỏ + Xe nâng → Đảo chuyển giữ **2 cột `TRẠNG THÁI` (`DAMAGE` / `AV`) + `TIẾN ĐỘ` (1 tiến độ chờ thực tế: `CHỜ GIÁM ĐỊNH`, `CHỜ VĂN PHÒNG`, `CHỜ VỆ SINH`, `CHỜ XE NÂNG`, `CHỜ BÁO GIÁ`, `CHỜ DUYỆT SỬA CHỮA`, `CHỜ SỬA CHỮA`)**; cột `TIẾN ĐỘ` nằm ngay bên cạnh cột `TRẠNG THÁI` (trước `PHÂN LOẠI`), xét theo thứ tự ưu tiên trong `yardProgress` (`src/services/yardStatus.ts`). Ô lọc Trạng thái + Tiến độ; Excel Tồn vỏ khớp màn hình; Đảo chuyển ô Trạng thái bên trái (`DAMAGE` / `AV`) + nhãn Tiến độ cuối dòng 1 + lọc Tiến độ.
- **Lưu ý cho agent:** trạng thái và tiến độ cont trên màn hình / Excel **chỉ** lấy từ `yardCondition` / `yardProgress` (không tự ghép conditionClass + cờ needs…); màu chỉ qua `yardStatusTone` (`shared.tsx`: AV `bg-success-bg text-success-fg`, DAMAGE `bg-danger-bg text-danger-fg`, mọi tiến độ CHỜ nền nhẹ `bg-accent-soft text-ink` theo `docs/DESIGN_SYSTEM.md` — không dùng `bg-pending` đậm trong bảng). `conditionClass` (AV / DAMAGE / W-SURVEY) vẫn là **tình trạng vỏ** dùng ở Giám định, hồ sơ, phiếu in, EDI — không đổi.
- **Cần thử tay:** Tồn vỏ lọc Trạng thái (`DAMAGE` / `AV`) và Tiến độ (7 tiến độ chờ thực tế); Đảo chuyển trên điện thoại.
- Kiểm thử: vitest **261 pass / 14 bỏ qua** • build PASS. Không migration (DB push vẫn là 7 file `20261113` → `20261119`).
- Mục tiêu phiên sau vẫn như khối dưới: eEIR Giám định Hạ / Cấp vỏ + EDI tự động (chờ người dùng gửi tài liệu + trả lời 4 câu).

**▶ MỤC TIÊU PHIÊN SAU (người dùng chốt 2026-10-30): (A) eEIR GIÁM ĐỊNH HẠ VỎ / CẤP VỎ • (B) EDI TRUYỀN DỮ LIỆU HÃNG TÀU**

**(A) Form Giám định theo eEIR — CHƯA LÀM** (chỉ cont MSK DRY — DEC-201). Hiện trạng:
- Giám định → Hạ vỏ: 1 ảnh cửa, AV / DAMAGE, remark hư nhanh — **chưa** khung Thông tin Maersk, **chưa** phân loại Không hư / Hao mòn / Bên thứ 3, **chưa** CEDEX.
- Giám định → Cấp vỏ (DEC-198): 1–30 ảnh — eEIR **tối đa 20**; chưa phần hư hỏng.
- Đã có: dựng phiếu + JSON (`src/services/carriers/maersk/eeir.ts`), chưa màn xem, chưa gửi.
- Form đề xuất (đã trình bày người dùng): khung THÔNG TIN MAERSK (API 1 — size/ISO, năm SX, hạng, cảnh báo cấm dùng / bán / trả hãng thuê) → ẢNH 1–20 → TÌNH TRẠNG (Không hư / Hao mòn / Bên thứ 3; bên thứ 3 mỗi chỗ hư: CEDEX 4 ký tự + loại hư 1–16 + bên gây hư 1–4 + mô tả + 1–3 ảnh, nút THÊM CHỖ HƯ) → số seal (tùy chọn). Số xe / SĐT / booking lấy từ Văn phòng.
- **4 câu phải hỏi lại đầu phiên (người dùng đã dừng trước khi trả lời):**
  1. Hạ vỏ cont MSK DRY: 1–20 ảnh (đề xuất) hay giữ 1 ảnh cửa?
  2. Cấp vỏ: giảm 1–30 → 1–20 ảnh (đề xuất) hay giữ, khi gửi lấy 20 ảnh đầu?
  3. Vị trí CEDEX: gõ tay 4 ký tự (đề xuất) hay chọn từ Danh mục (cần bảng mã)?
  4. DEC-198 ảnh cấp vỏ + DEC-199 booking: thu hẹp về chỉ cont DRY (đề xuất) hay giữ mọi cont MSK?
- Thứ tự làm: chốt 4 câu → form Giám định (Hạ vỏ + Cấp vỏ, dùng chung 1 khối `EeirDamageFields`) + lưu dữ liệu hư (types + service + migration + pgTAP) → tab eEIR ở EDI hãng tàu → migration DEC-199 database → khi có khóa staging: Edge Function API 1 (khung Thông tin Maersk) + API 2 (gửi phiếu, hàng chờ, gửi lại).

**(B) EDI CODECO tự động — CHƯA LÀM** (bản chạy thử tạo file đã xong — DEC-197). Cần thông số gửi (mục 14) → bảng nhật ký file theo giờ + lịch HH:00 + gửi SFTP + gửi lại + cảnh báo + công tắc Chạy thử / Gửi thật + chạy song song app cũ.

**Tài liệu người dùng chuẩn bị (đã liệt kê cho người dùng 2026-10-30):** xem trả lời cuối phiên trong hội thoại — tóm tắt: (A) khóa eEIR staging + JSON mẫu (ticket mục 17), 1 PDF eEIR Hạ vỏ + dung lượng PDF, email nhận PDF, bảng mã CEDEX (nếu có), ảnh chụp màn app eEIR Maersk phần nhập hư, trả lời 4 câu; (B) thông số gửi từ AutoEDI (giao thức, máy chủ, cổng, tên đăng nhập, thư mục, mật khẩu hay khóa), Maersk: giới hạn IP / file xác nhận / thư mục thử, trả lời Q-049 / Q-050 / Q-052 / Q-054 / Q-055, nơi chạy, vài file EDI app cũ cùng ngày để so. **Mật khẩu / khóa bí mật: người dùng tự nhập vào cấu hình máy chủ, không gửi agent.**

**▶ EDI / eEIR MAERSK — TRẠNG THÁI ĐẦY ĐỦ ĐỂ LÀM TIẾP (tài liệu chính: `docs/EDI_MAERSK.md`):**
- **Hiểu đúng 2 kênh:**
  - **EDI CODECO** (file text EDIFACT, mỗi giờ 1 file) = báo **lượt vào / ra bãi** cho Maersk — app cũ AutoEDI / ERPVINASHIP đang gửi. **Vẫn phải giữ** (Devy không tìm thấy API thay thế — mục 12.6).
  - **eEIR API** = **phiếu giao nhận điện tử** mỗi lượt (ảnh, hạng vỏ, hư hỏng) — bổ sung, chưa chắc thay CODECO (Q-061).
- **EDI CODECO — đã xong / còn lại:**
  - ✅ Builder `src/services/carriers/standards/codeco.ts` (`MAERSK_CODECO`, `codecoEvents`, `buildCodecoFile`); test `tests/edi-codeco.test.ts` dựng lại đúng file mẫu `202610290500.txt` — **sửa builder thì test này phải pass**. Định dạng chi tiết: mục 3; Hạ vỏ BGM 34 + GRADE; Cấp vỏ BGM 36 `++2+4` + booking; Cấp sale / Xuất tàu `++8+4` + Sale code / mã cảng đến.
  - ✅ Màn chạy thử `src/features/catalog/EdiWorkspace.tsx`; database tải theo giờ `loadEdiState` + `ediSource.ts`.
  - ⏸ **Tự động mỗi giờ + gửi SFTP** (mục 14): chờ người dùng lấy **thông số gửi từ app AutoEDI** (màn cài đặt / file cấu hình / log — lệnh PowerShell tìm cấu hình đã hướng dẫn, lọc bỏ dòng mật khẩu): giao thức FTP / SFTP, máy chủ, cổng, tên đăng nhập, thư mục, mật khẩu hay file khóa; + hỏi Maersk **giới hạn IP** (quyết định chạy Supabase hay máy IP cố định). **Không nhận mật khẩu / khóa** — người dùng tự nhập vào biến môi trường máy chủ.
  - Khi có thông số: bảng nhật ký file theo giờ (outbox) + lịch HH:00 + gửi + gửi lại 5/15/30 phút + cảnh báo đỏ (menu + màn Database) + công tắc Chạy thử / Gửi thật + chạy song song app cũ rồi mới tắt.
  - ⏸ Câu hỏi: Q-049 (giờ không có cont có gửi file rỗng), Q-050 (Nhập tàu có gửi), Q-052 (tin hủy / sửa khi đổi cont sau khi đã gửi), Q-054 (ai xem EDI), Q-055 (nhập muộn).
- **eEIR — đã xong / còn lại:**
  - ✅ Đọc xong eEIR External API v4.3 (mục 12): đăng nhập `id_token` 2 giờ; API 1 lấy thông tin cont (ISO, năm SX, hạng `smokeTested`, cảnh báo); API 2 gửi phiếu (JSON + ảnh, ≥ 1 ảnh, gửi trễ ≤ 24 giờ); API 3 thêm ảnh. Bảng trường bắt buộc ↔ dữ liệu MATRAN: mục 12.3. **Không chép khóa staging trong PDF vào repo.**
  - ✅ Ảnh cấp vỏ (DEC-198) — điều kiện bắt buộc của eEIR gate-out. Q-059 xong; Q-060 depot đã có email nhận PDF (nhập vào cấu hình khi làm, không viết cứng).
  - 📐 **Thiết kế màn Giám định theo eEIR** (mục 15, CHƯA CODE): khung "Thông tin Maersk" khi gõ số cont MSK; Hạ vỏ / Cấp vỏ / Nhập tàu / Xuất tàu thêm trường eEIR; kiểm tra booking 9–11 số + số xe ≤ 11; theo dõi phiếu CHỜ GỬI / ĐÃ GỬI / LỖI; thứ tự 3 bước (không khóa → staging → thật).
  - 📐 **PDF eEIR từ email** (mục 16): không thay ảnh; **lưu làm chứng từ** bằng Google Apps Script trong hộp thư → Edge Function → kho `eeir-pdf`, nút PDF eEIR trong hồ sơ. Chờ người dùng gửi 1 email mẫu (chụp người gửi / tiêu đề / tên file) + 1 PDF mẫu.
  - ✅ **Mẫu eEIR thật** (mục 18): mã depot **3HY**; Cấp vỏ = `OUT-EMPTY-EXP`; depot đang nhập tay app eEIR Maersk (2 ảnh cửa + bên trong); email từ `eeirappnoreply@maersk.com`, tiêu đề = số cont, file PDF = EIR Reference No → gắn PDF vào hồ sơ dễ.
  - ⏸ **Ticket Maersk** (mục 17 — nội dung đã gom): khóa eEIR staging + JSON mẫu (Q-056), moveType (Q-058 — dự đoán Hạ vỏ IMP, Cấp vỏ EXP, Nhập / Xuất tàu POS, cấp sale ?), Release for sale ghi gì vào `bookingNo`, eEIR thay CODECO? (Q-061), API tải PDF, SFTP IP / xác nhận.
  - ✅ Chốt 2026-10-30: **DEC-199** chặn booking cont MSK không phải 9–11 chữ số (Cấp vỏ Release for customer — chưa code); **DEC-200** hư cont MSK ghi theo **CEDEX** (chưa code — chờ danh mục mã CEDEX / bên gây hư).
  - ⏸ Câu hỏi nghiệp vụ còn: Q-065 Nhập / Xuất tàu có gửi eEIR + ghi gì ở số xe.
- **Bước tiếp theo đề xuất:** (1) bạn gửi ticket Maersk + lấy thông số AutoEDI; (2) trong lúc chờ, agent làm mục 15.4 bước 1 (phiếu eEIR chạy thử, không cần khóa) sau khi bạn chốt Q-058 tạm / Q-062 / Q-063.

**▶ BÀN GIAO CUỐI PHIÊN 2026-10-29 (KHUYA) — DEC-181 → DEC-191 — ĐỌC ĐẦU TIÊN (bổ sung khối "TỐI" bên dưới):**
- **Code:** nhánh **`agent/claude/perf-large-data`** đã push (HEAD mới nhất trên GitHub) — chứa DEC-175 → **DEC-191**. Vẫn **1 PR duy nhất** → `main` (chưa merge; `main` vẫn ở PR #47).
- **Database `matran-test`:** người dùng đã db push, báo "Remote database is up to date" sau DEC-188 → đã có tới **`20261112000001`** (đổi container). **Còn 2 file:**
  - `20261113000001_db_health.sql` (DEC-189 sức khỏe database — **bản đã sửa** dùng `assert_db_admin`);
  - `20261114000001_staff_profile.sql` (DEC-191 nhân viên + khôi phục `assert_admin` gốc).
  - `20261115000001_gate_out_swap_before_lift.sql` (DEC-192 đổi container khi chưa nâng hạ — thêm 2026-10-30).
  - `20261116000001_release_purpose.sql` (DEC-194 Release for sale + Sale code — thêm 2026-10-30).
- **EDI Maersk (OPEN-009) — TRẠNG THÁI 2026-10-30 (ĐANG CHỜ TÀI LIỆU, xem khối "EDI / eEIR" ngay dưới).
  - Nếu bạn đã lỡ push bản đầu của `20261113000001` thì `20261114000001` tự sửa lại — không cần làm gì thêm.
- **Bạn làm theo thứ tự:**
  1. `cd C:\Users\HP\Desktop\MATRAN-DEPOT` → `git pull` (đang ở nhánh `agent/claude/perf-large-data`).
  2. `npx supabase db push --linked --dry-run` → thấy 2 file trên → `npx supabase db push --linked` → `npx supabase migration list --linked` (cột Remote đủ tới `20261114000001`).
  3. GitHub tạo PR → Merge → chờ Vercel **Ready** → **Ctrl + F5**.
- **Đã làm phiên này (chưa ai thử trên trình duyệt):**
  - **Hồ sơ container** (DEC-181, 183, 184, 187, 188):
    - đầu trang giữ thông tin container;
    - bảng **LỊCH SỬ HỒ SƠ**: Thời gian | Bộ phận | Tác nghiệp | Nội dung (TẠO MỚI / SỬA / XÓA) | Chi tiết (nút mắt, ẩn mặc định; MỞ / ẨN TOÀN BỘ CHI TIẾT) | Nhân viên | Trạng thái (✓ xanh / đồng hồ cát);
    - cũ trên – mới dưới; mỗi việc chờ 1 dòng ĐANG CHỜ;
    - dựng từ dữ liệu tác nghiệp (`dossierHistory.ts`), không đọc nhật ký audit.
  - **Ảnh cửa cont Giám định hiện luôn** (DEC-182) ở chi tiết Giám định / Văn phòng Hạ vỏ và khi mở chi tiết dòng Giám định trong hồ sơ.
  - **ĐỔI CONTAINER** (DEC-185, 186):
    - Văn phòng → Trả chứng từ cấp vỏ, khi cont đã OUT, chưa trả chứng từ;
    - 2 lý do: kén vỏ / phát sinh hư hỏng; chọn cont thay thế cùng hãng / size / type;
    - **giữ mã CV- + chứng từ + phiếu thu + QR K80**;
    - Xe nâng phải **hạ cont cũ trước** (nhãn ĐỔI CONT ở Chờ hạ vỏ + Chờ cấp vỏ) rồi mới cấp cont mới;
    - hư hỏng → DAMAGE + nhãn **PHÁT SINH CẤP VỎ** → Chờ báo giá.
  - **Danh mục chung → Database** (DEC-189, chỉ Admin): dashboard sức khỏe database; cảnh báo vàng 70% / đỏ 85%; số đỏ trên menu (kiểm tra mỗi 15 phút); giới hạn dung lượng Admin nhập (mặc định gói Pro 8 GB / 100 GB).
  - **Menu chỉ mở 1 bộ phận một lúc** (DEC-190).
  - **User - Role dạng tab** (DEC-191): DANH SÁCH NHÂN VIÊN | VAI TRÒ & QUYỀN.
    - Thông tin chi tiết: giới tính, CCCD 12 số, năm sinh, quê quán, phòng ban — **độc lập vai trò**.
    - Chỉ Admin sửa; Admin + chính nhân viên xem.
    - Icon khiên → **Thông tin chi tiết** (chỉ xem).
- **Cần thử trên app thật:**
  1. Hồ sơ container: mở cont có sửa chữa / đảo chuyển / cấp vỏ → cột Bộ phận / Tác nghiệp / Trạng thái, nút mắt, MỞ TOÀN BỘ CHI TIẾT, dòng ĐANG CHỜ, in A4 / PDF.
  2. Đổi container đủ 2 lý do:
     - cấp cont → Xe nâng OUT → Trả chứng từ → ĐỔI CONTAINER;
     - Xe nâng cấp cont mới trước → **phải bị chặn**;
     - hạ cont cũ → cấp cont mới → Trả chứng từ in đúng cont mới;
     - lý do hư hỏng → cont cũ vào Chờ báo giá có nhãn PHÁT SINH CẤP VỎ.
  3. Admin → Danh mục chung → Database:
     - số liệu hợp lý;
     - nếu `matran-test` là gói Free → sửa giới hạn 500 / 1024 MB → xem cảnh báo + số đỏ trên menu.
  4. User - Role:
     - thêm nhân viên chỉ nhập họ tên + vai trò;
     - bấm dòng → nhập CCCD / năm sinh…;
     - đăng nhập nhân viên đó → icon khiên → Thông tin chi tiết.
  5. Menu: mở bộ phận khác → bộ phận trước tự thu gọn.
- **Kiểm thử:** vitest **230 pass / 14 bỏ qua** • build PASS • pgTAP **304/304** (Supabase local, đã tắt + xóa dữ liệu).
- **BỔ SUNG 2026-10-30 (DEC-192 → DEC-194 + EDI):**
  - **Đổi container trước khi nâng hạ** (DEC-192):
    - Trả chứng từ — cột CẤP VỎ hiện **đủ** lệnh đã thu tiền chưa trả chứng từ, kèm icon xe nâng: đã nâng = xanh token `success`, chưa nâng = xám trung tính (DEC-193);
    - chưa nâng → khóa Trả chứng từ, vẫn ĐỔI CONTAINER được;
    - đổi khi chưa nâng: cont cũ giữ chỗ (kén vỏ → cấp được ngay; hư hỏng → DAMAGE + PHÁT SINH CẤP VỎ + Chờ báo giá ngay); Xe nâng Chờ cấp vỏ chuyển sang cont mới (nhãn ĐỔI CONT);
    - icon chờ trong Lịch sử hồ sơ quay lại **đồng hồ**.
  - **Cấp vỏ — Tác nghiệp** (DEC-194): Release for customer (mặc định) / Release for sale (bắt buộc **Sale code**); các bước sau giống nhau; báo cáo Cấp vỏ vẫn gồm cấp sale.
  - **EDI / eEIR Maersk (OPEN-009) — tiến độ 2026-10-30, ĐANG CHỜ TÀI LIỆU:**
    - **Đã xong:**
      - EDI CODECO **chạy thử** (DEC-197, Danh mục chung → EDI hãng tàu): Hạ vỏ / Cấp vỏ / Cấp sale / Xuất tàu, dựng lại đúng từng ký tự file app cũ; **chưa gửi**.
      - Release for sale + Sale code (DEC-194); mã ISO 6346 (DEC-195); mã cảng đến Xuất tàu (DEC-196).
      - Đọc xong eEIR External API v4.3 (`docs/EDI_MAERSK.md` mục 12); Devy không xác nhận được API thay CODECO → **giữ CODECO**, eEIR là phiếu giao nhận bổ sung.
    - **Chờ người dùng — EDI tự động mỗi giờ + gửi SFTP** (`docs/EDI_MAERSK.md` mục 14, Q-053):
      - lấy thông số gửi từ app **AutoEDI / ERPVINASHIP** đang chạy (màn cài đặt / file cấu hình / file log): giao thức FTP / SFTP, máy chủ, cổng, tên đăng nhập, thư mục gửi, mật khẩu hay file khóa — **không gửi mật khẩu / khóa cho agent**;
      - hỏi Maersk: **có giới hạn IP gửi không** (quyết định chạy trên Supabase hay máy có IP cố định), có file xác nhận / báo lỗi, có thư mục thử.
      - Có thông số → làm: nhật ký file theo giờ + lịch tạo file + gửi + gửi lại + cảnh báo, công tắc Chạy thử / Gửi thật, chạy song song app cũ.
    - **Chờ người dùng — eEIR API:** support ticket Maersk xin **client id / secret eEIR** (staging trước) + mẫu `inspectionDetails` JSON (Q-056) + trả lời Q-058 → Q-063 (moveType, ảnh Cấp vỏ, email nhận PDF, eEIR có thay CODECO, hư bên thứ 3, độ dài booking).
    - **DEC-198 đã làm (2026-10-30):** Giám định chụp ảnh cấp vỏ cont MSK (Q-059) — ảnh này sẽ dùng cho eEIR gate-out. Q-060: depot đã có email nhận PDF eEIR (nhập vào cấu hình khi làm eEIR).
    - **Chưa trả lời:** Q-049 (giờ không có cont), Q-050 (Nhập tàu), Q-052 (tin hủy / sửa), Q-054 (ai xem EDI), Q-055 (nhập muộn).
  - **Migration mới chờ db push:** `20261115000001_gate_out_swap_before_lift.sql`, `20261116000001_release_purpose.sql` (cùng `20261113000001`, `20261114000001` nếu chưa đẩy).
  - **Cần thử thêm:**
    1. Trả chứng từ: cont chưa nâng (icon xám) → nút Trả chứng từ khóa → ĐỔI CONTAINER → Xe nâng Chờ cấp vỏ thấy cont mới nhãn ĐỔI CONT → cấp → icon xanh → Trả chứng từ.
    2. Cấp vỏ chọn Release for sale → bắt buộc Sale code → hồ sơ container ghi Sale code.
  - **Kiểm thử:** vitest **236 pass / 14 bỏ qua** • build PASS • pgTAP **320/320** (local, đã tắt + xóa dữ liệu).
- **Việc tiếp theo đề xuất:**
  1. Góp ý sau đợt thử trên.
  2. Quy trình **nhân viên tự cập nhật + Admin xác minh** thông tin chi tiết (DEC-191 để sau).
  3. Đổi container khác size / type, hoặc đổi khi lệnh **chưa cấp ra mà đã thu tiền** (Q-012 còn mở — cần quy trình chênh lệch / hoàn tiền OPEN-008).
  4. Lịch sử hồ sơ đầy đủ SỬA / XÓA (sửa thông tin Văn phòng, sửa vị trí, mở khóa, hủy chứng từ) → cần đọc nhật ký audit + mở quyền đọc theo hồ sơ (migration).
  5. Việc còn từ khối "TỐI": Phiếu thu phân trang ở database; mở app chỉ lấy cột cần; Q-044 import tồn vỏ.
- **LƯU Ý NGHIỆP VỤ MỚI (agent):**
  - Lịch sử hồ sơ chỉ dựng trong `dossierHistory` (thêm bước mới → thêm dòng + mục chờ + `task` ở đây; đổi container dùng `SWAP_TASK`).
  - Đổi container:
    - lệnh CV- **chuyển sang cont mới** (`masterDossierCode` đổi); lượt cũ tìm lệnh qua `swaps[].fromMasterDossierCode` (`resolveDossier`, `loadDossierState` + chỉ mục GIN);
    - chặn cấp bằng `swapPlacementBlocker` (service + `execute_gate_out`).
  - Database: số liệu chỉ từ RPC `db_health`, **không bao giờ** trả mật khẩu / khóa / chuỗi kết nối / câu truy vấn; ngưỡng ở `dbHealth.ts`.
  - Nhân viên:
    - CCCD … nằm trong bảng `staff` (RLS `staff_self_or_admin`) — **không** đưa vào `staff_directory`, **không** ghi CCCD vào nhật ký;
    - phòng ban ≠ vai trò.
- **LƯU Ý KỸ THUẬT (agent):**
  - **Không ghi đè hàm dùng chung** (`assert_admin`, `assert_permission`…) trong migration mới — DEC-189 đã lỡ ghi đè `assert_admin` (sai câu báo cho mọi thao tác Admin), pgTAP không bắt vì chỉ so "%chỉ Admin%". Tạo hàm riêng; test câu báo đầy đủ.
  - `alter type … add value` (enum `SWAP_RETURN`) chạy được trong migration; pgTAP cùng giao dịch có `now()` không đổi → đừng dựa `order by performed_at` để lấy "dòng mới nhất".
  - App là con của RemoteApp → effect của App chạy **trước** khi RemoteApp đăng ký client → kiểm tra trễ (`setTimeout`) như cảnh báo Database.
  - Smoke test menu đếm 10 biểu tượng mobile → nhóm thu gọn vẫn render (ẩn bằng `hidden`), đừng bỏ khỏi DOM.
  - Heredoc dài trong Bash hay vỡ ("unexpected EOF") → viết script Python ra scratchpad rồi chạy.
- **LƯU Ý LÀM VIỆC VỚI NGƯỜI DÙNG (bổ sung):** "cập nhật gihub" = push nhánh hiện tại (người dùng luôn đồng ý push sau mỗi việc nhưng vẫn hỏi trước theo AGENTS). Người dùng đưa yêu cầu dần từng lớp trên cùng một màn (hồ sơ: bảng → ẩn chi tiết → cột bộ phận → tác nghiệp → trạng thái) → giữ code dễ thêm cột. Có đánh đổi về dữ liệu / database thì hỏi bằng lựa chọn có đề xuất trước khi làm.

**▶ BÀN GIAO CUỐI PHIÊN 2026-10-29 (TỐI) — ĐỌC ĐẦU TIÊN (thay khối "2026-10-29" bên dưới):**
- **Code:** nhánh **`agent/claude/perf-large-data`** đã push (HEAD mới nhất trên GitHub). Chứa **toàn bộ** DEC-175 (vượt giờ), DEC-176 (ảnh sửa chữa), DEC-177 (header 1 dòng), DEC-178 (dữ liệu lớn), DEC-179 + DEC-180 (báo cáo theo bộ phận). Hai nhánh `agent/claude/repair-photos`, `agent/claude/header-account-menu` là phần con — **không tạo PR riêng**. `main` vẫn ở PR #47.
- **Database `matran-test`:** người dùng đã db push (máy HP, đã `supabase link`) tới **`20261109000001_report_paging.sql`**. **Còn 1 file:** `20261110000001_department_reports.sql` (chỉ thêm chỉ mục).
- **Bạn làm theo thứ tự:**
  1. `cd C:\Users\HP\Desktop\MATRAN-DEPOT` (máy HP) — hoặc `C:\Users\Admin\Desktop\MATRAN-DEPOT\MATRANDEPOT` (máy cũ, phải `git checkout agent/claude/perf-large-data` + `git pull`).
  2. `npx supabase db push --linked --dry-run` → phải thấy đúng `20261110000001_department_reports.sql` → `npx supabase db push --linked`.
  3. GitHub tạo PR `agent/claude/perf-large-data` → `main` → Merge → chờ Vercel **Ready** → **Ctrl + F5**.
- **Cần thử trên app thật (chưa ai thử trên trình duyệt):**
  1. **Header 1 dòng** (DEC-177): tên màn | Góp ý (icon) | 🛡 Quản trị hệ thống → Thông tin nhân viên / Tải lại / Đổi mật khẩu / Đăng xuất. Thử trên điện thoại.
  2. **Ảnh** (DEC-178): hồ sơ container / chi tiết Văn phòng / Giám định chỉ có nút **XEM ẢNH (n)** — bấm mới hiện ảnh.
  3. **Tìm số cont** mọi ô: gõ 5 số đầu seri → gợi ý; đủ 7 số → đúng cont.
  4. **Báo cáo** (DEC-179 / 180): menu chỉ còn Giám định / Văn phòng / Vệ sinh / Xe nâng / Sửa chữa (+ Góp ý cho Admin); bấm vào → tab. Đăng nhập Vệ sinh / Xe nâng / Sửa chữa → chỉ thấy bộ phận mình. Lọc > 3 tháng ở Hạ vỏ / Cấp vỏ / Sửa chữa → đổi trang nhanh; Xuất Excel.
  5. Mở app bằng tài khoản hiện trường → nhanh hơn trước; mở hồ sơ container cũ (từ báo cáo) → đủ các bước + Thanh toán.
  6. Từ phiên trước còn: camera chụp ảnh sửa chữa trên điện thoại thật; Vượt giờ trong Sản lượng.
- **Kết quả thử tải (Supabase local, 50.000 lượt, 2.000 cont tồn):** mở app Admin 1,4–1,7 giây / ~11 MB (trước 11,7 giây / 38,6 MB hoặc lỗi quá 8 giây); Xe nâng 0,5–1 giây; đồng bộ 0,08–0,15 giây; mở hồ sơ 0,04–0,09 giây; tìm số cont 7–14 ms; mỗi trang báo cáo 40–140 ms với mọi khoảng lọc; Excel Hạ vỏ 3 tháng (46.000 dòng) ~9 giây; Sản lượng 3 tháng 6 giây. Bài thử: `tests/load.local.test.ts` (`MATRAN_LOAD=1`, tạo tài khoản local `admin` / `123456` + `xn.load` / `123456`).
- **Lỗi đã sửa nhờ thử tải (ghi để không lặp lại):**
  - RLS `using (public.is_active_staff())` gọi hàm **từng dòng** → đăng nhập lỗi "statement timeout" khi dữ liệu lớn. Nay bọc `(select …)` (migration `20261108000001`, pgTAP 0012 chặn policy mới quên bọc).
  - Báo cáo Sửa chữa / Sản lượng bản database **thiếu phiếu** của cont hạ trước khoảng lọc (thiếu 57 / 15.002 trong 30 ngày) — nay đúng.
  - Hàm báo cáo dò lồng nhau (Excel lặp từng trang 20 dòng; `find` mỗi dòng) → Excel 3 tháng 68 giây → 0,2 giây.
- **Việc tiếp theo đề xuất:**
  1. Góp ý sau đợt thử trên.
  2. **Phiếu thu phân trang ở database** (còn tải theo khoảng, 3 tháng; bộ lọc Hóa đơn / Tác nghiệp đang tính trên máy).
  3. Mở app chỉ lấy **cột màn hình cần** (hiện ~11 MB / 2.000 cont vì `select *`) — đo trước / sau bằng bài thử tải.
  4. Q-044 import tồn vỏ ban đầu; chốt Supabase Pro (ảnh không tự xóa).
- **Docker / Supabase local:** đã xóa dữ liệu thử (`supabase stop --no-backup`) khi bàn giao. File `.env.local` (trỏ Supabase local, chỉ khóa anon local) **vẫn còn** — agent không xóa được (bị chặn). Muốn `npm run dev` chạy bản Demo: xóa / đổi tên `.env.local`; muốn chạy với database local: bật Docker → `npx supabase start` → tạo lại tài khoản bằng bài thử tải.
- **LƯU Ý NGHIỆP VỤ MỚI (agent):**
  - **Header** (DEC-177): không thêm nút tài khoản rời ra header — thêm vào `AccountMenu`.
  - **Ảnh** (DEC-178): hiển thị ảnh kho chỉ qua `PhotoGallery` / `PhotoZoom`; dữ liệu chỉ giữ đường dẫn; link xin qua `photoLink.ts`. **Không** tạo ảnh thu nhỏ (người dùng chưa cần).
  - **Tìm số cont** (DEC-178): chỉ dùng `matchContainerNo` (`containerSearch.ts`) — không viết `containerNo.includes(...)`.
  - **Báo cáo** (DEC-179 / 180): báo cáo mới = tab trong `DEPT_REPORTS` (`ReportsWorkspace.tsx`) + quyền theo mã báo cáo trong `MENU_ACCESS`; không thêm dòng menu. Báo cáo nhiều dòng dùng `usePagedReport` + `loadReportPage` (thêm `ServerReportKind`). Sửa chữa xem được Sản lượng (gồm lương cả bộ phận) — người dùng chọn, đã báo.
  - Cửa sổ dữ liệu làm việc = **từ 00:00 hôm nay** (`workingWindowStart`), không còn 7 ngày; vai trò không thu tiền không tải phiếu thu / giao dịch (`seesPayments`).
- **LƯU Ý KỸ THUẬT (agent):**
  - Thêm truy vấn / bảng mới → chạy `tests/load.local.test.ts` trên Supabase local (`MATRAN_LOAD=1 MATRAN_LOAD_TOTAL=50000 MATRAN_LOAD_DAYS=100`, nạp ~3 phút). Đo ngay sau khi nạp thì "đồng bộ" tải lại phần vừa nạp (lớp chồng 1 phút) — chờ > 60 giây rồi đo.
  - pgTAP giả định database **sạch** (mã đầu ngày `-001`) → chạy sau `npx supabase db reset`, không chạy sau khi nạp thử tải.
  - PostgREST nối `gate_out_orders` ↔ `containers` có 2 khóa ngoại → phải ghi rõ `containers!container_id!inner(...)`. `location_history` (partition) không có khóa ngoại → không lọc hãng tàu ở báo cáo Xe nâng.
  - PostgREST trả tối đa 1.000 dòng / lần → Excel lấy theo đợt 1.000.
  - Lệnh `psql` / `docker exec … psql` bị chặn → kiểm database bằng pgTAP / test chạy thật.
  - Python heredoc trong Bash hay vỡ khi chuỗi có 3 dấu nháy liền nhau → viết script ra thư mục scratchpad rồi chạy.
- **LƯU Ý LÀM VIỆC VỚI NGƯỜI DÙNG (bổ sung 2026-10-29 tối):** người dùng hay gửi tin bị cắt giữa câu → làm phần chắc chắn, hỏi lại phần bị cắt. Muốn làm việc lớn theo từng bước, mỗi bước 1 commit; "push" = push nhánh hiện tại; muốn agent **đề xuất + giải thích bằng số đo** trước khi làm việc tối ưu.

**▶ BÀN GIAO PHIÊN 2026-10-29 (trước — DEC-175 / 176, đã gộp vào khối trên):**
- **Code:** nhánh `agent/claude/repair-photos` **đã push** — chứa toàn bộ DEC-175 (vượt giờ) + DEC-176 (ảnh sửa chữa). Nhánh `agent/claude/repair-overtime` là phần con, **không cần PR riêng** (chưa push). `main` vẫn ở PR #47.
- **Bạn làm theo thứ tự (database trước, giao diện sau):**
  1. `cd C:\Users\Admin\Desktop\MATRAN-DEPOT\MATRANDEPOT` → `git fetch` → `git checkout agent/claude/repair-photos` → `git pull`.
  2. `npx supabase db push --linked --dry-run` — phải thấy **đúng 2 file**: `20261106000001_repair_overtime.sql`, `20261107000001_repair_photos.sql`.
  3. `npx supabase db push --linked`.
  4. GitHub: tạo PR `agent/claude/repair-photos` → `main` → Merge. Chờ Vercel **Ready** → **Ctrl + F5**.
  5. Chưa db push mà đã merge → app lỗi tải danh mục (`repair_overtime_settings`) và Sửa chữa không hoàn tất được (`complete_repair_with_photos`).
- **Cần thử trên app thật (chưa ai thử):**
  1. **Điện thoại thật** — Sửa chữa → Chờ sửa chữa: gõ vài số cont → chọn → tổ → nhân viên → **CHỤP ẢNH HOÀN THÀNH SỬA CHỮA**: bấm chụp liên tục, nút **.5 / 1× / 2× / 3×**, chụm 2 ngón, **Đèn**, xóa 1 ảnh, Xong → Xác nhận hoàn tất. Ghi lại máy (iPhone / Android + trình duyệt) nếu thiếu nút .5 / đèn.
  2. Hồ sơ container của cont vừa sửa → bước Sửa chữa có ảnh, bấm phóng to.
  3. Supabase → Storage: `repair-photos/ANH-SUA-CHUA/2026/…/<tổ>/<số cont>/`; ảnh Giám định mới ở `door-photos/ANH-GATE-IN/2026/…` (ảnh cũ giữ đường dẫn cũ).
  4. Danh mục chung → Sửa chữa → BẬC THỢ → khối **Vượt giờ** (200 giờ / 3.000 đ) → Báo cáo → Sửa chữa → SẢN LƯỢNG SỬA CHỮA: 3 cột mới + Tổng tiền; lọc **Tháng này** để xem vượt giờ theo tháng; Xuất Excel.
- **Việc tiếp theo đề xuất:** việc từ góp ý sau đợt thử trên; Q-044 import tồn vỏ; chốt Supabase Pro (ảnh không tự xóa → dung lượng tăng ~3 GB / tháng); hướng dẫn quản trị **tải backup ảnh rồi xóa tay** (chưa viết — làm khi bạn cần).
- **Docker / Supabase local:** máy này (`C:\Users\HP\Desktop\MATRAN-DEPOT`) vừa tải image + chạy local 2026-10-29, **còn bật** khi bàn giao (ổ C còn ~18 GB trước khi tải image). Không sửa database thì: `npx supabase stop` → tắt Docker Desktop → `wsl --shutdown` → (cần chỗ) xóa `%LOCALAPPDATA%\Docker\wsl\disk\docker_data.vhdx`.
- **LƯU Ý NGHIỆP VỤ MỚI (agent):**
  - Ảnh **không tự xóa** — không thêm lại lịch xóa / hạn ảnh. `expired_photo_paths()` cố ý trả rỗng; cột `photo_expires_at` còn nhưng không dùng.
  - Ảnh mới chỉ chụp bằng `PhotoCamera`, nén bằng `src/services/photo.ts` (< 200 KB), đường dẫn bằng `gateInPhotoPath` / `repairPhotoPath` (**không dấu** — Supabase Storage không nhận chữ có dấu). Kho `repair-photos` chặn file ≥ 200 KB (204800 byte).
  - Sửa chữa: `completeRepairTask` bắt buộc `photos` 1–30 (`REPAIR_PHOTO_MIN` / `REPAIR_PHOTO_MAX`); database gọi `complete_repair_with_photos` (bọc `complete_repair_task` — không sửa hàm cũ). Màn Chờ sửa chữa **không có ô quét QR** (các màn hiện trường khác vẫn quét).
  - Vượt giờ tính **theo khoảng đang lọc**, theo từng dòng tổ + nhân viên; mốc / đơn giá dùng giá trị **hiện tại** (không chốt theo kỳ như đơn giá bậc thợ — người dùng chưa yêu cầu).
- **LƯU Ý KỸ THUẬT (agent):**
  - Máy này là `C:\Users\HP\…` (khác máy người dùng `C:\Users\Admin\…`). `node_modules` từng thiếu gói đã có trong lockfile → `npm install` (không đổi package.json / lockfile).
  - Supabase local trên máy này: `npx supabase start -x edge-runtime,postgres-meta,studio,imgproxy,logflare,vector,mailpit,realtime,supavisor` (vẫn đủ Storage cho test ảnh). Test chạy thật: `MATRAN_LOCAL_SUPABASE_URL=http://127.0.0.1:54321` + `ANON_KEY` / `SERVICE_ROLE_KEY` từ `npx supabase status -o env`.
  - Test chạy thật chạy **song song** → số cont thử phải khác tiền tố (`TSTU` ở N2–N6, `RPTU` ở test ảnh) — trùng mili giây đã làm fail 1 lần.
  - Không có `gh` trên máy này → push rồi đưa link tạo PR.
  - `sed -i` trên file CRLF đổi được nhưng Git báo "LF will be replaced by CRLF" — bình thường; kiểm `git diff --stat` sau mỗi lần sửa bằng lệnh.
- **LƯU Ý LÀM VIỆC VỚI NGƯỜI DÙNG (bổ sung 2026-10-29):** người dùng trả lời câu hỏi bằng ý riêng ngoài các lựa chọn (VD "tối thiểu 1, tối đa 30"; "ảnh gate in không xóa, lưu theo năm/tháng/ngày") → làm đúng ý đó, kể cả khi nó **thay quy tắc cũ** (DEC-159) — ghi DEC mới + đánh dấu DEC cũ "ĐÃ THAY". Việc đụng database: hỏi trước (AskUserQuestion) các điểm hiểu 2 cách; người dùng muốn **chạy pgTAP trên Docker trước khi push**.

**▶ 2026-10-29 — DEC-176 ẢNH HOÀN THÀNH SỬA CHỮA (nhánh `agent/claude/repair-photos`, tách từ `repair-overtime`):**
- Chờ sửa chữa: bỏ quét QR → **Tìm theo số container**; chọn tổ → nhân viên → **CHỤP ẢNH HOÀN THÀNH SỬA CHỮA** (1–30 ảnh) → Xác nhận hoàn tất.
- Màn chụp kiểu iPhone `src/components/PhotoCamera.tsx`; nén `src/services/photo.ts` (< 200 KB). Thư mục: `ANH-SUA-CHUA/năm/tháng/ngày/tổ/số cont` (kho `repair-photos`), Gate in `ANH-GATE-IN/năm/tháng/ngày` (kho `door-photos`).
- **Ảnh không tự xóa nữa** (thay DEC-159) — quản trị tải backup rồi xóa tay. Dung lượng tăng ~3 GB / tháng → cần Supabase Pro (100 GB) khi chạy thật.
- **Migration mới `20261107000001_repair_photos.sql`** (sau `20261106000001`). db push **trước** khi merge — chưa push thì Sửa chữa hoàn tất bị lỗi (RPC mới chưa có).
- Kiểm thử: `tsc` PASS, vitest **194 pass / 6 bỏ qua** (6 = test chạy thật, cần Supabase local), `vite build` PASS. **Supabase local 2026-10-29: pgTAP 231/231** (sửa test 0005 số 7 theo quy tắc không tự xóa ảnh), **chạy thật 5/5** (N1, N2–N6, mới `remote.repair.local.test.ts`: tải ảnh thật → hoàn tất → link ảnh mở được, kho chặn ≥ 200 KB, ảnh Gate in vào ANH-GATE-IN). **Chưa thử camera trên điện thoại thật** (zoom .5 / đèn phụ thuộc máy + trình duyệt — iPhone Safari có thể không có đèn / .5).
- Bản Demo: ảnh lưu trong localStorage (~5 MB) → chụp nhiều ảnh có thể không giữ được sau khi tải lại trang (chỉ Demo).

**▶ 2026-10-29 — DEC-175 VƯỢT GIỜ SỬA CHỮA (nằm trong nhánh `agent/claude/repair-photos`):**
- Báo cáo → Sửa chữa → SẢN LƯỢNG SỬA CHỮA thêm **Lương sản phẩm** (= Tổng tiền sản phẩm cũ) / **Giờ vượt giờ** (giờ công trong khoảng lọc trên 200) / **Sản phẩm vượt giờ** (3.000 × giờ vượt); **Tổng tiền sản phẩm (VND)** = Lương sản phẩm + Sản phẩm vượt giờ. Excel tổng hợp cùng thứ tự.
- Mốc 200 giờ + đơn giá 3.000 đ: Admin sửa ở Danh mục chung → Sửa chữa → tab BẬC THỢ → khối **Vượt giờ**.
- **Có migration mới `20261106000001_repair_overtime.sql`** → sau khi push: `db push --linked --dry-run` rồi `db push --linked` **trước** khi merge (chưa push thì app báo lỗi tải danh mục `repair_overtime_settings`).
- Kiểm thử: `tsc` PASS, vitest PASS, `vite build` PASS. pgTAP 0010 pass (local 2026-10-29, tổng 231/231). Chưa thử trên trình duyệt.
- Máy này `node_modules` thiếu `qrcode` / `qr-scanner` / `jspdf` / `html2canvas-pro` (đã có trong lockfile) → đã chạy `npm install` (package.json / lockfile không đổi).

**▶ ĐIỂM DỪNG CUỐI NGÀY 2026-10-28:**
- **ĐÃ XONG HẾT, ĐÃ LÊN TEST:** `main` = PR #46 (`2e39021`) — đủ **DEC-164 → DEC-174**. `matran-test` đã `db push` đủ migration tới **`20261105000001_repair_grades.sql`** (người dùng xác nhận). Vercel build từ `main`. Không còn nhánh / migration nào chờ.
- **Ca mới (agent):** `git checkout main` → `git pull` → tách nhánh mới `agent/claude/<việc>` từ `main`. Kiểm thử: `npx tsc -b`, `npx vite build`, `npx vitest run` (**186 pass / 3 bỏ qua**). pgTAP local **213/213**.
- **Người dùng cần thử trên app thật (chưa ai thử):**
  1. Danh mục chung → Sửa chữa: tab **BẬC THỢ** (tạo bậc + nhân công đ/giờ) → **TỔ SỬA CHỮA** (tạo theo số lượng) → **NHÂN VIÊN SỬA CHỮA** (gán tổ + bậc từng người; dòng "Thiếu cấu hình" phải hết).
  2. Sửa chữa → Chờ sửa chữa: nhãn **CHỜ SỬA CHỮA**; hoàn tất 1 cont (chọn tổ + nhân viên) → Báo cáo → Sửa chữa → **SẢN LƯỢNG SỬA CHỮA**: giờ chia, **Nhân công bậc thợ**, **Tổng tiền sản phẩm (VND)**; đổi đơn giá bậc → cont cũ phải giữ giá cũ.
  3. Văn phòng → Xuất tàu → chi tiết: in EEIR từng cont + **XUẤT PDF** (mở file xem chữ nét không); hồ sơ cont "Không kịp" có mộc **KHÔNG XUẤT TÀU**; bước Duyệt xuất tàu có "Tiến độ thực tế".
  4. Hồ sơ container A4 → **XUẤT PDF** tải thẳng file.
  5. Để 1 tab mở cũ → sau lần merge sau bấm Xuất Excel → phải báo "bản cập nhật mới" + tự tải lại (DEC-172).
  6. Vẫn chưa: **in thật máy K80**, **quét QR trên điện thoại thật**.
- **Việc lớn còn lại:** Q-044 import tồn vỏ ban đầu (`docs/IMPORT_TON_VO_BAN_DAU.md`); chốt Supabase Pro + `matran-prod`; Q-032 SePay (người dùng quyết sau test — **không làm trước**).
- **Docker:** Supabase local còn bật sau khi chạy thử 2026-10-28 → hỏi người dùng rồi `npx supabase stop` → tắt Docker → `wsl --shutdown` → xóa `docker_data.vhdx` nếu cần chỗ (ổ C ~17 GB trống).
- **LƯU Ý LÀM VIỆC VỚI NGƯỜI DÙNG (bổ sung 2026-10-28):**
  - **Giữ đúng chữ** người dùng gửi cho tên cột / nút / nhãn (VD đã đổi 2 lần: "Thành tiền" → "Tổng lương sản phẩm" → chốt **"Tổng tiền sản phẩm (VND)"**, "Nhân công bậc thợ (đ / giờ)"). Có sẵn chức năng tương tự → nói rõ "đã có, chỉ đổi tên".
  - Việc đụng database (bảng / cột mới) → **hỏi trước bằng AskUserQuestion** các điểm hiểu 2 cách (VD đơn giá là tiền/giờ hay hệ số; tự lấy theo bậc hay sửa riêng). Ưu tiên trigger / cột thêm thay vì sửa hàm RPC cũ.
  - Số tiền / đơn giá theo thời gian → **chốt giá tại thời điểm phát sinh** (người dùng: "đơn giá cũ tính theo giá cũ").
  - Không hỏi nội dung danh mục (tên khách, phí…) — danh mục người dùng tự tạo.
  - Người dùng chạy lệnh Supabase **sai thư mục** (`MATRAN-DEPOT` thay vì `MATRAN-DEPOT\MATRANDEPOT`) → lỗi "Cannot find project ref". Luôn ghi lệnh kèm `cd C:\Users\Admin\Desktop\MATRAN-DEPOT\MATRANDEPOT`.
  - Người dùng bảo "push" → push nhánh + đưa link PR; người dùng tự merge. Có migration → nhắc `db push --linked --dry-run` trước merge.
- **LƯU Ý KỸ THUẬT AGENT (bổ sung 2026-10-28):**
  - Build / test gộp hay **hết bộ nhớ** → chạy tách `npx tsc -b`, `npx vite build`, `npx vitest run`, ghi log ra file.
  - **Không dùng sed / `node -e` / heredoc JS** để thay chuỗi có `\`, `${}`, backtick — đã hỏng script 3 lần hôm nay. Dùng công cụ Edit; file CRLF.
  - Chạy thử migration: `npx supabase start -x edge-runtime,postgres-meta,studio` → `npx supabase test db` → test chạy thật đặt `MATRAN_LOCAL_*` từ output start (ANON_KEY / SERVICE_ROLE_KEY) → kiểm trigger bằng `docker exec -i supabase_db_MATRANDEPOT psql -U postgres` trong `begin … rollback`.
  - Danh mục Sửa chữa: nhân viên = user role `REPAIR_STAFF`; gán qua `assignRepairStaff` / RPC `catalog_assign_repair_staff` (1 người 1 tổ). Bậc thợ `repairGrades` / bảng `repair_grades`. Báo cáo Sản lượng: `queryRepairOutput` dùng `repairMemberRates` (giá chốt), thiếu thì giá hiện tại.
  - In / PDF: `exportPdf` (async) chụp **bản xem trong cửa sổ đang mở** (`[role=dialog] .k80-sheet` / `.dossier-a4`) — giấy tờ mới muốn xuất PDF phải hiện trong `PrintPreviewModal`.

**▶ BÀN GIAO 2026-10-28 tối — DEC-167 → DEC-174 (đã merge PR #46, đã db push):**
- DEC-172: lên bản mới → tab cũ lỗi "Failed to fetch dynamically imported module" → báo + tự tải lại trang (`vite:preloadError`, `src/main.tsx`).
- DEC-173: Danh mục chung → Sửa chữa 3 tab **NHÂN VIÊN SỬA CHỮA** (user role Sửa chữa; bắt buộc Tổ + Bậc thợ; giờ công bậc thợ tự lấy theo bậc) / **TỔ SỬA CHỮA** (tạo theo số lượng) / **BẬC THỢ** (đơn giá / giờ). Bỏ gõ tên nhân viên tay. Báo cáo Sản lượng thêm Bậc thợ / Đơn giá / Thành tiền.
- DEC-174: **đơn giá chốt lúc sửa xong** — đổi đơn giá bậc thợ sau không đổi kỳ cũ (`repairMemberRates`; DB `work_order_members.grade_name / hourly_rate` + trigger, cùng migration `20261105000001`). Cont sửa trước khi có bậc thợ → lấy giá hiện tại.
- DEC-167: EEIR XUẤT TÀU in ngay khi lập danh sách (nút in từng cont ở Văn phòng → Xuất tàu → chi tiết); **XUẤT PDF tải thẳng file** (`exportPdf` async, jspdf + html2canvas-pro, chụp bản xem trong cửa sổ đang mở).
- DEC-168: **bỏ** in EEIR cả danh sách; hồ sơ cont Xuất tàu "Không kịp" → nút phiếu khóa + **mộc đỏ KHÔNG XUẤT TÀU**; dòng tàu trong hồ sơ bỏ chữ "EEIR (K80)".
- DEC-169: hồ sơ — bước Văn phòng — Duyệt xuất tàu: "Xác nhận hoàn thành danh sách xuất tàu <tàu>" + "Tiến độ thực tế : đã xuất/tổng".
- DEC-170: Báo cáo → Sửa chữa tab **SẢN LƯỢNG SỬA CHỮA** — giờ công cont chia đều số nhân viên tác nghiệp, chỉ cont đã sửa xong; lọc thời gian / tổ / nhân viên; Excel 2 sheet (`queryRepairOutput`, `RepairOutputReport.tsx`).
- DEC-171: Chờ sửa chữa — nhãn đầu dòng **CHỜ SỬA CHỮA** (prop `label` của `OperationBadge` / `QueueListRow`).
- Đã chốt: mật khẩu giữ logic cũ; **OPEN-003 / OPEN-008 giữ hiện trạng**; A.1c đóng (danh mục do người dùng tự tạo — **không hỏi nội dung danh mục**); Q-032 chờ, dự định **SePay** — không làm trước.
- Kiểm thử (lúc DEC-171): `tsc` + `vite build` PASS, vitest 182 pass / 3 bỏ qua. **Chưa thử trình duyệt, chưa in thật, chưa mở file PDF xuất ra.**
- **Người dùng cần thử:** EEIR Xuất tàu in từng cont + XUẤT PDF (hồ sơ A4 + phiếu K80 — chữ có nét không); mộc KHÔNG XUẤT TÀU; tab Sản lượng sửa chữa (số giờ chia đúng chưa); nhãn Chờ sửa chữa.
- **Lưu ý agent:** `npm run build` / `npm test` gộp có lúc **hết bộ nhớ** ("out of memory" / "Zone Allocation failed") trên máy này → chạy tách `npx tsc -b`, `npx vite build`, `npx vitest run` (ghi log ra file) thì qua. Người dùng gửi việc mới giữa chừng → làm tiếp việc đang dở rồi làm việc mới, báo cả hai.

**▶ BẮT ĐẦU CA MỚI — LÀM THEO THỨ TỰ (cập nhật 2026-10-28 cuối ngày — sau DEC-166):**
1. **Merge code:** nhánh `agent/claude/p4-database` đã push tới `c5de110` (DEC-164 → DEC-166) → tạo PR trên GitHub → merge. Chờ Vercel **Ready**, mở lại trang bằng **Ctrl + F5**.
2. **`db push` — BẮT BUỘC lần này** (migration mới `20261104000001_stuffing_catalog.sql`): `git pull` → `npx supabase db push --dry-run` (phải thấy đúng file này, có thể kèm `20261103000001` nếu chưa push) → `npx supabase db push`. Làm **trước / ngay sau** khi Vercel chạy bản mới — chưa push thì Giám định Hạ vỏ lưu bị lỗi.
3. **Sau db push:** Admin → Danh mục → **Phân loại** (mỗi hãng đang có phải có sẵn M / K / E) → Danh mục → **Hãng tàu** tích **Ưu tiên** cho hãng hay dùng → Giám định Hạ vỏ thử 1 hồ sơ (ô hãng tàu sổ xuống, chọn sẵn hãng ưu tiên).
4. **Thử Nhập / Xuất tàu:** Văn phòng thấy bảng **Danh sách nhập tàu / xuất tàu** (8 cột); Báo cáo tàu có nút **CHI TIẾT / TÊN TÀU**, Excel theo chế độ đang xem.
5. **Cài máy in K80 1 lần** (Windows → Máy in → Printing Preferences): khổ **cuộn** (VD 80 × 3276mm / Receipt), **cắt sau mỗi trang**, Top margin / Feed = 0. Hộp thoại in Chrome / Edge → Cài đặt khác: **Lề = Mặc định / Không**, **Tỷ lệ = Mặc định**, **bỏ tích "Đầu trang và chân trang"**.
6. **Thử IN THẬT (chưa ai in thật trên máy K80):** Trả chứng từ → 1 PHIẾU TRẢ KHÁCH HÀNG; Hồ sơ container → PHIẾU EEIR HẠ VỎ / CẤP VỎ / NHẬP TÀU / XUẤT TÀU, PHIẾU TRẢ KHÁCH HÀNG (in lại có nhãn BẢN IN LẠI), HỒ SƠ CONTAINER (IN / XUẤT PDF); Văn phòng → Phiếu thu → PHIẾU THU. Mất mép → hạ `--k80-width` về 72mm.
7. **Thử QR (60px)** ở Xe nâng / Vệ sinh / Trả chứng từ / màn tàu; QR link hóa đơn mở `#/hoa-don`.
8. **Góp ý người test** (Báo cáo → Góp ý) + **Supabase `matran-test` → Reports / Logs**.
9. Agent đầu phiên: `git status` sạch → `git pull` → `npm test` (**180 pass**, 3 bỏ qua) + `npm run build` → đọc mục này + **LƯU Ý IN ẤN** + **LƯU Ý CHO AGENT**. **Không bật Docker** trừ khi sửa database.
10. Việc lớn tiếp theo: **Q-044** import tồn vỏ (`docs/IMPORT_TON_VO_BAN_DAU.md`) + chốt **Supabase Pro** / `matran-prod` (`docs/VAN_HANH_VA_PHAT_TRIEN.md`).

**ĐÃ CHỐT 2026-10-28 (DEC-167 — xem BÀN GIAO MỚI NHẤT ở trên; in cả danh sách đã bỏ theo DEC-168):** EEIR XUẤT TÀU in ngay khi lập danh sách + nút in từng cont; XUẤT PDF tải thẳng file (jspdf + html2canvas-pro); mật khẩu giữ logic cũ. **Chưa thử trên trình duyệt / in thật / mở file PDF.** OPEN-003, OPEN-008, A.1c, Q-032: agent hỏi trực tiếp người dùng khi cần.

**LƯU Ý IN ẤN (DEC-161 → DEC-163 — agent đọc trước khi sửa giấy tờ):**
- Mọi giấy tờ là **khổ K80** (`k80-sheet`, khung **76mm = 95% giấy**, biến `--k80-width` trong `src/index.css`). **Không còn giấy tờ nửa A4.** Chỉ **HỒ SƠ CONTAINER** khổ A4 (`dossier-a4`, `@page dossierA4`).
- **Các mẫu phiếu** (đều trong `src/components/K80TicketModal.tsx`, dùng chung `SheetHeader` / `TicketInfoRows` / `RouteBox` / `OfficeConfirm`):
  - **PHIẾU EEIR TÁC NGHIỆP** Hạ vỏ / Cấp vỏ (`EeirK80Sheet`): depot → trái "PHIẾU EEIR TÁC NGHIỆP / Số / TÁC NGHIỆP", phải **QR 60px có khung** → thông tin cont → **LỘ TRÌNH** → **Văn phòng xác nhận**. QR = `QR-<mã hồ sơ>` (DEC-057).
  - **PHIẾU EEIR NHẬP TÀU / XUẤT TÀU** (`VesselEeirPrintSheet`, DEC-163): cùng mẫu, QR `QR-NT-…` / `QR-XT-…` (`vesselQrCode`), lộ trình `getVesselRoute` (src/services/vessel.ts, chỉ đọc dữ liệu).
  - **PHIẾU TRẢ KHÁCH HÀNG** (`CustomerSlipK80`, DEC-162): **không tiêu đề** — đầu trái chỉ "Số" + "TÁC NGHIỆP", phải QR → thông tin cont → khối **PHIẾU THU** (`ReceiptPaymentBody inSlip`: Số phiếu thu, **Khách hàng**, hình thức, giờ thu, bảng phí, tổng, xuất hóa đơn + QR link) → **BẢN IN LẠI — LẦN n** ngay dưới khối PHIẾU THU → chữ ký. Không có phiếu thu (TTS / trừ trả trước) → ghi hình thức, không đếm.
  - **PHIẾU THU (K80) lẻ** (`ReceiptPrintSheet` trong `ReceiptPrint.tsx`) — Văn phòng → Phiếu thu; ô xuất hóa đơn có **QR link 60px có khung** (chỉ link, **không** chứa mã bảo mật).
- **Đếm số lần in = chỉ bộ đếm phiếu thu** (`recordReceiptPrint`, `slipPrintCount`) — người dùng đã chốt, **không** thêm bảng đếm riêng / migration. Phiếu EEIR tác nghiệp + EEIR tàu không đếm.
- **Lệnh in:** luôn gọi `printNow()` / `exportPdf()` (`src/components/printNow.ts`) — **cấm `window.print()`**. `printNow` đo từng phiếu → khổ **80mm × chiều dài vừa đủ (+1mm)**, **mỗi phiếu 1 trang** (máy cắt sau mỗi phiếu — người dùng chốt), lề trang 0 (không còn đầu / chân trang trình duyệt).
- **Vùng in** luôn qua `PrintPortal`; khi in K80 / A4 phần còn lại của trang bị `display:none` và vùng in **không** được `position:absolute` (nếu không Chrome bỏ qua khổ giấy → in cả tờ dài). Kiểm nhanh không cần máy in: Edge `--headless --print-to-pdf` → đọc `MediaBox` (80mm = 227pt; A4 = 595 × 842) + giải nén luồng nội dung xem tọa độ khung (đã đo: khung sát mép trên 0mm).
- **Quy trình Xem → In:** mọi nút mở `PrintPreviewModal` (nút IN / XUẤT PDF ở trong). Riêng **Trả chứng từ**: có nút Xem trước; bấm Trả chứng từ là **tự in** PHIẾU TRẢ KHÁCH HÀNG.
- **Tên nút IN HOA, viết EEIR (không EIR):** PHIẾU EEIR HẠ VỎ • PHIẾU EEIR CẤP VỎ • PHIẾU EEIR NHẬP TÀU • PHIẾU EEIR XUẤT TÀU • PHIẾU TRẢ KHÁCH HÀNG • HỒ SƠ CONTAINER • PHIẾU THU. Hồ sơ **không** còn nút "Xem / in phiếu EEIR (K80)".

**LƯU Ý GIAO DIỆN (DEC-164):** bảng danh sách mới → `<table className="data-table …">`; dòng tự cao 40px như Tồn vỏ (kể cả có nút). Đo chiều cao thật không cần mở app: render màn bằng vitest → HTML + CSS build → Edge `--headless --dump-dom` với script đo `getBoundingClientRect`.

**DEC-165 / DEC-166 (2026-10-28):** Văn phòng danh sách tàu dạng bảng + báo cáo tàu CHI TIẾT / TÊN TÀU; Danh mục **Phân loại đóng hàng** theo hãng + hãng **Ưu tiên**. **Có migration mới `20261104000001`** → người dùng phải `db push` (pgTAP 201/201 local). Supabase local: nếu image hỏng ("exec format error") chạy `npx supabase start -x edge-runtime,postgres-meta,studio`.
- **Không tự push GitHub — hỏi người dùng trước** (người dùng dặn 2026-10-28; chỉ push khi người dùng bảo).

**LƯU Ý MÁY / DOCKER (2026-10-28):** ổ C chỉ 112 GB. **Chỉ bật Docker + Supabase local khi sửa `supabase/migrations`** — cần ổ trống ≥ 15 GB (image ~10 GB). Image hỏng ("exec format error") → `npx supabase start -x edge-runtime,postgres-meta,studio`. Xong: hỏi người dùng → tắt Docker → `wsl --shutdown` → xóa `%LOCALAPPDATA%/Docker/wsl/disk/docker_data.vhdx` (file không tự co). Sửa giao diện / logic app chỉ cần `npm test` + `npm run build`.

**LƯU Ý NGHIỆP VỤ MỚI (DEC-165, DEC-166):** phân loại đóng hàng **không còn cố định M / K / E** — luôn lấy `stuffingOptions(state, hãng)` / kiểm bằng `resolveStuffing` (`src/services/stuffing.ts`); hãng không có mã → không hỏi, lưu trống. Form Giám định `InspectionFields` bắt buộc truyền `stuffingOptions`. Giám định Hạ vỏ có `shippingLineCode` (mặc định `priorityShippingLine`). Menu Danh mục `DM_PHAN_LOAI` tên "Phân loại".

**LƯU Ý CHO AGENT (cách làm việc với người dùng):**
- Người dùng gửi yêu cầu ngắn, thường **thêm / đổi ý giữa chừng** (VD "1 dải" → "cắt mỗi phiếu"; đếm in riêng → chỉ dùng bộ đếm phiếu thu) → làm từng bước nhỏ, commit sau mỗi bước để hoàn tác dễ (`git checkout -- <file>` khi chưa commit).
- **Giữ đúng chữ người dùng gửi** cho tên phiếu / nút; chỗ nào hiểu 2 cách thì làm theo chữ + báo lại 1 dòng.
- Đụng dữ liệu / database (bảng mới, migration) → **hỏi trước** (AskUserQuestion) — người dùng thích phương án không đổi database.
- Rất nhạy giao diện: **không** thanh chạy / nhấp nháy; in ấn phải **vừa giấy, không khoảng trắng**.
- Trả lời tiếng Việt, ngắn, có bảng "đã làm"; luôn nói rõ **chưa in thật / chưa thử máy thật**.
- Máy Windows: sửa file bằng Edit hoặc script node ghi vào scratchpad (heredoc `<<'EOF'`); **tránh `node -e` có dấu nháy lồng** (đã lỗi nhiều lần); anchor khi thay chữ phải **duy nhất** (CHANGELOG có nhiều "### Changed").

**Rà soát + tư vấn vận hành / phát triển:** `docs/VAN_HANH_VA_PHAT_TRIEN.md` — bảo mật ổn; rủi ro chính: quy tắc viết 2 nơi (TS + SQL) phải sửa cùng lúc; tải 15.000 lượt / tháng nhẹ với database nhưng **ảnh cửa ~6 GB → bắt buộc Supabase Pro** khi chạy thật; database thật phải là project riêng (`matran-prod`); migration sau khi chạy thật chỉ thêm file mới.

**HIỆN TRẠNG (2026-10-28):**
- **Đang TEST nhiều người trên database thật** (không phải Demo):
  - Database: Supabase cloud **`matran-test`** (Singapore, ref `rtbpmnfwkzndujjzxuxf`) — đủ migration tới `20261103000001`, 3 Edge Function, danh mục test, Admin `admin` / `123456`.
  - App: **Vercel** build nhánh **`main`** (mới nhất: PR #19 `5d92639`). 3 biến `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` / `VITE_APP_ENV=test`. Cloudflare Pages để dành khi chạy thật.
  - `main` thiếu 1 commit tài liệu `736017a` (đổi sang `db push --linked`) — không ảnh hưởng app, theo PR sau.
- Code: nhánh `agent/claude/p4-database`, đã push đầy đủ. Mốc Demo cũ: tag `demo-truoc-database-2026-10-26`.
- Kiểm thử: `npm test` 165 pass (3 bỏ qua — test chạy thật cần Supabase local, chạy riêng: pass) • pgTAP **184/184** • build PASS.

**ĐÃ SỬA SAU ĐỢT TEST 1 (2026-10-28) — đã lên Vercel:**
1. Biểu giá THU GOM RÁC / KHÁC lỗi "Hãng tàu không có" → migration `20261103000001` (đã có trên `matran-test`).
2. Danh mục chung → Sửa chữa: bảng mỗi tổ 1 dòng, bấm dòng → cửa sổ chi tiết + gán nhân viên.
3. Ảnh cửa cont (Văn phòng Hạ vỏ, Hồ sơ container): kính lúp khi rê chuột; bấm ảnh → toàn màn hình, phóng 1× → 4×, kéo di chuyển.
4. Tốc độ + giao diện chờ: tải dữ liệu theo đợt song song; tách file theo màn hình (file đầu 1.013 → 260 KB); màn chờ hiện ngay khi mở trang.
5. **Giao diện chờ nhẹ nhàng (người dùng phàn nàn thanh chạy gây khó chịu):** bỏ hẳn thanh chạy trên cùng; mọi chỉ báo chờ chỉ hiện khi > 300 ms, vòng xoay chậm, màu nhạt; "Đang lưu…" / "Đang tải lại…" là viên nhỏ dưới màn hình. App **tải sẵn các màn hình chạy ngầm** khi rảnh → bấm menu mở ngay (đổi menu không tải lại dữ liệu — dữ liệu dùng chung). **Không thêm lại thanh chạy / hiệu ứng nhấp nháy.**
6. **Mã QR thật + quét camera:** trước đây mã QR trên K80 chỉ là hình minh họa và camera chỉ bật hình, không đọc mã → không dùng được. Nay in QR thật (K80, phiếu trả trước) + camera quét thật ở Vệ sinh / Xe nâng / Sửa chữa, Trả chứng từ, ô QR TTT (bắt mã tự tra, bíp + rung, đèn flash; súng quét cầm tay vẫn dùng). Thư viện `qrcode` + `qr-scanner` (bạn đồng ý cài). **Cần thử trên điện thoại thật** (camera chỉ chạy qua HTTPS — link Vercel; lần đầu trình duyệt hỏi quyền camera → Cho phép).
   Đã bỏ nút "Quét" thừa ở ô quét hiện trường (chỉ còn ô nhập + camera; súng quét / Enter vẫn tự tra). Trả chứng từ trên máy tính: súng quét cầm tay quét được (ô nhập tự đặt con trỏ, súng gõ mã + Enter → xác nhận & in).
7. **Lưu mượt hơn (DEC-160):** bấm Lưu → màn hình đổi **ngay** theo kết quả kiểm trên máy, database ghi ngầm phía sau; **bỏ lớp chặn cả màn** lúc lưu (chỉ còn viên "Đang lưu…" nhỏ khi > 300 ms); bấm tiếp trong lúc lưu → nối hàng chờ, chạy luôn. Sau khi lưu chỉ tải phần thay đổi, **không tải lại danh mục** (trừ khi vừa sửa Danh mục / nhân viên); bớt 1 lượt chờ mạng. Database từ chối → dải đỏ báo lỗi + tự tải lại dữ liệu đúng.
   **Lưu ý theo dõi khi test:** (a) thao tác lưu xong màn có "nhảy" không; (b) bấm 2 lần liên tiếp có tạo trùng không; (c) lỗi từ database có báo rõ không. Ghi lại màn + thao tác nếu gặp. Hướng làm tiếp nếu vẫn chậm: gộp nhiều RPC trong 1 lần bấm thành 1 lời gọi; dùng Supabase Realtime thay tự làm mới 30 giây.
8. **Màn quét QR kiểu ngân hàng:** khung 4 góc + đường quét chạy (tắt khi máy bật "giảm chuyển động"), khung nằm giữa vùng camera (trùng vùng máy đọc mã) lệch lên trên → dễ lia máy; chữ hướng dẫn dưới khung + 3 dòng hướng dẫn tác nghiệp; nút lớn **Đèn** / **Chọn ảnh** (đọc mã QR từ ảnh có sẵn trong máy). Cần thử trên điện thoại thật.
9. **In ấn mới (DEC-161):** bỏ EEIR A4 Hạ vỏ / Cấp vỏ → phiếu K80 là **Phiếu EEIR (K80)** ("MATRAN DEPOT — PHIẾU EEIR TÁC NGHIỆP"); **Phiếu thu (K80)**; Trả chứng từ in liền 2 phiếu, máy in nhiệt cắt giữa (cần đặt driver **cắt sau mỗi trang**); hồ sơ có nút **In hồ sơ container (A4)**. Bổ sung cùng ngày: EEIR Nhập / Xuất tàu cũng K80 (Q-045 đã chốt); **bản in giống hệt bản xem** (khung nét đứt, 72mm, sửa lỗi mất thông tin chiều ngang); xem trước khổ 80mm × chiều dài phiếu (hết A4); quy trình **Xem phiếu → In** trong cửa sổ xem; tên nút IN HOA. **Cần thử in thật** trên máy in K80 + máy in A4.
- Mục 9 (2026-10-28) chờ merge vào `main` (không có migration).

**BẠN — VIỆC TIẾP THEO:**
1. **Test tiếp** theo Bước 7 `docs/HUONG_DAN_TEST_NHIEU_NGUOI.md`. Thử lại 4 điểm vừa sửa; xem tốc độ mở app (ghi số giây + wifi / 4G + máy tính / điện thoại nếu vẫn chậm).
2. Lỗi / góp ý: nút **Góp ý** trong app (Admin xem Báo cáo → Góp ý) hoặc chụp màn hình → mở phiên mới, gửi Claude theo dạng: *màn hình — làm gì — thấy gì — mong muốn*.
3. **Song song:** điền `docs/IMPORT_TON_VO_BAN_DAU.md` (Q-044) + gửi 1 file Excel tồn vỏ mẫu.
4. Còn chờ quyết: Q-032 (ngân hàng — dự định SePay, quyết sau test). OPEN-003 / OPEN-008 đã chốt giữ hiện trạng (2026-10-28).
5. Khi test xong: Claude viết script xóa dữ liệu test + công cụ import tồn đầu → import thử trên `matran-test` → tạo project production → chạy thật.

**LƯU Ý KHI LÀM (bạn):**
- **Quy trình đưa bản sửa lên test:** Claude sửa trên nhánh `agent/claude/p4-database` + push → (có migration mới) bạn chạy `npx supabase db push --linked` → bạn tạo PR vào `main` + Merge → Vercel tự build (~2 phút). **Database trước, giao diện sau.**
- `db push` báo **"Remote database is up to date"** = không có gì mới để đưa lên (bình thường). Muốn xem: `npx supabase migration list --linked`.
- Luôn gõ **`--linked`** với `db push` (bản CLI sau mặc định sang local).
- **Deploy Edge Function:** từng hàm, `npx supabase functions deploy <tên> --use-api` (cách thường hay "request timed out").
- **Biến môi trường Vercel:** đổi xong phải **Redeploy** (bỏ tích Use existing Build Cache). Không bật Secret; **không bao giờ** dán khóa `service_role` / `sb_secret_…`.
- **Mật khẩu tạo tay trên trang Supabase** luôn thêm `::matran` (DEC-153); trên app thì không.
- Supabase Free **tự tạm dừng sau 7 ngày không dùng** → vào supabase.com bấm **Restore**, dữ liệu vẫn còn.
- **Máy tính:** tắt máy không ảnh hưởng app test (chạy trên Vercel + Supabase). Chỉ cần bật khi sửa code.
- **Ổ C:** giữ trống ≥ 5 GB (từng còn 4 MB → Docker hỏng). Làm Supabase local: mở **Docker Desktop** trước, đợi **Engine running**.
- **Terminal PowerShell:** dán bằng **chuột phải**, mỗi lần 1 lệnh; thấy `>>` → Ctrl + C. Không gõ `<…>` trong lệnh mẫu — thay bằng giá trị thật.

**PHIÊN SAU (agent):**
- Đọc mục này → sửa lỗi người dùng báo (góp ý / ảnh chụp). Mỗi đợt: sửa → test → commit theo nhóm → push → báo người dùng `db push --linked` (nếu có migration) + merge PR.
- **Database đã apply lên `matran-test`:** mọi thay đổi SQL viết thành **migration MỚI** (không sửa file cũ). Không link / push project thật — người dùng tự làm.
- Màn hình mới thêm vào `App.tsx` theo kiểu `named(() => import(...), 'TenManHinh')` (tải khi cần); giao diện chờ dùng `src/components/LoadingScreens.tsx`; ảnh dùng `PhotoZoom` (`shared.tsx`).
- Supabase local: cần Docker đang chạy; lỗi "container name already in use" → `npx supabase stop` rồi `npx supabase start`.
- Sửa tài liệu: file dùng xuống dòng CRLF — sửa bằng công cụ Edit (script tự viết dễ trượt).
- Đã biết: mở Hồ sơ cont đã OUT quá 7 ngày từ màn báo cáo có thể không thấy; phiếu thu cũ hơn 7 ngày chỉ xem (DEC-157, DEC-158).
- Kiến trúc dữ liệu: `src/services/api.ts` + hàng chờ `remote/sync.ts` (mất mạng → báo lỗi ngay); `remote/loadWorking.ts` — `createWorkingSync` (mở app tải đủ trong bãi + 7 ngày, sau đó chỉ tải phần thay đổi); báo cáo xa hơn tải riêng (`reportSource.ts`).

**Cho agent:**
1. Thiết kế `docs/DATABASE_SCHEMA.md`, trạng thái `docs/STATUS_CATALOG.md`, tiến độ từng bước ở bảng trong `supabase/README.md`, kế hoạch nối app `docs/APP_DB_INTEGRATION.md`.
2. **Chạy thử:** `npx supabase start`, `npx supabase db reset`, `npx supabase test db` — chỉ local. **Không** `supabase link` / `db push`.
3. **Test chạy thật:** đặt `MATRAN_LOCAL_SUPABASE_URL` / `MATRAN_LOCAL_ANON_KEY` / `MATRAN_LOCAL_SERVICE_KEY` từ `npx supabase status -o env` (API_URL, ANON_KEY, SERVICE_ROLE_KEY) rồi chạy `tests/remote*.local.test.ts`.
4. **Quy ước SQL:**
   - Mọi ghi chỉ qua RPC `security definer set search_path = public`; đầu RPC gọi `assert_permission('<KEY>', '…')` hoặc `assert_admin()`.
   - Bảng `role_permissions` mirror `PERMISSIONS` trong `permissions.ts` — đổi phải sửa cả 2.
   - Khóa dòng `lock_active_container` / `lock_container_by_id`; mã qua `next_code('HV')`; nhật ký `write_audit(...)`; chống bấm lặp `idem_get` / `idem_put`.
   - Mỗi file RPC kết thúc bằng `revoke execute … from public, anon, authenticated` rồi grant lại từng hàm client gọi. RPC mới → thêm dòng grant.
   - Biến PL/pgSQL đặt `v_*` / `p_*` / `slot_*`, tránh `row`; nối mảng text bằng `array_append`.
5. **App:** giao diện không gọi thẳng hàm ghi của service — phải qua `api.ts` (có test chặn, DEC-155).
6. **Bẫy sửa file (đã làm hỏng file 2 lần):**
   - Chỉ sửa bằng công cụ Edit / Write.
   - Không dùng sed / perl / heredoc với chuỗi có dấu gạch chéo ngược, `${…}`, dấu backtick.
   - Không dùng `String.replace` khi chuỗi thay thế có ký hiệu đô-la (`$` + backtick / nháy đơn / `&`): JavaScript hiểu đó là "chèn phần trước / sau / chỗ khớp". Lỗi này đã làm `devs/PROGRESS.md` phình từ 400 lên 1.890 dòng (sửa lại 2026-10-27). Nếu buộc dùng thì truyền hàm: `s.replace(a, () => b)`.
   - Sau khi sửa bằng script: luôn xem `git diff --stat` xem số dòng có hợp lý không.

### I.4 — Bổ sung 2026-10-26 (đọc trước — mới nhất)
**Cho bạn:** thử theo F4 + **F5** bên dưới (dữ liệu test tự nạp lại — **khóa lưu v14**, dữ liệu cũ trong trình duyệt sẽ được thay). Còn chờ bạn: Q-032 (ngân hàng), Q-037 → Q-040 (database, đang tạm hoãn), có bỏ ký hiệu TT/TTR/TTS ở khối chọn thanh toán + Excel Phiếu thu không, cont Nhập tàu có cần ô "Hạ kệ giám định" không.

**F4. THỬ TÍNH NĂNG 26/10**
1. Văn phòng → Hạ vỏ: số chứng từ / nội dung chuyển khoản = mã hồ sơ HV- (không còn CT-).
2. **Góp ý** (góc phải): chọn Menu chính → Tính năng → Nội dung → Gửi; Admin → Báo cáo → Góp ý → bấm dòng → trạng thái + phản hồi.
3. Phiếu thu trả trước: tạo → có ngay `PT-TTR-…` (chờ thanh toán) → thu → cùng mã; cột Mã hồ sơ "Dùng N lượt • còn X" (bấm xem chi tiết).
4. Hóa đơn theo lượt: lấy mã bảo mật phiếu PT-TTR (khối Xuất hóa đơn) → `#/hoa-don` → chọn lượt → gửi; Kế toán (Đỗ Thị Thu) → Phiếu thu → mở phiếu → "Đã xuất hóa đơn" từng yêu cầu.
5. Xe nâng / Tồn vỏ sửa vị trí: chọn Block → Bay → Row → Tier bằng nút, tóm tắt ở trên.
6. Báo cáo Hạ vỏ / Cấp vỏ: cột Thanh toán + Mã phiếu thu (Excel cũng có).
7. Tồn vỏ: cột AGE, Phân loại, Tiến độ sau Mã phiếu thu; mỗi cont 1 dòng; Excel cùng thứ tự.
8. Xuất tàu MAERSK SEMARANG: `MSKU3000022` đang khóa "XUẤT TÀU MAERSK SEMARANG" ở Tồn vỏ (không cấp vỏ được) → Duyệt khi chưa đủ → nhập lý do → cont bị gạch, tự mở khóa.
9. Phiếu thu → mở phiếu PT-TTR- → bảng "Sử dụng phiếu thu trả trước" có cột **HÓA ĐƠN** từng lượt → bấm vào ô trạng thái → xem yêu cầu khách + nút Đã xuất hóa đơn (DEC-133).
10. Phiếu thu, Báo cáo Hạ vỏ / Cấp vỏ / Nhập tàu / Xuất tàu / Sửa chữa: mỗi thông tin 1 dòng, bảng rộng thì cuộn ngang (DEC-134); chữ dài bị cắt "…", rê chuột xem đủ (DEC-135).
11. Vị trí trên màn hình: icon định vị đỏ thay chữ "BLOCK-" (VD [icon] A / 17-02-02); Danh mục → Vị trí, Excel, giấy in vẫn ghi BLOCK-… (DEC-136).
12. Văn phòng → Cấp vỏ: bấm chọn cont ở danh sách bên trái → khối "Container được chọn" tự điền 6 ô (Số container, Size/Type, Hãng tàu, Trạng thái, Đóng hàng, Vị trí) (DEC-137).
13. Tồn vỏ → bấm bút ở ô Vị trí → khung SỬA VỊ TRÍ gọn như Đảo chuyển, nằm bên trái kể cả khi cuộn ngang bảng; nút **Lưu vị trí** full chiều rộng luôn thấy (DEC-138).
14. Tồn vỏ + Báo cáo Hạ vỏ / Cấp vỏ / Sửa chữa (bấm Tra cứu): 5 cột đầu **Mã hồ sơ | Số container | Size | Type | Hãng tàu**; Báo cáo Nhập / Xuất tàu: **Tên tàu** + 5 cột đó, cột **Trạng thái** và **Phân loại** riêng. Kéo ngang thì cả bảng cuộn (không cố định cột). Tải Excel → cùng thứ tự cột (DEC-139 → DEC-141).

**F5. THỬ TÍNH NĂNG 26/10 (tối)**
15. **Giao diện mới (DEC-145):** menu / nút chính navy, font Be Vietnam Pro (cần mạng), ô nhập cao hơn, tiêu đề chữ thường. Xem lệch màu / chữ ở màn nào thì báo. **In thử** phiếu thu / K80 / EEIR xem còn rõ không.
16. Văn phòng → Nhập tàu / Xuất tàu → mở 1 tàu: bảng cont mỗi cột 1 thông tin (Size | Type | Hãng tàu | Trạng thái | Phân loại | … | Người thực hiện | Thời gian), 1 dòng (DEC-146).
17. **W-SURVEY (DEC-147):** Giám định → Hạ vỏ → (+) → chụp ảnh → mục 1 chọn **W-SURVEY (LÊN KỆ)** → chỉ còn Vệ sinh → gửi. Văn phòng làm như thường → EEIR ghi W-SURVEY. Xe nâng chỉ hạ được vào Kệ giám định. Giám định → tab **Chờ giám định trên kệ** → chọn cont → AV / DAMAGE + Đóng hàng + AGE → xác nhận; DAMAGE sang Chờ báo giá. Cấp vỏ không chọn được cont W-SURVEY (Q-042).
18. **Dữ liệu test (DEC-148):** Danh mục → Công ty = CÔNG TY CỔ PHẦN MATRAN; Đối tác = 1 hãng MSK + 10 khách; Biểu giá 6 dòng. Tồn vỏ / Phiếu thu / Báo cáo có nhiều dòng → thử bộ lọc, phân trang 20 / 50 / 100, Excel. Nhập tàu: 4 tàu (MSK ALPHA xong, BRAVO dở, CHARLIE chưa làm); Xuất tàu MSK DELTA làm một nửa.

**Cho agent:**
1. Hiện tới **DEC-153**. **GĐ 4 đã mở lại** (DEC-149) trên nhánh `agent/claude/p4-database`; mốc Demo ở tag `demo-truoc-database-2026-10-26`. Bước đầu: người dùng duyệt `docs/STATUS_CATALOG.md`, rồi mới viết schema (P4-01).
2. **Mã:** không còn `CT-` (số chứng từ = mã hồ sơ — DEC-119) và `PTT-` (phiếu trả trước = `PT-TTR-` cấp ngay khi tạo — DEC-124); thêm `GY-` (góp ý).
3. **Hóa đơn:** trạng thái phiếu luôn lấy `receiptInvoiceStatus` / `receiptInvoiceLabel`; phiếu trả trước dùng `invoiceGroups` (`submitPrepaidInvoiceGroup`, `cancelPrepaidInvoiceGroup`, `markInvoiceIssued({ groupId })`).
4. **Thanh toán hiển thị:** `PaymentInfoCells` + `containerPaymentInfo` / `voucherPaymentInfo`; nhãn ngắn `PAYMENT_CATEGORY_SHORT_LABELS` (TRỰC TIẾP / TRẢ TRƯỚC / THANH TOÁN SAU).
5. **Excel khớp màn hình (DEC-129):** đổi cột trên màn → sửa sheet; Tồn vỏ có test so thứ tự cột. Test đọc ô Excel phải dùng `columns.indexOf`, không dùng chỉ số cố định.
6. **Xuất tàu (DEC-131):** `holdSource = 'VESSEL_EXPORT'` — chỉ `vesselLock` / `vesselUnlock` trong `vessel.ts` được đặt / gỡ; `toggleContainerHold` / `updateContainerOfficeNote` từ chối loại khóa này.
7. **SlotPicker (DEC-125)** là component chọn từng bước — giữ nguyên props (state, value, onChange, onlyBlocks).
8. Bẫy đã gặp hôm nay: chèn `import` vào giữa khối import nhiều dòng; chèn comment `//` giữa dòng mảng làm mất phần tử phía sau; đổi `const` → `let` bằng sed áp cho mọi dòng giống nhau — luôn kiểm `git diff` sau khi sửa bằng script. Thêm: heredoc của shell làm mất dấu `\` trong regex — viết script bằng công cụ Write.
9. **Bảng / danh sách (DEC-134, DEC-135):** `<table>` có `whitespace-nowrap` trong `overflow-x-auto`; ô chữ tự do dùng `<CellText text max={CELL_MAX.SHORT|MEDIUM|LONG} />` (20 / 30 / 40 ký tự) — không tự viết `truncate`. Smoke test kiểm `whitespace-nowrap` ở Phiếu thu + 5 báo cáo.
10. **Vị trí (DEC-136):** giao diện dùng `<LocationText loc />` / `BlockIcon` / `blockLabel`; chỉ dữ liệu lưu, Danh mục, Excel, in, thông báo mới dùng `formatLocation` (có chữ BLOCK-).
11. **Hóa đơn theo lượt (DEC-133):** `MasterUsagePanel` nhận prop `invoice` (view, canIssue, onIssue); chi tiết 1 yêu cầu = `InvoiceGroupDetail`.
12. **Thông tin tự điền (DEC-137):** khu vực hiển thị thông tin được chọn từ danh sách (VD "Container được chọn" ở Cấp vỏ) phải chia **ô có nhãn, chỉ đọc** (nền xám nhạt), không nối chữ bằng "•".
13. **Khung thao tác trong dòng bảng rộng (DEC-138):** thẻ gọn `sticky left-4 max-w-lg` (giống Đảo chuyển), nút chính `w-full` ở cuối — không trải theo chiều rộng bảng. SSR test không mở được khung này (cần bấm) → kiểm tay trên trình duyệt.
15. **Giao diện v2 (DEC-145):** chuẩn ở `docs/DESIGN_SYSTEM.md`, token trong `src/index.css` (`@theme`) — màu dùng `bg-navy-900`, `text-ink`, `text-ink-muted`, `border-line`, `bg-canvas`, `bg-op-*`. Test DEC-145 quét `src/**/*.tsx` và **báo lỗi nếu có `bg-blue-600`, `text-blue-700`, `bg-slate-900`, `text-slate-900/700/500`, `border-slate-200/300`, `bg-slate-50`**. Bản Claude Design: https://claude.ai/artifact/EvcTG1G1NN8EmHAp8j5t8E (bản sao ở `docs/design/`).
16. **W-SURVEY (DEC-147):** giá trị `FieldConditionClass` = `'W-SURVEY'` (`CONDITION_DEFERRED`); khi đó `stuffingClass` / `manufactureYear` trống (kiểu đã là optional ở GateInOrder / ContainerRecord / K80). Hàm: `pendingRackInspections`, `completeRackInspection`; `releaseBlocker` chặn Cấp vỏ (Q-042). `InspectionFields`: `allowDeferred` chỉ ở Hạ vỏ, `hideCleaning` cho form bổ sung. Hiển thị Đóng hàng / AGE trong chuỗi phải có `|| '-'`.
17. **Dữ liệu test (DEC-148):** `seedCatalog` (xóa danh mục mặc định rồi thêm MSK, KH01–KH10, công ty, 6 biểu giá bằng hàm Admin) + `bulkData` (khối lớn). ID biểu giá sinh ngẫu nhiên → lấy qua `FEES` sau khi seed. Test tự động vẫn dùng `createInitialState()` (danh mục cũ: MAERSK, VIETLOG…) — đừng nhầm.
 hãy dùng `split().join()` hoặc công cụ Edit. sed / heredoc trong Bash làm mất `\` và vỡ dấu ` → luôn viết script bằng Write rồi chạy node; lệnh `&&` vẫn commit dù build lỗi nếu build không nằm trong chuỗi — chạy test + build trước, commit sau.
14. **Thứ tự cột (DEC-139 → DEC-141):** bảng có container bắt đầu **Mã hồ sơ | Số container | Size | Type | Hãng tàu** (tàu: Tên tàu trước); Excel cùng thứ tự (test so `columns.slice`). **Không** làm cố định cột (sticky) — người dùng đã bỏ (DEC-141). Bảng báo cáo chỉ hiện sau khi bấm Tra cứu → SSR test không thấy bảng; kiểm tay.

### I.3 — Bổ sung 2026-10-25
**Cho bạn:** test theo mục F3 với dữ liệu test; ghi lại lỗi / chỗ chưa hợp lý; khi thấy ổn thì báo để mở GĐ 4 (trả lời Q-037 → Q-040) và tạo PR merge vào `main`.

**Cho agent:**
1. Hiện tới **DEC-132**; mỗi yêu cầu mới → 1 DEC, 2 commit (code / tài liệu). **GĐ 4 đang tạm hoãn theo người dùng — không tự viết migration.**
2. **Thanh toán:** hiển thị TT / TTR / TTS, mã nội bộ vẫn TTTT / TTT / TTS (DEC-100). Mã phiếu thu `PT-TT-YYMMDD-NNNN` / `PT-TTR-YYMMDD-NNNN` (DEC-098); TTS không cấp phiếu thu. Không hiển thị chứng từ `CT-` ở Tồn vỏ / Phiếu thu (DEC-104, 107). Viết **"Phiếu thu trả trước"**, không viết "phiếu thu mẹ" (DEC-103).
3. **Dữ liệu test:** `src/services/demoData.ts` (`createDemoState`) tạo bằng hàm service thật; thêm trường hợp mới → thêm vào đây + `tests/demo-data.test.ts`. Đổi cấu trúc dữ liệu → tăng `STORAGE_KEY` (hiện v9) để máy người dùng nạp lại dữ liệu test.
4. **Hạ kệ giám định (DEC-109):** cờ `forkliftShiftTask = 'HA_KE_GIAM_DINH'`; kiểm tra ở `updateContainerLocation`; `SlotPicker onlyBlocks`; Đảo chuyển xóa cờ.
5. **Bộ lọc thời gian:** chỉ dùng `DateRangeFilter` (DEC-102).
6. **Shell trên máy này làm mất dấu gạch chéo ngược và đổi ký tự xuống dòng** khi chèn qua node -e / sed → viết script vào file scratchpad bằng heredoc, hoặc dùng Edit; regex có chữ d / dấu / thoát thì sửa bằng Edit. Máy không có Python.
7. **Xuất hóa đơn (DEC-111 → 114):** nghiệp vụ ở `src/services/invoice.ts` (`generateInvoiceSecret`, `lookupInvoicePortal`, `submitInvoiceRequest`, `markInvoiceIssued`); trang khách `src/features/invoice/InvoicePortal.tsx`, mở bằng hash `#/hoa-don` (định tuyến ở `src/main.tsx`, không qua `App`). Mã bảo mật: in trên phiếu + hiện ở khối Xuất hóa đơn, **không** vào Excel. Vai trò **ACCOUNTANT** (Kế toán) đã thêm lại: chỉ menu Phiếu thu + `INVOICE_ISSUE`. Người thu tiền trên phiếu: `receiptCollectorName`. Khi lên database: trang khách phải là RPC công khai có **giới hạn số lần thử** (chống dò mã) + email báo Kế toán; điều chỉnh / thay thế hóa đơn đã xuất chưa có quy trình (Kế toán xử lý trên MISA).
8. `STORAGE_KEY` hiện **v13** (tăng mỗi khi dữ liệu test đổi cấu trúc).
10. **Link dữ liệu (DEC-117, 118):** mã nào có hồ sơ / phiếu lưu trữ thì phải là link, dùng `linkCls` (`shared.tsx`); trong dòng bảng có `onClick` thì nút link gọi `e.stopPropagation()`. Phiếu thu có hàm `openMaster(code)` mở phiếu nạp của phiếu thu trả trước.
11. **Mobile (DEC-115, 116):** ô nhập / chọn chữ 16px trên màn < 640px (`src/index.css`) — đừng ghi đè. Danh sách Đảo chuyển đúng 2 dòng (`overflow-hidden whitespace-nowrap`); đã bỏ ghi chú tác nghiệp khi đảo chuyển. Test không nạp được CSS (Vite trả rỗng) — quy tắc CSS kiểm bằng tay trên điện thoại.
12. **Không cài được `@types/node`** (không tự cài package) → test không dùng `node:fs`.
9. Tư vấn API ngân hàng (2026-10-25, chưa ghi tài liệu riêng): cần GĐ 4 trước; đề xuất cổng trung gian (payOS / Casso / SePay) + VietQR nội dung = mã tham chiếu + webhook trên Edge Function có kiểm chữ ký + chống trùng + danh sách chờ đối soát; người dùng chưa chốt (Q-032).

### I.2 — Bổ sung sau phiên 2 (2026-10-24)

**Cho bạn:**
1. **Bấm Reset demo** trước khi thử: dữ liệu mẫu đã đổi (BLOCK-B thành Block chỉ có tên — DEC-082). Dữ liệu cũ trên trình duyệt vẫn giữ cấu hình Block cũ.
2. Ưu tiên thử trên **điện thoại thật**: Xe nâng → Đảo chuyển (DEC-094 → 096), danh sách chờ Vệ sinh / Xe nâng (DEC-089), Giám định / Xe nâng → Nhập / Xuất tàu. Máy rất hẹp (~360px) với mã Block dài có thể bị dồn dòng — chụp ảnh gửi nếu thấy rối.
3. Thử **Báo giá 2 bước** (Cập nhật → Xác nhận chờ sửa chữa, cả hàng loạt) và **khách hàng gõ tay** ở Hạ vỏ / Cấp vỏ (khách ngoài Danh mục chỉ thanh toán Tiền mặt / Chuyển khoản).
4. In thử **EEIR Nhập / Xuất tàu** từ hồ sơ NT- / XT-.
5. Đọc `docs/DATABASE_PLATFORM_ADVICE.md` và trả lời **A.2 + A.6** để mở GĐ 4 Database.

**Cho agent:**
1. Hiện tới **DEC-096**; mỗi yêu cầu mới → 1 DEC, 2 commit (code / tài liệu).
2. File hay sửa phiên này: `src/features/forklift/YardShiftWorkspace.tsx`, `src/features/field-queues/FieldQueueWorkspaces.tsx` (`QueueListRow`), `src/features/quotation/QuotationWorkspace.tsx`, `src/components/InspectionFields.tsx`, `src/components/ReceiptPrint.tsx` (`VesselEeirPrintSheet`, `ConditionBox`), `src/services/core.ts` (`blockDimensions`, `validateTargetSlot`).
3. **Vị trí:** chỉ dùng `SlotPicker` / `isSlotComplete(slot, state)` / `blockDimensions`. Chỉ chặn trùng khi đủ 4 phần (DEC-087).
4. **Danh sách mobile:** số cont và vị trí phải thẳng cột. Ô nhãn bên trái cùng kích thước (`5rem`, `px-1.5 py-1 text-[10px]` — DEC-096).
5. **Đã gặp lại 3 lần** lỗi khi sửa bằng perl / sed: mất `\` trong regex (`\s` → `s`), mất `${…}`, chèn lên đầu file khi dùng dấu phân cách `|`. Một số file dùng **CRLF**, nên chỉ mục / regex có thể không khớp. → **Dùng Edit / Write**; nếu bắt buộc dùng perl thì kiểm tra lại dòng vừa sửa bằng `grep` / `sed -n` ngay sau đó.
6. **Database:** đọc `DATABASE_CONTRACT.md` mục 8–10 + `DATABASE_PLATFORM_ADVICE.md` mục 5 (11 tình huống: mất mạng hiện trường, thao tác đồng thời, webhook lặp, chuyển Demo → thật…) trước khi viết P4-01. **Chỉ viết migration, không apply.**
- 2026-10-24 (phiên 2, tối) — Claude Code: tư vấn nền tảng database (docs/DATABASE_PLATFORM_ADVICE.md, Q-040); cập nhật tiến độ, bàn giao, mục I.2; kiểm tra + push đầy đủ (DEC-050 → DEC-096).
- 2026-10-25 — Claude Code: P7-26 (DEC-097) TTTT đứng đầu. 97/97 • build PASS.
- 2026-10-25 — Claude Code: P7-27 (DEC-098 → 101) mã phiếu thu, Tồn vỏ thanh toán, ký hiệu TT/TTR/TTS, menu Sửa chữa; Q-041 hóa đơn. 99/99 • build PASS.
- 2026-10-25 — Claude Code: P7-28 (DEC-102) lọc nhanh thời gian. 100/100 • build PASS.
- 2026-10-25 — Claude Code: sửa DEC-100 (TT / TTR / TTS); DEC-103 "Phiếu thu mẹ" → PHIẾU THU TRẢ TRƯỚC. 100/100 • build PASS.
- 2026-10-25 — Claude Code: DEC-104 Tồn vỏ chỉ hiện MÃ PHIẾU THU. 100/100 • build PASS.
- 2026-10-25 — Claude Code: DEC-105 link mã phiếu thu ở Tồn vỏ; DEC-106 dữ liệu sạch + nút Xóa dữ liệu; DEC-107 Phiếu thu bỏ chứng từ, số cont cạnh tác nghiệp. 102/102 • build PASS.
- 2026-10-25 — Claude Code: DEC-108 dữ liệu test đầy đủ trường hợp + nút Nạp dữ liệu test. 103/103 • build PASS.
- 2026-10-25 — Claude Code: DEC-109 Hạ kệ giám định (Giám định tích → Xe nâng chỉ hạ kệ → Đảo chuyển). 106/106 • build PASS.
- 2026-10-25 — Claude Code: DEC-110 Trả chứng từ — nút Xem trước. 107/107 • build PASS.

- 2026-10-25 — Claude Code: DEC-111 mã bảo mật phiếu thu + trang khách yêu cầu xuất hóa đơn + vai trò Kế toán. 115/115 • build PASS.
- 2026-10-25 — Claude Code: DEC-112 hiện mã bảo mật ở khối Xuất hóa đơn. 115/115 • build PASS.
- 2026-10-25 — Claude Code: DEC-113 người thu tiền là nhân viên; hướng dẫn xuất hóa đơn; link ở khối Xuất hóa đơn. 116/116 • build PASS.
- 2026-10-25 — Claude Code: DEC-114 hướng dẫn xuất hóa đơn rút gọn, đặt dưới ô mã. 116/116 • build PASS.
- 2026-10-25 — Claude Code: quyết định tạm hoãn GĐ 4 (người dùng test Demo trước); cập nhật tiến độ, F3, bàn giao I.3; kiểm tra + push đầy đủ (DEC-050 → DEC-110).
- 2026-10-25 (tối) — Claude Code: DEC-118 mọi mã có hồ sơ đều là link. 117/117 • build PASS.
- 2026-10-25 (tối) — Claude Code: DEC-117 link dữ liệu thống nhất kiểu Mã hồ sơ (`linkCls`). 117/117 • build PASS.
- 2026-10-25 (tối) — Claude Code: DEC-116 ô nhập mobile không phóng to; Đảo chuyển bỏ ghi chú. 117/117 • build PASS.
- 2026-10-25 (tối) — Claude Code: DEC-115 Đảo chuyển mobile 2 dòng. 116/116 • build PASS.
- 2026-10-25 (tối) — Claude Code: cập nhật tiến độ, F3.20, bàn giao I.3 (xuất hóa đơn, Kế toán, STORAGE_KEY v10); kiểm tra + push đầy đủ (DEC-050 → DEC-114).
- 2026-10-25 (khuya) — Claude Code: cập nhật tiến độ, F3.21–22, bàn giao I.3 (mục 10–12); kiểm tra + push đầy đủ (DEC-050 → DEC-118).
- 2026-10-26 — Claude Code: DEC-119 bỏ mã CT-, số chứng từ = mã hồ sơ. 118/118 • build PASS.
- 2026-10-26 — Claude Code: DEC-120 Góp ý (nút header + Báo cáo → Góp ý chỉ Admin). 124/124 • build PASS.
- 2026-10-26 — Claude Code: DEC-121 phiếu thu trả trước — cột Mã hồ sơ = tác nghiệp đã dùng phiếu. 125/125 • build PASS.
- 2026-10-26 — Claude Code: DEC-122 phiếu thu trả trước — cột Mã hồ sơ chỉ hiện tóm tắt, bấm xem chi tiết. 125/125 • build PASS.
- 2026-10-26 — Claude Code: DEC-123 Góp ý chọn Menu chính → Tính năng → Nội dung. 125/125 • build PASS.
- 2026-10-26 — Claude Code: DEC-124 phiếu thu trả trước một mã PT-TTR- (bỏ PTT-). 125/125 • build PASS.
- 2026-10-26 — Claude Code: DEC-125 chọn vị trí từng bước (SlotPicker). 126/126 • build PASS.
- 2026-10-26 — Claude Code: DEC-126 báo cáo Hạ vỏ / Cấp vỏ có cột Thanh toán + Mã phiếu thu; đổi tên cột. 127/127 • build PASS.
- 2026-10-26 — Claude Code: DEC-127 cột Thanh toán bỏ ký hiệu. 127/127 • build PASS.
- 2026-10-26 — Claude Code: DEC-128 Tồn vỏ cột Phân loại. 127/127 • build PASS.
- 2026-10-26 — Claude Code: DEC-129 Tồn vỏ AGE / Tiến độ đổi chỗ; Excel khớp màn hình. 128/128 • build PASS.
- 2026-10-26 — Claude Code: DEC-130 hóa đơn phiếu thu trả trước theo từng lượt (khách tự gộp). 129/129 • build PASS.
- 2026-10-26 — Claude Code: DEC-131 Xuất tàu tự khóa + ghi chú; duyệt tàu khi chưa đủ (gạch cont không kịp). 130/130 • build PASS.
- 2026-10-26 — Claude Code: DEC-132 Tồn vỏ mỗi cont 1 dòng. 130/130 • build PASS.
- 2026-10-26 — Claude Code: cập nhật tiến độ, F4, bàn giao I.4; kiểm tra + push đầy đủ (DEC-050 → DEC-132).
- 2026-10-26 — Claude Code: DEC-133 cột HÓA ĐƠN từng lượt ở bảng Sử dụng phiếu thu trả trước (`InvoiceGroupDetail`). 130/130 • build PASS.
- 2026-10-26 — Claude Code: DEC-134 bảng / danh sách mỗi thông tin 1 dòng (Phiếu thu + 5 báo cáo), ghi thành quy tắc chung. 131/131 • build PASS.
- 2026-10-26 — Claude Code: DEC-135 giới hạn chữ mỗi ô bảng (`CellText`, `CELL_MAX` 20/30/40). 132/132 • build PASS.
- 2026-10-26 — Claude Code: DEC-136 vị trí hiển thị icon định vị thay chữ BLOCK- (`LocationText`). 133/133 • build PASS.
- 2026-10-26 (tối) — Claude Code: cập nhật tiến độ, F4 (bước 9–11), bàn giao I.4 (mục 9–11); kiểm tra + push đầy đủ (DEC-050 → DEC-136).
- 2026-10-26 — Claude Code: DEC-137 Cấp vỏ — Container được chọn chia 6 ô. 134/134 • build PASS.
- 2026-10-26 (tối) — Claude Code: cập nhật tiến độ, F4 bước 12, bàn giao I.4 mục 12, AGENTS (DEC-137); kiểm tra + push đầy đủ (DEC-050 → DEC-137).
- 2026-10-26 — Claude Code: DEC-138 Tồn vỏ → Sửa vị trí gọn như Đảo chuyển (nút Lưu luôn thấy). 134/134 • build PASS.
- 2026-10-26 (tối) — Claude Code: cập nhật tiến độ, F4 bước 13, bàn giao I.4 mục 13 (DEC-138); kiểm tra + push đầy đủ (DEC-050 → DEC-138).
- 2026-10-26 — Claude Code: DEC-139 cố định cột đầu (Tồn vỏ + 5 báo cáo), Excel cùng thứ tự. 137/137 • build PASS.
- 2026-10-26 — Claude Code: DEC-140 báo cáo tàu tách cột Trạng thái / Phân loại. 138/138 • build PASS.
- 2026-10-26 — Claude Code: DEC-141 bỏ cố định cột (giữ thứ tự cột DEC-139). 137/137 • build PASS.
- 2026-10-26 (tối) — Claude Code: cập nhật tiến độ, F4 bước 14, bàn giao I.4 mục 14 (DEC-139 → DEC-141); kiểm tra + push đầy đủ (DEC-050 → DEC-141).
- 2026-10-26 — Claude Code: DEC-142 Chờ báo giá mỗi cont 1 dòng như Tồn vỏ. 138/138 • build PASS.
- 2026-10-26 — Claude Code: DEC-143 tài khoản do Admin tạo, đăng nhập, mật khẩu mặc định 123456 + bắt buộc đổi lần đầu. 144/144 • build PASS.
- 2026-10-26 — Claude Code: DEC-144 User - Role (tên đăng nhập tuan.lv, mật khẩu độ dài tùy ý, bộ lọc + nút Thêm). 147/147 • build PASS.
- 2026-10-26 — Claude Code: hoàn tác đăng nhập Demo (DEC-143/144) — giữ tài khoản demo + tên menu User - Role; quy tắc tài khoản chuyển thành việc của GĐ 4. 138/138 • build PASS.
- 2026-10-26 — Claude Code: DEC-145 design system v2 bước 1/5 (token + font + thành phần dùng chung), nhánh `agent/claude/ui-design-v2`. Còn: khung App / menu, Tồn vỏ, màn mobile, các màn khác. 139/139 • build PASS.
- 2026-10-26 — Claude Code: DEC-145 xong 5/5 bước (App, Tồn vỏ, mobile, văn phòng / báo cáo / in). 139/139 • build PASS. Chưa xem trực quan trên trình duyệt.
- 2026-10-26 — Claude Code: lưu design system vào repo (`docs/DESIGN_SYSTEM.md`, `docs/design/`), skill UI + test chặn màu cũ. 140/140 • build PASS.
- 2026-10-26 — Claude Code: DEC-146 bảng chi tiết tàu không gộp cột, 1 dòng. 141/141 • build PASS.
- 2026-10-26 — Claude Code: DEC-147 W-SURVEY (LÊN KỆ) + giám định bổ sung trên kệ; Q-042 mở (chặn Cấp vỏ). 145/145 • build PASS.
- 2026-10-26 — Claude Code: DEC-148 dữ liệu test (MSK, 10 khách, công ty MATRAN, biểu giá mới, danh sách lớn ~96 Hạ vỏ / 26 Cấp vỏ / 6 tàu). 147/147 • build PASS.
- 2026-10-26 (khuya) — Claude Code: cập nhật tiến độ, A (1b, 1c), F5, bàn giao I.4 mục 15–18, khóa lưu v14; kiểm tra + push đầy đủ nhánh `agent/claude/ui-design-v2` (DEC-050 → DEC-148).
- 2026-10-26 (khuya) — Claude Code: lưu mốc Demo (nhánh backup + tag), mở GĐ 4 (DEC-149: Supabase Singapore, trạng thái theo Demo), viết `docs/STATUS_CATALOG.md` chờ duyệt.
- 2026-10-26 (khuya) — Claude Code: DEC-150 chốt quy mô / ảnh / thời gian lưu / trạng thái / W-SURVEY; bắt đầu P4-01 thiết kế schema.
- 2026-10-26 (khuya) — Claude Code: DEC-151 (đăng nhập, mất mạng, partition); viết `docs/DATABASE_SCHEMA.md` v1 chờ duyệt (P4-01 phần thiết kế).
- 2026-10-26 (khuya) — Claude Code: DEC-152; P4-01 migration bước 1/5 (`supabase/migrations/20261027000001` → `000005`, pgTAP 0001, seed, README). Chưa chạy thử SQL (chưa có Docker / Postgres). npm test / build không đổi.
- 2026-10-27 — Claude Code: Docker + Supabase local; migration bước 1 apply OK, pgTAP 18/18 (DEC-153). Tiếp: bước 2.
- 2026-10-27 — Claude Code: migration bước 2/5 (Hạ vỏ hiện trường, bãi, vệ sinh / báo giá / sửa chữa, W-SURVEY) — pgTAP 50/50 trên Supabase local. Tiếp: bước 3 (Văn phòng Hạ vỏ, thanh toán, phiếu thu, trả trước, hóa đơn).
- 2026-10-27 (tối) — Claude Code: cập nhật tiến độ, A.1a, bàn giao I.5 (database); push đầy đủ nhánh `agent/claude/p4-database` (bước 1 + 2, pgTAP 50/50).
- 2026-10-27 — Claude Code: migration bước 3/5 (thanh toán, phiếu thu, trả trước, hóa đơn, Văn phòng Hạ vỏ + GATE IN OK) — DEC-154; pgTAP 107/107 local. Tiếp: bước 4.
- 2026-10-27 — Claude Code: migration bước 4/5 (Cấp vỏ, booking, xuất bãi, Nhập / Xuất tàu) — pgTAP 147/147 local. Tiếp: bước 5.
- 2026-10-27 — Claude Code: migration bước 5a (pg_cron, kho ảnh, ảnh hết hạn) — pgTAP 158/158 local; Q-043 giữ booking không số lượng.
- 2026-10-27 — Claude Code: bước 5b Edge Function (tạo tài khoản, đặt lại mật khẩu, xóa ảnh hết hạn) — 16/16 local; cả database 158/158. Tiếp: nối app với database.
- 2026-10-27 — Claude Code: DEC-155 cách nối app với database (giữ màn hình, cửa chung runAction, 8 giai đoạn N1 → N8 — docs/APP_DB_INTEGRATION.md). Bắt đầu N1.
- 2026-10-27 — Claude Code: nối app N1 — màn đăng nhập / đổi mật khẩu / đăng xuất, tải danh mục từ database; test thật local OK. 156 test + build PASS.
- 2026-10-27 (tối) — Claude Code: sửa PROGRESS.md bị nhân bản 5 lần (lỗi String.replace từ commit d01b08b, 1.890 → ~430 dòng, không mất nội dung); viết lại I.5 theo trạng thái thật. 157 test (2 bỏ qua) • build PASS.
- 2026-10-27 (tối) — Claude Code: N7 báo cáo theo khoảng lọc (DEC-157), Nhập tàu không chụp ảnh (DEC-156). 160 test (2 bỏ qua, chạy thật local pass) • build PASS.
- 2026-10-27 (khuya) — Claude Code: N8 (DEC-158) đồng bộ phần thay đổi + mất mạng + đo tốc độ quy mô thật; DEC-159 ảnh giữ 2 tháng; Q-044 import tồn vỏ. 163 test (3 bỏ qua, chạy thật local pass) • pgTAP 180/180 • build PASS.
- 2026-10-27 (khuya) — Claude Code: hướng dẫn môi trường TEST nhiều người, script danh mục test + Admin đầu tiên (chạy thử local OK, sửa lỗi hướng dẫn thiếu ::matran), bộ câu hỏi import tồn vỏ (Q-044). 163 test • pgTAP 180/180.
- 2026-10-27 (trưa) — Claude Code: thêm Bước 5A Vercel cho giai đoạn test (giữ Cloudflare cho chạy thật); bàn giao I.5 "phiên sau làm gì đầu tiên"; push đầy đủ nhánh.
- 2026-10-27 (chiều) — Claude Code + bạn: dựng môi trường TEST trên cloud (Supabase `matran-test` + Vercel từ `main`), đăng nhập Admin OK; sửa script danh mục test thiếu Size / Type; ghi chú phiên sau (I.5).
- 2026-10-28 — Claude Code: sửa 3 điểm từ đợt test 1 (biểu giá rác / khác, danh mục tổ sửa chữa, kính lúp ảnh). 165 test • pgTAP 184/184 • build PASS.
- 2026-10-28 — Claude Code: tốc độ mở app + giao diện chờ (tải song song, tách file theo màn, màn chờ ngay từ HTML). 165 test • test thật local pass • build PASS.
- 2026-10-28 — Claude Code: cập nhật bàn giao I.5 (đang test nhiều người trên matran-test + Vercel; quy trình đưa bản sửa; lưu ý).
- 2026-10-28 — Claude Code: giao diện chờ nhẹ nhàng (bỏ thanh chạy, chỉ hiện khi > 300 ms) + tải sẵn màn hình chạy ngầm. 165 test • build PASS.
- 2026-10-28 — Claude Code: mã QR tác nghiệp thật + quét camera (qrcode, qr-scanner). 167 test • build PASS. Chưa thử camera trên điện thoại thật.
- 2026-10-28 — Claude Code: bỏ nút Quét thừa; lưu ngầm không chặn màn + không tải lại danh mục sau mỗi lần lưu (DEC-160). 167 test • build PASS. Chưa đo trên cloud.
- 2026-10-28 — Claude Code: DEC-161 Phiếu EEIR (K80) + Phiếu thu (K80), in hồ sơ A4. 169 test • build PASS. Chưa thử in thật.
- 2026-10-28 — Claude Code: DEC-161 bổ sung — EEIR tàu K80, in giống bản xem, Xem → In, nút IN HOA, `printNow`. 169 test • build PASS. Chưa thử in thật.
- 2026-10-28 — Claude Code: DEC-165 (danh sách tàu dạng bảng, báo cáo tàu CHI TIẾT / TÊN TÀU) + DEC-166 (danh mục Phân loại đóng hàng theo hãng, hãng ưu tiên, migration `20261104000001`, pgTAP 201/201 local); README viết lại; dọn Docker (ổ C 25 GB trống). 180 test • build PASS.
- 2026-10-29 — Claude Code: DEC-164 chiều cao dòng bảng đồng bộ = Tồn vỏ (40px), class data-table 21 bảng + test chặn. 174 test • build PASS.
- 2026-10-29 — Claude Code: bàn giao cuối ngày — checklist ca mới, việc chờ quyết, LƯU Ý IN ẤN (DEC-161 → 163), LƯU Ý CHO AGENT.
- 2026-10-29 (tối) — Claude Code: DEC-177 header 1 dòng (icon Quản trị hệ thống); DEC-178 dữ liệu lớn (thử tải 200.000 lượt → sửa RLS quá 8 giây, ảnh chỉ tải khi XEM ẢNH, mở app gọn theo vai trò + hôm nay, hồ sơ tải khi mở, tìm 7 số seri, báo cáo phân trang ở database, bỏ dò lồng nhau); DEC-179 / 180 báo cáo theo bộ phận (Giám định / Vệ sinh / Xe nâng Chi tiết mới, menu chỉ bộ phận). 3 migration mới (`20261108` → `20261110`). 210 test • build PASS • pgTAP 252/252 • chạy thật 5/5. Nhánh `agent/claude/perf-large-data` đã push.
- 2026-10-31 — Antigravity / Claude Code: DEC-202 Tồn vỏ & Đảo chuyển giữ 2 cột `TRẠNG THÁI` (`DAMAGE` / `AV`) + `TIẾN ĐỘ` (1 tiến độ chờ thực tế, 7 tiến độ, nằm ngay bên cạnh cột Trạng thái), nền tiến độ `accent-soft` theo `DESIGN_SYSTEM.md`, ô lọc + Excel khớp màn hình; đồng bộ Đảo chuyển. 261 test • build PASS. Chưa thử trên trình duyệt.
- 2026-10-30 — Claude Code: DEC-199 (booking MSK 9–11 chữ / số — app), DEC-200 (CEDEX chỉ bên thứ 3 — chưa code), DEC-201 (eEIR chỉ DRY), eEIR chạy thử `carriers/maersk/eeir.ts` (nghiệp vụ + test, chưa màn hình); EDI_MAERSK mục 18–19. 257 test • build PASS.
- 2026-10-30 — Claude Code: sửa lỗi Xe nâng báo **GOUT-002** (database, cont HASU9182828 / CV-261030-004 — dữ liệu đúng): đồng bộ 30 giây không kéo booking tạo ngày trước được lệnh mới dùng lại → tải bù booking / cont (`missingReleaseRefs`). 251 test • build PASS. Chưa thử trên database thật.
- 2026-10-30 — Claude Code: DEC-198 **Giám định → Cấp vỏ** (mobile): cont MSK sau Xe nâng cấp phải chụp 1–30 ảnh mới Trả chứng từ (K80 thêm bước GIÁM ĐỊNH, icon máy ảnh ở Trả chứng từ, dòng hồ sơ, đổi cont chụp lại). Migration `20261119000001` (pgTAP 345/345 local, đã tắt + xóa dữ liệu). 250 test • build PASS. Chưa thử chụp trên điện thoại thật.
- 2026-10-30 — Claude Code: EDI — đề xuất tự động mỗi giờ + gửi SFTP, 14 thông số cần có (`docs/EDI_MAERSK.md` mục 14); hướng dẫn lấy thông số từ app AutoEDI. Lưu tiến độ EDI / eEIR — **đang chờ tài liệu** (thông số gửi, khóa eEIR).
- 2026-10-30 — Claude Code: DEC-197 **EDI CODECO chạy thử** (Danh mục chung → EDI hãng tàu, Admin): tạo file 1 giờ đúng mẫu app cũ (test dựng lại đúng file 202610290500), tải .txt so khớp; chưa gửi. 245 test • build PASS. Chưa thử với database thật.
- 2026-10-30 — Claude Code: DEC-195 mã ISO 6346 theo Size - Type (Danh mục Container, hồ sơ hiện ISO) + DEC-196 Xuất tàu mã cảng đến (tùy tàu). Migration `20261117000001`, `20261118000001` (pgTAP 334/334 local). 240 test • build PASS.
- 2026-10-30 — Claude Code: EDI — mã size/type app cũ: 20DC = 2200, **40DC = 40HC = 4200**, 45HC = 4500 (`docs/EDI_MAERSK.md` 3.5) — Q-047 xong.
- 2026-10-30 — Claude Code: EDI — mẫu **Xuất tàu** (file 202610241100, HASU1040690): gate-out 36, `EQD …++8+4`, `RFF+BN:VNHPHTM` (mã cảng đến) → `docs/EDI_MAERSK.md` 3.4; Q-064 (mã cảng cố định hay tùy tàu).
- 2026-10-30 — Claude Code: EDI — mẫu **Release for sale** (file 202610291500, PONU1771369): gate-out 36, `EQD …++8+4`, `RFF+BN:<Sale code>` → `docs/EDI_MAERSK.md` 3.3; Q-050 còn Xuất tàu / Nhập tàu.
- 2026-10-30 — Claude Code: đọc **eEIR External API v4.3** (đăng nhập id_token 2 giờ; 3 API: lấy thông tin cont / gửi eEIR gate-in-out kèm ảnh / thêm ảnh) → `docs/EDI_MAERSK.md` mục 12; câu hỏi Q-058 → Q-063 (moveType, ảnh Cấp vỏ, email, eEIR có thay CODECO, hư bên thứ 3, độ dài booking).
- 2026-10-30 — Claude Code: Q-057 trả lời — depot xin duyệt được, có tài khoản developer + mã depot 3 ký tự; người dùng muốn đồng bộ **API Maersk cho toàn app** (thay EDI) — chờ tài liệu (`docs/EDI_MAERSK.md` mục 11).
- 2026-10-30 — Claude Code: EDI — phân tích API Maersk (Empty Container Assignment + điều khoản): chưa thay được CODECO (chỉ chọn cont cho booking); gate-in / gate-out ở eEIR External API (chưa đọc được) — `docs/EDI_MAERSK.md` mục 10, Q-056, Q-057.
- 2026-10-30 — Claude Code: DEC-194 Cấp vỏ Release for customer / Release for sale (Sale code) — migration `20261116000001` (pgTAP 320/320 local); tài liệu `docs/EDI_MAERSK.md` + OPEN-009, Q-046 → Q-055 (EDI Maersk — chờ dữ liệu app cũ). 236 test • build PASS.
- 2026-10-30 — Claude Code: DEC-193 icon nâng hạ Trả chứng từ cấp vỏ dùng màu token (success / trung tính). 233 test • build PASS.
- 2026-10-30 — Claude Code: DEC-192 đổi container khi chưa nâng hạ; Trả chứng từ cấp vỏ hiện đủ lệnh + icon nâng hạ; icon chờ lịch sử hồ sơ = đồng hồ. Migration `20261115000001` (pgTAP 312/312 local). 233 test • build PASS.
- 2026-10-29 — Claude Code: DEC-191 User - Role dạng tab + thông tin chi tiết nhân viên (CCCD… chỉ Admin + chính mình xem); icon khiên → Thông tin chi tiết. Migration `20261114000001` (pgTAP 304/304 local); sửa lỗi DEC-189 ghi đè `assert_admin`. 230 test • build PASS.
- 2026-10-29 — Claude Code: DEC-190 menu chỉ mở 1 bộ phận một lúc (mở bộ phận khác → bộ phận trước tự thu gọn). 225 test • build PASS.
- 2026-10-29 — Claude Code: DEC-189 Danh mục chung → Database (chỉ Admin): dashboard sức khỏe database + cảnh báo menu. Migration `20261113000001` (pgTAP 291/291 local). 225 test • build PASS. Chưa thử trên app thật.
- 2026-10-29 — Claude Code: DEC-188 lịch sử hồ sơ thêm cột TRẠNG THÁI (tích xanh / đồng hồ cát). 219 test • build PASS.
- 2026-10-29 — Claude Code: DEC-187 lịch sử hồ sơ thêm cột TÁC NGHIỆP bên phải Bộ phận; ĐỔI CONT ghi rõ. 219 test • build PASS.
- 2026-10-29 — Claude Code: DEC-186 đổi container — Chờ cấp vỏ nhãn ĐỔI CONT; phải hạ cont cũ trước khi cấp cont mới. Migration `20261112000001` (pgTAP 279/279 local). 219 test • build PASS.
- 2026-10-29 — Claude Code: DEC-185 ĐỔI CONTAINER ở Trả chứng từ cấp vỏ (kén vỏ / hư hỏng), giữ CV- + chứng từ + phiếu thu + QR; Xe nâng hạ lại; PHÁT SINH CẤP VỎ → Chờ báo giá. Migration `20261111000001` (pgTAP 278/278 local). 219 test • build PASS. Chưa thử trên app thật với database.
- 2026-10-29 — Claude Code: DEC-184 lịch sử hồ sơ cột BỘ PHẬN; ĐANG CHỜ mỗi việc 1 dòng + icon đồng hồ. 215 test • build PASS.
- 2026-10-29 — Claude Code: DEC-183 lịch sử hồ sơ mỗi tác nghiệp 1 dòng, chi tiết ẩn (nút mắt) + MỞ / ẨN TOÀN BỘ CHI TIẾT; in A4 đủ chi tiết. 215 test • build PASS.
- 2026-10-29 — Claude Code: DEC-182 ảnh cửa cont Giám định hiện luôn ở hồ sơ / chi tiết Giám định / chi tiết Văn phòng Hạ vỏ (bỏ XEM ẢNH ở đây). 215 test • build PASS.
- 2026-10-29 — Claude Code: DEC-181 hồ sơ container — bảng LỊCH SỬ HỒ SƠ (Thời gian / Tác nghiệp / Nội dung TẠO MỚI · SỬA · XÓA / Chi tiết / Nhân viên), cũ trên – mới dưới, dòng ĐANG CHỜ; dựng từ dữ liệu tác nghiệp (`dossierHistory.ts`), không migration. 214 test • build PASS. Chưa thử trên trình duyệt.
- 2026-10-29 — Claude Code: DEC-163 EEIR tàu có QR + lộ trình; hồ sơ container xem → IN / XUẤT PDF; phiếu trả khách bỏ tiêu đề, khối PHIẾU THU, "Khách hàng". 173 test • build PASS. Chưa in thật.
- 2026-10-29 — Claude Code: DEC-162 PHIẾU TRẢ KHÁCH HÀNG "MATRAN EEIR - PHIẾU THU" (gộp EEIR + phiếu thu); hồ sơ 2 phiếu; đếm in theo phiếu thu; in K80 lề 0 (bỏ đầu / chân trang trình duyệt). 171 test • build PASS. Chưa in thật.
- 2026-10-28/29 — Claude Code: in ấn hoàn thiện theo góp ý — printNow (xem trước dải K80, in = bản xem), EEIR tàu K80, Xem → In, nút IN HOA EEIR, QR 60px có khung (phiếu tác nghiệp + QR link XHD phiếu thu), đầu phiếu tác nghiệp = thông tin depot + "PHIẾU EEIR TÁC NGHIỆP / Số / TÁC NGHIỆP" | QR, ô Văn phòng xác nhận; số xe cho cont tàu ở Vệ sinh / Xe nâng; màn đăng nhập (nhãn UAT, khẩu hiệu, Made by MT). 169 test • build PASS. **Chưa in thật trên máy K80.**
- 2026-10-28 — Claude Code: màn quét QR kiểu ngân hàng (Đèn / Chọn ảnh); rà soát dự án + tư vấn vận hành `docs/VAN_HANH_VA_PHAT_TRIEN.md`; checklist bắt đầu ca mới ở đầu I.5.
