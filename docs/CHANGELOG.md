# CHANGELOG — MATRAN DEPOT

Ghi lại những thay đổi quan trọng của tài liệu, thiết kế, database và chức năng dự án.

## [0.5.0-dev] — 2026-10-27 (nhánh `agent/claude/p4-database`)

### Added
- 2026-12-14: **Cài đặt chung → Sửa chữa — Admin thêm / sửa / xóa mọi mã**: Tổ (sửa tên; **xóa** khi chưa có phiếu sửa chữa — đã có thì chỉ Ngưng), Bậc thợ (**xóa** khi chưa gán cho thợ), CODE CEDEX 6 loại mã (**XÓA MÃ** trong cửa sổ sửa). Nghiệp vụ `src/services/repairCatalog.ts` + `cedexCatalog.ts`; migration `20261214000004_repair_catalog_delete` (database kiểm tra lại trên toàn bộ dữ liệu), pgTAP 0056.
- 2026-12-14: **Cài đặt chung → Sửa chữa → CODE CEDEX**: gom Excel về **1 icon** (`ExcelMenu`, `shared.tsx`) → **File mẫu** (chỉ dòng tiêu đề đúng cột nhập — Admin) | **Xuất Excel** (mọi người xem được) | **Nhập Excel** (Admin) — cho cả 6 loại mã (Bộ phận / Hư hỏng / PP sửa chữa / Vị trí / Vật liệu / Mã sửa chữa). Test: file mẫu nhập lại được.
- 2026-12-14: **Tổ sửa chữa** — mã tự sinh **SC001**, SC002… nối tiếp số lớn nhất đã có (tính cả mã cũ TO-SC-NN; tổ cũ giữ mã). **Sửa lỗi** biểu thức thiếu dấu `` : mã biểu giá BG (dữ liệu có sẵn mã BG chưa có bộ đếm có thể cấp trùng), ô AGE ở Tồn vỏ (lọc chữ D thay vì lọc ký tự không phải số); test chặn lỗi này.
- 2026-12-14: Cài đặt chung → User - Role, cửa sổ chi tiết nhân viên: **tài khoản của chính mình** có nút **Đổi mật khẩu** (hộp đổi mật khẩu như menu tài khoản); **nhân viên khác** giữ nút **Đặt lại mật khẩu 123456** (DEC-143 — Admin không đặt / không xem mật khẩu người khác).
- 2026-12-14: Giám định mobile (+) — cont **đang tồn bãi**: **Thời gian hạ vỏ / nhập tàu** (đủ dd/MM/yyyy HH:mm:ss) và **Ghi chú (Khóa)** (nhãn ĐANG KHÓA + ghi chú Văn phòng, xuống dòng không cắt) mỗi cái 1 dòng trải hết bề ngang.
- 2026-12-14: Quét QR phiếu **không phải việc của bộ phận mình** (Giám định / Xe nâng / Vệ sinh) → khung hướng dẫn `QrGuideBox`: **bộ phận cần đến** (chữ to) + việc cần làm, theo đúng lộ trình phiếu K80 / phiếu tàu (`qrNextStep`); hết bước → báo đã hoàn tất lộ trình.
- 2026-12-14: **Nút QUÉT QR phiếu tác nghiệp** bên phải ô 7 số seri (`ContSearch onScanQr`) ở màn chính Giám định / Xe nâng / Vệ sinh. Mã → số cont (`containerNoFromQr`: K80 HV- / CV-, mã hồ sơ, NT- / XT-, số cont). Giám định / Xe nâng: đúng 1 việc chờ của bộ phận → mở ngay màn thao tác (chưa ghi, vẫn bấm xác nhận); nhiều việc → hiện để chọn; không có → báo. Vệ sinh: lọc còn thẻ cont đó (chạm thẻ = hoàn tất nên không tự ghi).
- 2026-12-14: **Giám định mobile — nút +**: bàn phím CHỮ hiện ngay (mở bàn phím ngay trong lần chạm bằng ô ẩn `primeMobileKeyboard`, cả nút + màn ngoài); đủ 4 chữ → nhảy ô 7 số, bàn phím SỐ hiện ngay (bỏ khóa ô số + bỏ chờ setTimeout).
- 2026-12-14: Bài thử tải local `tests/load.edi.local.test.ts` — EDI theo giờ / dò lại 30 ngày / đối chiếu, báo cáo Văn phòng, Đảo chuyển (400 HV + 100 NT + 300 CV + 200 đảo chuyển / ngày).
- 2026-12-14: **EDI nhanh hơn khi nhiều dữ liệu** — `codecoEvents` lập chỉ mục trước (bỏ vòng lặp lồng): 30 ngày ~24.000 lượt 4,1 giây → 57 ms; dò tin bị kẹt 2,4 giây → 0,15 giây (tránh quá giới hạn CPU Edge Function `edi-send`). File EDI không đổi (test file mẫu app cũ pass). Bundle `edi-send` build lại — cần deploy lại.
- 2026-12-14: **Hồ sơ cont tồn đầu kỳ** (DEC-227 bổ sung): chỉ 1 dòng **Văn phòng — Tồn đầu kỳ** (thay Giám định / Văn phòng Hạ vỏ / GATE IN OK); bỏ dòng chờ **Trả chứng từ Hạ vỏ** và **Chờ xe nâng hạ vỏ** (trước đó làm tưởng Trả chứng từ Cấp vỏ chưa cập nhật — VD TCLU8869278). Mã HV- giữ để cập nhật cấp vỏ.
- 2026-12-14: Hồ sơ container — **nút copy số container** (icon) cạnh số cont ở đầu hồ sơ; bấm → chép, icon chuyển ✓ 1,5 giây; ẩn khi in.
- 2026-12-14: **Sửa lỗi** Cài đặt chung → EDI Maersk không tải thiết lập đã lưu (database) → vào lại luôn thấy Tự động TẠO file / SFTP ở mặc định, bấm Lưu còn ghi đè TẮT. Nay tải thiết lập trước khi hiện form.
- 2026-12-14: **Sửa lỗi** cửa sổ Phiếu EEIR tác nghiệp (Văn phòng hoàn thiện Hạ vỏ / Cấp vỏ) cố định 350px → phiếu A5 / A4 bị bóp méo; nay rộng theo khổ Mẫu in (K80 350px / A5 620px / A4 820px).
- 2026-12-14: **Sửa lỗi** Hồ sơ container (database) vẫn hiện "Chờ trả chứng từ" dù đã trả: bản hồ sơ tải lúc mở đè lên thay đổi mới. `mergeDossier` giữ dòng đã đổi sau lúc tải.
- 2026-12-14: **Biểu giá (DEC-248)** — mã tự nhảy **BG0001**; sửa tên + thời gian sử dụng (không sửa giá — nút *Tạo biểu giá thay thế*); **Dừng sử dụng / Dùng lại**; xóa chỉ khi chưa dùng trong chứng từ; **thời gian sử dụng Từ → Đến**, chặn trùng thời gian; biểu giá đã dừng / ngoài thời gian không chọn được khi lập chi phí. Migration `20261214000003_fee_catalog_validity`, pgTAP 0055.
- 2026-12-14: Cài đặt chung — nút thêm mới ở 5 màn đổi từ ô **[+]** thành nút **"+ Thêm"** giống màn Phân loại (`primaryBtn`).
- 2026-12-14: **Cài đặt chung — 5 màn đồng bộ** (Khách hàng / Hãng tàu / Vị trí bãi / Container / Biểu giá) cùng khung `CatalogListShell`: trên cùng **ô tìm + nút [+]** (chỉ Admin) + chip lọc có số (Khách hàng / Hãng tàu: Tất cả · Được TTS · Không TTS; Vị trí: Tất cả · Khu bãi · Kệ giám định; Container: Size · Type · Mã ISO); bảng chuẩn Tồn vỏ (tiêu đề đứng yên, chỉ danh sách cuộn, phân trang); **thêm / sửa ở cửa sổ bên phải** (bỏ form chiếm 1/3 màn). Giữ đủ chức năng: sửa tại chỗ tên / mô tả, Ưu tiên, Ảnh cấp vỏ, Kệ giám định, mã ISO; xóa hỏi lại. Bỏ khung tiêu đề to "DANH MỤC CHUNG HỆ THỐNG" (còn dòng "Chế độ chỉ xem" khi không phải Admin).
- 2026-12-14: **Sửa lỗi** lưu Mẫu in báo "UPDATE requires a WHERE clause" (Supabase chặn UPDATE không WHERE) — migration `20261214000002_company_update_where` thay `catalog_update_print_formats` + `catalog_update_company_bank` (tài khoản nhận QR — cùng lỗi) thêm `WHERE id = true`. Test mới chặn migration có UPDATE thiếu WHERE.
- 2026-12-14: **Cài đặt chung → Biểu giá thiết kế lại** (`FeeCatalogTab.tsx`, theo chuẩn danh sách): 1 thanh **ô tìm + nút [+]** (Admin) + chip nhóm Tất cả / Nâng hạ / Thu gom rác / Khác (kèm số); bảng gọn Nhóm | Size | Type | Hãng tàu | Tên | Đơn giá (gồm VAT) | Xóa (hỏi lại) — `ScrollTable` + phân trang; **thêm biểu giá trong cửa sổ bên phải**. Bỏ hiện biểu giá mặc định khi danh mục trống (dữ liệu giả). Script `supabase/scripts/reset_fee_catalog.sql` xóa toàn bộ biểu giá (người dùng tự chạy).
- 2026-12-14: **EDI tải nhẹ (database)** — danh sách file chỉ tải tên / giờ / trạng thái / số tin (không nội dung, không danh sách lượt); nội dung tải khi mở file / bấm Tải file; danh sách lượt chỉ tải khi Tạo file giờ / Đối chiếu; ô cảnh báo + số đỏ menu chỉ **đếm** file LỖI (không tải danh sách). Mở Điều hành / EDI Maersk luôn nhẹ (~50–100 KB) dù chạy lâu. Script `reset_operational_data.sql` bổ sung bảng **refunds**, **container_events**, **edi_files** (giữ cài đặt EDI).
- 2026-12-14: **DEC-247 — EDI tách Tự động TẠO file / Tự động GỬI** (Cài đặt chung → EDI Maersk → Tự động gửi, chỉ Admin): bật Tự động TẠO thì máy chủ tạo file mỗi giờ nhưng không gửi (chạy song song app cũ). Máy chủ chỉ dựng file trong 15 phút đầu giờ + khi file giờ đó chưa có (đỡ tải database). Migration `20261214000001_edi_auto_create` + pgTAP 0054 (người dùng tự chạy) + deploy lại `edi-send`.
- 2026-12-14: Menu **Cài đặt chung → EDI hãng tàu** đổi tên thành **EDI Maersk** (cùng tên với Điều hành → EDI Maersk).
- 2026-12-14: Trả chứng từ — thanh quét bỏ nút **Xem trước** và **Xác nhận & in** (xem / trả chứng từ ngay trên từng dòng danh sách); quét súng / gõ + Enter vẫn trả chứng từ như cũ; còn nút camera.
- 2026-12-14: Trả chứng từ — thanh cuộn danh sách dời sát mép thẻ (cách viền 4px, trước 16px) và cách các nút 8px (trước sát nút).
- 2026-12-14: EDI Maersk — bộ lọc **Thời gian tạo** + Làm mới + **Tạo file giờ** đưa lên **bên phải hàng chip trạng thái** (1 dòng), bỏ khung bộ lọc riêng.
- 2026-12-14: EDI Maersk — phần tổng hợp làm lại thành **1 hàng chip lọc** gọn (cao 40px): Tất cả · Chờ gửi · Đang gửi · Đã gửi · Lỗi — icon 20px màu theo trạng thái + số trong ô tròn màu (0 = xám), chip đang lọc nền màu; nhãn Tự động gửi BẬT / TẮT bên phải. Bỏ ô chọn Trạng thái trùng ở hàng bộ lọc.
- 2026-12-14: Trả chứng từ — khung quét gọn thành **1 thanh**: tiêu đề **"Trả chứng từ"** + ô quét / tìm + Xem trước · Xác nhận & in · camera cùng 1 dòng; bỏ dòng hướng dẫn dài (chuyển vào chú thích khi rê chuột ô quét) → danh sách chờ có thêm chiều cao.
- 2026-12-14: EDI Maersk — trạng thái **ĐANG GỬI** dùng icon mũi tên tròn **đứng yên** (bỏ quay liên tục); thẻ Tự động gửi bỏ chấm nhấp nháy.
- 2026-12-14: Trả chứng từ — nút **Trả chứng từ** và **Đổi** về nút thường nền trắng (`miniBtn.plain`), bỏ nền navy / xanh nhạt; Hủy giữ đỏ nhạt.
- 2026-12-14: **Trả chứng từ — dòng gọn**: nút 👁 Xem trước chuyển lên **đầu dòng** (trước icon trạng thái); nút tác nghiệp Trả chứng từ · Đổi · Hủy **1 hàng**; dòng cao 64 → **48px**, 2 dòng chữ sát nhau.
- 2026-12-14: **EDI Maersk — Danh sách file**: bỏ khung cảnh báo "lượt quá 2 giờ chưa vào file" (đã có tab Đối chiếu); thiết kế lại 4 nút trạng thái thành **4 thẻ tổng hợp** CHỜ GỬI / ĐANG GỬI / ĐÃ GỬI / LỖI (vạch màu trái, ô biểu tượng màu, số lớn, bấm = lọc, viền màu khi đang lọc) + thẻ **Tự động gửi** (chấm xanh khi bật).
- 2026-12-13 (32): Tài liệu đồng bộ — bàn giao `devs/PROGRESS.md` (2 migration chờ chạy, việc tiếp theo), `supabase/README.md` (EDI DEC-244, Mẫu in), `DESIGN_SYSTEM.md` (token `nav` / `nav-line`, `ScrollTable`, `miniBtn`, `sheetCls`), `UI_DATA_LIST_STANDARD.md` (chỉ danh sách cuộn), `SO_TAY_VAN_HANH.md` (kiểm EDI hằng ngày), `PRODUCTION_CHECKLIST.md`, đổi "Danh mục chung" → "Cài đặt chung" trong tài liệu đang dùng.
- 2026-12-13 (31): **Tồn vỏ — căn lại cột** sau khi vị trí còn 2 cấp (DEC-238): Vị trí 176 → 112px, Thanh toán 176 → 128px, bảng tối thiểu 1640 → 1340px (ít phải kéo ngang), Ghi chú rộng ra (tối thiểu 256px).
- 2026-12-13 (30): **DEC-246 — thanh menu**: nền `nav` đậm hơn vùng làm việc 1 bậc; menu con nối **nhánh cây** ├ / └ từ menu chính (nhánh tới mục đang mở tô navy); ô biểu tượng menu chính vuông bo góc (nhóm đang mở nền navy); mục đang mở = thẻ trắng nổi chữ navy. Token mới `nav`, `nav-line` (`docs/design/tokens.json`).
- 2026-12-13 (29): **DEC-245 — cột Thanh toán thống nhất**: Tồn vỏ đổi tên cột Phương thức thanh toán → **Thanh toán**; Báo cáo Hạ vỏ / Cấp vỏ: ô Thanh toán hiển thị như Tồn vỏ (chữ đen thường, TTS ghi "TTS"), **giữ cột Mã phiếu thu**; Excel cùng chữ.
- 2026-12-13 (28): **DEC-244 — EDI gửi Maersk đủ IN / OUT**: (A) mỗi lần nâng cont = 1 tin OUT, kể cả cont bị đổi / lệnh hủy sau khi nâng → cont cũ OUT → IN → cont mới OUT; (B) lượt chưa gửi gom tối đa **30 ngày** (trước 48 giờ) + cảnh báo lượt **quá 2 giờ** chưa vào file (kèm lý do); (C) hủy hồ sơ Hạ vỏ đã gửi IN → **OUT bù** tự động; (D) **chỉ gửi khi Tự động gửi BẬT** hoặc bấm Gửi (migration `20261213000004` + pgTAP 0053 — người dùng tự chạy); (E) tab **Đối chiếu** ở Điều hành → EDI Maersk (ĐÃ GỬI / TRONG FILE / CHƯA VÀO FILE, Excel). Sửa luôn: bản database bấm *Tạo file giờ* nay tải đủ dữ liệu 30 ngày. Q-052 / Q-054 / Q-055 đóng. `edi-send` cần deploy lại.
- 2026-12-13 (27): Điều hành — mục **EDI Maersk** (chữ thường); nhóm Điều hành **luôn mở** các mục con (không thu gọn như nhóm khác).
- 2026-12-13 (26): **DEC-243 — Menu**: Danh mục chung → **Cài đặt chung**; **Điều hành** thêm **Trả chứng từ** (chuyển từ Văn phòng) + **EDI MAERSK** (chỉ danh sách file gửi, Văn phòng / Quản lý / Admin; số file LỖI + ô cảnh báo mở mục này); Cài đặt chung → EDI Maersk chỉ còn Chạy thử / SFTP / Tự động gửi, **chỉ Admin**.
- 2026-12-13 (25): **DEC-242 — Mẫu in K80 / A5 / A4** (Cài đặt chung → **Mẫu in**, chỉ Admin, chung cả depot): chọn khổ cho 6 loại phiếu (EEIR Hạ / Cấp vỏ, EEIR Nhập / Xuất tàu, Phiếu trả khách hàng, Phiếu thu). A5 / A4 = bố cục chứng từ (đầu 2 cột, thông tin 2 cột, xác nhận | QR cạnh nhau), in đúng khổ + xuất PDF đúng khổ. Migration `20261213000003_print_formats.sql` + pgTAP 0052 (**người dùng tự chạy**). Bundle `edi-send` build lại (cần deploy lại).
- 2026-12-13 (24): Trả chứng từ — icon sẵn sàng trả quay lại **hình chứng từ tích xanh** (`FileCheck2`).
- 2026-12-13 (23): Trả chứng từ — mã hồ sơ chuyển sang **bên phải** số cont; dòng Xe / SĐT cách dòng trên thêm 4px.
- 2026-12-13 (22): **DEC-241 — Trả chứng từ HẠ VỎ hiện phiếu ngay khi Văn phòng thu phí xong** (như Cấp vỏ DEC-192) — `gateInTicketsInProgress` (`driverRoute.ts`); icon vàng cho biết đang chờ Vệ sinh / Xe nâng; nút Trả chứng từ chỉ mở khi đủ lộ trình (`nextRouteStep` = Văn phòng; service vẫn chặn). Test acceptance thêm.
- 2026-12-13 (21): Trả chứng từ — ô tìm thêm **số xe**: gõ liền 4–5 số cuối (15C-679.89 → `67989`) hoặc cả biển số.
- 2026-12-13 (20): Trả chứng từ — dòng 1: **mã hồ sơ ngay bên trái số cont**, dòng 2 Xe / SĐT; phân cách thẻ đậm hơn (`divide-line-strong`); mọi thẻ cao 64px (Hạ vỏ = Cấp vỏ); **phiếu xong hết thủ tục (tích xanh) tự lên đầu** danh sách.
- 2026-12-13 (19): Trả chứng từ — icon đầu dòng: **xong hết → tích xanh**; còn chờ → icon bộ phận đang chờ **màu vàng** (bỏ đồng hồ cát).
- 2026-12-13 (18): Trả chứng từ — đầu mỗi dòng **đúng 1 icon việc cần làm tiếp** (bước đầu tiên chưa xong của `getDriverRoute`): Vệ sinh 💧 / Xe nâng / Giám định chụp ảnh 📷 / Thu phí + đồng hồ cát (nền xám = đang chờ bộ phận đó); tới lượt Văn phòng → icon xanh SẴN SÀNG TRẢ CHỨNG TỪ. Rê chuột xem bộ phận + việc. Thay 2 icon nâng hạ / chụp ảnh cũ.
- 2026-12-13 (17): Trả chứng từ — nút tác nghiệp xếp **2 hàng × 2** (👁 | Trả chứng từ / Đổi | Hủy), khớp 2 dòng thông tin → chừa chỗ cho Xe / SĐT khi 2 danh sách đặt cạnh nhau.
- 2026-12-13 (16): **Trả chứng từ — dòng chờ 2 dòng**: số cont như Tồn vỏ; dòng dưới mã hồ sơ (link) + Xe / SĐT chữ mờ. Nút tác nghiệp nhỏ cùng 1 dòng, màu theo sắc thái (`miniBtn` trong `shared.tsx`): 👁 Xem trước (chỉ icon) · Trả chứng từ (navy) · Đổi (xanh nhạt) · Hủy (đỏ).
- 2026-12-13 (15): **Văn phòng → Trả chứng từ**: ô tìm lọc luôn 2 danh sách chờ theo **7 số seri** / số cont / mã hồ sơ / mã QR (`matchContainerNo`); gõ seri khớp đúng 1 phiếu + Enter → trả chứng từ phiếu đó (khớp nhiều → báo chọn trong danh sách). 2 danh sách chờ có **phân trang** (20 / 50 / 100) + chỉ danh sách cuộn (`ScrollTable`).
- 2026-12-13 (14): Thanh cuộn khung bảng (`ScrollTable`) mảnh 6px, màu navy (đậm hơn khi rê chuột).
- 2026-12-13 (13): **M&R → Báo giá + Tài chính → Phiếu thu & Hóa đơn: chỉ danh sách cuộn** (`ScrollTable`, tiêu đề cột đứng yên, mép dưới = dòng phân trang). Phiếu thu: đổi chỗ ô **Trạng thái hóa đơn** ↔ ô tìm **Mã phiếu thu / Số cont / Mã hồ sơ**; nút Tra cứu / Xuất Excel / Tạo phiếu thu lên cùng dòng ô tìm (bớt 1 dòng).
- 2026-12-13 (12): **Tồn vỏ + Văn phòng Cấp vỏ (danh sách sẵn sàng): chỉ danh sách cuộn** (máy tính) — bộ lọc + dòng tiêu đề cột đứng yên, khung cuộn tự cao tới đúng mép trên dòng phân trang (`ScrollTable` trong `shared.tsx`, dùng lại được cho bảng khác). Điện thoại giữ nguyên.
- 2026-12-13 (11): **Cỡ chữ gốc mọi bảng = Tồn vỏ** (12px, 1 dòng không xuống hàng): Danh mục (2 bảng), User - Role, Import tồn đầu kỳ (trước 14px), Tóm tắt báo giá AEMS, Phiếu thu chi tiết lượt (trước 11px), Nhập / Xuất tàu (2 bảng chưa đặt cỡ).
- 2026-12-13 (10): **Đồng bộ chữ / số bảng toàn app theo Tồn vỏ** — Văn phòng Cấp vỏ (danh sách sẵn sàng): thêm cột **Mã hồ sơ** (link mở hồ sơ) bên trái Số container, tách Size / Type, cùng khoảng cách ô Tồn vỏ. Toàn app: mọi tiêu đề bảng 1 kiểu (`bg-canvas` 11px IN HOA chữ mờ); số container trong bảng 1 kiểu `font-mono text-sm font-bold` (Báo cáo, Phiếu thu, EDI, Import tồn đầu kỳ, Trả chứng từ cấp vỏ).
- 2026-12-13 (9): **Cảnh báo EDI gửi LỖI** — ô đỏ **giữa thanh trên cùng của app** (bên trái nút Web / Mobile), ở **mọi màn Điều hành + Văn phòng** (`EdiAlertBadge`): "EDI gửi Maersk LỖI: n file" (bấm mở màn EDI để gửi lại); chỉ người mở được màn EDI thấy; bản database tự tải trạng thái file khi mở Điều hành.
- 2026-12-13 (8): Tài liệu — **`docs/PRODUCTION_CHECKLIST.md`** (chuyển Supabase production: tạo project, bảo mật Auth / CAPTCHA / tắt tự đăng ký / PITR, database, Edge Function + secrets + Vault + lịch, Vercel `main` + `VITE_APP_ENV=production`, dữ liệu thật, ngày chốt sổ, vận hành định kỳ); **`docs/EDI_SEND_SETUP.md`** (vận hành EDI gửi Maersk); rà bảo mật SEC-012 / SEC-013 (`docs/SECURITY/04`).
- 2026-12-13 (7): **Demo có dữ liệu EDI thử** — 80 lượt hạ vỏ rải ~3 ngày gần nhất, lệnh cấp vỏ 6–20 giờ sau khi vào bãi (qua đúng hàm nghiệp vụ, đồng hồ `withClockOffset` trong core — app thật luôn 0); tạo sẵn file EDI cho từng giờ có lượt: cũ ĐÃ GỬI, 1 file LỖI (4 lần lỗi), mới nhất CHỜ GỬI; SFTP mẫu sftp.demo.local. Khóa lưu Demo v17 → tự nạp lại.
- DEC-240 giai đoạn 2 (2026-12-13): **EDI gửi thật** — migration `20261213000002_edi_transfer` (bảng `edi_settings` / `edi_files`, RPC tạo / gửi lại / SFTP / tự động; máy chủ: `edi_system_create_file` / `edi_claim_due` / `edi_record_result`; mỗi lượt chỉ 1 file kiểm ở database), pgTAP 0051; Edge Function **`edi-send`** (mỗi 5 phút — xx:00 tạo file, upload SFTP `npm:ssh2-sftp-client`, thử lại, action `test` = Thử kết nối); `npm run build:edge` đóng gói bộ CODECO của app cho máy chủ (test chặn bundle cũ). App: tải file / thiết lập từ database, Làm mới, Thử kết nối. Script reset thêm `edi_files`.
- DEC-240 (2026-12-13): **EDI hãng tàu — giai đoạn 1**: Danh mục chung → EDI 4 tab **Danh sách file** (lọc thời gian tạo + trạng thái, phân trang, mở chi tiết: theo dõi từng lần gửi, nội dung, tải file, Gửi lại) | Chạy thử | **Thiết lập SFTP** (không ô mật khẩu — supabase secrets) | **Tự động gửi** (bật / tắt, thử lại 3 lần cách 5 phút). Nghiệp vụ `ediTransfer.ts` (mỗi lượt chỉ 1 file, gửi lại file đã gửi phải xác nhận + lý do). Giai đoạn 2 (chưa làm): Edge Function upload SFTP + lịch mỗi giờ + bảng database.
- 2026-12-13 (6): Phiếu trả khách hàng (K80) bỏ mã QR tác nghiệp; đầu Phiếu EEIR + Phiếu trả khách hàng: Số / TÁC NGHIỆP căn giữa.
- DEC-239 (2026-12-13): **Phiếu EEIR (K80)** — bỏ khối "LỘ TRÌNH — QUÉT MÃ TẠI TỪNG BỘ PHẬN", thay bằng 1 dải bước gọn ① VỆ SINH → ② XE NÂNG → ③ VĂN PHÒNG (✓ đã xong, khung đậm bước kế); **mã QR to (150px) ở cuối phiếu**. Áp Hạ vỏ / Cấp vỏ / Nhập tàu / Xuất tàu. Tồn vỏ: nút Tìm hàng loạt sang trái ô tìm.
- 2026-12-13 (5): Vị trí trên màn hình **ghi liền Khu + Dãy**: 📍A1, A2, KEGD1 (`blockLabel` chung cho mọi chỗ hiển thị); dữ liệu lưu / Excel / in giữ BLOCK-A-1; vị trí cũ 3 chiều giữ dạng cũ.
- 2026-12-13 (4): Xe nâng → Đảo chuyển → **Lịch sử nâng hạ / đảo chuyển** lưu **mọi tác nghiệp vị trí** (trước chỉ đảo chuyển): hạ vỏ (IN), nhập tàu (NT), hạ kệ giám định (KỆ), hạ sửa chữa (SC), đảo chuyển (ĐC), hạ lại cont đổi (ĐỔI), cấp vỏ (OUT), xuất tàu (XT) — kể cả cont đã ra bãi; ô đầu thẻ ghi loại tác nghiệp. Ô Quét QR gõ 7 số seri lọc ngay danh sách chờ.
- 2026-12-13 (3): Ô **Quét mã QR** (Xe nâng Chờ hạ vỏ / Chờ cấp vỏ) tìm được theo **7 số seri** như các màn khác (`matchContainerNo`): gõ đến đâu **lọc ngay danh sách chờ** bên dưới đến đó (không mở danh sách mới), Enter khi chỉ còn 1 cont thì mở luôn.
- 2026-12-13 (2): **Demo Vercel theo vị trí 2 cấp** — 11 khu A, B, C, D, E, F, G, H, I, K, V × 10 dãy + **GD-SAU** (1 dãy) + **KE-GD** (5 kệ — kệ giám định) + **SUA-CHUA** (4 dãy). Tồn vỏ Demo xếp lại Khu - Dãy (AV khu A → H, DAMAGE khu I, giám định sau KE-GD). Khóa lưu Demo lên v16 → trình duyệt tự nạp dữ liệu mới.
- DEC-238 (2026-12-13): **Vị trí bãi 2 cấp Khu → Dãy** (📍A-5) — bỏ Hàng / Tầng, xe nâng chọn 2 bước, nhiều cont chung 1 dãy được; Danh mục Vị trí chỉ nhập Số dãy; lưu / Excel BLOCK-A-5. Migration `20261213000001_yard_two_level` (mọi khu Row / Tier = 0), pgTAP 0050. Mobile: sửa thanh quay lại / ô tìm bị cắt chữ, đè danh sách (Xe nâng, M&R, Vệ sinh); Xe nâng Chờ cấp vỏ bỏ chữ Cấp vỏ.
- DEC-237 (2026-12-13): **Ảnh hồ sơ gọn** — "Hồ sơ ảnh giám định" → **Ảnh giám định**; mọi chỗ ảnh (Hồ sơ container đầu + lịch sử, chi tiết Giám định / Văn phòng, Báo cáo Giám định) chỉ còn **nhãn · n ảnh [PDF]**, 3 loại Ảnh giám định / Ảnh sửa chữa / Ảnh cấp cont (phần đầu Hồ sơ gom đủ 3). Giám định Cấp vỏ: thẻ chờ chụp bỏ chữ "Xe" / "Lệnh", chỉ hiện số xe + lệnh.
- 2026-12-13: Giám định → Hạ vỏ → tab **Đã hạ vỏ** (trước: Đã giám định) chỉ còn cont **Văn phòng chưa làm thủ tục** — Văn phòng GATE IN OK thì biến mất; **bỏ lọc thời gian**; cont W-SURVEY vẫn ở Giám định sau. Chi tiết cont có nhãn **CHỜ VĂN PHÒNG** cạnh số container. Mobile: danh sách kéo sát thanh phân trang.
- 2026-12-12 (11): Mobile **chỉ danh sách cuộn** — khung app cao 1 màn; tiêu đề / tab / tìm / lọc / phân trang đứng yên (`mScreenCls` / `mScrollCls`), áp mọi danh sách Giám định / Xe nâng / Vệ sinh / M&R / tàu / Lái xe. **Vệ sinh** có màn ngoài như Xe nâng: ô **VỆ SINH** (danh sách chờ, chọn nhiều) | **BÁO CÁO** (đã vệ sinh, lọc thời gian) (`CleaningHome.tsx`). Màn ngoài **Vệ sinh** và **M&R** có **ô tìm nhanh 7 số seri** ở đầu: gõ → chạm cont → hoàn tất vệ sinh / nghiệm thu.
- 2026-12-12 (10): **Thẻ danh sách mobile 1 kiểu toàn app** — class chung `cardListCls` / `cardRowCls` / `cardLeadCls` / `cardLine1Cls` / `cardLine2Cls` (`shared.tsx`): thẻ liền nhau có nét mờ phân cách, đệm py-3, ô tác nghiệp 36px, dòng 1 chữ thường, dòng 2 chữ mờ cỡ 12px. Áp cho Giám định (Đã giám định, Giám định sau, Cấp vỏ, tìm nhanh), Xe nâng (hàng chờ, tìm nhanh, Đảo chuyển, MNR LIST), Vệ sinh, M&R, tàu, Lái xe. Test chặn tự viết lại.
- 2026-12-12 (9): Mobile Xe nâng / Vệ sinh / M&R — **thanh cuộn mảnh** (3px); **phần đầu cố định** (thanh quay lại, ô tìm, bộ lọc, ô quét QR) chỉ danh sách cuộn (`ContSearch sticky`, `--sticky-top`). Vệ sinh / MNR LIST: sửa **mất nét phân cách giữa các thẻ** (viền trái trong suốt đè màu đường kẻ), giãn dòng, size/type ô cố định, phương pháp vệ sinh ngăn bằng ·.
- 2026-12-12 (8): **M&R mobile** — màn ngoài như Xe nâng (ô vuông): **MNR LIST** (chỉ cont CHỜ SỬA CHỮA, bỏ bộ lọc trạng thái / thời gian, nút + nghiệm thu) | **BÁO CÁO** (cont đã nghiệm thu, lọc thời gian mặc định Hôm nay). Chọn tất cả / Hủy chọn tất cả gộp 1 nút; thẻ danh sách dòng 2 chữ mờ xám.
- 2026-12-12 (7): **Ô tìm số cont mobile thống nhất** — 1 thành phần `ContSearch` (`shared.tsx`): kính lúp, chữ số to, bàn phím số (7 số seri), nút X xóa, ô đếm bên phải; thay ô tìm riêng ở 12 chỗ (Giám định Hạ vỏ / Giám định sau / Cấp vỏ / tìm nhanh, Xe nâng tìm nhanh / Đảo chuyển / MNR LIST, Vệ sinh, M&R, tàu, Lái xe). Test chặn màn mobile tự viết ô tìm riêng. MNR LIST / Vệ sinh: thông tin mở rộng thêm **Lưu bãi** (số ngày, như Tồn vỏ).
- DEC-236 (2026-12-12): **Vai trò Lái xe** — Admin gán xe (đầu kéo + rơ moóc) ở User - Role; màn mobile **Lái xe → Nhập tàu**: chọn cont trong danh sách tàu để đăng ký xe nhận, tab Đã đăng ký (hủy khi chưa giám định). Giám định Nhập tàu lấy số xe đăng ký, không nhập lại; danh sách tàu hiện "Xe <số>". Migration `20261212000003` + `20261212000004`, pgTAP 0049. Sửa luôn lỗi cũ: chế độ database chưa đọc người / thời gian giám định, hạ bãi của dòng Nhập tàu.
- 2026-12-12 (6): Giám định Nhập tàu nhãn CHỜ → **CHỜ NHẬP TÀU**; Vệ sinh ô đầu dòng HV / NT, dòng 2 chỉ phương pháp vệ sinh; Giám định Hạ vỏ → Đã giám định: cửa sổ chi tiết **ở giữa màn** (không lệch dưới).
- 2026-12-12 (5): **Vệ sinh — Danh sách vệ sinh** chọn nhiều cont như Xe nâng / MNR LIST (chấm vàng → tích xanh, dòng tô xanh) → thanh đáy **Hoàn tất vệ sinh** cả nhóm (hỏi lại; `bulkCompleteCleaning` gọi lại `completeCleaningTask`). Vệ sinh + MNR LIST có nút **Chọn tất cả / Hủy chọn tất cả**. Nút **>** không mở hồ sơ nữa mà mở thông tin ngay dưới dòng: MNR — Mã hồ sơ, Số cont, Size, Type, Thời gian hạ vỏ, Giờ công, Trạng thái sửa chữa, Tình trạng sửa chữa; Vệ sinh — Mã hồ sơ, Số cont, Size, Type, Thời gian hạ vỏ, Tác nghiệp, Trạng thái, Tình trạng vệ sinh. Thành phần chung `features/field-queues/PickQueue.tsx`.
- DEC-235 (2026-12-12): Giám định Hạ vỏ / Nhập tàu — chọn **GIÁM ĐỊNH SAU** hiện ngay TÌNH TRẠNG VỆ SINH, nút **LƯU HỒ SƠ** lưu luôn; **bỏ bắt buộc ảnh mặt cửa** cho W-SURVEY (service + database: migration `20261212000002_deferred_no_door_photo.sql`, pgTAP 0048).
- 2026-12-12 (4): Xe nâng **MNR LIST** — thẻ gọn 2 dòng: số cont · size/type · hãng · giờ công | 📍vị trí · số ngày tồn bãi (bỏ mã hồ sơ, thời gian, nhãn CHỜ HẠ SC). Chạm dòng = chọn (chấm vàng đầu ô SC thành tích xanh, dòng tô xanh), **chọn nhiều cont** → thanh đáy Đã chọn n/N → HẠ SỬA CHỮA cả nhóm vào 1 vị trí (`bulkPlaceRepair` — gọi lại shiftContainer, cont trùng ô bỏ qua + báo; ≥ 2 cont hỏi lại). Nút > bên phải mở Hồ sơ container (đủ thông tin, tình trạng sửa chữa, mã hồ sơ).
- 2026-12-12 (3): Giám định mobile — **Xuất tàu**: bỏ chữ "Chờ xuất" ở danh sách, vị trí dùng icon định vị thay chữ BLOCK- (như Tồn vỏ). **Hạ vỏ → Giám định sau**: thẻ liền nhau (không khoảng cách); bấm thẻ mở **trang chi tiết riêng** (nút quay lại, thông tin cont, ảnh) với nút TIẾP TỤC GIÁM ĐỊNH ở dưới — không mở xổ trong danh sách.
- DEC-233 (2026-12-12): **Nhãn thời gian ghi rõ mốc** toàn app — Date in → **Thời gian hạ vỏ / nhập tàu** (nhãn NT) ở Tồn vỏ / Báo giá / Xuất tàu + Excel; Báo cáo Hạ vỏ "GATE IN OK" → Thời gian hạ vỏ; Phiếu thu → **Thời gian thanh toán** (lúc xác nhận đã thu, chờ thì ghi "Chờ thanh toán"); Giám định / Xe nâng / Góp ý / Công nợ / Hồ sơ container / K80 / phiếu thu in đều ghi rõ mốc.
- 2026-12-12 (2): Phiếu thu — cột Size/Type **tách 2 cột Size | Type** (màn + Excel), như Tồn vỏ.
- 2026-12-12: Máy tính — cửa sổ chi tiết **Phiếu thu**, **Báo giá** và **Hồ sơ container** (mở từ Tồn vỏ / Phiếu thu / Báo giá) luôn mở rộng sang trái tới **ngay sau cột Hãng tàu** (`DetailDrawer coverEdge="right"`, `useCoverLeft`, mốc `useDossierAnchor`). **Phiếu thu:** thêm cột **Size**, **Type**, **Hãng tàu** (`receiptContainerInfo`), "Bên thanh toán" → **Khách hàng** (màn + Excel); chữ / số đồng bộ Tồn vỏ (số container `font-mono text-sm font-bold`, thời gian ngày + giờ mờ, dòng `py-2.5`).
- 2026-12-12: **Hồ sơ container** — nút **bút chì** bên trái nút X: bấm là **sửa trực tiếp** ngay trên phần đầu hồ sơ (Hạ vỏ: Khách hàng / Số xe / SĐT / Số lệnh; **Nhập tàu: Số xe** (mới); Cấp vỏ: Khách nhận / Số xe / SĐT) + lý do + LƯU / HỦY — bỏ nút ở chân và hộp thoại riêng. Phần đầu hồ sơ đổi nền **navy nhạt** (`navy-50`, viền dưới) thay navy đậm. **Migration `20261212000001_correct_vessel_import`** (pgTAP `0047`) — chưa chạy thử local.
- DEC-232 (2026-12-11): EDI CODECO chạy thử — thêm **gate-in Nhập tàu**, **gate-in lại** khi cont đã gate-out quay về bãi do hủy lệnh / đổi cont (giờ Xe nâng hạ lại); bỏ cont tồn đầu kỳ + hồ sơ Hạ vỏ đã hủy; **giờ không có tin → không tạo file**; menu EDI mở cho Văn phòng / Quản lý. DAM / GRADE giữ theo file app cũ (DAMAGE → GRADED + DAM 2; AV → GRADE<Phân loại> + DAM 6). Vẫn **chưa gửi Maersk** (chờ đặc tả ITG14, bảng mã ISO Maersk, thông số SFTP). Không migration.
- DEC-230 (2026-12-11): Báo cáo Văn phòng thêm 2 tab — **CÔNG NỢ TTS** (lượt TTS chưa thu theo khoảng ngày, lọc khách / hãng, gộp theo khách, mở hồ sơ, Excel 2 sheet; chỉ báo cáo — thu nợ ngoài app) và **ĐỐI SOÁT TIỀN** (theo ngày + nhân viên thu: số phiếu thu, tiền mặt, chuyển khoản, phiếu hoàn PHT-, **thực thu**, trả trước đã dùng; dòng TỔNG; Excel). Quyền `REPORT_FINANCE` (Văn phòng / Quản lý). Service `src/services/finance.ts`. Không migration.
- DEC-231 (2026-12-11): **Sửa sai hồ sơ** — Hồ sơ container có nút **SỬA HỒ SƠ HẠ VỎ** (đã GATE IN OK) / **SỬA LỆNH CẤP VỎ** (Văn phòng / Quản lý): sửa Khách hàng, Số xe, SĐT, Số lệnh (Hạ vỏ); bắt buộc lý do; hồ sơ + cont + phiếu K80 đổi theo; ghi dòng SỬA cũ → mới vào Hồ sơ container. Service `src/services/correction.ts`; **migration `20261211000003_correct_info`** (pgTAP `0046`) + **`20261211000002`** (sửa policy bảng refunds theo pgTAP 0012). Chưa chạy thử local.
- DEC-229 (2026-12-11): **Hủy lệnh Cấp vỏ / hồ sơ Hạ vỏ đã thanh toán** — Văn phòng → Trả chứng từ: nút **HỦY LỆNH** (cấp vỏ, cả khi đã OUT chưa trả chứng từ → Xe nâng hạ lại) / **HỦY HỒ SƠ** (hạ vỏ chưa hạ bãi); hộp thoại báo trước xử lý tiền: TT → **phiếu hoàn `PHT-YYMMDD-NNNN`** hoàn toàn bộ (phiếu thu gốc **ĐÃ HOÀN**), TTR → cộng lại phiếu trả trước, TTS → hủy công nợ. Văn phòng → Cấp vỏ: Hủy lệnh cấp dùng cùng hàm. Service `src/services/cancellation.ts`; **migration `20261211000001_cancel_refund`** (bảng `refunds`, RPC `cancel_release_order` / `cancel_gate_in`, pgTAP `0045`) — chưa chạy thử local; phải db push trước khi deploy.
- 2026-12-11: Test DEC-145 mở rộng — **chặn mọi sắc độ màu Tailwind cũ** (`slate / gray / red / rose / emerald / green / blue`) trong toàn bộ `src/**/*.tsx`; sửa 2 chỗ cuối ở menu (`App.tsx`).
- 2026-12-11: Tối ưu **Phiếu thu & hóa đơn**, trang **Hóa đơn của khách**, **phiếu in K80 / Phiếu thu** và các thành phần còn lại (Tồn vỏ, Báo giá, báo cáo, SlotPicker, nút Excel, camera, số đếm) — hết toàn bộ màu cũ `slate / red / rose / emerald / blue` trong `src/features` + `src/components`, đổi sang token chuẩn (`ink`, `ink-muted`, `success-*`, `danger-*`, `navy-*` — DEC-145). Bản in dùng viền `ink` (đen). Không đổi chức năng.
- 2026-12-11: Tối ưu **Xe nâng → Nâng hạ** + **Nhập / Xuất tàu** (Văn phòng, hiện trường, báo cáo tàu) — ~40 chỗ màu cũ đổi sang token chuẩn (DEC-145); khung quét nền đậm dùng `white/70`, `success-bg` / `danger-bg` làm chữ sáng trên nền tối.
- 2026-12-11: Tối ưu nhóm **Danh mục chung** — 19 chỗ màu cũ (nút Xóa đỏ, nhãn Được phép TTS, ô báo lỗi / thành công, tab đang chọn xanh dương, Đang dùng, thanh sức khỏe Database) đổi sang token chuẩn (DEC-145); Import tồn đầu kỳ hiển thị trạng thái qua `conditionLabel`.
- 2026-12-11: Tối ưu tab **Giám định → Hạ vỏ** — 9 chỗ màu cũ ở ô báo lỗi / thành công / xóa hồ sơ / cảnh báo + 6 chỗ ở form `InspectionFields` (nút AV / DAMAGE, ô chọn lỗi hư hỏng, AGE — dùng chung với Nhập tàu) đổi sang token chuẩn (DEC-145). Không đổi chức năng.
- 2026-12-11: Tối ưu tab **Hồ sơ container** — ô Vị trí hiện tại hiển thị icon định vị (`LocationText`, DEC-136) thay chữ BLOCK-; 13 chỗ màu cũ (emerald / rose / slate) đổi sang token chuẩn (`success-*`, `danger-*`, `white/70`) theo DEC-145.
- 2026-12-09 (10): Báo giá AEMS — ô **Damage Code** chỉ hiện mã (BR, CU…), định nghĩa tiếng Anh ở dòng phụ **ngay dưới ô Damage**; tên **Repair Code** hiện đủ ở dòng phụ **ngay dưới ô Repair** (các ô khác không có dòng phụ); ô **Mode** gọn như các ô thông tin (chọn mã, tên Mode chữ nhỏ bên dưới).
- 2026-12-09 (9): Báo giá AEMS — tên mã sửa chữa (Repair Code) hiện ở **dòng phụ bên dưới** dòng nhập, các ô Damage / Repair / Loc / TPI / Pcs / Man Hrs / Material / Total luôn thẳng hàng.
- 2026-12-09 (8): Văn phòng → Hạ vỏ (máy tính) — **Hàng chờ Hạ vỏ rộng vừa đủ nội dung** (số cont, nhãn trạng thái, mã hồ sơ, giờ không bị cắt chữ; 300–420px), **Hồ sơ chiếm toàn bộ phần còn lại**. Điện thoại giữ như cũ.
- 2026-12-09 (7): M&R → Báo giá — khung báo giá mở rộng sang trái, **luôn che hết cột Trạng thái** của danh sách Chờ báo giá (máy tính; `DetailDrawer coverFrom` đo vị trí cột khi mở / đổi cỡ cửa sổ). Điện thoại giữ toàn màn hình.
- 2026-12-09 (6): Báo cáo Hạ vỏ / Giám định (màn + Excel) gắn nhãn **TỒN ĐẦU KỲ** cho cont import (DEC-227). Không migration.
- 2026-12-09 (5): Xe nâng → **Đảo chuyển** hiện cả cont **tồn đầu kỳ chưa có vị trí** (lên đầu danh sách, ô vị trí "Chưa có") để xếp ô trực tiếp (DEC-227). Thêm `.gitattributes` (LF). Không migration.
- 2026-12-09 (4): **W-SURVEY hiển thị ở mọi nơi là GIÁM ĐỊNH SAU** — `DEFERRED_LABEL` đổi lại; form giám định, bộ lọc báo cáo, Nhập / Xuất tàu, Excel tàu, nhật ký, bảng điều hành dùng `conditionLabel`. Mã lưu không đổi, không migration.
- 2026-12-09 (3): Giám định sau — cont **chưa có vị trí** (Xe nâng chưa hạ) vẫn TIẾP TỤC GIÁM ĐỊNH được; giám định xong thì bỏ yêu cầu HẠ KỆ GIÁM ĐỊNH (Xe nâng hạ vị trí thường). **Migration `20261209000002_rack_inspect_before_place`** (định nghĩa lại `complete_rack_inspection`) — phải db push.
- 2026-12-09 (2): Giám định sau — chỉ 1 nhãn **CHỜ GIÁM ĐỊNH** (xanh khi đã có vị trí, vàng khi chưa; bỏ CHỜ HẠ KỆ); chưa có vị trí hiện icon định vị + "Chưa có"; **TIẾP TỤC GIÁM ĐỊNH** mở thẳng màn Giám định mới (chụp ảnh eEIR) của cont đó, có ô **SIZE CONT** đổi được ở đầu; lưu như giám định cont tồn bãi (DEC-220 → hoàn tất Giám định sau).
- 2026-12-09: Giám định sau — bấm **TIẾP TỤC GIÁM ĐỊNH** ẩn khung thông tin, vào thẳng màn giám định chụp ảnh; **SIZE CONT** chọn sẵn theo cont, Giám định đổi được (theo Danh mục) → cập nhật size cont + hồ sơ Hạ vỏ / dòng Nhập tàu, ghi nhật ký. **Migration `20261209000001_rack_survey_size`** (định nghĩa lại `record_rack_survey`) — chưa chạy thử local; phải db push.
- 2026-12-09: Giám định → Hạ vỏ → **Giám định sau** — thẻ ghi **CHỜ GIÁM ĐỊNH** (thay W-SURVEY), dòng 2 hiện **vị trí Xe nâng đã hạ** (bỏ mã hồ sơ ngoài danh sách); bấm thẻ → Hồ sơ ảnh giám định + ô thông tin đã có (mã hồ sơ link, vị trí, giờ hạ, size/type, hãng, khách, số xe, nhân viên giám định, vệ sinh) → nút **TIẾP TỤC GIÁM ĐỊNH** mới mở form giám định như Hạ vỏ. Không migration.
- DEC-227 (2026-12-08): **Import TỒN VỎ ĐẦU KỲ** — Danh mục chung → Import tồn đầu kỳ (chỉ Admin): tải Excel 10 cột → bảng kiểm tra từng dòng → Ghi vào hệ thống khi 0 lỗi (tất cả hoặc không). Mỗi cont hồ sơ `HV-` theo **ngày vào bãi**, TRONG BÃI, vị trí trống (xếp ô bằng Sửa vị trí / Đảo chuyển), không phiếu thu / K80 / việc chờ / CODECO; AGE được trống, Văn phòng sửa AGE ở Tồn vỏ. Service `src/services/openingStock.ts`. **Migration `20261208000003_opening_stock`** (pgTAP `0044`) — chưa chạy thử local; phải db push trước khi deploy.
- DEC-226 (2026-12-08): Vị trí bãi có **Mã tự sinh V1001…** (không sửa) + **Mã Vị trí BLOCK-… sửa được** (cont đang đứng đổi theo) — **migration `20261208000002_yard_block_codes`** (pgTAP `0043` bổ sung), phải db push 000001 + 000002 TRƯỚC khi deploy (app đọc cột `catalog_code`). Danh mục Vị trí bãi thêm **Sửa cấu hình** (tên, mô tả, Bay / Row / Tier, kệ giám định — không thu nhỏ dưới ô đang có cont, chặn cả ở database) + ô Tên khu vực; Xóa có hỏi xác nhận, hiện lỗi. Demo: vị trí BLOCK-AV / DAMAGE / GD (kệ) / SC, tài khoản TCB 29356868 VND-TGTT-CTCP MATRAN (QR VietQR). **Migration `20261208000001_yard_block_update`** (pgTAP `0043`) — phải db push trước khi deploy.
- 2026-12-08 (sửa lỗi): khung xem Mobile trên PC báo "từ chối kết nối" → `vercel.json` đổi `X-Frame-Options` DENY → SAMEORIGIN, `frame-ancestors 'self'`; iPhone màn bị cắt nửa dưới → hiệu ứng chuyển màn `.screen-enter` chỉ đổi opacity (bỏ transform + fill both).
- 2026-12-08: Giám định → Hạ vỏ → **Đã giám định** — bấm 1 dòng mở chi tiết gọn (mobile + PC chung 1 cửa sổ): ô có nhãn chỉ đọc (DEC-137) gồm Mã hồ sơ (link), thời gian / nhân viên giám định, Trạng thái (`conditionLabel`), Đóng hàng, AGE, Size/Type, Hãng tàu, Khách hàng, Số xe, Văn phòng, Giám định sau, Vệ sinh, Hư hỏng; bỏ "Ảnh chụp cửa Container", thay bằng **Hồ sơ ảnh giám định** (`InspectionPhotoSet`, DEC-218). Không migration.
- DEC-221 (2026-12-06): nhật ký cont trong bãi vào Hồ sơ container (từng lần ghi chú / khóa / mở khóa / chuyển AV / giám định gộp); Tồn vỏ DAMAGE → AV bắt buộc lý do; cont đã lập lệnh cấp giám định ra DAMAGE → PHÁT SINH CẤP VỎ, chặn xuất, Văn phòng đổi cont. **Migration `20261206000003_container_events`** (pgTAP `0036`). Cùng ngày: thiết kế lại màn Đổi container; mobile danh sách chờ 20 / trang, việc chờ lâu lên đầu; Đảo chuyển xem lịch sử vị trí từng cont; Báo giá / Xe nâng đồng bộ màu Tồn vỏ; thanh bộ phận mobile không che danh sách; bộ test vòng đời cont (6 tình huống) — sửa lỗi Tồn vỏ chuyển AV không xóa cờ chờ sửa chữa.
- DEC-220 (2026-12-06): Giám định Hạ vỏ cont **đang tồn bãi** gộp ảnh + kết quả vào hồ sơ đang tồn (W-SURVEY = Giám định sau). **Migration `20261206000002_reinspect_stock`** (pgTAP `0035`) — phải db push trước khi dùng. Thử tải 270.000 lượt + 4.000 cont tồn (sổ tay vận hành mục 8); sửa 2 lỗi chế độ database: lệnh cấp chưa trả chứng từ chỉ tải 30 ngày gần nhất, mở hồ sơ container lỗi "invalid input syntax for type json". Sổ tay vận hành `docs/SO_TAY_VAN_HANH.md`. Mobile bỏ nút ☰; Giám định ô tìm chỉ gợi ý; font như MNR-V3.
- DEC-219 (2026-12-06): Danh mục chuẩn **Mã tự sinh (HT/KH/SZ/TY/PL, không sửa) | Tên viết tắt (sửa được, không trùng, tự cập nhật dữ liệu liên quan) | Tên đầy đủ | Mô tả** — bảng chung `StandardCatalogTable` cho Khách hàng, Hãng tàu, Size, Type, Phân loại. **Migration `20261206000001_catalog_codes`** (pgTAP `0034`; sửa `0027` theo DEC-211) — **phải db push trước khi deploy**. Cùng ngày: mobile nhãn **NT / XT** cho Nhập / Xuất tàu (thay IN / OUT); Giám định có màn ô vuông tác nghiệp ở mọi cỡ màn (như Xe nâng).
- 2026-12-06 (tiếp): DEC-218 hồ sơ ảnh giám định dạng PDF (ảnh lẻ + icon PDF) ở Văn phòng Hạ vỏ / Cấp vỏ / Hồ sơ container; bỏ 4 ảnh không hư bắt buộc (DEC-214); Tiến trình giám định Luôn / Sau; phân loại S/M/K/E/Q + Ý nghĩa; Tồn vỏ ghi chú + Phương thức thanh toán; Cấp vỏ bỏ danh sách chờ thanh toán + phân trang; Tài chính chi tiết phiếu thu gọn; M&R lọc trạng thái / thời gian; thanh bộ phận mobile kiểu mới. Không migration.
- DEC-217 (2026-12-06): trạng thái cont AV / DAMAGE / W-SURVEY hiển thị đồng nhất toàn app bằng `ConditionBadge` (như Tồn vỏ — AV xanh). Cùng ngày: Xe nâng / Giám định **tìm cont rồi làm** (bấm gợi ý mở thẳng màn tác nghiệp, kể cả Nhập / Xuất tàu chọn sẵn cont), Văn phòng Hạ vỏ PC hàng chờ gọn + khu tác nghiệp rộng, Nhập / Xuất tàu mobile thẻ tàu gọn, mở app nhanh hơn (tải song song), link `?demo=1`.
- DEC-214 → DEC-216 (2026-12-05 tối): Hạ vỏ 4 ảnh không hư bắt buộc (camera hướng dẫn); Xe nâng MNR LIST / CHỜ HẠ SC; ảnh cấp vỏ bật theo hãng tàu (**migration 20261205000005_release_photo_by_line** — đã db push staging). Mobile: thanh bộ phận dọc trái, Pager gọn dính đáy, Giám định sau / Đã giám định (lọc Hôm nay + Excel), Cấp vỏ hàng chờ chụp, M&R nghiệm thu, Đảo chuyển lịch sử.
- DEC-212 / DEC-213 (2026-12-05): sắp xếp lại app theo luồng bãi — màn **Điều hành**, **ô tìm số cont** đầu trang, nhóm **M&R** (Báo giá + Sửa chữa), nhóm **Tài chính** (Phiếu thu & hóa đơn); mobile thanh tab bộ phận + màn ô vuông; nhãn **W-SURVEY**; chứng từ giao khách gọn (số phiếu thu + các khoản + tổng + yêu cầu xuất hóa đơn). Không migration.
- DEC-210 (2026-12-05): **QR chuyển khoản VietQR** đúng số tiền + nội dung (= mã tham chiếu), sao chép, phóng to cho khách quét; Danh mục Công ty thêm **Ngân hàng / Số tài khoản / Chủ tài khoản** + xem trước QR. Chưa nối SePay / API ngân hàng (Văn phòng xác nhận tay như cũ). **Migration mới `20261205000003_company_bank_qr`** (pgTAP `0033`) — **phải db push trước khi deploy** (app đọc cột mới).
- 2026-12-05 (người dùng yêu cầu — theo app MNR-V3, bước 1 tối ưu mobile): **khung mobile** trên điện thoại — **menu nổi** góc trái dưới (mỗi việc hiện trường vai trò được làm = 1 nút vuông icon + 2 dòng chữ, số việc chờ cam nhấp nháy, ẩn / hiện nhớ trên máy) + **thanh trạng thái đáy** (By MT · MATRAN DEPOT · giờ · Online / Offline). Menu ☰ đầy đủ giữ nguyên; máy tính không đổi. Không migration.
- 2026-12-05 (người dùng yêu cầu — theo app giám định `giamdinhMTD`): **Giám định Hạ vỏ tách 2 màn** — ① **màn thông tin**: ô số cont mới (4 chữ + 7 số chữ lớn, gợi ý tiếp đầu ngữ hay gặp / dùng gần đây, nút xóa, báo đủ số), **QUÉT SỐ CONT bằng camera** (OCR Tesseract chạy trên máy, chỉ nhận số đúng chữ số kiểm tra ISO 6346), hãng tàu, **phương thức** Giám định trực tiếp / Giám định sau, **Size cont** (cont MSK trực tiếp) → ② **màn chụp**: ảnh cửa cont (ô chụp lớn) → giám định. **Giám định Cấp vỏ**: ô nhập / quét số cont tìm nhanh trong hàng chờ (đủ số trúng cont → mở luôn). **Thêm package `tesseract.js` ^5.1.1** (người dùng đồng ý 2026-12-05; chỉ tải khi mở màn quét). Không migration.
- DEC-209 (2026-12-05): **Giám định nhập chỗ hư 5 bước** (Bộ phận → Mã hư hỏng → PP sửa chữa → Kích thước → Số lượng, tự ghép mô tả) lấy mã từ CODE CEDEX; CODE CEDEX thêm **MÃ BỘ PHẬN** + **MÃ PP SỬA CHỮA**, MÃ HƯ HỎNG có **Loại hư eEIR**; Báo giá AEMS nhận sẵn Damage Code + Pcs. **Migration mới `20261205000002_cedex_components`** (pgTAP `0032`) + danh mục MSK từ app giám định `supabase/test-data/03_danh_muc_giam_dinh_msk.sql` — **chưa chạy pgTAP local**.
- DEC-208 (2026-12-05): số ảnh giám định eEIR **60 không hư / 60 hao mòn / 1–5 ảnh mỗi chỗ hư** (trước 20 / 20 / 3); gửi eEIR Maersk tự lấy 20 ảnh chung đầu + 3 ảnh đầu / chỗ hư, ghi chú số ảnh bỏ. **Migration mới `20261205000001_survey_photo_limits`** (`eeir_survey_check` 60 / 60 / 5; `record_gate_in_survey` dùng chung hàm kiểm tra), pgTAP `0031` + sửa `0022` / `0023` — **chưa chạy pgTAP local**.
- 2026-12-05 (người dùng yêu cầu — lấy từ app giám định `giamdinhMTD`, nhánh `agent/claude/giam-dinh-camera`): **màn chụp ảnh mới** dùng chung cho Giám định Hạ vỏ (ảnh cửa cont + eEIR), Cấp vỏ, Sửa chữa — khung 3:4 = trọn khung hình + lưới 3×3, nút zoom trong khung, chống rung (4 khung giữ khung nét nhất), cảnh báo ảnh mờ, làm nét nhẹ khi ảnh mềm, camera tự cân sáng / màu / lấy nét, Android dò đúng camera chính có đèn, bật đèn nhiều kiểu lệnh, gom ảnh khi chụp liên tục (chống lag), ảnh thu nhỏ cho lưới. **Bấm ảnh nhỏ → xem to** (vuốt, xóa để chụp lại — `PhotoViewer`, `PhotoThumbs`). Chi tiết hư eEIR **toàn màn hình**, nút LƯU cố định; ô ảnh chỗ hư = ảnh đã chụp + 1 ô "Chụp". Mặt trước F đánh số ô **4-3-2-1** từ trái (đứng ngoài nhìn vào, mã CEDEX không đổi). Ảnh cửa cont bỏ camera nhỏ trong trang, dùng màn chụp chung. **Giữ quy tắc ERP**: ảnh < 200 KB / cạnh ≤ 1600, giới hạn ảnh eEIR 20 / 20 / 3, ô chọn loại hư. Không migration.
- 2026-11-02 (người dùng yêu cầu): Báo giá AEMS — ô **Repair Code gõ số + gợi ý** theo Mode (không gợi ý mã giờ công / PREPARATION); gõ đúng mã → **tự điền Man Hrs/pc + Material cost/pc** (sửa được), dưới ô hiện tên mã. Không migration.
- 2026-11-02 (sửa lỗi người dùng báo — nhập bảng mã sửa chữa: "Dòng 374: DR373: Material Rate là số ≥ 0, tối đa 2 số lẻ"): NHẬP EXCEL làm tròn Fixed man hour / Material Rate 2 số lẻ như Excel hiển thị (ô lưu số đầy đủ / công thức), màn xem trước liệt kê dòng đã làm tròn. Không migration.
- DEC-207 (2026-11-02): **Báo giá theo AEMS** cho cont MSK — dòng Damage / Repair / Loc / TPI / Pcs / giờ / vật liệu (tạo sẵn từ Giám định), Preparation tự tính theo DR002–DR006, tiền công × đơn giá DR001, VND / VAT 0, trạng thái duyệt Maersk + Work Order, **chỉ Approved mới sang Sửa chữa**. Demo nạp bảng mã DR001–DR010. **Migration mới `20261128000001_aems_quotation`** (pgTAP `0030`) — pgTAP 401/401, chạy thật 5/5 local.
- 2026-11-02 (người dùng yêu cầu — kiến trúc nhiều hãng tàu / nhiều API): code hãng tàu gom vào **`src/services/carriers/`** — `types.ts` (CarrierProfile), `registry.ts`, `equipment.ts`, `standards/codeco.ts` (CODECO chuẩn chung), `maersk/` (`profile`, `rules`, `config`, `eeir`); bỏ `services/edi/`. Nghiệp vụ chung (form eEIR, ảnh cấp vỏ, booking) hỏi registry thay vì kiểm tra cứng MSK. Sơ đồ thư mục thực tế + các bước thêm hãng: `docs/PROJECT_STRUCTURE.md` mục 5–6. Không đổi hành vi, không migration.
- DEC-206 (2026-11-02): **Danh mục chung → Sửa chữa → CODE CEDEX** theo hãng tàu — Mã vị trí / hư hỏng / vật liệu + **Mã sửa chữa** (mẫu bảng giá AEMS), nhập Excel có xem trước lỗi, xuất Excel, Admin sửa. **Migration mới `20261127000001_cedex_catalog`** (pgTAP `0029`) — pgTAP 390/390, chạy thật 5/5 local. Phân tích màn Báo giá AEMS: `docs/design/BAO_GIA_AEMS.md`.
- 2026-11-02 (người dùng duyệt): màn Giám định cont MSK (Hạ vỏ, Giám định trên kệ, Nhập tàu, Cấp vỏ) có dòng chỉ đọc **CURRENT MOVE • LOCATION** như app eEIR (VD `IN-EMPTY-IMPORT_RETURN` • `3HY - MATRAN DEPOT`) — tự gán theo tác nghiệp từ `EEIR_SOURCE_MOVE` (cùng nguồn với phiếu eEIR). Không migration.
- DEC-204 bổ sung (2026-11-02): **W-SURVEY hiển thị "GIÁM ĐỊNH SAU"** khắp app (màn hình, phiếu K80, hồ sơ, báo cáo, Excel, nhật ký) — mã dữ liệu giữ W-SURVEY; hàm `conditionLabel`. **Migration mới `20261126000001_deferred_label`** (chữ nhật ký / lỗi của `record_gate_in_field_step`, `complete_rack_inspection`; pgTAP `0028`) — pgTAP 381/381, chạy thật 4/4 local.
- DEC-205 (2026-11-02): **PWA** — cài MATRAN DEPOT lên điện thoại như ứng dụng (menu Quản trị hệ thống → **Cài ứng dụng**; iPhone có hướng dẫn); máy tính dùng link như cũ. `public/manifest.webmanifest`, `public/sw.js` (chỉ lưu vỏ ứng dụng, không lưu dữ liệu Supabase), icon `public/icons/`. Không migration, không package mới.
- DEC-204 sửa (2026-11-02, người dùng): Giám định Hạ vỏ — **chụp ảnh cửa cont là icon nhỏ cùng dòng ô SỐ CONTAINER** (đã chụp → ảnh nhỏ, bấm để chụp lại); bỏ khối chụp ảnh riêng. Không migration.
- DEC-204 (2026-11-02): **Giám định Hạ vỏ nhập SỐ CONT trước** (mọi hãng, bỏ trống được — Văn phòng được điền sẵn, sửa được) + nút **LẤY THÔNG TIN TỪ HÃNG TÀU** (`equipmentInfo.ts` — Maersk chưa có khóa → "chưa kết nối", Giám định tự nhập). Chọn **GIÁM ĐỊNH TRỰC TIẾP / GIÁM ĐỊNH SAU** (W-SURVEY chỉ chọn Vệ sinh). **Giám định trên kệ cont MSK theo eEIR** (size theo cont). Danh mục Phân loại MSK Demo đủ hạng **M / S / K / E / Q / N**. **Migration mới `20261125000001_rack_survey`** (`record_rack_survey`, pgTAP `0027`) — pgTAP 378/378, chạy thật 4/4 local.
- 2026-11-01: eEIR **Current Move** theo app thật (Nhập tàu IN-EMPTY-POSITION, Xuất tàu / Cấp sale OUT-EMPTY-POSITION — cấp sale không cần booking); phiếu eEIR chạy thử gồm Nhập tàu + Xuất tàu. **Size cont do Giám định chọn** — Văn phòng tự điền + khóa. **Migration mới `20261124000001_gate_in_survey_size_lock.sql`** (pgTAP 371/371, chạy thật 5/5).
- DEC-203 (2026-11-01): **Giám định Nhập tàu cont MSK dùng form eEIR như Hạ vỏ** — size theo danh sách tàu, không ảnh cửa (Không hư 20 ảnh), hồ sơ NT- có dòng Tình trạng eEIR. **Migration mới `20261123000001_vessel_import_survey.sql`** (pgTAP 369/369, chạy thật 5/5).
- DEC-203 bổ sung (2026-11-01): Giám định cont MSK **chọn SIZE CONT (20 / 40 / 45) trước khi giám định** — sơ đồ 20' 5 ô, 40' / 45' 10 ô; bỏ nút chọn 20/40 trên sơ đồ. **Migration mới `20261122000001_gate_in_survey_size.sql`** (pgTAP 363/363, chạy thật 5/5).
- DEC-203 bổ sung (2026-11-01): **sơ đồ lưới vị trí hư** như app eEIR — chạm ô, mã CEDEX tự điền (VD DB2N, TX14), chọn cont 40' (10 ô) / 20' (5 ô); bỏ ô gõ tay. Không migration.
- DEC-203 bổ sung (2026-11-01, theo ảnh app eEIR thật): Không hư tối đa **20** ảnh; thêm 4 mặt **E / I / N / X** (vị trí cố định <mặt>XXX); chi tiết hư mặc định Bẩn + Khách hàng, mô tả 0/255, 3 ô ảnh; Hạ vỏ = IN-EMPTY-IMPORT_RETURN. **Migration mới `20261121000001_gate_in_survey_faces.sql`**.
- DEC-203 (2026-11-01): **Giám định Hạ vỏ cont MSK theo app eEIR Maersk** — mục Trạng thái thay bằng 3 phần **Không hư** (≤ 10 ảnh gồm ảnh cửa) / **Hao mòn** (≤ 20 ảnh) / **Hư do bên thứ 3** (7 mặt D F L R T U B; mỗi chỗ hư: CEDEX 4 ký tự, loại hư, bên gây hư, mô tả, 1–3 ảnh); AV / DAMAGE tự suy; hồ sơ container có dòng Tình trạng eEIR; phiếu eEIR chạy thử dùng đúng `damages[]`. **Migration mới `20261120000001_gate_in_survey.sql`** (pgTAP 355/355, chạy thật 5/5 local).
- DEC-202 (2026-10-31): **Tồn vỏ & Đảo chuyển** — giữ **2 cột `TRẠNG THÁI` (`DAMAGE` / `AV`) + `TIẾN ĐỘ` (1 tiến độ chờ thực tế: `CHỜ GIÁM ĐỊNH`, `CHỜ VĂN PHÒNG`, `CHỜ VỆ SINH`, `CHỜ XE NÂNG`, `CHỜ BÁO GIÁ`, `CHỜ DUYỆT SỬA CHỮA`, `CHỜ SỬA CHỮA`)**; cột `TIẾN ĐỘ` nằm ngay bên cạnh cột `TRẠNG THÁI` (trước `PHÂN LOẠI`), màu nền nhẹ `accent-soft` (`#e3f6f8`, chữ `text-ink`) theo `DESIGN_SYSTEM.md`; ô lọc + Excel khớp màn hình; đồng bộ Xe nâng → Đảo chuyển. Không migration.
- DEC-199 (2026-10-30): Cấp vỏ (Release for customer) cont **MSK** chặn booking không phải **9–11 ký tự chữ / số** (app; database chưa chặn). DEC-201: eEIR chỉ cont MSK **DRY**; **eEIR chạy thử** phần nghiệp vụ (`src/services/carriers/maersk/eeir.ts` — dựng phiếu + JSON theo tài liệu v4.3, chưa màn hình, chưa gửi). Demo đổi booking sang 9 chữ số.
- DEC-198 (2026-10-30): **Giám định → Cấp vỏ** (mobile) — cont **MSK** sau khi Xe nâng cấp phải được Giám định **chụp 1–30 ảnh** mới Trả chứng từ được (bước GIÁM ĐỊNH trên phiếu K80, icon máy ảnh ở Trả chứng từ, dòng hồ sơ); đổi cont thì chụp lại. **Migration mới `20261119000001_release_photos.sql`** (pgTAP 345/345 local).
- DEC-197 (2026-10-30): **Danh mục chung → EDI hãng tàu** (Admin) — **chạy thử EDI CODECO Maersk**: tạo file 1 giờ (Hạ vỏ, Cấp vỏ, Cấp sale, Xuất tàu — cont MSK) đúng mẫu app cũ, xem tin bị bỏ ra, tải .txt để so; **chưa gửi** Maersk. Không migration.
- DEC-196 (2026-10-30): **Xuất tàu — Mã cảng đến** (tùy tàu, bắt buộc) cho EDI. **Migration mới `20261118000001_vessel_destination_port.sql`**.
- DEC-195 (2026-10-30): **Mã ISO 6346** theo Size - Type ở Danh mục Container (giữ tên 20DC / 40HC trên màn hình); hồ sơ container hiện ISO. **Migration mới `20261117000001_container_iso_codes.sql`** (pgTAP 334/334 local).
- DEC-194 (2026-10-30): **Cấp vỏ — Tác nghiệp Release for customer / Release for sale** (bắt buộc Sale code); các bước sau giống nhau. **Migration mới `20261116000001_release_purpose.sql`** (pgTAP 320/320 local).
- OPEN-009 (2026-10-30): tài liệu **`docs/EDI_MAERSK.md`** — phân tích CODECO của app cũ, thiết kế module EDI, câu hỏi Q-046 → Q-055 (chưa code).
- DEC-193 (2026-10-30): icon nâng hạ ở Trả chứng từ cấp vỏ dùng màu token (đã nâng: success; chưa nâng: trung tính) theo DESIGN_SYSTEM.
- DEC-192 (2026-10-30): **Đổi container cả khi chưa nâng hạ** — Trả chứng từ cấp vỏ hiện đủ lệnh + icon nâng hạ (xanh đã / vàng chưa — vàng khóa Trả chứng từ, vẫn đổi được); đổi khi chưa nâng: cont cũ giữ chỗ, Xe nâng Chờ cấp vỏ chuyển sang cont mới (ĐỔI CONT), hư hỏng vào Chờ báo giá ngay. Icon chờ lịch sử hồ sơ quay lại đồng hồ. **Migration mới `20261115000001_gate_out_swap_before_lift.sql`** (pgTAP 312/312 local).
- DEC-191 (2026-10-29): **User - Role dạng tab** (DANH SÁCH NHÂN VIÊN | VAI TRÒ & QUYỀN); thông tin chi tiết nhân viên (giới tính, CCCD, năm sinh, quê quán, phòng ban — độc lập vai trò), chỉ Admin + chính nhân viên xem; icon khiên → Thông tin chi tiết (chỉ xem). **Migration mới `20261114000001_staff_profile.sql`** (pgTAP 304/304 local). Sửa lỗi DEC-189 ghi đè `assert_admin()`.
- DEC-190 (2026-10-29): Menu **chỉ mở 1 bộ phận một lúc** — mở bộ phận khác thì bộ phận trước tự thu gọn.
- DEC-189 (2026-10-29): **Danh mục chung → Database** (chỉ Admin) — dashboard sức khỏe database: dung lượng / kho ảnh / kết nối / phản hồi / truy vấn chậm / bộ nhớ đệm / bảng lớn / tác vụ định kỳ / partition; cảnh báo vàng 70% đỏ 85%, số đếm đỏ trên menu; giới hạn dung lượng Admin nhập. **Migration mới `20261113000001_db_health.sql`** (pgTAP 291/291 local).
- DEC-188 (2026-10-29): Lịch sử hồ sơ thêm cột **TRẠNG THÁI** bên phải Nhân viên — chỉ icon: tích xanh hoàn thành, đồng hồ cát đang chờ.
- DEC-187 (2026-10-29): Lịch sử hồ sơ thêm cột **TÁC NGHIỆP** bên phải Bộ phận (VD Văn phòng / Hạ vỏ, Xe nâng / Đảo chuyển); đổi container ghi rõ **ĐỔI CONT** / **ĐỔI CONT — Hạ lại** / **ĐỔI CONT — Cấp vỏ**.
- DEC-186 (2026-10-29): Đổi container — Chờ cấp vỏ hiện nhãn **ĐỔI CONT**; **phải hạ cont cũ trước** mới cấp được cont mới. **Migration mới `20261112000001_gate_out_swap_placement.sql`** (pgTAP 279/279 local).
- DEC-185 (2026-10-29): **ĐỔI CONTAINER** ở Trả chứng từ cấp vỏ — 2 lý do (khách kén vỏ / phát sinh hư hỏng), chọn cont thay thế ngay, giữ mã CV- + chứng từ + phiếu thu + QR; cont cũ Xe nâng hạ lại (hư hỏng → DAMAGE + nhãn PHÁT SINH CẤP VỎ → Chờ báo giá). **Migration mới `20261111000001_gate_out_swap.sql`** (pgTAP 278/278 local).
- DEC-184 (2026-10-29): Lịch sử hồ sơ — cột **BỘ PHẬN** thay Tác nghiệp (tác nghiệp cụ thể ở dòng chi tiết); **ĐANG CHỜ mỗi việc 1 dòng** + icon đồng hồ + bộ phận phụ trách.
- DEC-183 (2026-10-29): Lịch sử hồ sơ — **mỗi tác nghiệp 1 dòng**, chi tiết luôn ẩn (nút mắt mở từng dòng) + nút **MỞ / ẨN TOÀN BỘ CHI TIẾT**; bản in A4 in đủ chi tiết.
- DEC-182 (2026-10-29): **ảnh cửa cont Giám định hiện luôn** khi mở hồ sơ container / chi tiết Giám định – Hạ vỏ / chi tiết Văn phòng – Hạ vỏ (bỏ nút XEM ẢNH ở đây); ảnh sửa chữa và cột ảnh báo cáo vẫn bấm XEM ẢNH.
- DEC-181 (2026-10-29): **Hồ sơ container — LỊCH SỬ HỒ SƠ dạng bảng** (Thời gian | Tác nghiệp | Nội dung TẠO MỚI / SỬA / XÓA | Chi tiết | Nhân viên), cũ trên – mới dưới, dòng ĐANG CHỜ cuối bảng; đầu trang giữ thông tin container. Dựng từ dữ liệu tác nghiệp (`dossierHistory.ts`), không cần migration.
- DEC-180 (2026-10-29): menu **Báo cáo chỉ có bộ phận** (Giám định / Văn phòng / Vệ sinh / Xe nâng / Sửa chữa + Góp ý cho Admin); báo cáo con là tab trong trang bộ phận; Tổng hợp chuyển vào Văn phòng.
- DEC-179 (2026-10-29): **Báo cáo tách theo bộ phận** — Giám định (Chi tiết — mới), Văn phòng (Hạ vỏ / Cấp vỏ / Xuất vỏ / Nhập vỏ), Vệ sinh (Chi tiết — mới), Xe nâng (Chi tiết — mới), Sửa chữa (Chi tiết / Sản lượng); bộ phận xem báo cáo của mình. **Migration mới `20261110000001_department_reports.sql`** (pgTAP 252/252 local).
- DEC-178 bước 4b (2026-10-29): **báo cáo Hạ vỏ / Cấp vỏ / Sửa chữa phân trang ở database** — mỗi trang ~0,1 giây với mọi khoảng lọc, bỏ giới hạn 3 tháng (tối đa 1 năm / lần), Excel lấy theo đợt; Sản lượng sửa chữa chỉ tải phiếu sửa xong. **Migration mới `20261109000001_report_paging.sql`** (pgTAP 249/249 local). Sửa: báo cáo Sửa chữa / Sản lượng bản database thiếu phiếu của cont hạ trước khoảng lọc.
- DEC-178 (2026-10-29): **tìm số container theo 7 số seri** ở mọi ô tìm — đủ 7 số là chính xác, đang gõ thì gợi ý cont có seri bắt đầu bằng các số đã gõ (`containerSearch.ts`).
- DEC-178 (2026-10-29): **mở app gọn** — chỉ tải việc đang mở + việc hôm nay (trước: 7 ngày), bỏ tải trùng, hiện trường không tải phiếu thu / giao dịch; hồ sơ container tải khi bấm mở.
- DEC-178 (2026-10-29): **ảnh chỉ tải khi bấm XEM ẢNH (n)** — mở app / mở hồ sơ không xin link, không tải ảnh (`PhotoGallery`, `photoLink.ts`).
- DEC-178 (2026-10-29): thử tải 200.000 lượt (`tests/load.local.test.ts`) → sửa lỗi đăng nhập quá 8 giây: RLS gọi hàm quyền 1 lần / truy vấn + chỉ mục. **Migration mới `20261108000001_rls_initplan_indexes.sql`** (pgTAP 239/239 local). Chốt nguyên tắc tải theo nhu cầu, báo cáo tính ở database, tìm số cont theo 7 số seri.
- DEC-177 (2026-10-29): Header 1 dòng cho màn tác nghiệp mobile — Tải lại / Đổi mật khẩu / Đăng xuất gộp vào icon **Quản trị hệ thống** (mở danh mục THÔNG TIN NHÂN VIÊN …); nút Góp ý thu gọn icon, cùng dòng tên màn (VD Giám định / Hạ vỏ).
- DEC-176 (2026-10-29): Chờ sửa chữa bỏ quét QR → **tìm theo số container**; **CHỤP ẢNH HOÀN THÀNH SỬA CHỮA** (1–30 ảnh, màn chụp kiểu iPhone: chụp liên tục, .5 / 1× / 2× / 3×, đèn), mỗi ảnh < 200 KB; thư mục ảnh theo ngày (ANH-GATE-IN / ANH-SUA-CHUA); **ảnh không tự xóa** (thay DEC-159). **Migration mới `20261107000001_repair_photos.sql`**.
- DEC-175 (2026-10-29): Báo cáo SẢN LƯỢNG SỬA CHỮA thêm **Lương sản phẩm / Giờ vượt giờ / Sản phẩm vượt giờ**; Tổng tiền sản phẩm = Lương sản phẩm + Sản phẩm vượt giờ (giờ công trong khoảng lọc trên 200 giờ × 3.000 đ / giờ — Admin sửa ở Danh mục chung → Sửa chữa → BẬC THỢ, khối Vượt giờ). **Migration mới `20261106000001_repair_overtime.sql`**.
- DEC-174: Đơn giá bậc thợ chốt lúc hoàn tất sửa chữa (đổi giá sau không ảnh hưởng kỳ cũ); `work_order_members.grade_name / hourly_rate` + trigger (cùng migration `20261105000001`).
- DEC-173: Danh mục Sửa chữa 3 tab — NHÂN VIÊN SỬA CHỮA (user role Sửa chữa, bắt buộc Tổ + Bậc thợ), TỔ SỬA CHỮA tạo theo số lượng, BẬC THỢ (đơn giá / giờ); báo cáo Sản lượng thêm Bậc thợ / Đơn giá / Thành tiền. **Migration mới `20261105000001_repair_grades.sql`**.
- DEC-172: Lên bản mới trên Vercel → tab đang mở bản cũ lỗi "Failed to fetch dynamically imported module" (VD Xuất Excel) → báo 1 dòng + tự tải lại trang (`vite:preloadError` trong `src/main.tsx`, chặn lặp 30 giây).
- DEC-170: Báo cáo → Sửa chữa tab SẢN LƯỢNG SỬA CHỮA (giờ công từng nhân viên, chia đều theo số người tác nghiệp; lọc thời gian / tổ / nhân viên; Excel).
- DEC-171: Chờ sửa chữa — nhãn đầu dòng CHỜ SỬA CHỮA.
- DEC-169: Hồ sơ — Duyệt xuất tàu hiện tiến độ thực tế đã xuất/tổng.
- DEC-168: Mộc KHÔNG XUẤT TÀU trong hồ sơ cont không kịp xuất; bỏ in EEIR cả danh sách.
- DEC-167: EEIR Xuất tàu in ngay khi lập danh sách; XUẤT PDF tải thẳng file (jspdf + html2canvas-pro).
- DEC-166: Danh mục **Phân loại đóng hàng** theo hãng tàu (thay M / K / E cố định); Giám định Hạ vỏ chọn hãng tàu (sổ xuống, mặc định hãng **Ưu tiên**); hãng không dùng → ẩn ô Đóng hàng. Migration `20261104000001` (pgTAP 201/201 local).
- DEC-165: Văn phòng → DANH SÁCH NHẬP / XUẤT TÀU dạng bảng; Báo cáo tàu chế độ CHI TIẾT / TÊN TÀU.
- Database Supabase (migration 5 bước + app_support), Edge Function tạo / đặt lại tài khoản, xóa ảnh hết hạn — pgTAP 170/170, Edge 16/16 trên local.
- Nối app (DEC-155): đăng nhập, đổi mật khẩu; lớp `services/api.ts` + hàng chờ RPC; tải dữ liệu đang làm việc; trang hóa đơn khách qua RPC công khai.
- Test chạy thật trên Supabase local: đăng nhập (N1), toàn luồng Hạ vỏ → Cấp vỏ (N2–N6).
- N7 (DEC-157): Báo cáo Hạ vỏ / Cấp vỏ / Nhập tàu / Xuất tàu / Sửa chữa / Tổng hợp, Phiếu thu, Góp ý lọc ngoài 90 ngày → tải riêng theo khoảng lọc (tối đa 3 tháng), nút "Đang tải…".
- DEC-156: Nhập tàu không chụp ảnh cửa (chốt theo bản Demo).
- N8 (DEC-158): dữ liệu làm việc 7 ngày, mở app tải đủ rồi chỉ tải phần thay đổi (migration `20261102000001_sync_delta.sql`, pgTAP 180/180); báo mất mạng; bài đo tốc độ `tests/perf.local.test.ts` (mở app 6,8 giây, đồng bộ ~2 KB).
- DEC-159: ảnh cửa Hạ vỏ giữ 2 tháng (thay 24 tháng).
- Q-044 mở: import tồn vỏ ban đầu.
- Danh mục chung → Sửa chữa: bảng mỗi tổ 1 dòng, bấm mở chi tiết + gán nhân viên (DEC-080, DEC-134).
- Tốc độ + giao diện chờ: tải dữ liệu theo đợt song song; tách file theo màn hình (file đầu 1.013 → 260 KB); màn chờ hiện ngay từ `index.html`, font không chặn hiển thị; `src/components/LoadingScreens.tsx` (màn chờ có bước, khung xương khi mở màn, viên "Đang lưu" > 300 ms, thanh chạy khi Tải lại).
- **Mã QR tác nghiệp thật + quét camera:** phiếu K80 / phiếu trả trước in mã QR thật (trước đây là hình minh họa, không quét được); màn Vệ sinh / Xe nâng / Sửa chữa, Trả chứng từ, ô QR trả trước có nút camera — bắt mã tự tra ngay (~0,1–0,3 giây), bíp + rung, đèn flash; súng quét cầm tay vẫn dùng được. Cài `qrcode`, `qr-scanner` (+ `@types/qrcode`) — người dùng đồng ý 2026-10-28.
- Giao diện chờ nhẹ nhàng: bỏ thanh chạy trên cùng; chỉ báo chờ chỉ hiện khi > 300 ms; tải sẵn các màn hình chạy ngầm khi app rảnh.
- Ảnh cửa container: kính lúp khi rê chuột + xem toàn màn hình có phóng to (`PhotoZoom` trong `shared.tsx`) ở Văn phòng Hạ vỏ và Hồ sơ container.

