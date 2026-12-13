# MATRAN DEPOT — ROLE & PERMISSION MATRIX

## 1. Mục đích

Xác định vai trò nhân sự và nguyên tắc phân quyền cho toàn bộ ERP MATRAN DEPOT.

Đây là bản phân quyền dự kiến. Quyền chính thức phải được người phụ trách nghiệp vụ xác nhận trước khi triển khai.

## 2. Danh sách vai trò dự kiến

| Mã vai trò | Tên vai trò | Phạm vi công việc |
|---|---|---|
| ADMIN | Quản trị hệ thống | Cấu hình, tài khoản, phân quyền và quản trị kỹ thuật |
| MANAGER | Quản lý bãi | Giám sát vận hành, xử lý ngoại lệ và phê duyệt theo thẩm quyền |
| OFFICE | Nhân viên văn phòng | Hồ sơ container, booking và điều phối nghiệp vụ |
| ~~GATE_STAFF~~ | (Đã bỏ — DEC-047) | Gộp vào INSPECTOR |
| ~~YARD_STAFF~~ | (Đã bỏ — DEC-047) | Gộp vào INSPECTOR |
| FORKLIFT | Nhân viên xe nâng | Nhận lệnh và xác nhận thao tác di chuyển container |
| CLEANING | Nhân viên vệ sinh | Thực hiện và cập nhật kết quả vệ sinh |
| INSPECTOR | Nhân viên giám định | Giám định Hạ vỏ (chụp ảnh, phân loại, vệ sinh, AGE) |
| QUOTATION | Bộ phận Báo giá | Báo giá container DAMAGE (DEC-026) — bổ sung 2026-10-22 |
| ~~REPAIR_QC~~ | (Đã bỏ — DEC-049) | Gộp vào REPAIR_STAFF |
| REPAIR_STAFF | Nhân viên sửa chữa | Thực hiện và cập nhật công việc M&R |
| ~~ACCOUNTANT~~ | (Đã bỏ — DEC-047) | Quyền chuyển sang OFFICE |

## 2A. Quyền thao tác đang áp dụng trong code (2026-10-22)

Nguồn duy nhất trong code: `src/services/permissions.ts` (`PERMISSIONS`, `MENU_ACCESS`). `ADMIN` có toàn quyền. Ở chế độ Supabase, cùng ma trận này phải được kiểm tra trong RPC/RLS.

