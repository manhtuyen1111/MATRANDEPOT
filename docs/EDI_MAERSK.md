# EDI hãng tàu — MAERSK (CODECO)

> **Cài đặt & vận hành gửi thật (DEC-240): `docs/EDI_SEND_SETUP.md`** — checklist việc còn lại, xử lý sự cố.

> Trạng thái: **ĐANG THU THẬP DỮ LIỆU** (OPEN-009). Chưa viết code gửi EDI. Tài liệu này ghi những gì đã biết từ file mẫu của app cũ (ERPVINASHIP) + thiết kế đề xuất. Khi đủ thông tin ở mục 9 → chốt DEC, rồi mới làm.
>
> Liên quan: `DECISIONS.md` (DEC-027 / 033 / 034 cấp vỏ, DEC-069 nhập / xuất tàu, DEC-166 phân loại đóng hàng, DEC-185 / 192 đổi container, **DEC-194 Release for sale**), `BUSINESS_WORKFLOWS.md`, `DATABASE_SCHEMA.md`, `DATABASE_PLATFORM_ADVICE.md`, `OPEN_QUESTIONS.md` (Q-046 → Q-055).

## 1. Mục tiêu

- Mỗi lần container **vào / ra bãi** của hãng **MSK (Maersk)**, hệ thống tự gửi báo cáo **CODECO** cho Maersk — thay việc ERPVINASHIP đang làm.
- Gửi qua **1 trong 2 kênh**: **SFTP** hoặc **Gmail** (đính kèm file). Kênh cấu hình được, không sửa code.
- Theo dõi được: file nào gửi lúc nào, gồm cont nào, thành công / lỗi, gửi lại được; cảnh báo trước khi trễ / lỗi.

## 2. App cũ đang làm gì (từ file mẫu 30/10/2026)

- Mỗi **giờ :00** tạo 1 file `yyyyMMddHHmm.txt` (VD `202610300400.txt`) chứa các lượt ra / vào **trong giờ trước đó** (file 04:00 chứa lượt 03:02 → 03:59).
- Tải file lên FTP (log: `Thời gian UPLOAD FTP: 30/10/2026 04:00 file đính kèm: D:\ERPVINASHIP\Debug\EDI_MSK\202610300400.txt`).
- File 00:00 → 03:00 có trong log nhưng **chưa có mẫu** (chưa rõ giờ không có cont thì có gửi file rỗng không — Q-049).

## 3. Cấu trúc file (UN/EDIFACT D.95B — CODECO, ITG14 của Maersk)

Mỗi file = 1 phong bì (`UNB … UNZ`); mỗi container = 1 tin (`UNH … UNT`).

```
UNB+UNOA:1+VNHPHVI+MAEU+261030:0400+202610300400'      ← phong bì: bãi gửi → Maersk, ngày giờ, mã tham chiếu = tên file
UNH+1+CODECO:D:95B:UN:ITG14'                              ← tin số 1, loại CODECO
BGM+36+202610300400-1'                                    ← 36 = GATE-OUT (34 = GATE-IN); mã tin = mã file + số thứ tự
NAD+CF+MSK'                                               ← hãng tàu
GID+1'
EQD+CN+SUDU7780021+2200:102:5++2+4'                       ← số cont, mã ISO size/type, 2 = xuất khẩu (chỉ gate-out), 4 = rỗng
RFF+BN:280453398'                                         ← gate-out: SỐ BOOKING; gate-in: GRADE + chữ (GRADED / GRADEK / GRADEM)
DTM+7:202610300351:203'                                   ← giờ thực tế (yyyyMMddHHmm)
LOC+165+VNHPHVI:139:6+HPHVI:TER:ZZZ'                      ← mã bãi (cố định)
DAM+1+2'                                                  ← chỉ gate-in: 2 (đi với GRADED) / 6 (đi với GRADEK, GRADEM)
TDT+1++3++HPHTRK:172:20'                                  ← đường bộ, mã xe chung (không có biển số)
CNT+16:1'                                                 ← 1 container
UNT+11+1'                                                 ← số dòng của tin (11 gate-out / 12 gate-in), số tin
UNZ+15+202610300400'                                      ← tổng số tin trong file
```

### 3.1 Bảng ánh xạ sang dữ liệu MATRAN DEPOT

| Dòng EDI | Gate-in (BGM 34) | Gate-out (BGM 36) | Lấy từ hệ thống | Đã chắc? |
|---|---|---|---|---|
| `NAD+CF` | MSK | MSK | Hãng tàu của cont (Danh mục, mã MSK) | ✓ |
| `EQD` số cont | ✓ | ✓ | `containerNo` | ✓ |
| `EQD` size/type | 2200 / 4200 / 4500 | 2200 / 4200 / 4500 | `size` + `type` → bảng mã (mục 3.5) | ✓ (20DC / 40DC / 40HC / 45HC) |
| `EQD` …`++2` | không có | có (xuất khẩu) | cố định theo loại tin | ✓ |
| `RFF+BN` | `GRADE` + hạng | số booking | gate-in: hạng vỏ (Q-048); gate-out: `bookingNo` lệnh Cấp vỏ | gate-out ✓ |
| `DTM+7` | giờ vào | giờ ra | gate-in: giờ GATE IN OK? / Xe nâng hạ? (Q-051); gate-out: giờ Xe nâng cấp (`confirmedAt`) | chưa |
| `DAM+1+…` | 2 / 6 | không có | DAMAGE / AV? (Q-048) | chưa |
| `LOC`, `TDT`, mã gửi `VNHPHVI`, mã nhận `MAEU` | cố định | cố định | cấu hình EDI của hãng | ✓ (lấy từ mẫu) |

### 3.2 Ghi nhận từ dữ liệu mẫu

- Có cont **hạ rồi cấp ra ngay**: MRSU6421317 hạ 05:21 → cấp 05:22 (cùng file 06:00); TRHU4951840 hạ 05:57 (file 06:00) → cấp 06:03 (file 07:00); MRSU3056416 hạ 03:44 → cấp 07:04. → Trong 1 file, **gate-in phải đứng trước gate-out** của cùng cont; giữa 2 file thì theo giờ.
- Số tin mỗi giờ: 4 → 16; một ngày cỡ 100–300 tin — nhẹ, không cần lo tải.

### 3.3 Release for sale (cấp sale) — từ file mẫu `202610291500.txt` (người dùng gửi 2026-10-30, cont PONU1771369)

```
BGM+36+202610291500-2'                     ← vẫn là GATE-OUT (36)
NAD+CF+MSK'
GID+1'
EQD+CN+PONU1771369+4200:102:5++8+4'        ← khác cấp thường: trạng thái 8 (cấp thường = 2), 4 = rỗng
RFF+BN:SALEO26VN51'                        ← ô BOOKING ghi SALE CODE (cấp thường = số booking)
DTM+7:202610291416:203'
LOC+165+VNHPHVI:139:6+HPHVI:TER:ZZZ'
TDT+1++3++HPHTRK:172:20'
CNT+16:1'
UNT+11+2'                                  ← 11 dòng như cấp thường, không có DAM
```

- **Cấp sale = gate-out (36) + `EQD …++8+4` + `RFF+BN:<Sale code>`.** Ánh xạ MATRAN: lệnh Cấp vỏ `releasePurpose = SALE` (DEC-194) → `RFF+BN` lấy **`saleCode`**, `EQD` trạng thái **8**; cấp thường (`CUSTOMER`) → booking + trạng thái **2**.
- Mẫu Sale code: `SALEO26VN51` (11 ký tự, chữ + số).
- File 15:00 có **48 cont sale cùng 1 Sale code, cùng giờ 14:16** (cấp cả lô) + 3 gate-out thường + 1 gate-in → 1 file có thể tới 50+ tin, bình thường.
- Gate-in trong file này: `MRSU0011444 2200 … GRADEK DAM+1+6` — giống mẫu trước.

### 3.4 Xuất tàu — từ file mẫu `202610241100.txt` (người dùng gửi 2026-10-30, cont HASU1040690)