### Changed
- DEC-164: chiều cao dòng mọi bảng danh sách đồng bộ = Tồn vỏ (40px) — class `data-table`, nút / ô trong bảng thu gọn; test chặn bảng mới thiếu class. Chờ báo giá 53 → 40px.
- DEC-163: PHIẾU EEIR NHẬP TÀU / XUẤT TÀU cùng mẫu phiếu tác nghiệp Hạ vỏ / Cấp vỏ — mã QR (QR-NT- / QR-XT-) + LỘ TRÌNH quét mã + Văn phòng xác nhận; màn Nhập / Xuất tàu quét được mã QR phiếu.
- Hồ sơ: nút HỒ SƠ CONTAINER mở cửa sổ xem bản A4 → IN hoặc XUẤT PDF (hộp thoại in, chọn Lưu dưới dạng PDF; tên file HO-SO-<số cont>). Đã kiểm Edge PDF: khổ A4, tự chia trang.
- DEC-162 sửa: phiếu trả khách hàng bỏ tiêu đề (đầu: Số / TÁC NGHIỆP + QR), khối PHIẾU THU, "Khách hàng", BẢN IN LẠI dưới khối phiếu thu; hồ sơ: PHIẾU EEIR HẠ VỎ / CẤP VỎ / NHẬP TÀU / XUẤT TÀU, bỏ nút Xem phiếu EEIR (K80). Đã đo PDF Edge: khung sát mép trên giấy (0mm).
- DEC-162: Trả chứng từ in 1 phiếu **PHIẾU TRẢ KHÁCH HÀNG "MATRAN EEIR - PHIẾU THU"** (K80) gộp EEIR + phiếu thu — đầu như phiếu tác nghiệp, thay LỘ TRÌNH bằng THÔNG TIN THANH TOÁN + YÊU CẦU XUẤT HÓA ĐƠN; hồ sơ có 2 phiếu PHIẾU EEIR TÁC NGHIỆP + PHIẾU TRẢ KHÁCH HÀNG; số lần in theo bộ đếm phiếu thu; phiếu thu lẻ giữ nguyên.
- DEC-161: bỏ EEIR A4 Hạ vỏ / Cấp vỏ — phiếu K80 thành **Phiếu EEIR (K80)** ("… — PHIẾU EEIR TÁC NGHIỆP"); **Phiếu thu (K80)**; Trả chứng từ in liền EEIR (K80) + Phiếu thu (K80), máy in tự cắt giữa; hồ sơ có **In hồ sơ container (A4)**. EEIR Nhập / Xuất tàu giữ nửa A4.
- In K80: đặt lề trang = 0 cho cả lệnh in → trình duyệt không chèn đầu trang / chân trang (ngày giờ, tên trang, địa chỉ web) gây khoảng trắng.
- Sửa in K80 ra cả tờ dài cố định: vùng in "nổi" (position:absolute) làm Chrome bỏ qua khổ giấy riêng → khi in phiếu K80 bỏ hẳn phần còn lại của trang, phiếu nằm trong luồng thường; cửa sổ phiếu tác nghiệp in qua PrintPortal. Đã kiểm bằng Edge in PDF: mỗi phiếu 1 trang 80mm × đúng chiều dài phiếu.
- Phiếu K80: khung 95% bề rộng giấy (76mm), lề trong gọn; cắt giấy vừa đủ phiếu (+1mm); 2 phiếu in liền không khoảng trống; sửa lỗi in từ cửa sổ phiếu tác nghiệp không đặt khổ K80.
- Phiếu EEIR (K80): đầu phiếu có đủ thông tin depot (tên, địa chỉ, ĐT / email, MST) cùng mẫu Phiếu thu (K80); dòng Số + TÁC NGHIỆP bên trái, mã QR tác nghiệp bên phải (logic QR không đổi).
- Màn đăng nhập: khẩu hiệu mới (Nền tảng quản lý vận hành depot container rỗng); nhãn môi trường rõ ràng — bản Vercel test (VITE_APP_ENV=test) ghi "Môi trường kiểm thử (UAT) — dữ liệu test" (trước nhầm thành local), nhãn vàng khi không phải bản chính thức; dòng "Made by MT".
- Vệ sinh / Xe nâng: cont Nhập tàu / Xuất tàu hiện thêm số xe.
- Mã QR Phiếu EEIR (K80) và QR link xuất hóa đơn ở Phiếu thu (K80) cùng cỡ 60px, cùng khung viền.
- Phiếu EEIR (K80): mã QR tác nghiệp lên góc phải trên cùng (cạnh ô tác nghiệp); dưới cùng thay bằng ô VĂN PHÒNG XÁC NHẬN (người lập phiếu + giờ lập).
- Phiếu thu (K80): mã QR nhỏ góc phải ô "Yêu cầu xuất hóa đơn" = link trang xuất hóa đơn (khách quét mở nhanh).
- DEC-161 bổ sung: EEIR Nhập / Xuất tàu khổ K80; bản in giống hệt bản xem (khung nét đứt, 72mm), xem trước khổ 80mm × chiều dài phiếu (không còn A4); quy trình Xem phiếu → In trong cửa sổ xem; tên nút IN HOA (EEIR HẠ VỎ / PHIẾU THU, EEIR CẤP VỎ / PHIẾU THU, EEIR NHẬP TÀU, EEIR XUẤT TÀU, HỒ SƠ CONTAINER).