| Thao tác | Vai trò được phép | Căn cứ |
|---|---|---|
| Giám định Hạ vỏ | INSPECTOR, MANAGER | DEC-020 |
| Giám định → Cấp vỏ: chụp ảnh cấp vỏ cont MSK (`GATE_IN_FIELD`, menu `GD_CAP_VO`) | INSPECTOR, MANAGER | DEC-198 |
| Xóa hồ sơ hạ vỏ (Văn phòng chưa thao tác) | INSPECTOR, MANAGER | DEC-059 |
| Văn phòng Hạ vỏ (bổ sung hồ sơ, lập chi phí) | OFFICE, MANAGER | DEC-022 |
| Xác nhận thanh toán Hạ vỏ / Cấp vỏ | OFFICE, MANAGER | DEC-004, DEC-047 |
| Hoàn tất vệ sinh | CLEANING, OFFICE | DEC-035 |
| Xe nâng hạ vỏ, đảo chuyển | FORKLIFT, OFFICE, MANAGER | DEC-035, DEC-036 |
| Báo giá (remark + giờ công) | QUOTATION | DEC-026, DEC-035, DEC-041 |
| Hoàn tất sửa chữa (chọn tổ + nhân viên) | REPAIR_STAFF | DEC-035, DEC-043 |
| Thêm user Sửa chữa vào tổ | ADMIN | DEC-048 |
| Sửa vị trí hành chính | OFFICE, MANAGER | DEC-036 |
| Khóa / mở khóa container | OFFICE, MANAGER | DEC-017, DEC-030 |
| Ghi chú tồn vỏ | OFFICE, MANAGER | DEC-029 |
| Lập / hủy lệnh cấp vỏ | OFFICE, MANAGER | DEC-033 |
| Xe nâng xác nhận OUT | FORKLIFT, OFFICE, MANAGER | DEC-015 |
| Xem PHIẾU THU | OFFICE, MANAGER, ACCOUNTANT | DEC-032, DEC-047, DEC-111 |
| Cập nhật ĐÃ XHD (sau khi xuất hóa đơn trên MISA) | ACCOUNTANT (`INVOICE_ISSUE`) | DEC-111 |
| Gửi / sửa yêu cầu xuất hóa đơn (trang `#/hoa-don`) | Khách hàng — không đăng nhập, cần mã bảo mật 12 ký tự trên phiếu thu | DEC-111 |
| Tạo phiếu thu TTT, xác nhận tiền mặt TTT | OFFICE | DEC-047 |
| Báo cáo Tổng hợp, cột chi phí trong báo cáo | OFFICE, MANAGER | Mục 5 (dữ liệu tài chính) |
| Điều hành → **EDI Maersk** (`DH_EDI`) — danh sách file: xem / tạo / gửi lại | OFFICE, MANAGER (+ Admin) | DEC-232, DEC-243 |
| Cài đặt chung → **EDI hãng tàu** (`DM_EDI`) — chạy thử, SFTP, tự động gửi | ADMIN | DEC-243 |
| Điều hành → **Trả chứng từ** (`VP_TRA_CHUNG_TU`, chuyển từ Văn phòng — quyền giữ nguyên) | OFFICE, MANAGER (+ Admin) | DEC-243 |
| Báo cáo Văn phòng → tab **Công nợ TTS** (`BC_CONG_NO`) + **Đối soát tiền** (`BC_DOI_SOAT`) — `REPORT_FINANCE` | OFFICE, MANAGER (+ Admin) | DEC-230 |
| Báo cáo **Giám định → Chi tiết** | INSPECTOR, OFFICE, MANAGER | DEC-179 |
| Báo cáo **Văn phòng → Hạ vỏ / Cấp vỏ / Xuất vỏ / Nhập vỏ** | OFFICE, MANAGER | DEC-179 |
| Báo cáo **Vệ sinh → Chi tiết** | CLEANING, OFFICE, MANAGER | DEC-179 |
| Báo cáo **Xe nâng → Chi tiết** | FORKLIFT, OFFICE, MANAGER | DEC-179 |
| Báo cáo **Sửa chữa → Chi tiết / Sản lượng sửa chữa** (gồm lương sản phẩm của cả bộ phận) | REPAIR_STAFF, OFFICE, MANAGER | DEC-179 |
| Menu Báo cáo → mục bộ phận (`BC_BP_GIAM_DINH` / `VAN_PHONG` / `VE_SINH` / `XE_NANG` / `SUA_CHUA`); tab báo cáo con theo quyền từng báo cáo ở trên (Tổng hợp, Công nợ TTS, Đối soát tiền là tab của Văn phòng: OFFICE, MANAGER) | như báo cáo của bộ phận | DEC-180 |
| Giả lập ngân hàng (chỉ Demo) | OFFICE, MANAGER | DEC-039 |
| Cấu hình Danh mục chung (kể cả tổ sửa chữa, công ty, phân loại đóng hàng, hãng ưu tiên — menu `DM_PHAN_LOAI` xem: khối Văn phòng) | ADMIN | DEC-028, DEC-042, DEC-062, DEC-166 |
| In / in lại phiếu thu (đếm số lần in) | OFFICE, MANAGER | DEC-063 |
| Khóa / mở khóa, ghi chú hàng loạt ở Tồn vỏ | OFFICE, MANAGER | DEC-067 |
| Màn Điều hành (`DIEU_HANH` — chỉ xem các lượt đang mở theo bước chờ) | OFFICE, MANAGER (Admin thấy tất cả) | 2026-12-05 |
| Lập / sửa thông tin / thêm cont / bỏ cont chờ / xóa (chưa tác nghiệp) / duyệt danh sách NHẬP TÀU, XUẤT TÀU — chỉ khi chưa duyệt | OFFICE, MANAGER (`VESSEL_LIST_MANAGE`) | DEC-069, DEC-070 |
| Giám định NHẬP TÀU (xác nhận cont về) | INSPECTOR, MANAGER (`VESSEL_IMPORT_INSPECT`) | DEC-069 |
| Tác nghiệp XUẤT TÀU (gán xe, OUT) | INSPECTOR, FORKLIFT, MANAGER (`VESSEL_EXPORT_EXECUTE`) | DEC-069 |
| Lái xe đăng ký / hủy đăng ký xe nhận cont NHẬP TÀU (chỉ xe Admin gán) — menu Lái xe → Nhập tàu | DRIVER (`VESSEL_TRUCK_REGISTER`) | DEC-236 |
| Gán xe (đầu kéo / rơ moóc) cho Lái xe — User - Role | ADMIN | DEC-236 |
| EDI hãng tàu: xem / tạo file / gửi lại | OFFICE, MANAGER (`EDI_MANAGE`) | DEC-240 |
| EDI: thiết lập SFTP + tự động gửi | ADMIN | DEC-240 |
| Vệ sinh / Xe nâng hạ cont NHẬP TÀU | như Chờ vệ sinh / Chờ hạ vỏ (`CLEANING_COMPLETE`, `FORKLIFT_OPS`) | DEC-069 |
| Menu: Giám định → Nhập tàu, Xuất tàu; Xe nâng → Nhập tàu, Xuất tàu (mobile). Vệ sinh không có menu Nhập tàu (dùng Chờ vệ sinh) | theo `MENU_ACCESS` | DEC-069, DEC-070 |
| Quản lý User - Role | ADMIN | DEC-045, DEC-144 |
| Thông tin chi tiết nhân viên (giới tính, CCCD, năm sinh, quê quán, phòng ban) — sửa | ADMIN | DEC-191 |
| Thông tin chi tiết nhân viên — xem | ADMIN (mọi người) + chính nhân viên (của mình) | DEC-191 |
| Cài đặt chung → Database (sức khỏe database, giới hạn dung lượng) | ADMIN | DEC-189 |
| Cài đặt chung → **Mẫu in** (`DM_MAU_IN`) — khổ K80 / A5 / A4 từng loại phiếu | ADMIN | DEC-242 |
| Cài đặt chung → EDI hãng tàu (chạy thử CODECO, SFTP, tự động gửi) | ADMIN | DEC-197, DEC-243 |
| Gửi góp ý, xem góp ý của chính mình | Mọi người dùng đang hoạt động | DEC-120 |
| Báo cáo → Góp ý: xem, lọc, Excel, cập nhật trạng thái + phản hồi | ADMIN (`FEEDBACK_MANAGE`) | DEC-120 |
| Hiển thị menu | Theo `MENU_ACCESS`: mỗi vai trò chỉ thấy màn của mình. Kế toán chỉ thấy Văn phòng → Phiếu thu | DEC-045, DEC-111 |