```
BGM+36+202610241100-49'                    ← GATE-OUT (36)
EQD+CN+HASU1040690+2200:102:5++8+4'        ← trạng thái 8 (như cấp sale), 4 = rỗng
RFF+BN:VNHPHTM'                            ← ô BOOKING ghi MÃ CẢNG / TERMINAL ĐẾN (VNHPH = Hải Phòng + TM)
DTM+7:202610241056:203'
… (LOC, TDT, CNT, UNT 11 dòng — giống cấp thường)
```

- **Xuất tàu = gate-out (36) + `EQD …++8+4` + `RFF+BN:<mã cảng đến>`** (mẫu: `VNHPHTM`). File 11:00 có **60 cont xuất tàu cùng giờ 10:56** (cả danh sách tàu) + 2 cấp thường + 1 gate-in `GRADED DAM+1+2`.
- **Trạng thái 8** dùng cho cả **cấp sale** và **xuất tàu** (cont đi không theo booking xuất khẩu); cấp thường theo booking = **2**.
- Ánh xạ MATRAN: cont XUẤT TÀU (DEC-069) khi Xe nâng xuất (`item.status = DONE`, giờ **thực tế** `doneAt` — DEC-196) → `RFF+BN` = **Mã cảng đến** của danh sách (`destinationPort`, tùy tàu — DEC-196).
- Giờ `DTM` của cả 60 cont **giống nhau (10:56)** → app cũ có thể lấy giờ **duyệt danh sách** / giờ nhập lô, không phải giờ từng xe ra (cần đối chiếu — Q-051).

### 3.5 Bảng mã size / type app cũ gửi (người dùng xác nhận 2026-10-30, file `202610290500.txt`)

| Size / Type MATRAN | Mã `EQD` | Cont mẫu |
|---|---|---|
| **20DC** | `2200` | MRKU7458447 |
| **40HC** | **`4200`** | MRSU7403637 (người dùng: 40HC rất nhiều) |
| **45HC** | `4500` | MSKU4773745 |
| **40DC** | **`4200`** | MSKU6919401 (file `202610190600.txt`) |

- **DEC-195:** MATRAN lưu mã ISO 6346 chuẩn (Danh mục Container + mã riêng từng cont). EDI có công tắc **Bộ mã gửi** theo hãng: mã app cũ (bảng dưới) để chạy song song, chuyển ISO khi Maersk xác nhận.
- **Lưu ý:** app cũ gửi **40DC và 40HC cùng mã `4200`** (không phân biệt cao / thường; không theo mã ISO chuẩn 42G1 / 45G1) → MATRAN gửi **đúng như app cũ** (Maersk đang nhận), không tự đổi sang mã ISO chuẩn. Bảng mã để trong cấu hình EDI của hãng (sửa không cần code).
- Cont lạnh (RF), open-top… chưa có mẫu — thêm khi gặp.

## 4. Sự kiện cần gửi (tác nghiệp → EDI)

| Tác nghiệp MATRAN | Khi nào ghi sự kiện | Loại tin | Ghi chú |
|---|---|---|---|
| **Hạ vỏ** (cont MSK) | GATE IN OK (hoặc lúc Xe nâng hạ — Q-051) | Gate-in (34) | hạng vỏ theo Giám định |
| **Cấp vỏ — Release for customer** | Xe nâng cấp xong (GATE_OUT_OK) | Gate-out (36) | `RFF+BN` = booking |
| **Cấp vỏ — Release for sale** (DEC-194) | Xe nâng cấp xong | Gate-out (36) | ✓ đã có mẫu (mục 3.3): `EQD …++8+4`, `RFF+BN:<Sale code>` |
| **Xuất tàu** (DEC-069) | Xe nâng xuất (cont OUT ra cảng) | Gate-out (36) | ✓ đã có mẫu (mục 3.4): `EQD …++8+4`, `RFF+BN:<mã cảng đến>` (VD VNHPHTM) — mã cảng lấy ở đâu: Q-064 |
| **Nhập tàu** (DEC-069) | Xe nâng hạ (cont vào bãi) | Gate-in? | chưa xác nhận có gửi không — Q-050 |
| **Đổi container sau khi đã lên xe** (DEC-185) | Văn phòng đổi | **Hủy / sửa** gate-out cont cũ (nếu đã gửi) + gate-out cont mới khi Xe nâng cấp | app cũ xử lý thế nào — Q-052 |
| **Đổi container chưa nâng hạ** (DEC-192) | — | không gửi gì thêm (chưa có gate-out) | |
| Hủy lệnh cấp (chưa thu tiền) | — | không gửi (chưa ra bãi) | |

**Dữ liệu đã có sẵn trong hệ thống:** số cont, size / type, hãng, booking, giờ gate in / gate out, AV / DAMAGE, phân loại M / K / E (DEC-166), tác nghiệp Release for customer / sale + Sale code (DEC-194), đổi container (`swaps`). Thiếu: **bảng mã ISO đầy đủ, ý nghĩa GRADE / DAM, quy tắc tin hủy / sửa**.

## 5. Thiết kế đề xuất

```
Hạ vỏ GATE IN OK ─┐
Cấp vỏ / sale OUT ├─► database tự ghi 1 dòng edi_events (PENDING) — trong cùng giao dịch với tác nghiệp
Xuất tàu OUT ─────┘   (không phụ thuộc giao diện; thiếu dữ liệu → trạng thái THIẾU DỮ LIỆU)
        │ mỗi giờ :00 (tác vụ định kỳ)
        ▼
Gom sự kiện PENDING của giờ trước (theo giờ thực tế, gate-in trước gate-out)
→ tạo file CODECO đúng mẫu → lưu edi_batches (nội dung file, tên file, số tin)
→ gửi qua kênh của hãng (SFTP / Gmail) → ĐÃ GỬI / LỖI (lưu thông báo lỗi)
→ lỗi: tự gửi lại 3 lần (5 / 15 / 30 phút) → vẫn lỗi → cảnh báo đỏ
```

### 5.1 Bảng dữ liệu (dự kiến — viết migration khi chốt)

| Bảng | Nội dung chính |
|---|---|
| `edi_partners` | Hãng (MSK), mã gửi `VNHPHVI`, mã nhận `MAEU`, `LOC` / `TDT` cố định, kênh (SFTP / GMAIL), địa chỉ / thư mục / người nhận, lịch gửi, bật / tắt, **chế độ CHẠY THỬ (không gửi)**. **Không** lưu mật khẩu / khóa ở đây. |
| `edi_size_type_map` | size + type → mã ISO (2200, 4200, …) theo hãng |
| `edi_events` | container, lượt lưu bãi, lệnh, loại tin, giờ thực tế, booking / sale code / grade, trạng thái PENDING / SENT / ERROR / CANCELLED / MISSING_DATA, `batch_id` |
| `edi_batches` | tên file, nội dung file, số tin, kênh, giờ tạo / gửi, kết quả, số lần thử, lỗi |

### 5.2 Gửi file — nơi chạy

| Kênh | Đề xuất | Ghi chú |
|---|---|---|
| **Gmail** | Gmail API hoặc SMTP bằng **mật khẩu ứng dụng** (App Password) | Dễ nhất. Phải kiểm tra Supabase Edge Function có mở được cổng SMTP — nếu không, chạy ở máy chủ Node (dưới). |
| **SFTP** | Hàm Node nhỏ (VD Vercel Cron + `ssh2-sftp-client`) gọi database lấy file → đẩy SFTP → báo kết quả | Edge Function (Deno) có thể không kết nối cổng 22 — thử trước khi chốt. |

- **Thông tin đăng nhập SFTP / Gmail do người dùng giữ**, đặt ở biến môi trường máy chủ (Vercel / Supabase secrets). Agent không cầm, không đưa vào app / git (AGENTS mục 3).
- Chạy song song ERPVINASHIP trong giai đoạn thử để đối chiếu.

### 5.3 Màn theo dõi (đề xuất)

- **Danh mục chung → EDI** (Admin) hoặc **Văn phòng → EDI** (Q-054):
  - **Danh sách file**: giờ, tên file, hãng, số cont, kênh, trạng thái ✓ / ✗ (icon), Xem nội dung, Tải file, **Gửi lại**; lọc thời gian (DateRangeFilter), phân trang (DEC-080), 1 dòng / file.
  - **Sự kiện**: cont, loại tin, giờ, file đã gửi, trạng thái; lọc THIẾU DỮ LIỆU / LỖI.
  - **Cấu hình hãng**: bật / tắt, chạy thử, kênh, mã cố định, bảng size/type.