### Fixed
- 2026-10-30: **Xe nâng báo GOUT-002 "Không có lệnh cấp / booking hợp lệ"** (chế độ database) khi Văn phòng lập lệnh cấp dùng lại **booking tạo ngày trước** trong lúc máy Xe nâng đang mở app — đồng bộ 30 giây chỉ lấy dòng vừa đổi nên booking cũ không về máy. Sửa: đồng bộ tải bù booking / cont mà lệnh cấp trỏ tới (`missingReleaseRefs`, `loadWorking.ts`). Tạm thời trước khi cập nhật: bấm Tải lại.
- Lưu mượt (DEC-160): lưu ngầm không chặn màn, bấm tiếp trong lúc lưu được; sau khi lưu không tải lại danh mục; bớt 1 lượt chờ mạng khi đồng bộ.
- Ô quét hiện trường: bỏ nút "Quét" thừa (chỉ còn ô nhập + camera).
- Tài liệu rà soát + tư vấn vận hành / phát triển: `docs/VAN_HANH_VA_PHAT_TRIEN.md`.
- Màn camera quét QR kiểu app ngân hàng: khung 4 góc + đường quét, hướng dẫn tác nghiệp, nút Đèn / Chọn ảnh (đọc QR từ ảnh trong máy).
- Database: tổ sửa chữa chỉ Admin quản lý (khớp DEC-042).
- Biểu giá: thêm THU GOM RÁC / KHÁC trên database báo "Hãng tàu không có trong Danh mục chung" — sửa bằng migration `20261103000001_fix_catalog_add_fee.sql`.
- `devs/PROGRESS.md` bị nhân bản 5 lần do lỗi `String.replace` — đã gỡ, không mất nội dung.