## 3. Quy ước quyền

- VIEW: Xem dữ liệu.
- CREATE: Tạo bản ghi hoặc yêu cầu.
- UPDATE: Sửa dữ liệu trong phạm vi được phép.
- CONFIRM: Xác nhận một bước nghiệp vụ.
- APPROVE: Phê duyệt theo thẩm quyền.
- CANCEL: Hủy nghiệp vụ theo quy trình.
- MANAGE: Quản lý cấu hình hoặc tài nguyên được giao.

Có quyền xem không đồng nghĩa với có quyền sửa hoặc xác nhận.

## 4. Ma trận quyền dự kiến (bản tham khảo ban đầu — đã được thay bởi mục 2A và DEC-045, DEC-047)

| Nghiệp vụ | ADMIN | MANAGER | OFFICE | GATE_STAFF | YARD_STAFF | FORKLIFT | CLEANING | INSPECTOR | REPAIR_STAFF | ACCOUNTANT |
|---|---|---|---|---|---|---|---|---|---|---|
| Quản lý tài khoản, quyền | MANAGE | VIEW | - | - | - | - | - | - | - | - |
| Danh mục và cấu hình bãi | MANAGE | APPROVE | VIEW | - | VIEW | VIEW | - | - | - | - |
| Hồ sơ container | MANAGE | VIEW | UPDATE | VIEW | UPDATE | VIEW | VIEW | VIEW | VIEW | VIEW |
| Gate In | MANAGE | APPROVE | UPDATE | CONFIRM | CONFIRM | - | - | - | - | VIEW |
| Tồn bãi và vị trí | MANAGE | APPROVE | VIEW | VIEW | UPDATE | CONFIRM | - | VIEW | VIEW | - |
| Booking và cấp container | MANAGE | APPROVE | UPDATE | VIEW | VIEW | VIEW | - | - | - | VIEW |
| Vệ sinh | MANAGE | APPROVE | VIEW | - | VIEW | - | UPDATE | VIEW | - | VIEW |
| Giám định | MANAGE | APPROVE | VIEW | - | VIEW | - | - | UPDATE | VIEW | VIEW |
| Sửa chữa M&R | MANAGE | APPROVE | VIEW | - | VIEW | - | - | VIEW | UPDATE | VIEW |
| Gate Out | MANAGE | APPROVE | UPDATE | CONFIRM | CONFIRM | CONFIRM | - | - | - | VIEW |
| Phí và khoản phải thu | MANAGE | VIEW | VIEW | - | - | - | - | - | - | UPDATE |
| Thanh toán và đối soát | MANAGE | VIEW | VIEW | - | - | - | - | - | - | UPDATE |
| Báo cáo vận hành | MANAGE | VIEW | VIEW | VIEW | VIEW | VIEW | VIEW | VIEW | VIEW | VIEW |
| Nhật ký kiểm toán | MANAGE | VIEW | - | - | - | - | - | - | - | - |