- **Hồ sơ container → Lịch sử hồ sơ**: thêm dòng bộ phận **EDI** (Gửi gate-in / gate-out — file, giờ, trạng thái).
- **Cảnh báo trước** (gắn DEC-189 Database / số đỏ trên menu): quá 1 giờ chưa gửi được; có file lỗi; có sự kiện THIẾU DỮ LIỆU.

## 6. Triển khai 3 bước

1. **Chạy thử, không gửi** (`edi_partners.dry_run`): mỗi giờ tạo file, so từng tin với file ERPVINASHIP cùng giờ (số cont, loại tin, booking, size/type, grade, giờ). Lệch → sửa ánh xạ.
2. **Gửi thử**: tới hộp thư / thư mục thử (nếu Maersk có) hoặc gửi cho chính depot.
3. **Chuyển hẳn**: tắt EDI ở ERPVINASHIP → bật gửi thật ở MATRAN → theo dõi 1–2 tuần (màn EDI + cảnh báo).

## 7. Bảo mật

- Không lưu mật khẩu SFTP / Gmail trong database / frontend / git — chỉ ở biến môi trường máy chủ do người dùng tạo.
- File EDI chỉ có dữ liệu container (không tên khách, không tiền) — vẫn chỉ Admin / Văn phòng xem.
- Nhật ký gửi giữ lâu dài (đối chiếu với hãng khi có tranh chấp).

## 8. Liên quan nghiệp vụ đã có

- **DEC-194 — Release for sale**: Văn phòng → Cấp vỏ chọn Tác nghiệp (mặc định Release for customer); Release for sale bắt buộc Sale code. Lưu ở lệnh cấp (`releasePurpose`, `saleCode`) — sẵn cho EDI.
- **DEC-185 / 186 / 192 — Đổi container**: lệnh giữ mã CV-, đổi số cont; `swaps` ghi cont cũ / mới, đã / chưa nâng hạ → dùng để quyết định có gửi tin hủy / sửa.
- **DEC-166 — Phân loại đóng hàng M / K / E theo hãng**: có thể chính là GRADE (Q-048).

## 9. Cần bổ sung trước khi làm (câu hỏi — chi tiết ở `OPEN_QUESTIONS.md`)

| Mã | Cần gì |
|---|---|
| Q-046 | **Tài liệu ITG14 (CODECO) của Maersk** hoặc tài liệu / mã nguồn module EDI của ERPVINASHIP |
| Q-047 | Bảng mã ISO size/type đầy đủ (40HC, 45HC, RF, OT, FR…) |
| Q-048 | Ý nghĩa GRADE D / K / M (/ E?) và `DAM+1+2` / `DAM+1+6`; lấy từ đâu khi Giám định |
| Q-049 | File giờ không có cont: có gửi file rỗng không; file 00:00 → 03:00 mẫu |
| Q-050 | Release for sale / Xuất tàu / Nhập tàu gửi loại tin gì, `RFF` gì (Sale code, tên tàu?) — gửi file mẫu |
| Q-051 | Giờ ghi `DTM+7`: giờ xe vào cổng / Văn phòng GATE IN OK / Xe nâng hạ — app cũ lấy giờ nào |
| Q-052 | Tin hủy / sửa (đổi container sau khi đã gửi gate-out, nhập sai): app cũ làm thế nào, có file mẫu không |
| Q-053 | Kênh gửi: SFTP (máy chủ, cổng, thư mục, đăng nhập mật khẩu hay khóa) hay Gmail (gửi tới đâu, tiêu đề, đính kèm); Maersk có trả xác nhận / báo lỗi không |
| Q-054 | Ai xem / gửi lại EDI: Admin hay cả Văn phòng |
| Q-055 | Lượt nhập muộn (VD hạ 03:50, 04:10 mới nhập): đưa vào file giờ nào; Maersk có chấp nhận gửi trễ / trùng không |
**Trả lời 2026-12-11 (DEC-232):** Q-048 GRADE = mã Phân loại, DAM+1+2 = AV / DAM+1+6 = DAMAGE ✅ · Q-049 không gửi file rỗng ✅ · Q-050 Nhập tàu gate-in, Xuất tàu + Cấp sale gate-out ✅ — cấp sale `EQD ++8+4` + `RFF+BN:<Sale code>` ✅ (file thật 2026-12-10) · Q-051 DTM gate-in = giờ GATE IN OK ✅ · Q-052 đã gửi out rồi đổi cont / hủy lệnh → gửi gate-in lại ✅ · Q-053 SFTP ✅ (chờ thông số, người dùng tự nhập vào secrets) · Q-054 Admin + Văn phòng xem / gửi lại ✅ · Q-055 nhập muộn → file kế tiếp, giữ giờ thật ✅. **Còn chờ tài liệu:** Q-046 đặc tả ITG14, Q-047 bảng mã ISO của Maersk.