## [0.4.1] — 2026-10-23 (nhánh `agent/claude/p4-prep-xlsx`)

### Changed
- Xuất Excel Báo cáo Tổng hợp / Sửa chữa chi tiết sang **.xlsx chuẩn** (`exceljs`, tải khi cần) — DEC-050.
- Block bãi do Admin cấu hình, không gán cứng trong database — DEC-050.

### Added
- DEC-240 giai đoạn 2 (2026-12-13): **EDI gửi thật** — migration `20261213000002_edi_transfer` (bảng `edi_settings` / `edi_files`, RPC tạo / gửi lại / SFTP / tự động; máy chủ: `edi_system_create_file` / `edi_claim_due` / `edi_record_result`; mỗi lượt chỉ 1 file kiểm ở database), pgTAP 0051; Edge Function **`edi-send`** (mỗi 5 phút — xx:00 tạo file, upload SFTP `npm:ssh2-sftp-client`, thử lại, action `test` = Thử kết nối); `npm run build:edge` đóng gói bộ CODECO của app cho máy chủ (test chặn bundle cũ). App: tải file / thiết lập từ database, Làm mới, Thử kết nối. Script reset thêm `edi_files`.
- Test đọc lại file .xlsx (5 sheet, tiêu đề cột). Kiểm thử: 43/43 pass, build PASS.