Dấu `-` nghĩa là chưa đề xuất cấp quyền.

Ma trận trên là bản nháp để thảo luận, không phải cấu hình quyền có thể đưa thẳng vào production.

## 5. Nguyên tắc bảo mật

- Mặc định không cấp quyền nếu chưa được phê duyệt.
- Mỗi người dùng phải được xác thực.
- Phân quyền được kiểm tra tại backend và database.
- Dữ liệu nhạy cảm về tài chính chỉ hiển thị cho người có thẩm quyền.
- Nhân viên chỉ được xác nhận công việc thuộc phạm vi được giao.
- Không cho phép tự phê duyệt giao dịch nếu quy trình yêu cầu người phê duyệt khác.
- Không cho phép sửa hoặc xóa nhật ký kiểm toán thông qua giao diện thông thường.
- Các hành động quan trọng phải lưu người thực hiện và thời điểm thực hiện.

## 6. Các quyết định cần xác nhận

- Có cần tách người tạo và người phê duyệt không?
- Nhân viên văn phòng có được sửa số container sau khi Gate In xác nhận không?
- Ai được xác nhận thanh toán thủ công?
- Ai được hủy Gate In hoặc Gate Out?
- Ai được điều chỉnh vị trí container ngoài quy trình xe nâng?
- Ai được duyệt dự toán và nghiệm thu sửa chữa?
- Quản lý có được quyền xem và điều chỉnh toàn bộ dữ liệu tài chính không?

## 7. Trạng thái

- Danh sách vai trò: 11 vai trò đã xác nhận (DEC-017, DEC-026).
- Quyền thao tác: mục 2A đã áp dụng ở tầng nghiệp vụ chế độ Demo; ma trận mục 4 vẫn là bản tham khảo cho các phân hệ chưa làm.
- Quy tắc phân tách nhiệm vụ: không tách người làm / người duyệt cho Vệ sinh, Xe nâng, Báo giá, Sửa chữa (DEC-035); các thao tác khác chưa chốt.
- Cấu hình RLS và quyền backend Supabase: chưa triển khai (migration 0001 là bản nháp, sẽ viết lại).

## Tài khoản & đăng nhập (DEC-143) — áp dụng ở GĐ 4, bản Demo chưa có đăng nhập

- Chỉ **Admin** tạo tài khoản, gán vai trò, khóa / mở khóa, **đặt lại mật khẩu** (về 123456).
- Mọi người dùng: đăng nhập, **tự đổi mật khẩu**, đăng xuất. Lần đăng nhập đầu (hoặc sau khi đặt lại) bắt buộc đổi mật khẩu (độ dài tùy ý, không được dùng 123456 — DEC-144).