**Đối chiếu 40 file CODECO thật 11/12 23:00 → 13/12 15:00 (2026-12-13):**
- File giờ H chứa sự kiện **H-1:00 → H-1:59** (đúng xx:00 sang file sau); nhập muộn vào file kế tiếp, DTM giữ giờ thật (khớp Q-055). UNT: gate-out 11 segment, gate-in 12 (có DAM). GRADED ↔ DAM+1+2, GRADEK / GRADEM ↔ DAM+1+6. Chỉ gặp mã 2200 / 4200. **Q-047 (2026-12-13, người dùng xác nhận):** phần mềm cũ ghi **40DC = 4200** (MRKU0247442, file `202612100600.txt`) và **40HC = 4200** (các cont 40' trong 40 file); 20DC = 2200. **45HC = 4500** ✅ (CAIU5861699, file `202610141100.txt`). Bảng mã đã đối chiếu đủ với file thật. Lưu ý: app cũ có lúc để dư dấu cách sau booking (`RFF+BN:279304632 '`) — app mới luôn cắt bỏ.
- **RFF+BN gate-out = số booking, có thể chữ + số** (VD `IK0235071`, `IK0232908` — người dùng xác nhận là cấp vỏ thường, **không** phải cấp sale). Quy tắc booking 9–11 ký tự chữ / số (DEC-199) đã nhận dạng này. **Q-050 đã có câu trả lời** (file thật `202612101600.txt`, cont PONU8241695): **cấp sale** = gate-out `EQD+CN+…+4200:102:5++8+4` (số **8** thay cho 2) + `RFF+BN:SALE0053065` (**Sale code** ghi vào chỗ booking). Code CODECO đã ghi đúng như vậy (test "cấp sale khớp file thật").
- Cùng 1 cont hạ rồi cấp trong cùng giờ → 2 message liền nhau (gate-in trước gate-out) trong cùng file.
- **Lỗi app cũ phải tránh:** file 2000 ngày 12/12 upload lỗi, 4 tin của nó bị chép sang file 2100 rồi file 2000 vẫn upload bù → Maersk nhận trùng. App mới: mỗi lượt chỉ nằm trong 1 file; chỉ đánh dấu đã gửi khi upload thành công; lỗi thì gửi lại chính file đó.

## 10. API Maersk (người dùng gửi 2026-10-30) — có thay được EDI không?

Tài liệu nhận được: **API License Terms** (sửa 31/08/2026) + OpenAPI **Empty Container Assignment API** (`container-export-steering`, v1.0.0).

**Kết luận: CHƯA thay được EDI CODECO.** API này chỉ lo phần **chọn cont rỗng cho booking (trước khi cấp vỏ)**, không có lệnh báo gate-in / gate-out.

| Endpoint | Việc | Dùng ở MATRAN |
|---|---|---|
| `GET …/maintenance-shops/{shop}/booking-equipment` | Danh sách booking giao cho depot | Văn phòng → Cấp vỏ: gợi ý booking |
| `GET …/bookings/{booking}` | Chi tiết booking: số cont cần theo loại (DRY / REEF, 20 / 40, 8'6 / 9'6), đã gán bao nhiêu, nơi giao hàng, cont gợi ý | kiểm tra booking + số lượng (thay tự đếm — Q-043) |
| `POST …/bookings/{booking}/equipment/{cont}/assignment-audits` | **Kiểm tra cont có hợp lệ cho booking** (đúng loại, hạng `containerGradeCode` S / M = cao cấp, cont sale / trả thuê, tổn thất toàn bộ) → hợp lệ / cảnh báo / lỗi | khi Văn phòng chọn cont cấp vỏ / đổi cont (DEC-185 / 192) / **Release for sale** (`isSaleEligible` — DEC-194) |
| `DELETE …/assignment-audits` | Bỏ gán cont khỏi booking (khi cont **chưa** gate-out) | hủy lệnh cấp / đổi cont trước nâng hạ |
| `POST …/bookings/{booking}/booking-equipment` | Nộp danh sách cont đã gán cho booking | sau khi lập lệnh cấp |

- Báo **gate-in / gate-out** (thay CODECO) nằm ở bộ khác: **eEIR External API** (`eir-external-api-documentation_v4.3-5.pdf`, 34 trang — link trong OpenAPI). Agent tải được file nhưng **không đọc được nội dung** (PDF nén / font riêng, máy không có công cụ đọc PDF) → cần người dùng gửi bản chữ hoặc chụp các trang endpoint (Q-056).
- Hướng dẫn tích hợp chọn cont: `eir-container-assignment-integration-guide_v1-6.pdf` (Q-056).
- **Điều kiện được dùng:** chỉ đơn vị **đã được Maersk duyệt** (nhà cung cấp dùng hệ thống AEMS), đăng ký app trên developer.maersk.com bằng email công ty → **Consumer-Key** + **OAuth 2.0** (token Bearer); cần **mã depot 3 ký tự** (`maintenanceShopCode`, VD `9AA`) — Q-057.
- **Giới hạn:** 200 lần gọi / giờ, 120 lần / phút / key (vượt → lỗi 429). Một ngày ~100–300 lượt ra / vào → đủ nếu mỗi lượt gọi 1–2 lần; phải xếp hàng + gọi lại khi 429.
- **Điều khoản cần lưu ý:**
  - giữ key bí mật, **chỉ 1 bộ key**, lộ thì báo Maersk + đổi ngay → key chỉ đặt ở máy chủ (Edge Function / Vercel), **không** đặt ở trình duyệt;
  - không chia sẻ / bán dữ liệu Maersk cho bên thứ ba;
  - chấm dứt hợp đồng → xóa dữ liệu Maersk;
  - Maersk có thể đổi điều khoản, tính phí, công khai tên depot là đơn vị dùng API;
  - luật Đan Mạch.
- **Hướng đề xuất:**
  - (1) giữ **CODECO EDI** cho báo ra / vào — như app cũ, đang chạy được;
  - (2) thêm **API chọn cont** vào Văn phòng → Cấp vỏ để kiểm tra cont hợp lệ trước khi lập lệnh (giảm cấp sai, nhất là cấp sale);
  - (3) khi có tài liệu eEIR External API và Maersk xác nhận cho depot dùng thì cân nhắc thay CODECO bằng API.
- Câu hỏi thêm:
  - **Q-056** — bản đọc được của eEIR External API v4.3 + Integration Guide v1.6;
  - **Q-057** — depot đã được Maersk duyệt / có tài khoản developer + `maintenanceShopCode` chưa; Maersk yêu cầu dùng API hay vẫn nhận EDI.

## 11. Hướng mới (người dùng 2026-10-30): đồng bộ API Maersk cho toàn app

- Trả lời Q-057: xin Maersk duyệt được; đã có tài khoản developer.maersk.com; đã có mã depot 3 ký tự. Người dùng muốn **dùng API cho toàn bộ app** thay EDI.
- Chưa chốt DEC — chờ đọc tài liệu dưới đây rồi đề xuất phạm vi (gate-in / gate-out, chọn cont cho booking, sửa chữa…).
- **Tài liệu agent cần** (người dùng tải → **đính kèm thẳng vào tin nhắn** — PDF đính kèm đọc được; key / mật khẩu không gửi):
  1. eEIR External API Documentation v4.3 — https://edpmediastorage.blob.core.windows.net/media/eir-external-api-documentation_v4.3-5.pdf
  2. eEIR Container Assignment Integration Guide v1.6 — https://edpmediastorage.blob.core.windows.net/media/eir-container-assignment-integration-guide_v1-6.pdf
  3. Authorisation Guide (OAuth 2.0) — https://developer.maersk.com/support/authorisation
  4. Getting Started — https://developer.maersk.com/support/getting-started-api
  5. Trong developer.maersk.com → danh mục API: tải **file OpenAPI (JSON)** của mỗi API depot được mở (eEIR gate-in / gate-out, Empty Container Assignment — đã có, sửa chữa / AEMS nếu có).
  6. Danh sách API product đang bật cho app của depot (ảnh chụp trang My Apps — che Consumer Key / Secret).
- Điều khoản đã đọc: `API License Terms` (31/08/2026) — mục 10.

## 12. eEIR External API v4.3 (đã đọc 2026-10-30) — phần thay được EDI gate-in / gate-out

> Tài liệu có kèm **client id / secret môi trường thử (staging)** công khai của Maersk — **không chép vào repo / code**; khi cần thì người dùng tự nhập vào cấu hình máy chủ.

### 12.1 Tóm tắt

- **eEIR** = phiếu giao nhận container điện tử (Equipment Interchange Report) của Maersk — đúng việc depot làm ở mỗi lượt **gate-in / gate-out**. Depot có hệ thống riêng (như MATRAN) gửi qua API thay cho app điện thoại eEIR của Maersk.
- **Đăng nhập:** `POST https://api.maersk.com/customer-identity/oauth/v2/access_token` (form: `client_id`, `client_secret`, `grant_type=client_credentials`) → dùng **`id_token`** (không phải `access_token`), hạn **2 giờ**.
  - Mọi lệnh gọi kèm header `Authorization: Bearer <id_token>`, `consumer-key: <client_id>`, `user-type: EXTERNAL`.
  - **Client id / secret cấp riêng cho depot** — xin qua email `eEIRSupport@maersk.com` (và người phụ trách eEIR trong tài liệu). **Khác** Consumer-Key của developer portal (API chọn cont ở mục 10) → depot có **2 bộ khóa**.
- **Môi trường thử:** `api-stage.maersk.com` (có danh sách cont thử: lạnh / khô / open-top). Thử xong Maersk mới cấp khóa thật.

| # | API | Việc | Dùng ở MATRAN |
|---|---|---|---|
| 1 | `GET /eir/equipment/getEquipmentDetails?containerNo=…&userId=<client_id>` | **BẮT BUỘC** gọi trước: thông tin cont từ hệ thống Maersk (RKEM) | Giám định Hạ vỏ (gõ số cont MSK) + Văn phòng Cấp vỏ (chọn cont) |
| 2 | `POST /eir/inspection/save` (**multipart/form-data**: `inspectionDetails` JSON + `files` ảnh) | **Gửi eEIR** của 1 lượt gate-in / gate-out → trả `inspectionId` | sau GATE IN OK / Xe nâng cấp vỏ (thay tin CODECO) |
| 3 | `PUT /eir/inspection/updateAdditionalDamages/{inspectionId}` | Thêm ảnh cho eEIR đã gửi | bổ sung ảnh sau |

### 12.2 API 1 trả về gì (dùng ngay được)

- `containerSize`, `equipmentSubType` (DRY / REEF / FLAT / OPEN), `equipmentISOCode` (VD 22G1, 45G1), chiều cao `eqouthgu` ("8 6" / "9 6") → **tự điền size / type đúng mã ISO** (giải Q-047).
- `productionYear` → **AGE** (năm sản xuất).
- **`smokeTested` = HẠNG VỎ (grade):** M food grade • S flexi-bag / premium food • K general cargo sạch / premium • E general cargo • Q scrap cargo • N chưa phân loại → khớp **Phân loại M / K / E** (DEC-166); giải một phần Q-048.
- `sTSELSCR` (cont **đánh dấu bán** — liên quan Release for sale DEC-194), `stBlock` (**cấm di chuyển / cấm dùng**), `stSound` (Maersk ghi nhận hư), `globalHuntStatus` / `globalHuntRedeliveryLocation` (cont thuê phải trả hãng cho thuê), `damage`, lần ra / vào gần nhất ở Maersk (`move`, `activityLocation`, ngày giờ), PTI / bảo hành máy lạnh.
- Lỗi (không phải cont Maersk / chưa có dữ liệu) → **bỏ qua, làm tiếp** quy trình depot (không chặn tác nghiệp).

### 12.3 API 2 — dữ liệu gửi mỗi eEIR (ánh xạ MATRAN)

| Trường | Bắt buộc | Lấy từ MATRAN | Ghi chú |
|---|---|---|---|
| `createdLocalDate` / `submittedLocalDate` (`YYYY-MM-DD HH:MM:SS`), `createdUtcDate` | ✓ | giờ GATE IN OK / Xe nâng cấp vỏ | gửi trễ được trong **24 giờ** |
| `user.surveyorId` | ✓ | client id của depot | |
| `container.containerStatus` | ✓ | 1 = rỗng | depot cont rỗng |
| `container.operator` | ✓ | 1 = Maersk | chỉ cont MSK |
| `container.moveType` | ✓ | 1 POS / 2 IMP / 3 EXP | **cần Maersk xác nhận ánh xạ** từng tác nghiệp (Q-058) |
| `container.moveStatus` | ✓ | 1 IN (Hạ vỏ, Nhập tàu) / 2 OUT (Cấp vỏ, Xuất tàu) | |
| `container.containerTypeSize` | ✓ | `containerSize + subType + " " + ISO` (VD `40DRY 45G1`) từ API 1 | không có thì `99XXX 99X9` |
| `container.bookingNo` | ✓ khi **gate-out xuất rỗng theo booking** | Booking lệnh Cấp vỏ | **9–11 ký tự chữ số** — booking nhập tay phải đúng độ dài |
| `container.grade` | ✓ | `smokeTested` từ API 1 (không có → `N`) | đối chiếu Phân loại MATRAN |
| `container.containerNo`, `sealNo`, `productionYear`… | containerNo ✓ | | |
| `damages[]` | ✓ (luôn có ít nhất 1 mục) | không hư / hao mòn → 1 mục `damageLocation=0000`, `tpIndicator` 0 / 3, **1–20 ảnh**; hư do bên thứ 3 → mỗi hư 1 mục mã **CEDEX** + loại hư + bên gây hư + 1–3 ảnh | hư do bên thứ 3 → Maersk tự mở hồ sơ đòi bồi thường (DERT) |
| `images[]` + file | ✓ | **ít nhất 1 ảnh / eEIR** (jpg / png) | Hạ vỏ có ảnh cửa ✓; **Cấp vỏ hiện chưa chụp ảnh** (Q-059) |
| `truckers.truckerRegno` | ✓ (≤ 11 ký tự) | Số xe (Hạ vỏ / Cấp vỏ) ✓ | SĐT, tên lái xe tùy chọn |
| `emails[].email` | ✓ | email depot nhận PDF eEIR | cấu hình (Q-060) |

- Lỗi 400 / 404 / **412 (sai mã depot)** / 500 → **lưu lại, gửi lại khi API chạy lại** (đúng thiết kế hàng chờ ở mục 5).

### 12.4 Kết luận

- **Đủ thông tin kỹ thuật** để làm: đăng nhập, lấy thông tin cont, gửi eEIR gate-in / gate-out kèm ảnh, thêm ảnh.
- **Chưa chắc eEIR thay hoàn toàn CODECO:** tài liệu không nói rõ gửi eEIR có tự cập nhật lượt ra / vào trong hệ thống Maersk (RKEM) hay vẫn phải gửi CODECO song song (sơ đồ vẫn có "TOS gửi EDI cho Merc+ để tạo lệnh sửa chữa") → **hỏi Maersk (Q-061)** trước khi tắt EDI.
- **Thay đổi nghiệp vụ cần chốt trước khi code:**
  - (a) Cấp vỏ phải có **≥ 1 ảnh** (ai chụp: Xe nâng hay Giám định — Q-059);
  - (b) ánh xạ moveType cho Hạ vỏ / Cấp vỏ / Release for sale / Nhập tàu / Xuất tàu (Q-058);
  - (c) Giám định có ghi **hư do bên thứ 3** theo mã CEDEX không (Q-062) — nếu không, chỉ gửi "không hư / hao mòn" + ảnh;
  - (d) booking phải 9–11 ký tự (kiểm tra ở Cấp vỏ với cont MSK — Q-063).

### 12.5 Câu hỏi mới

| Mã | Câu hỏi |
|---|---|
| Q-058 | moveType POS / IMP / EXP cho từng tác nghiệp: Hạ vỏ khách trả, Cấp vỏ theo booking, Release for sale, Nhập tàu, Xuất tàu, đổi container |
| Q-059 | Cấp vỏ bắt buộc ≥ 1 ảnh eEIR: chụp ở bước nào (Xe nâng khi cấp / Giám định / Văn phòng), bao nhiêu ảnh |
| Q-060 | Email depot nhận PDF eEIR (`emails[].email`) |
| Q-061 | Maersk (EMR / eEIRSupport) xác nhận: gửi eEIR qua API có **thay** CODECO EDI không, hay phải gửi cả hai |
| Q-062 | Depot có xác định **hư do bên thứ 3** (mã CEDEX vị trí, loại hư, bên gây hư) không; danh mục hư nhanh có cần đổi sang mã CEDEX |
| Q-063 | Booking Maersk luôn 9–11 ký tự chữ số? Có chặn nhập sai ở Cấp vỏ cho cont MSK không |
| Q-056 (còn) | Integration Guide v1.6 (chọn cont) + **file mẫu `inspectionDetails` JSON** Maersk gửi qua email khi cấp khóa |

### 12.6 Hỏi Devy (trợ lý developer.maersk.com) — 2026-10-30

- Devy xác nhận: API và EDI **không thay 1-đổi-1**, tùy sản phẩm; có sản phẩm chỉ API, sản phẩm cũ vẫn EDI.
- Với 3 câu (eEIR có thay CODECO không; API nào là gate-in / gate-out cho depot; API nhận booking release / release for sale), Devy trả lời: **portal không có tài liệu nào nói rõ**, và trong danh sách sản phẩm **không thấy sản phẩm "depot gate-in / gate-out equipment move" hay "booking release"** → đề nghị mở **support ticket**.
- **Đánh giá tạm:** hiện **chưa có API công khai thay CODECO** cho lượt ra / vào → **EDI CODECO vẫn là kênh báo ra / vào**; eEIR API là phiếu giao nhận bổ sung (ảnh, hạng vỏ, hư hỏng). Chờ ticket / eEIRSupport trả lời Q-061.

## 13. Đã làm — bản chạy thử (DEC-197, 2026-10-30)

- **Danh mục chung → EDI hãng tàu** (Admin): chọn giờ file → tạo file CODECO của giờ đó (Hạ vỏ, Cấp vỏ, Cấp sale, Xuất tàu — cont MSK), xem danh sách tin, tin bị bỏ ra + lý do, nội dung file, **tải .txt** để so với file ERPVINASHIP cùng giờ. **Chưa gửi Maersk.**
- Builder dựng lại **đúng từng ký tự** file mẫu `202610290500.txt` (test `tests/edi-codeco.test.ts`).
- Bộ mã Size / Type chọn được: **mã app cũ** (mặc định) / **ISO 6346** (DEC-195).
- **Cách so khớp khi chạy song song:** chọn cùng giờ → tải file → so **từng cont** (loại tin, size/type, RFF+BN, giờ) với file app cũ. Thứ tự dòng có thể khác (MATRAN sắp theo giờ); giờ có thể lệch vài phút vì MATRAN lấy giờ thao tác thật trên app (Q-051).
- **Còn lại trước khi gửi thật:** kênh gửi (Q-053), tin hủy / sửa khi đổi container sau khi đã lên xe (Q-052), Nhập tàu (Q-050), giờ không có cont (Q-049), tự động mỗi giờ + hàng chờ / nhật ký / gửi lại.

## 14. Tự động mỗi giờ + gửi qua SFTP (đề xuất 2026-10-30 — chờ thông số Q-053)

**Luồng tự động:** đúng HH:00 (+ chờ vài phút cho lượt nhập muộn — Q-055) → máy chủ tạo file của giờ trước (cùng hàm `buildCodecoFile`) → **lưu file vào bảng nhật ký** (xem / tải lại trên màn EDI) → gửi SFTP → ghi ĐÃ GỬI / LỖI → lỗi thì tự gửi lại (5 / 15 / 30 phút) → vẫn lỗi thì cảnh báo đỏ (menu + màn Database).

**Thông số SFTP cần có** (lấy từ cấu hình ERPVINASHIP hoặc hỏi Maersk; **mật khẩu / khóa không gửi agent** — người dùng tự nhập vào cấu hình máy chủ):

| # | Thông số | Ghi chú |
|---|---|---|
| 1 | **Giao thức** | log app cũ ghi "UPLOAD FTP" → xác nhận là **FTP / FTPS / SFTP** |
| 2 | **Máy chủ** (tên miền / IP) | |
| 3 | **Cổng** | SFTP thường 22, FTP 21, FTPS 990 / 21 |
| 4 | **Tên đăng nhập** | |
| 5 | **Cách đăng nhập**: mật khẩu hay **khóa SSH** (+ mật khẩu khóa) | dùng khóa thì MATRAN tạo cặp khóa mới, gửi **khóa công khai** cho Maersk |
| 6 | **Dấu vân tay máy chủ** (host key fingerprint) | để chắc đang gửi đúng máy chủ Maersk |
| 7 | **Thư mục đích** (VD `/inbound/CODECO/`) | |
| 8 | **Quy tắc tên file** | app cũ: `yyyyMMddHHmm.txt` — giữ hay Maersk yêu cầu khác |
| 9 | **Có giới hạn IP gửi không** (IP whitelist) | **quan trọng:** máy chủ đám mây (Supabase / Vercel) không có IP cố định → nếu Maersk chặn theo IP thì phải gửi từ máy có IP cố định (máy chủ nhỏ / máy depot) |
| 10 | **Xuống dòng / mã ký tự** | LF hay CRLF; UNOA = chữ không dấu |
| 11 | **Ghi file tạm rồi đổi tên** khi xong? | một số máy nhận yêu cầu để không đọc file đang ghi dở |
| 12 | **Giờ không có cont có gửi file rỗng không** | Q-049 |
| 13 | **Maersk có trả file xác nhận / báo lỗi** (CONTRL / APERAK) ở thư mục nào để tải về không | nếu có → MATRAN tự tải về, hiện kết quả trên màn EDI |
| 14 | **Có môi trường / thư mục thử** không | để gửi thử trước khi gửi thật |

**Nơi chạy gửi (chọn khi có thông số):**
- (a) Supabase (tác vụ định kỳ + Edge Function) — rẻ nhất, cần thử có kết nối SFTP / FTP được không, và không có IP cố định;
- (b) Vercel Cron + hàm Node — cron mỗi giờ cần gói Pro, cũng không có IP cố định;
- (c) máy chủ nhỏ / máy tính depot chạy 24/24 (như ERPVINASHIP) — có IP cố định, phải giữ máy luôn bật.


## 15. Thiết kế màn Giám định theo eEIR (đề xuất 2026-10-30 — CHƯA CODE, chờ chốt câu hỏi + khóa)

**Nguyên tắc:** giữ màn Giám định hiện có (`InspectionFields` dùng chung Hạ vỏ / Nhập tàu, màn Giám định → Cấp vỏ DEC-198), **bổ sung đúng trường eEIR bắt buộc** — chỉ áp cho cont **MSK**; hãng khác giữ nguyên. **Không chặn tác nghiệp khi API Maersk lỗi** — phiếu eEIR vào hàng chờ gửi lại.

### 15.1 Khối chung khi Giám định gõ / quét số cont MSK

1. Gọi **API 1 `getEquipmentDetails`** → hiện khung **"Thông tin Maersk"** (chỉ đọc):
   - Size / Type + **mã ISO** (`equipmentISOCode`) → tự điền mã ISO riêng của cont (`isoCode`, DEC-195);
   - **Năm sản xuất** (`productionYear`) → gợi ý AGE;
   - **Hạng Maersk** (`smokeTested`: M / S / K / E / Q / N) → so với Phân loại MATRAN, khác nhau thì tô vàng;
   - **Cảnh báo đỏ:** `stBlock` (Maersk cấm dùng), `sTSELSCR` (cont đánh dấu bán), `globalHuntStatus` (cont thuê phải trả hãng cho thuê), `stSound` (Maersk ghi hư).
2. API lỗi / cont không có trong Maersk → hiện "Không lấy được thông tin Maersk" → làm tiếp như cũ.

### 15.2 Từng màn

| Màn | eEIR | Trường thêm / kiểm tra | Câu hỏi còn mở |
|---|---|---|---|
| **Giám định → Hạ vỏ** | gate-in, `moveStatus` 1 | Khối Maersk (15.1); **AV** → mục hư `0000` "không hư / hao mòn" + ảnh cửa (đã có); **DAMAGE** → (nếu chốt Q-062) mỗi chỗ hư: **vị trí CEDEX** + loại hư + **bên gây hư** + 1–3 ảnh; số seal (tùy chọn) | moveType (Q-058, dự đoán IMP), CEDEX (Q-062) |
| **Văn phòng → Hạ vỏ** | (bổ sung) | **Số xe ≤ 11 ký tự** (`truckerRegno`) cho cont MSK | — |
| **Giám định → Cấp vỏ** (DEC-198 — đã có màn + ảnh) | gate-out, `moveStatus` 2 | Khối Maersk (cảnh báo `stBlock` / cont bán trước khi cho xe ra); mục hư `0000` + ảnh cấp vỏ (đã có) | moveType (dự đoán EXP); cấp sale gửi gì (booking 9–11 số không khớp Sale code) |
| **Văn phòng → Cấp vỏ** | (bổ sung) | **Booking cont MSK 9–11 chữ số** (Q-063); số xe ≤ 11 | Q-063 |
| **Giám định → Nhập tàu** | gate-in | Như Hạ vỏ (dùng chung `InspectionFields`) | có gửi eEIR không; `truckerRegno` bắt buộc — tàu / sà lan ghi gì; moveType (dự đoán POS) |
| **Xuất tàu** (Giám định / Xe nâng) | gate-out | **Hiện chưa chụp ảnh** → nếu phải gửi eEIR cần thêm ảnh như Cấp vỏ | có gửi eEIR không; moveType (dự đoán POS) |

### 15.3 Theo dõi gửi

- Mỗi lượt MSK sinh 1 **phiếu eEIR**: CHỜ GỬI → ĐÃ GỬI (`inspectionId`) / LỖI (lý do, gửi lại); gửi trễ tối đa **24 giờ** → quá hạn cảnh báo đỏ.
- Hồ sơ container: dòng "eEIR gate-in / gate-out" + `inspectionId` (+ PDF nếu làm mục 16).
- Màn **Danh mục chung → EDI hãng tàu** thêm tab **eEIR**: danh sách phiếu theo ngày, trạng thái, gửi lại, xem dữ liệu (JSON) đã gửi.

### 15.4 Thứ tự làm

1. **Không cần khóa:** khung dữ liệu phiếu eEIR + kiểm tra thiếu trường (booking 9–11 số, số xe ≤ 11, ảnh ≥ 1, email) + tab eEIR **chạy thử** (xem JSON sẽ gửi). Cần chốt Q-058 (tạm để "chờ xác nhận"), Q-062, Q-063.
2. **Có khóa staging:** API 1 (khung Thông tin Maersk) → API 2 gửi thử trên `api-stage` với danh sách cont thử của Maersk.
3. **Maersk duyệt → khóa thật:** bật gửi thật, chạy song song CODECO (Q-061).
- Khóa eEIR / email chỉ đặt ở biến môi trường máy chủ (Edge Function), **không** trong code / database / frontend.

## 16. PDF eEIR Maersk gửi về email (đề xuất 2026-10-30 — chờ email mẫu)

**Kết luận:** **không dùng PDF thay ảnh** (DEC-198 — phải gửi ảnh trước mới có PDF; chỉ cont MSK; PDF không nhẹ hơn ảnh < 200 KB). **Nên lưu PDF làm chứng từ đối chiếu** (bản Maersk xác nhận tình trạng vỏ khi giao / nhận — dùng khi tranh chấp hư hỏng, gửi lại khách).

**Phương án đề xuất — Google Apps Script trong chính hộp thư nhận PDF** (không cần đưa mật khẩu Gmail cho ai):
1. Script chạy trong tài khoản Gmail đó, **mỗi 15 phút** tìm thư mới từ Maersk eEIR (lọc theo người gửi / tiêu đề), lấy file PDF.
2. Gửi PDF tới 1 **Edge Function** MATRAN kèm **mã bí mật riêng** (đặt trong Script Properties + biến môi trường máy chủ).
3. Edge Function đọc **số cont / inspectionId / giờ** (từ tiêu đề, tên file hoặc nội dung), lưu PDF vào kho `eeir-pdf/EEIR-PDF/<năm>/<tháng>/<ngày>/`, gắn vào đúng lượt (khớp `inspectionId` đã gửi, hoặc số cont + giờ).
4. Hồ sơ container: nút **PDF eEIR** (chỉ tải khi bấm — như XEM ẢNH, DEC-178). Thư không khớp lượt nào → danh sách "PDF chưa gắn" ở tab eEIR để Admin gắn tay.
5. Script gắn nhãn Gmail "MATRAN-ĐÃ-LẤY" để không lấy trùng.

**Phương án khác:** (a) hỏi Maersk có **API tải PDF theo `inspectionId`** không (gọn nhất — thêm vào ticket); (b) Gmail API với OAuth từ máy chủ (phức tạp hơn, phải giữ refresh token).

**Đã chốt 2026-10-30:** CEDEX cho cont MSK có hư (DEC-200), chặn booking MSK sai dạng (DEC-199).

**Cần người dùng gửi:** 1 email eEIR mẫu (chụp màn hình: người gửi, tiêu đề, tên file đính kèm) + 1 file PDF mẫu (xem dung lượng, nội dung có số cont / inspectionId không). **Không gửi mật khẩu Gmail.**

## 17. Ticket hỗ trợ gửi Maersk (gom câu hỏi)

Gửi `eEIRSupport@maersk.com` / ticket developer portal, nêu mã depot 3 ký tự:
- Xin **client id / secret eEIR** môi trường staging (sau đó production) + **mẫu `inspectionDetails` JSON** (Q-056).
- **moveType** (1 POS / 2 IMP / 3 EXP) cho: khách trả vỏ, cấp vỏ theo booking, release for sale, cont dỡ từ tàu, cont xếp lên tàu, đổi container (Q-058).
- Release for sale: `bookingNo` ghi gì khi chỉ có Sale code.
- eEIR có **thay** CODECO không hay gửi cả hai (Q-061).
- Có **API tải PDF eEIR** theo `inspectionId` không (mục 16).
- SFTP CODECO: có giới hạn IP gửi, file xác nhận / báo lỗi, thư mục thử không (mục 14).

## 18. Mẫu eEIR thật (người dùng gửi 2026-10-30) — PDF `64893610.pdf` + email

**Email:** người gửi **`eeirappnoreply@maersk.com`** • tiêu đề = **số container** (`FFAU6108320`) • nội dung "electronic version of Equipment Interchange Report for container …, generated by the **eEIR app**" • đính kèm PDF **tên file = EIR Reference No** (`64893610.pdf`) + nút **"CLICK HERE TO DOWNLOAD REPORT"** (link tải — có thể chứa mã truy cập, **không chép link vào repo**).

**PDF (3 trang):**
| Trang | Nội dung |
|---|---|
| 1 | **Shop `3HY - MATRAN`** (mã depot 3 ký tự = **3HY**) • Inspection Time `2026-10-30 15:42:48` (giờ VN) • Container No / **Operator** Maersk / **Container Type `40 DRY 45G1`** / Production Year 2024 • **MoveType `OUT-EMPTY-EXP`** • **Grade `M`** • Seal (trống) • **Booking No `563663666`** (9 số) • Container Status (chấm xanh), Setpoint / Humidity / Ventilation (cont lạnh — 0.0) • Trucker: Company / Name / **Truck Reg. No** (`1`) / Contact (`NA`) / Email • Comments • **EIR Reference No `64893610`** • Surveyor's ID / Name (`MATRAN`) • chữ ký lái xe |
| 2 | **DAMAGE DETAILS: NO DAMAGES** + **2 ảnh**: mặt cửa cont (đọc được số cont + 45G1) và **bên trong cont** |
| 3 | trống |

**Rút ra:**
- **Depot đang dùng app eEIR của Maersk nhập tay** (Surveyor = tài khoản app của depot) → làm qua API thì Giám định **chỉ nhập 1 lần trên MATRAN**, bỏ nhập trùng.
- **moveType hiển thị = moveStatus + containerStatus + moveType**: `OUT-EMPTY-EXP` → xác nhận **Cấp vỏ theo booking = 2 OUT / 1 EMPTY / 3 EXP** (Q-058 phần Cấp vỏ). Suy ra Hạ vỏ khả năng `IN-EMPTY-IMP` — cần 1 PDF gate-in để xác nhận.
- Truck Reg. No đang ghi `1`, Contact `NA` → app Maersk không kiểm số xe; MATRAN gửi **số xe thật** (Văn phòng đã nhập).
- Cấp vỏ thực tế chụp **2 ảnh (cửa + bên trong)** → gợi ý hướng dẫn Giám định chụp ảnh cấp vỏ (DEC-198 cho 1–30 ảnh).
- **Gắn PDF vào hồ sơ rất dễ:** lọc thư `from:eeirappnoreply@maersk.com has:attachment` → tiêu đề = số cont, tên file = EIR Reference No (= `inspectionId` khi gửi qua API) + giờ kiểm tra → khớp đúng lượt (mục 16). Q-066 xong phần mẫu; còn: dung lượng file PDF, và link "CLICK HERE" có tải được không cần đăng nhập không.

## 20. Giám định theo app eEIR (DEC-203 — 2026-11-01)

Đã làm Giám định Hạ vỏ cont MSK theo **eEIR v3.3 User Guide**: thiết kế + đối chiếu từng màn ở `docs/design/EEIR_GIAM_DINH.md`. Phiếu eEIR chạy thử (`eeir.ts`) lấy `GateInOrder.survey`: nhóm ảnh chung (ảnh cửa + không hư + hao mòn → tpIndicator 0 / 3) + mỗi chỗ hư bên thứ 3 (tpIndicator 2, damageType, damageCarrierCode, panelIndicatorCode, panelImageFilename). Còn: sơ đồ lưới CEDEX (chờ ảnh 7 mặt từ app Maersk), Giám định trên kệ + Cấp vỏ dùng cùng khối.

## 19. eEIR v4.3 — đọc lại đầy đủ (người dùng gửi lại 2026-10-30) + bản chạy thử

**Sửa so với tóm tắt cũ (mục 12):**
- `bookingNo`: **9–11 ký tự chữ / số** (alphanumeric), bắt buộc khi **gate-out xuất rỗng theo booking** → DEC-199 đã nới.
- `grade`: lấy từ API 1 `smokeTested`; không có → **"N"** (không dùng Phân loại MATRAN).
- `damages[]` (6.1.2): không hư `0000`/tpIndicator 0 • hao mòn `0000`/3 (1–20 ảnh) • bên thứ 3: CEDEX + `damageType` 1–16 + `damageCarrierCode` 1–4 + `panelIndicatorCode` + `panelImageFilename` (`D_sketch_DX24_1`) + 1–3 ảnh / chỗ hư → DEC-200.
- `moveStatus`: 1 IN, 2 OUT, 3 STUFFING, 4 STRIPPING • `moveType` 1 POS / 2 IMP / 3 EXP • `containerStatus` 1 rỗng • `operator` 1 Maersk • `fgStatus` luôn 1 • `stSound` luôn Y • `damage` luôn null • `submittedLocalDate` = `createdLocalDate`.
- `containerNo`: 4 chữ + 7 số • `truckerRegno` bắt buộc ≤ 11 • email nhận PDF bắt buộc (`category` Shop).
- Ảnh: `imageName` chữ / số / chấm / gạch dưới, **không đuôi file**, trùng tên file đính kèm; gửi `multipart/form-data` (`inspectionDetails` + `files`); JSON mẫu dùng dạng `{"id":1}` cho containerStatus / operator → **chờ file inspectionDetails mẫu** (Maersk gửi qua email khi cấp khóa).
- API 1 **bắt buộc** gọi trước; lỗi (không phải cont Maersk / không có dữ liệu) → bỏ qua, làm tiếp.
- Lỗi 400 / 404 / **412 (sai mã shop)** / 500 → lưu lại, gửi lại khi API chạy; báo `eEIRsupport@maersk.com` tiêu đề "API connection error".
- Môi trường thử `api-stage.maersk.com` có **danh sách cont DRY thử** (PONU0000006, PONU0000027…). **Khóa staging in trong PDF — không chép vào repo / code.**
- Liên hệ xin khóa: `eEIRSupport@maersk.com` (+ người phụ trách eEIR ghi trong tài liệu mục 1.1).

**Phạm vi (DEC-201):** chỉ cont **MSK DRY** (DC / HC).

**Đã code (chạy thử, chưa màn hình):** `src/services/carriers/maersk/eeir.ts`
- `eeirInspections(state, range)` — phiếu Hạ vỏ (IN-EMPTY-IMP) / Cấp vỏ (OUT-EMPTY-EXP) / Cấp sale (chờ) + danh sách thiếu (ảnh, số xe ≤ 11, booking, số cont, cont hư chưa phân loại, W-SURVEY);
- `eeirInspectionDetails(i)` — JSON theo bảng trường 6.1; `eeirTypeSize` (`40DRY 45G1` / `99XXX 99X9`); `isEeirContainer`.
- Test: `tests/acceptance.test.ts` "eEIR chạy thử".

**Việc tiếp (phiên sau):** (1) tab **eEIR** trong Danh mục chung → EDI hãng tàu (lọc thời gian `DateRangeFilter`, bảng + `Pager`, bấm dòng mở `DetailDrawer` xem JSON); (2) migration chặn booking MSK ở database (DEC-199); (3) màn Giám định: cont MSK DRY có hư → chọn Hao mòn / Bên thứ 3 → CEDEX (DEC-200); (4) khi có khóa staging: Edge Function gọi API 1 / API 2.

## 21. Current Move (danh sách app eEIR thật — 2026-11-01)

8 lựa chọn: IN-EMPTY-IMPORT_RETURN • IN-EMPTY-POSITION • OUT-EMPTY-POSITION • OUT-EMPTY-EXPORT • IN-FULL-EXP • STUFFING • STRIPPING • OUT-FULL-DELIVERY. MATRAN (depot cont rỗng) dùng: **Hạ vỏ** IN-EMPTY-IMPORT_RETURN (moveStatus 1 / moveType 2) • **Nhập tàu** IN-EMPTY-POSITION (1 / 1) • **Cấp vỏ** OUT-EMPTY-EXPORT (2 / 3, booking bắt buộc) • **Cấp sale** OUT-EMPTY-POSITION (2 / 1, không booking) • **Xuất tàu** OUT-EMPTY-POSITION (2 / 1). Xuất tàu chưa chụp ảnh → người dùng chốt **tạm chưa gửi eEIR cho Xuất tàu** (`EEIR_SEND_VESSEL_EXPORT = false`).

## 22. Tình trạng eEIR (2026-11-02) — đã làm / còn thiếu

**Đã làm (chạy được trong app, chưa gửi Maersk):**
- Dữ liệu giám định đủ cho eEIR: Hạ vỏ (form eEIR, size, lưới CEDEX — DEC-203), Nhập tàu (DEC-203), **Giám định trên kệ (DEC-204)**, ảnh Cấp vỏ (DEC-198), booking 9–11 ký tự (DEC-199), chỉ cont MSK DRY (DEC-201), Current Move (mục 21).
- Phiếu eEIR chạy thử `src/services/carriers/maersk/eeir.ts`: `eeirInspections` (danh sách phiếu + lỗi thiếu) → `eeirInspectionDetails` (JSON đúng bảng trường v4.3 mục 6.1).
- Khung lấy thông tin cont từ hãng (`src/services/carriers/equipment.ts` — DEC-204): có nút trên màn Giám định, nguồn MSK đang "chưa kết nối".

**Ánh xạ trường gửi (API 2 `inspection/save`):**

| Trường | Lấy từ MATRAN | Tình trạng |
|---|---|---|
| createdLocalDate / createdUtcDate / submittedLocalDate | giờ tác nghiệp (GATE IN OK, Xe nâng cấp, Giám định Nhập tàu) | ✅ |
| user.surveyorId | client id eEIR của depot | ❌ **chưa có khóa** |
| containerStatus 1 • operator 1 • fgStatus 1 • stSound Y • damage null | cố định theo tài liệu | ✅ |
| moveStatus / moveType | Current Move (mục 21) | ✅ (Xuất tàu tạm không gửi) |
| containerTypeSize (`40DRY 45G1`) | size (Giám định chọn) + DRY + ISO Danh mục | ✅ tạm — nên lấy từ API 1 khi có khóa |
| bookingNo | Booking lệnh Cấp vỏ (cấp sale không cần) | ✅ |
| grade | API 1 `smokeTested` | ⚠ hiện gửi **N** — chờ API 1 |
| containerNo, productionYear | số cont, AGE | ✅ |
| damages[] (0000 / Hao mòn / Bên thứ 3 CEDEX + loại hư + bên gây hư) | form eEIR | ✅ |
| images + file ảnh (multipart) | ảnh cửa + ảnh eEIR + ảnh cấp vỏ | ✅ dữ liệu — ⚠ chưa thử gửi multipart |
| truckers.truckerRegno (≤ 11) | số xe | ✅ Hạ vỏ / Cấp vỏ / Nhập tàu |
| emails[] (category Shop) | email depot nhận PDF | ❌ **chưa có địa chỉ** (Q-060) |

**Chưa làm (cần khóa / quyết định):**
1. Máy chủ gửi (Supabase Edge Function): lấy `id_token` (2 giờ) → API 1 `getEquipmentDetails` → API 2 gửi phiếu kèm ảnh → lưu `inspectionId`; hàng chờ CHỜ GỬI / ĐÃ GỬI / LỖI, gửi lại, cảnh báo quá 24 giờ.
2. Tab **eEIR** ở Danh mục chung → EDI hãng tàu (danh sách phiếu theo ngày, lỗi thiếu, xem JSON, gửi lại).
3. Hồ sơ container: dòng "eEIR đã gửi" + `inspectionId` (+ PDF nếu làm mục 16).

**Cần người dùng chuẩn bị:**
1. **Khóa eEIR staging** (client id / secret) — gửi ticket mục 17 tới `eEIRSupport@maersk.com`. Khóa **không gửi cho agent**: bạn tự đặt bằng `npx supabase secrets set` khi Edge Function sẵn sàng.
2. **File mẫu `inspectionDetails` JSON** (Q-056) — xác định trường dạng số hay `{"id":1}`.
3. **Email depot nhận PDF eEIR** (Q-060) — chỉ địa chỉ email.
4. Maersk xác nhận **mã shop 3HY** (sai mã → lỗi 412) và eEIR có **thay CODECO** không (Q-061).
5. Nhập tàu: `truckerRegno` ghi gì (số xe / tên sà lan — Q-065).
6. Quyết định: Cấp vỏ (DEC-198) có dùng form eEIR như Hạ vỏ không; ảnh cấp vỏ tối đa 30 hay 20 (eEIR nhận ≤ 20 ảnh / mục).