### Added (2026-10-23)
- Phiếu thu ghi rõ tác nghiệp (HẠ VỎ / CẤP VỎ / THU TRƯỚC), lọc theo tác nghiệp; hồ sơ container có khung Thu tiền nổi bật và link thẳng về Văn phòng → Phiếu thu (DEC-051). Kiểm thử: 45/45 pass.

### Added (2026-10-23, tiếp)
- Phiếu K80 bố cục mới: thông tin chung + LỘ TRÌNH các bước (ô ☐ tích tay, ✓ khi xem trên app) + QR (DEC-052).
- Menu **Văn phòng → Trả chứng từ**: quét QR K80 khi lái xe quay về → in EEIR + phiếu thu (DEC-052).
- Xe nâng – Chờ cấp vỏ: khung nổi bật số container + vị trí (DEC-053). Kiểm thử: 48/48 pass.

### Changed (2026-10-23, tiếp)
- Thời gian toàn app thống nhất dd/MM/yyyy HH:mm:ss; bộ lọc thời gian nhập theo định dạng này (DEC-054).
- Nút Xuất Excel theo bộ lọc ở Phiếu thu và mọi báo cáo; file .xlsx có tiêu đề nền, viền, bộ lọc cột (DEC-055). Kiểm thử: 50/50 pass.

### Changed (2026-10-23, tiếp)
- Bộ lọc thời gian Phiếu thu / báo cáo mặc định 1 ngày trước → hiện tại (DEC-056). Kiểm thử: 52/52 pass.

### Fixed (2026-10-23)
- Mã QR phiếu K80 bị trùng giữa các lượt lưu bãi / lệnh cấp lại (tạo theo số container) → tạo theo mã hồ sơ; mã đóng sau khi trả chứng từ (DEC-057).

### Changed (2026-10-23, tiếp)
- Hồ sơ container bố cục thống nhất: thông tin container ở đầu, bộ phận theo thứ tự, xác nhận ✓ HOÀN THÀNH bên phải, Thanh toán 1 mục riêng dưới Văn phòng có link phiếu thu (DEC-058). Kiểm thử: 53/53 pass.

### Added (2026-10-23, tiếp)
- Giám định xóa hồ sơ hạ vỏ khi Văn phòng chưa thao tác (DEC-059).
- Văn phòng Hạ vỏ: báo trùng Tồn vỏ ngay khi nhập số container và chặn các bước tiếp (DEC-060). Kiểm thử: 56/56 pass.

### Changed (2026-10-23, tiếp)
- Xe nâng Chờ hạ vỏ / Chờ cấp vỏ: khung nổi bật thống nhất (số cont, size/type, trạng thái/đóng hàng hoặc vị trí), bỏ dòng trùng, tối ưu mobile (DEC-061). Kiểm thử: 56/56 pass.

### Added (2026-10-23, tiếp)
- Danh mục chung → Công ty; mẫu in phiếu thu thống nhất có thông tin công ty + tác nghiệp (DEC-062).
- Theo dõi số lần in phiếu thu: cột Đã in, lịch sử in, xác nhận In lại, nhãn BẢN IN LẠI (DEC-063).
- Trả chứng từ chia 2 phần HẠ VỎ / CẤP VỎ (DEC-064). Kiểm thử: 59/59 pass.

### Changed (2026-10-23, DEC-065)
- Khóa container: nội dung bắt buộc là Remark Văn phòng. Cấp vỏ hiển thị cả cont đang khóa, phải mở khóa trước khi cấp. Tồn vỏ có Xuất Excel. Kiểm thử: 60/60 pass.

### Changed (2026-10-23, DEC-065 bổ sung)
- Cấp vỏ: cont khóa chỉ hiện biểu tượng khóa; thêm cột Ghi chú văn phòng.

### Changed (2026-10-23, DEC-064 sửa)
- Trả chứng từ: 1 ô quét chung; danh sách đang chờ chia 2 cột Hạ vỏ / Cấp vỏ kèm số lượt.

### Changed (2026-10-23)
- Tồn vỏ: các thao tác (Sửa vị trí, Khóa / Mở khóa) gom vào 1 ô sổ xuống trên mỗi dòng.

### Changed (2026-10-23)
- Tồn vỏ: ô Thao tác chỉ còn Khóa / Mở khóa; Sửa vị trí bằng biểu tượng bút ở cột Vị trí (giống Ghi chú văn phòng).

### Decided (2026-10-23)
- DEC-066: lọc báo cáo tối đa 3 tháng; Excel > 20.000 dòng xuất phía máy chủ; giữ dữ liệu 10 năm; thiết kế index / phân trang — DATABASE_CONTRACT mục 10.

### Changed (2026-10-23)
- Tồn vỏ: cột Thao tác trở lại 1 nút Khóa / Mở khóa (bỏ sổ xuống).

### Changed (2026-10-24, DEC-067)
- Tồn vỏ: cột Lưu bãi; bỏ cột Thao tác, khóa bằng icon cạnh số cont (đỏ = khóa, xám = không khóa); bút sửa vị trí canh cột; Ghi chú tô nền vàng, bỏ ghim; tìm / khóa / ghi chú hàng loạt; Excel đủ cột. Kiểm thử: 62/62 pass.

### Changed (2026-10-24, DEC-068)
- Mã hồ sơ theo viết tắt tác nghiệp: HV- / CV- / NT- / XT- / PT- / PTT-; dữ liệu cũ IN- / HS- / OUT- / GO- / PTM- được đổi khi nạp.

### Added (2026-10-24, DEC-069)
- NHẬP TÀU / XUẤT TÀU: Văn phòng lập danh sách theo tàu (tên tàu, thời gian, số xe, container) và duyệt khi xong; Giám định xác nhận cont nhập tàu (mobile); Vệ sinh / Xe nâng có menu Nhập tàu; Giám định / Xe nâng xuất tàu (mobile); hồ sơ NT- / XT-; Báo cáo Nhập tàu / Xuất tàu + sheet NHẬP VỎ / XUẤT VỎ của Tổng hợp. Không thu phí, không K80. Kiểm thử: 68/68 pass.

### Changed (2026-10-24, DEC-070)
- Bỏ menu Vệ sinh → Nhập tàu (cont nhập tàu vào Chờ vệ sinh). Văn phòng → Nhập tàu / Xuất tàu: danh sách đang thực hiện → chi tiết; sửa thông tin / thêm cont / xóa danh sách khi chưa duyệt. Danh sách cont xếp size 20 → 40, số cont A→Z; ô tìm ở Giám định / Xe nâng lọc ngay khi gõ như Tồn vỏ. Kiểm thử: 72/72 pass.

### Changed (2026-10-24, DEC-071)
- Màn hiện trường Nhập tàu / Xuất tàu (Giám định, Xe nâng): khung tiến độ (xong/tổng, chờ làm, bạn đã làm, theo xe), tab Chờ làm / Đã xong / Tất cả, báo cont đã làm để chống làm trùng, dải Vừa xong. Xe nâng → Nhập tàu dùng chung mẫu màn này. Kiểm thử: 73/73 pass.

### Fixed (2026-10-24, DEC-072)
- Hồ sơ container: "In hồ sơ" in ra trang trắng → thay bằng In EEIR / In EEIR + phiếu thu cho từng lượt Hạ vỏ / Cấp vỏ. EEIR và phiếu thu dùng chung khung in (công ty, Số, Tác nghiệp, chữ ký, In lúc). In kèm phiếu thu vẫn đếm số lần in. Trả chứng từ: "In lại EEIR" không in lại phiếu thu. Kiểm thử: 74/74 pass.

### Added (2026-10-24, DEC-073)
- Văn phòng → Xuất tàu → Lập danh sách / Thêm cont: nút Tìm hàng loạt như Tồn vỏ (dán nhiều số cont, chọn tất cả cont tìm được, báo số không có trong tồn vỏ). Kiểm thử: 75/75 pass.

### Changed (2026-10-24, DEC-074)
- Tồn vỏ: cột Date in (thời gian vào bãi) giữa Hãng tàu và Trạng thái; Excel thêm DATE IN + VÀO BÃI BẰNG; sắp lại độ rộng cột. Kiểm thử: 75/75 pass.

### Changed (2026-10-24, DEC-075)
- Menu: số đếm việc chờ cho Giám định / Xe nâng → Nhập tàu, Xuất tàu; mọi việc hiện trường đang chờ hiện ô đếm màu cam + chấm nhấp nháy, nhóm menu cũng báo màu cam. Kiểm thử: 75/75 pass.

### Changed (2026-10-24, DEC-076)
- Phiếu thu: nút Tạo phiếu thu TTT cùng hàng Tra cứu / Xuất Excel. In EEIR + phiếu thu: mỗi phiếu nửa tờ A4 (A5), 2 phiếu 1 tờ; EEIR bỏ bảng bộ phận, thêm tình trạng vỏ Giám định. Kiểm thử: 76/76 pass.

### Changed (2026-10-24, DEC-077)
- Phiếu thu: danh sách full chiều ngang, đủ cột; tạo phiếu thu trước theo bố cục Khách hàng → Chi phí (biểu giá × số lượng, tổng do hệ thống tính) → Hình thức thanh toán; bản in PHIẾU THU TRƯỚC (TTT) có khung nổi bật PTT-, SL / đơn giá. Kiểm thử: 78/78 pass.

### Changed (2026-10-24, DEC-078)
- Menu: biểu tượng tác nghiệp mobile và số đếm nằm trong cột cố định → thẳng hàng.

### Changed (2026-10-24, DEC-079)
- Phiếu thu: bỏ cột Xác nhận thu, Trạng thái sát cột Đã in, cột Phương thức TT (Tiền mặt / Chuyển khoản), tách Thời gian / Nhân viên; phiếu thu trước hiện số lượt đã dùng / còn lại và bảng từng lần trừ (chứng từ, hồ sơ); Excel thêm cột tương ứng. Kiểm thử: 81/81 pass.

### Added (2026-10-24, DEC-080)
- Quy chuẩn trang nhiều dữ liệu (docs/UI_DATA_LIST_STANDARD.md): danh sách full màn hình, chi tiết mở cửa sổ trượt bên phải (DetailDrawer), chọn 20 / 50 / 100 dòng / trang. Áp dụng: Phiếu thu, Tồn vỏ, Nhập / Xuất tàu (Văn phòng), Báo cáo, Hồ sơ container. Kiểm thử: 83/83 pass.

### Added (2026-10-24, DEC-081)
- EEIR cho hồ sơ Nhập tàu / Xuất tàu (cùng khung EEIR Hạ vỏ / Cấp vỏ, có tình trạng vỏ Giám định, tên tàu, số xe); nút In EEIR NHẬP TÀU / XUẤT TÀU trong hồ sơ. Kiểm thử: 84/84 pass.

### Changed (2026-10-24, UI-02)
- Gom form Giám định (Trạng thái / Đóng hàng / Vệ sinh / AGE) của Giám định → Hạ vỏ và → Nhập tàu thành 1 component dùng chung `InspectionFields` (Hạ vỏ giữ cách hiện lần lượt từng mục). Không đổi nghiệp vụ. Kiểm thử: 85/85 pass.

### Changed (2026-10-24, DEC-082)
- Vị trí theo cấu hình thực tế: mã luôn BLOCK- (chỉ gõ A, B, C), mô tả bên dưới; Bay / Row / Tier tối đa để trống = không dùng; mọi tác vụ vị trí chỉ hiện / bắt buộc chiều đã cấu hình; bỏ đặt cấp Block trước. Kiểm thử: 87/87 pass.

### Added (2026-10-24, DEC-083)
- Vệ sinh / Xe nâng: nhãn tác nghiệp (Hạ vỏ / Cấp vỏ / Nhập tàu + tàu / Xuất tàu + tàu) ở khung cont vừa quét và danh sách chờ. Kiểm thử: 89/89 pass.

### Changed (2026-10-24, DEC-084)
- Báo giá → Chờ báo giá: bảng giống Tồn vỏ (thêm cột Hư hỏng), bấm dòng mở cửa sổ trượt nhập remark + giờ công. Kiểm thử: 90/90 pass.

### Changed (2026-10-24, DEC-085)
- Danh sách chờ Vệ sinh / Xe nâng: số cont ở cột cố định (thẳng hàng), nhãn tác nghiệp + tên tàu xuống dòng 2.

### Changed (2026-10-24, DEC-086)
- Chờ báo giá: cột Tình trạng sửa chữa + Giờ công thay Hư hỏng giám định; cột Tác nghiệp (Cập nhật / Xác nhận chờ sửa chữa); báo giá lưu nháp trước, xác nhận mới chuyển Sửa chữa. Kiểm thử: 91/91 pass.

### Changed (2026-10-24, DEC-087)
- Vị trí: chỉ chặn trùng khi đủ Block – Bay – Row – Tier; thiếu chiều thì nhiều cont chung 1 vị trí.

### Added (2026-10-24, DEC-088)
- Chờ báo giá: Tìm hàng loạt, chọn nhiều, Xác nhận chờ sửa chữa hàng loạt (bỏ qua cont chưa cập nhật). Kiểm thử: 92/92 pass.

### Changed (2026-10-24, DEC-089)
- Danh sách chờ Vệ sinh / Xe nâng: ô tác nghiệp riêng bên trái, bên phải số cont / size-type / vị trí, tầng 2 tên tàu tách riêng + thông tin phụ. Kiểm thử: 93/93 pass.

### Changed (2026-10-24, DEC-090)
- Xe nâng → Đảo chuyển: vị trí thẳng cột (lưới cột cố định số cont / size-type / vị trí canh trái). Kiểm thử: 94/94 pass.

### Changed (2026-10-24, DEC-091)
- Đảo chuyển: vị trí tách cột Block / Bay / Row / Tier thẳng hàng với hàng tiêu đề, thiếu thì để trống.

### Changed (2026-10-24, DEC-092)
- Đảo chuyển: số cont / size-type / vị trí trên 1 dòng (BLOCK-A / 17-02-02), ô Block rộng cố định để vị trí thẳng cột; bỏ hàng tiêu đề cột.

### Changed (2026-10-24, DEC-093)
- Hạ vỏ / Cấp vỏ: ô Khách hàng gõ tay hoặc chọn, gợi ý từ Danh mục; khách ngoài Danh mục chỉ thanh toán Tiền mặt / Chuyển khoản. Kiểm thử: 96/96 pass.

### Changed (2026-10-24, DEC-094)
- Đảo chuyển: ô trạng thái (AV / DAMAGE) đầu dòng, số cont + vị trí, dòng cuối size/type + nhãn tiến độ. Kiểm thử: 96/96 pass.

### Changed (2026-10-24, DEC-095)
- Đảo chuyển: tiến độ sang bên phải vị trí; dòng 2 hiện Ghi chú (Remark Văn phòng, nền vàng khi có).

### Changed (2026-10-24, DEC-096)
- Đảo chuyển: ô AV / DAMAGE cùng kích thước ô tác nghiệp ở danh sách Xe nâng.

### Docs (2026-10-24, phiên 2)
- Tư vấn nền tảng database: docs/DATABASE_PLATFORM_ADVICE.md (Supabase Singapore + PITR, 3 môi trường, sao lưu 3-2-1, 11 tình huống vận hành, lộ trình); Q-040 mới.

### Changed (2026-10-25, DEC-097)
- Hình thức thanh toán (Hạ vỏ / Cấp vỏ): TTTT — Trực tiếp đứng đầu, chọn sẵn + Tiền mặt. Kiểm thử: 97/97 pass.

### Changed (2026-10-25, DEC-098 → DEC-101)
- Mã phiếu thu mới: `PT-TT-YYMMDD-NNNN` (trực tiếp) và `PT-TTR-YYMMDD-NNNN` (nạp trước), duy nhất, đánh số theo ngày. Mã cũ giữ nguyên (DEC-098).
- Tồn vỏ: thêm cột Hình thức TT và Phiếu thu, cả trên màn và trong Excel (DEC-099).
- Ký hiệu hình thức thanh toán đổi thành TT / TTR / TTS (DEC-100).
- Menu Báo cáo: "Sửa chữa chi tiết" → "Sửa chữa" (DEC-101).
- Đề xuất xuất hóa đơn từ phiếu thu: Q-041. Kiểm thử: 99/99 pass, build PASS.

### Added (2026-10-25, DEC-102)
- Ô lọc nhanh thời gian cho mọi bộ lọc: Hôm nay / Hôm qua / Tuần này / Tuần trước / Tháng này / Tháng trước / Năm nay / Tùy chọn. Mặc định Hôm nay, tuần tính từ Thứ Hai; chọn Tùy chọn mới hiện ô Từ - Đến. Đổi nốt nhãn TTT → TTR. Kiểm thử: 100/100 pass, build PASS.
- Sửa DEC-100 trong ngày: hình thức thanh toán là TRỰC TIẾP / TRẢ TRƯỚC / THANH TOÁN SAU, ký hiệu TT / TTR / TTS. Mã phiếu thu `PT-TT-…` / `PT-TTR-…` (bỏ TL / TR).
- Đổi tên hiển thị "Phiếu thu mẹ" → **PHIẾU THU TRẢ TRƯỚC** trên màn hình, giấy in, Excel và thông báo (DEC-103). Kiểm thử: 100/100 pass, build PASS.
- Tồn vỏ: cột **MÃ PHIẾU THU** chỉ hiện mã của lượt (TT `PT-TT-…`, TTR `PTT-…`); TTS / chưa thanh toán để trống; bỏ thông tin chứng từ (DEC-104).
- Tồn vỏ: bấm MÃ PHIẾU THU mở đúng phiếu thu ở Văn phòng → Phiếu thu (DEC-105).
- Ứng dụng mở với dữ liệu sạch (giữ danh mục, xóa dữ liệu tác nghiệp, mã đếm lại từ đầu); nút "Xóa dữ liệu" có xác nhận (DEC-106).
- Văn phòng → Phiếu thu: bỏ chứng từ, số container ngay sau Tác nghiệp; Excel phiếu thu cùng thứ tự, cột HÌNH THỨC TT ghi chữ (DEC-107). Kiểm thử: 102/102 pass, build PASS.
- Dữ liệu test đầy đủ trường hợp (MSK; 20 / 40 / 45; đủ hình thức thanh toán, khóa, DAMAGE, vệ sinh, cấp vỏ, nhập / xuất tàu), tạo bằng hàm nghiệp vụ thật; nút "Nạp dữ liệu test" (DEC-108). Kiểm thử: 103/103 pass, build PASS.
- Hạ vỏ: ô tích **HẠ KỆ GIÁM ĐỊNH** ở Giám định → Xe nâng chỉ được hạ vào block Kệ giám định (Admin đánh dấu trong Danh mục Vị trí), K80 ghi rõ bước; giám định xong thì Đảo chuyển về vị trí phù hợp (DEC-109). Kiểm thử: 106/106 pass, build PASS.
- Trả chứng từ: nút **Xem trước** bên trái nút Trả chứng từ — xem EEIR + phiếu thu, không ghi trả, không in, không tính lần in (DEC-110). Kiểm thử: 107/107 pass, build PASS.
- Phiếu thu có **mã bảo mật 12 ký tự** + đường link in trên phiếu; trang khách hàng `#/hoa-don` để gửi MST / Gmail / Tên công ty / Địa chỉ / Ghi chú; trạng thái CHƯA XHD → YÊU CẦU XHD → ĐÃ XHD; **thêm lại vai trò Kế toán** cập nhật ĐÃ XHD (số hóa đơn MISA tùy chọn); cột / lọc / Excel Hóa đơn; dữ liệu test có đủ 3 trạng thái (DEC-111, Q-041). Kiểm thử: 115/115 pass, build PASS.
- Phiếu thu: khối Xuất hóa đơn hiện **mã bảo mật** để đối soát (DEC-112). Kiểm thử: 115/115 pass, build PASS.
- Phiếu thu in: "Người thu tiền" là nhân viên Văn phòng (không còn "HỆ THỐNG (Ngân hàng)"); trang yêu cầu xuất hóa đơn có **hướng dẫn từng bước** + cách xử lý khi sai thông tin / đã xuất; khối Xuất hóa đơn hiện cả đường link (DEC-113). Kiểm thử: 116/116 pass, build PASS.
- Trang yêu cầu xuất hóa đơn: hướng dẫn rút gọn 3 bước + 1 dòng "Ghi sai?", đặt dưới ô Mã bảo mật (DEC-114).
- Xe nâng → Đảo chuyển: mỗi cont đúng 2 dòng trên mobile — dòng 1 số cont | size/type | tiến độ; dòng 2 vị trí | ghi chú (DEC-115). Kiểm thử: 116/116 pass, build PASS.
- Mobile: ô nhập / chọn dùng chữ 16px trên màn nhỏ để điện thoại không tự phóng to làm vỡ khung; Đảo chuyển bỏ ô Ghi chú tác nghiệp (DEC-116). Kiểm thử: 117/117 pass, build PASS.
- Link dữ liệu thống nhất kiểu Mã hồ sơ toàn app (`linkCls`); Tồn vỏ cột MÃ PHIẾU THU cùng định dạng Mã hồ sơ (DEC-117). Kiểm thử: 117/117 pass, build PASS.
- Mọi mã có hồ sơ lưu trữ đều là link: Phiếu thu (mã phiếu thu, mã hồ sơ, phiếu thu trả trước), Tồn vỏ (mã hồ sơ), Báo giá, Trả chứng từ (DEC-118). Kiểm thử: 117/117 pass, build PASS.

### Changed (2026-10-26, DEC-119)
- Bỏ mã chứng từ `CT-`: số chứng từ = mã hồ sơ tác nghiệp (HV- / CV-), cũng là mã tham chiếu chuyển khoản; bỏ dòng / ô / cột "Chứng từ" trùng ở phiếu thu in, hồ sơ, Excel Hạ vỏ / Cấp vỏ. Kiểm thử: 118/118 pass, build PASS.

### Added (2026-10-26, DEC-120)
- **Góp ý**: nút ở góc trên bên phải (chọn menu / tính năng + nội dung, xem "Góp ý của tôi"); **Báo cáo → Góp ý** chỉ Admin — lọc, Excel, cập nhật trạng thái MỚI / ĐANG XỬ LÝ / ĐÃ XỬ LÝ / KHÔNG ÁP DỤNG + phản hồi. Kiểm thử: 124/124 pass, build PASS.
- Phiếu thu trả trước: cột **Mã hồ sơ** hiện mã các tác nghiệp đã dùng phiếu (link hồ sơ), không còn hiện PTT-; Excel cùng quy tắc (DEC-121). Kiểm thử: 125/125 pass, build PASS.
- Phiếu thu trả trước: cột Mã hồ sơ chỉ hiện "Dùng N lượt • còn X ₫" (link) — bấm mở chi tiết các lượt đã dùng; Excel vẫn ghi đủ mã hồ sơ (DEC-122).
- Góp ý: chọn Menu chính → Tính năng → mới hiện ô Nội dung (DEC-123). Kiểm thử: 125/125 pass, build PASS.
- Phiếu thu trả trước chỉ còn **một mã** `PT-TTR-YYMMDD-NNNN` (cấp ngay khi tạo, chờ thanh toán; thu xong là số phiếu thu; QR = `QR-<mã>`); bỏ mã PTT- (DEC-124). Kiểm thử: 125/125 pass, build PASS.
- Chọn / sửa vị trí từng bước Block → Bay → Row → Tier bằng nút lớn, tóm tắt giá trị đã chọn ở trên (bấm để chọn lại) — áp dụng Xe nâng, Đảo chuyển, Nhập tàu, Tồn vỏ (DEC-125). Kiểm thử: 126/126 pass, build PASS.
- Báo cáo Hạ vỏ / Cấp vỏ (màn + Excel) thêm cột Thanh toán + Mã phiếu thu như Tồn vỏ; đổi "Hình thức TT" → "Thanh toán"; sửa khoảng đệm ô Mã hồ sơ ở báo cáo (DEC-126). Kiểm thử: 127/127 pass, build PASS.
- Cột Thanh toán chỉ ghi TRỰC TIẾP / TRẢ TRƯỚC / THANH TOÁN SAU / Không thu phí (bỏ ký hiệu TT —, TTR —, TTS —) (DEC-127).
- Tồn vỏ: cột Phân loại (đóng hàng) bên phải Trạng thái; Excel đổi ĐÓNG HÀNG → PHÂN LOẠI, đặt ngay sau TRẠNG THÁI (DEC-128). Kiểm thử: 127/127 pass, build PASS.
- Tồn vỏ: cột AGE sau Hãng tàu, Tiến độ sau Mã phiếu thu (màn hình + Excel cùng thứ tự); quy tắc "đổi cột màn hình → sửa Excel tương ứng" + test tự động cho Tồn vỏ (DEC-129). Kiểm thử: 128/128 pass, build PASS.
- Phiếu thu trả trước: khách yêu cầu hóa đơn **theo từng lượt đã dùng**, tự gộp nhiều lượt / tách riêng (mỗi yêu cầu 1 MST, 1 địa chỉ), sửa / hủy khi chưa xuất; Kế toán xuất theo từng yêu cầu; trạng thái "đã xuất x/y lượt"; Excel ghép theo yêu cầu (DEC-130). Kiểm thử: 129/129 pass, build PASS.
- Xuất tàu: cont vào danh sách tự khóa + ghi chú "XUẤT TÀU <tàu>" (chặn cấp vỏ, vẫn xuất tàu được); bỏ khỏi danh sách / không kịp → tự mở khóa, xóa ghi chú. Duyệt Nhập / Xuất tàu khi chưa đủ (bắt buộc lý do), cont không kịp bị gạch (DEC-131). Kiểm thử: 130/130 pass, build PASS.
- Tồn vỏ: mỗi cont 1 dòng — Date in ngày + giờ cùng dòng, cột Date in / Vị trí / Tiến độ đủ rộng, ghi chú dài cắt bớt (rê chuột xem đủ) (DEC-132).
- Phiếu thu trả trước: bảng Sử dụng có cột HÓA ĐƠN từng lượt, bấm xem yêu cầu của khách + nút Đã xuất hóa đơn; khối Xuất hóa đơn chỉ còn tóm tắt (DEC-133). Kiểm thử: 130/130 pass, build PASS.
- Phiếu thu + Báo cáo Hạ vỏ / Cấp vỏ / Nhập tàu / Xuất tàu / Sửa chữa / Góp ý: mỗi thông tin 1 dòng, cuộn ngang, ô dài cắt bớt; quy tắc chung cho mọi bảng (DEC-134). Kiểm thử: 131/131 pass, build PASS.
- Giới hạn chữ mỗi ô bảng: `CellText` / `clipText` / `CELL_MAX` (20 / 30 / 40 ký tự, dư "…", rê chuột xem đủ) — áp cho khách hàng, remark, nhân viên, góp ý, ghi chú Tồn vỏ (DEC-135). Kiểm thử: 132/132 pass, build PASS.
- Vị trí: icon định vị thay chữ "BLOCK-" trên màn hình (Tồn vỏ, Xe nâng, Đảo chuyển, chọn vị trí, Báo giá, Văn phòng, Xuất tàu); Danh mục / Excel / in vẫn ghi đủ BLOCK-… (DEC-136). Kiểm thử: 133/133 pass, build PASS.
- Văn phòng → Cấp vỏ: "Container được chọn" thành 6 ô có nhãn (Số container, Size/Type, Hãng tàu, Trạng thái, Đóng hàng, Vị trí), tự điền khi chọn ở danh sách (DEC-137). Kiểm thử: 134/134 pass, build PASS.
- Tồn vỏ → Sửa vị trí: khung gọn như Đảo chuyển (thẻ max-w-lg dính trái, nút Lưu vị trí full chiều rộng luôn thấy) (DEC-138). Kiểm thử: 134/134 pass, build PASS.
- Cố định cột đầu khi kéo ngang: Tồn vỏ, Báo cáo Hạ vỏ / Cấp vỏ / Sửa chữa (Mã hồ sơ | Số container | Size | Type | Hãng tàu); Báo cáo Nhập / Xuất tàu thêm Tên tàu (6 cột). Excel cùng thứ tự (DEC-139). Kiểm thử: 137/137 pass, build PASS.
- Báo cáo Nhập / Xuất tàu: tách cột Trạng thái | Phân loại; Excel đổi ĐÓNG HÀNG → PHÂN LOẠI (DEC-140). Kiểm thử: 138/138 pass, build PASS.
- Bỏ cố định cột khi kéo ngang (Tồn vỏ + 5 báo cáo); giữ nguyên thứ tự cột đồng bộ và Excel (DEC-141). Kiểm thử: 137/137 pass, build PASS.
- Báo giá → Chờ báo giá: mỗi cont 1 dòng như Tồn vỏ (Date in cùng dòng, Tình trạng sửa chữa / Ghi chú cắt bớt) (DEC-142). Kiểm thử: 138/138 pass, build PASS.
- Tài khoản & đăng nhập: Admin tạo tài khoản (tên đăng nhập + vai trò), mật khẩu mặc định 123456, đặt lại mật khẩu; màn Đăng nhập, bắt buộc đổi mật khẩu lần đầu (≥ 6 ký tự), Đổi mật khẩu / Đăng xuất; bỏ ô chọn người dùng Demo (DEC-143). Kiểm thử: 144/144 pass, build PASS.
- User - Role (đổi tên menu): tên đăng nhập tự tạo dạng tuan.lv (sửa được); mật khẩu mới không giới hạn độ dài (vẫn cấm 123456); bộ lọc + tìm kiếm + nút Thêm nhân viên mới, bấm mới mở khung thêm (DEC-144). Kiểm thử: 147/147 pass, build PASS.
- **Hoàn tác** đăng nhập / tài khoản bản Demo (DEC-143, DEC-144) theo yêu cầu: quay về tài khoản demo (chọn người dùng góc phải). Quy tắc tài khoản giữ trong DEC-143 để làm ở GĐ 4. Giữ tên menu **User - Role**. Kiểm thử: 138/138 pass, build PASS.
- Giao diện **design system v2** bước 1 (DEC-145): token màu navy + accent ở `src/index.css`, font Be Vietnam Pro / JetBrains Mono, nút / ô nhập / nhãn / thẻ / thông báo / link / nhãn tác nghiệp theo token; tiêu đề thẻ và nhãn chữ thường. Bước 2–5: khung App / menu, Tồn vỏ, màn mobile, văn phòng / báo cáo / danh mục / phiếu thu / giấy tờ in đổi class slate / blue sang token. Kiểm thử: 139/139 pass, build PASS.
- Lưu design system vào repo: `docs/DESIGN_SYSTEM.md`, `docs/design/` (tokens + mẫu); skill `matran-ui-screen` trỏ tới; test chặn class màu cũ (DEC-145). Kiểm thử: 140/140 pass, build PASS.
- Văn phòng → Nhập / Xuất tàu: bảng chi tiết tàu mỗi cột 1 thông tin, 1 dòng (tách Size / Type / Hãng tàu / Trạng thái / Phân loại / Người thực hiện / Thời gian — DEC-146). Kiểm thử: 141/141 pass, build PASS.
- Giám định → Hạ vỏ: lựa chọn **W-SURVEY (LÊN KỆ)** thay ô tích Hạ kệ; tab **Chờ giám định trên kệ** để giám định bổ sung AV / DAMAGE + Đóng hàng + AGE; EEIR ghi W-SURVEY; DAMAGE sau bổ sung vào Chờ báo giá (DEC-147, Q-042). Kiểm thử: 145/145 pass, build PASS.
- Dữ liệu test: hãng tàu MSK, 10 khách hàng, công ty CÔNG TY CỔ PHẦN MATRAN, biểu giá 20DC / 40DC / 40HC / 45HC + rác LV1 / LV2; thêm danh sách lớn cho mọi tác nghiệp (DEC-148). Kiểm thử: 147/147 pass, build PASS.
- Khóa lưu localStorage nâng lên v14 → trình duyệt tự nạp dữ liệu test mới (dữ liệu Demo cũ bị thay).
- Dữ liệu test: hạng mục vệ sinh dùng đúng tên chuẩn (WP - QUÉT, WW - RỬA NƯỚC, CC - HÓA CHẤT, RM - NHỔ ĐINH, ML - BÓC TEM) thay cho WP / WW…; test chặn tên lạ; khóa lưu v15. Kiểm thử: 148/148, build PASS.
- Mở GĐ 4 Database (DEC-149): lưu mốc Demo (nhánh `backup/demo-truoc-database`, tag `demo-truoc-database-2026-10-26`); nền tảng Supabase Singapore; danh mục trạng thái `docs/STATUS_CATALOG.md` chờ duyệt.
- DEC-150: quy mô 50–70 nhân viên / 10–15 nghìn cont mỗi tháng; bỏ 12 mã trạng thái chưa dùng; ảnh nén ~200 KB giữ 24 tháng; dữ liệu trực tuyến 3 năm rồi chuyển kho; W-SURVEY không cho Cấp vỏ (Q-037, Q-038, Q-042 đã chốt).
- DEC-151: đăng nhập bằng tên đăng nhập (email nội bộ), không khóa / không tự đăng xuất, mất mạng thì báo lỗi; partition chỉ 2 bảng nhật ký. Thiết kế database v1: `docs/DATABASE_SCHEMA.md` (chờ duyệt).
- DEC-152: duyệt thiết kế; sao lưu PITR 7 ngày + bản sao đêm; ngân hàng làm sau; hoàn tiền giữ chặn. **Migration bước 1** (enum, nhân viên, danh mục, mã, nhật ký, quyền, RLS) + pgTAP + seed + README; xóa bản nháp cũ. Chưa chạy thử (chưa có Docker / Postgres).
- DEC-153: chạy thử bước 1 trên Supabase local — apply OK, pgTAP 18/18; thêm `supabase/config.toml`. Mật khẩu: giữ "bao nhiêu ký tự cũng được" bằng cách app ghép chuỗi cố định (Supabase tối thiểu 6).
- Migration bước 2/5: bảng Hạ vỏ / lượt lưu bãi / K80 / lịch sử vị trí / vệ sinh – báo giá – sửa chữa + 12 RPC hiện trường (chép đúng quy tắc `depotOperations.ts`). Chạy thử local: pgTAP 50/50 (bước 1 + 2). Văn phòng Hạ vỏ + GATE IN OK làm cùng bước 3 (thanh toán).
- Migration bước 3/5 (DEC-154): thanh toán, phiếu thu, phiếu thu trả trước, hóa đơn, Văn phòng Hạ vỏ + GATE IN OK. Mã bảo mật hóa đơn lưu mã gốc (khóa quyền đọc); xác nhận tay chuyển khoản bởi Văn phòng / Quản lý, mã ngân hàng tùy chọn. Chạy thử local: pgTAP 107/107.
- Migration bước 4/5: Cấp vỏ (booking, lệnh, thanh toán, K80, hủy lệnh, xuất bãi 5 điều kiện) + Nhập / Xuất tàu; Xe nâng hạ cont Nhập tàu tự hoàn thành danh sách. Chạy thử local: pgTAP 147/147.
- Migration bước 5a: pg_cron (tạo partition trước, dọn request_log), kho ảnh door-photos riêng tư + phân quyền, hàm ảnh hết hạn 24 tháng. Chạy thử local: pgTAP 158/158. Chuyển kho > 36 tháng để 2029; callback ngân hàng chờ Q-032.
- Migration bước 5b: Edge Function `admin-create-staff`, `admin-reset-password`, `purge-expired-photos` (chỉ Admin / chỉ service_role; tạo lỗi thì xóa lại tài khoản Auth). Chạy thử local 16/16. Mã nhân viên NV- tính theo số lớn nhất + 1 (không đếm dòng).
- Nối app N1 (DEC-155): màn đăng nhập (chia đôi, hiện / ẩn mật khẩu, nhớ tên đăng nhập), bắt buộc đổi mật khẩu lần đầu, đăng xuất, tải danh mục + nhân viên từ database; Demo không đổi. Kiểm thử: 156 + 1 test thật với Supabase local, build PASS.

### Pending
- P4-01 Database: chờ danh mục trạng thái chính thức (OPEN-003).

## [0.4.0] — 2026-10-22 (Change Request đợt 1 — nhánh `feature/cr-2026-10-batch1`)

Phạm vi: frontend + tầng nghiệp vụ chế độ Demo (localStorage). **Chưa thay đổi database / Supabase.**

### Added
- DEC-240 giai đoạn 2 (2026-12-13): **EDI gửi thật** — migration `20261213000002_edi_transfer` (bảng `edi_settings` / `edi_files`, RPC tạo / gửi lại / SFTP / tự động; máy chủ: `edi_system_create_file` / `edi_claim_due` / `edi_record_result`; mỗi lượt chỉ 1 file kiểm ở database), pgTAP 0051; Edge Function **`edi-send`** (mỗi 5 phút — xx:00 tạo file, upload SFTP `npm:ssh2-sftp-client`, thử lại, action `test` = Thử kết nối); `npm run build:edge` đóng gói bộ CODECO của app cho máy chủ (test chặn bundle cũ). App: tải file / thiết lập từ database, Làm mới, Thử kết nối. Script reset thêm `edi_files`.
- Vai trò `QUOTATION` (Bộ phận Báo giá) và nhân sự mẫu.
- Menu **Xe nâng → Đảo chuyển** (CR-01): tìm / lọc SIZE, TIẾN ĐỘ; lưu lịch sử ĐẢO CHUYỂN.
- **Tồn vỏ**: SỬA VỊ TRÍ hành chính, KHÓA / MỞ KHÓA container có ghi chú bắt buộc, biểu tượng khóa, vị trí chưa chính thức hiển thị `-` (CR-02).
- Menu **Văn phòng → Phiếu thu** (CR-04): tra cứu có lọc và phân trang; Kế toán tạo phiếu thu TTT (Tiền mặt / Chuyển khoản API QR); mã `PT-YYYY-NNNNNN`.
- Giao dịch thu tiền và phiếu thu tách khỏi chứng từ; chuyển khoản chờ ngân hàng xác nhận, chống xử lý lặp; nút giả lập ngân hàng chỉ ở chế độ Demo.
- **Cấp vỏ** (CR-05): theo dõi booking (đếm đã cấp, mở danh sách), SỐ XE + SĐT LÁI XE, CHI PHÍ + thanh toán tại Văn phòng như Hạ vỏ, bộ lọc Hãng tàu–Size–Type–Trạng thái, cột Phân loại đóng hàng, cho phép cấp DAMAGE.
- Mã hồ sơ `IN-YYMMDD-NNN` / `OUT-YYMMDD-NNN` do hệ thống cấp (CR-07); hồ sơ cấp vỏ xem được cả khi container đã OUT.
- **Báo cáo** (CR-08): Cấp vỏ, Nhập tàu, Xuất tàu (tra cứu bắt buộc lọc, phân trang), Tổng hợp xuất Excel 5 sheet.
- Menu mới có icon, nhóm thu gọn / mở rộng, thu thành thanh icon, ngăn kéo trên điện thoại, hiển thị theo quyền (CR-06, CR-09); Danh mục chung tách mục con trên menu.
- `AGENTS.md`, `CLAUDE.md`, `.claude/settings.json` (harness cho AI agent).
- 34 test tự động (nghiệp vụ + smoke render UI).

### Changed
- Hạ vỏ: `ĐẠI DIỆN KHÁCH HÀNG` → `SĐT LÁI XE` (giữ trường Khách hàng); tiêu đề `CHI PHÍ (ĐÃ BAO GỒM VAT)`; bỏ phần giải thích dài; chi phí chỉ từ biểu giá.
- TTS ghi nhận là công nợ (`DEFERRED`), không còn ghi là đã thanh toán; dữ liệu demo cũ được quy đổi tự động.
- Container có yêu cầu vệ sinh chỉ vào hàng chờ Xe nâng hạ vỏ sau khi vệ sinh xong (CR-03).
- Quyền: Vệ sinh và Xe nâng thêm Văn phòng; Báo giá chỉ `QUOTATION`; Sửa chữa chỉ `REPAIR_STAFF`; ghi chú tồn vỏ chỉ Văn phòng / Quản lý.
- Xe nâng Chờ cấp vỏ chỉ xác nhận OUT; không còn tự ghi phí 0đ / TTS.
- Hồ sơ container bố trí lại nhóm A/B/C và 2 cột cho từng bộ phận (CR-07).
- Mỗi lượt lưu bãi là một bản ghi riêng; lượt đã OUT được giữ lại.
- Nhập tàu / Xuất tàu thành màn hình chờ (không ghi dữ liệu) theo DEC-038.

### Fixed
- `npm run build` lỗi TypeScript ở `ReportsWorkspace` (`releaseBookings`).
- Container đã OUT có thể bị "giải phóng" về tồn bãi.
- Hồ sơ Hạ vỏ đã hủy vẫn có thể GATE IN OK; hai hồ sơ đang mở cho cùng số container.
- Lập lệnh cấp vỏ tự tạo booking với số lượng gán cứng 5.
- Danh sách cấp vỏ hiển thị container còn chờ vệ sinh.
- Mã hồ sơ / phiếu sinh theo số lượng bản ghi hoặc `Date.now()` có thể trùng.
- Phí Hạ vỏ gán cứng 1.150.000 / 850.000đ; dữ liệu "giả" dự phòng trong hồ sơ.
- Xóa Block đang có container tồn bãi.

### Removed
- Menu HẠ SỬA CHỮA, HẠ KỆ GIÁM ĐỊNH (thay bằng Đảo chuyển); ba mục báo cáo TỒN VỎ / HẠ VỎ / CẤP VỎ.
- 5 file giao diện không được sử dụng: `BookingGateOutFeature`, `GateInFeature`, `PaymentsFeature`, `ServicesFeature`, `ReportsAuditFeature`.

### Added (bổ sung 2026-10-22)
- Giờ công sửa chữa (Báo giá), danh mục Tổ sửa chữa, chọn tổ + nhân viên khi hoàn tất sửa chữa, báo cáo Sửa chữa chi tiết, số xe + SĐT lái xe ở Xe nâng – Chờ cấp vỏ, bỏ nhãn "Mới nhất" ở Giám định (DEC-041 → 044).

### Added (bổ sung 2026-10-22, đợt 3)
- Báo cáo Hạ vỏ; Danh mục USER - PHÂN QUYỀN; vai trò QC SỬA CHỮA; menu giới hạn theo vai trò; đổi nhãn Danh mục Container / Sửa chữa (DEC-045, DEC-046).

### Changed (bổ sung 2026-10-22, đợt 4)
- Bỏ vai trò Kế toán (Văn phòng tạo phiếu thu TTT, xác nhận tiền mặt); gộp nhân viên cổng / hiện trường vào Giám định; dữ liệu cũ tự quy đổi (DEC-047).
- Sửa chữa hoàn tất → Chờ nghiệm thu; thêm menu QC sửa chữa → Chờ nghiệm thu, QC nghiệm thu đạt → AV (DEC-047).
- Danh mục Sửa chữa: thêm user Sửa chữa có sẵn vào tổ (DEC-048).

### Changed (bổ sung 2026-10-22, đợt 5)
- Bỏ vai trò và menu QC Sửa chữa — Sửa chữa hoàn tất chuyển AV (DEC-049).
- Xe nâng → Đảo chuyển tối ưu cho điện thoại.
- Giám định → Hạ vỏ: tiêu đề đơn giản đồng bộ các màn mobile.
- Kiểm thử: 42/42 test pass, build PASS.

### Pending
- Database Supabase (viết lại migration, RPC, RLS, pgTAP) — kiểm tra quyền và khóa container ở database.
- Câu hỏi còn mở: OPEN-001, 002, 003, 005, 006, 008; Q-034 (định dạng Excel). Xem `devs/PROGRESS.md` mục A.

## [0.3.0] — 2026-10-21

### Added
- DEC-240 giai đoạn 2 (2026-12-13): **EDI gửi thật** — migration `20261213000002_edi_transfer` (bảng `edi_settings` / `edi_files`, RPC tạo / gửi lại / SFTP / tự động; máy chủ: `edi_system_create_file` / `edi_claim_due` / `edi_record_result`; mỗi lượt chỉ 1 file kiểm ở database), pgTAP 0051; Edge Function **`edi-send`** (mỗi 5 phút — xx:00 tạo file, upload SFTP `npm:ssh2-sftp-client`, thử lại, action `test` = Thử kết nối); `npm run build:edge` đóng gói bộ CODECO của app cho máy chủ (test chặn bundle cũ). App: tải file / thiết lập từ database, Làm mới, Thử kết nối. Script reset thêm `edi_files`.
- Khởi tạo cấu trúc mã nguồn ứng dụng ERP MATRAN DEPOT (`React + TypeScript + Vite + Tailwind CSS`) theo `PROJECT_STRUCTURE.md`.
- Tạo SQL migration `supabase/migrations/20261021000001_init_matran_depot_schema.sql` định nghĩa toàn bộ bảng, ràng buộc toàn vẹn, Row Level Security (RLS) và các hàm RPC nguyên tử.
- Xây dựng đầy đủ các phân hệ nghiệp vụ: Gate In (Cổng/Hiện trường & Văn phòng), Quản lý Tồn bãi & Xe nâng (cấp `Block` và chi tiết `Bay/Row/Tier`, Tạm giữ/Khóa xuất), Dịch vụ kỹ thuật (Vệ sinh, Giám định, Sửa chữa M&R), Booking & Cấp container (khóa phân bổ chống cấp trùng), Gate Out (kiểm tra 5 điều kiện bắt buộc), Tài chính & Thanh toán (`TTT` Phiếu thu mẹ + QR code trừ dần, `TTS` ghi chú chứng từ, `TTTT` Chuyển khoản API & Tiền mặt), Báo cáo & Nhật ký kiểm toán.

### Changed
- Cập nhật `DECISIONS.md` và `BUSINESS_WORKFLOWS.md` với quy tắc 3 loại thanh toán (`TTT`, `TTS`, `TTTT`), thẩm quyền xác nhận khoản thu của nhân viên tác nghiệp văn phòng, luồng chuyển tiếp sau `GATE IN OK` và xác nhận bộ công nghệ triển khai (`DEC-010` → `DEC-013`, `DEC-017`).
- Bổ sung hoàn chỉnh mục 12 trong `API_RPC_CONTRACT.md`.

## [0.2.0] — 2026-10-20

### Changed
- Cập nhật `DECISIONS.md` (`DEC-001`, `DEC-002`, `DEC-004`, `DEC-005`, `DEC-007`), bổ sung quyết định đã xác nhận (`DEC-014`, `DEC-015`, `DEC-016`) và làm rõ các mục còn mở (`OPEN-001`, `OPEN-002`, `OPEN-003`).
- Cập nhật `BUSINESS_WORKFLOWS.md` với luồng Gate In chi tiết, các hoạt động phát sinh khi lưu bãi, quy tắc vị trí cấp `Block` và chi tiết `Bay/Row/Tier`, các trường hợp ra khỏi bãi và 5 điều kiện kiểm tra trước khi xuất container.
- Cập nhật `DATABASE_CONTRACT.md` để phản ánh các trường dữ liệu Gate In đã xác nhận (nhóm hiện trường và nhóm văn phòng), trạng thái `GATE IN OK`, trạng thái tạm giữ/khóa xuất và quy tắc vị trí cấp `Block` không độc quyền.
- Cập nhật `OPEN_QUESTIONS.md` để ghi nhận các phần đã xác nhận ở `Q-001`, `Q-002`, `Q-006`, `Q-007`, `Q-014` và bổ sung `Q-030` (bộ phận tiếp theo sau `GATE IN OK`), `Q-031` (thẩm quyền tạm giữ/khóa xuất).

### Business Rules
- Phạm vi hệ thống quản lý container rỗng xuyên suốt thời gian ở bãi.
- Các trường hợp vào bãi đã xác nhận: Khách hàng trả container rỗng về bãi theo lệnh hãng tàu; và `NHẬP TÀU` (bãi tổ chức xe kéo vận chuyển số lượng lớn từ cảng về — module riêng xây dựng sau). Không tự bổ sung loại tiếp nhận khác khi chưa xác nhận.
- Các trường hợp ra khỏi bãi đã xác nhận: `CẤP VỎ` cho khách hàng/xe khách theo lệnh hãng tàu; `XUẤT TÀU` (bãi tổ chức xe kéo đưa container ra cảng); và trả container cho hãng tàu/đơn vị khác theo lệnh riêng.
- Các hoạt động phát sinh tại bãi gồm lưu bãi, giám định, vệ sinh, sửa chữa, di chuyển/đảo chuyển, tạm giữ/khóa xuất, xử lý chứng từ/lệnh hãng tàu; không mặc định mọi container đều phải thực hiện tất cả dịch vụ.
- Điều kiện trước khi xuất container: có lệnh cấp/lệnh xuất hợp lệ, không bị tạm giữ/khóa xuất, đúng số container được phép xuất, đã thanh toán phí bắt buộc, hoàn tất chứng từ và thủ tục.
- Luồng Gate In: Hiện trường chụp ảnh cửa container rõ số cont và ghi nhận Phân loại (`DAMAGE`, `AV`), Phân loại đóng hàng (`M`, `K`, `E`), Tình trạng vệ sinh (`KHÔNG VỆ SINH`, `QUÉT`, `RỬA NƯỚC`, `VỆ SINH CÔNG NGHIỆP`, `NHỔ ĐINH`, `BÓC TEM`); Văn phòng kiểm tra lệnh/chứng từ, bổ sung `SỐ CONTAINER`, `SIZE`, `TYPE`, `SỐ XE`, `ĐẠI DIỆN KHÁCH HÀNG` và tạo thanh toán; chỉ khi thanh toán thành công mới cập nhật `GATE IN OK` và chuyển tiếp cho bộ phận tiếp theo (chưa tự kết luận bộ phận tiếp theo).
- Vị trí container: Hỗ trợ ghi nhận vị trí ở cấp `Block` khi chưa có `Bay/Row/Tier` (`Block` không độc quyền cho một container); khi bổ sung vị trí chi tiết hơn thì cập nhật vị trí hiện tại và lưu lịch sử.

### Pending
- Xác nhận bộ phận tiếp theo và quy tắc điều phối sau `GATE IN OK`.
- Chốt danh mục cấu hình `Block`, `Bay/Row/Tier` và sức chứa chi tiết.
- Chốt danh mục trạng thái đầy đủ của container và từng nghiệp vụ.
- Chốt ma trận phân quyền chính thức và thẩm quyền tạm giữ/khóa xuất.
- Chốt biểu phí, chính sách thu trước/thu sau/công nợ và quy tắc xử lý ngoại lệ.

## [0.1.0] — 2026-10-20

### Added
- DEC-240 giai đoạn 2 (2026-12-13): **EDI gửi thật** — migration `20261213000002_edi_transfer` (bảng `edi_settings` / `edi_files`, RPC tạo / gửi lại / SFTP / tự động; máy chủ: `edi_system_create_file` / `edi_claim_due` / `edi_record_result`; mỗi lượt chỉ 1 file kiểm ở database), pgTAP 0051; Edge Function **`edi-send`** (mỗi 5 phút — xx:00 tạo file, upload SFTP `npm:ssh2-sftp-client`, thử lại, action `test` = Thử kết nối); `npm run build:edge` đóng gói bộ CODECO của app cho máy chủ (test chặn bundle cũ). App: tải file / thiết lập từ database, Làm mới, Thử kết nối. Script reset thêm `edi_files`.
- Tạo tài liệu đặc tả tổng thể dự án trong `MASTER_SPEC.md`.
- Xây dựng tài liệu quy trình nghiệp vụ trong `BUSINESS_WORKFLOWS.md`.
- Xây dựng ma trận vai trò và quyền dự kiến trong `ROLE_PERMISSION_MATRIX.md`.
- Xác định các nhóm dữ liệu và nguyên tắc toàn vẹn trong `DATABASE_CONTRACT.md`.
- Xác định nguyên tắc API/RPC trong `API_RPC_CONTRACT.md`.
- Xây dựng bộ kiểm thử nghiệm thu ban đầu trong `ACCEPTANCE_TESTS.md`.
- Ghi nhận các quyết định và vấn đề chưa chốt trong `DECISIONS.md`.

### Business Rules
- Phạm vi hệ thống là quản lý container rỗng.
- Phí Gate In phải được thanh toán trước khi hoàn tất Gate In.
- Phân biệt tạo giao dịch thanh toán với xác nhận thanh toán thành công.
- Mỗi container đang ở trong bãi có một vị trí hiện tại; lịch sử vị trí phải được lưu.
- Container được khóa cấp khi đã chọn và xác nhận gắn với lượt cấp cụ thể.
- Chủ container, khách yêu cầu dịch vụ, bên chịu phí và người thanh toán có thể khác nhau.

### Pending
- Chốt danh sách loại Gate In.
- Chốt mô hình vị trí bãi.
- Chốt trạng thái của container và các lượt nghiệp vụ.
- Chốt ma trận quyền chính thức.
- Chốt chính sách phí và xử lý ngoại lệ.
- Chốt công nghệ triển khai trước khi bắt đầu viết code và SQL.

## Quy tắc cập nhật

- Ghi lại những thay đổi quan trọng, không cần ghi từng dòng code nhỏ.
- Mỗi phiên bản cần có ngày cập nhật.
- Phân loại thay đổi thành `Added`, `Changed`, `Fixed`, `Removed` hoặc `Pending`.
- Không ghi một đề xuất chưa được duyệt thành quyết định chính thức.
