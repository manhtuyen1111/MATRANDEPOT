// ============================================================================
// DEC-210: QR CHUYỂN KHOẢN CHUẨN VIETQR (NAPAS 247 — EMVCo Merchant Presented QR) — người dùng 2026-12-05.
//   App ngân hàng nào quét cũng tự điền: ngân hàng + số tài khoản + SỐ TIỀN + NỘI DUNG (= mã tham chiếu thanh toán).
//   Tạo QR KHÔNG phải đã thu tiền (DEC-031): chỉ ghi nhận khi ngân hàng báo có (SePay / API ngân hàng — làm sau)
//   hoặc Văn phòng xác nhận tay sau khi đối chiếu sao kê (DEC-152 / DEC-154).
//   Thông tin tài khoản nhận: Danh mục chung → Công ty (bankBin, bankAccountNo, bankAccountName).
// ============================================================================

// Ngân hàng hay dùng — mã BIN NAPAS (6 số). Ngân hàng khác: Admin chọn "Khác" và nhập BIN.
export const VIETQR_BANKS: { bin: string; code: string; name: string }[] = [
  { bin: '970436', code: 'VCB', name: 'Vietcombank' },
  { bin: '970418', code: 'BIDV', name: 'BIDV' },
  { bin: '970415', code: 'ICB', name: 'VietinBank' },
  { bin: '970405', code: 'VBA', name: 'Agribank' },
  { bin: '970407', code: 'TCB', name: 'Techcombank' },
  { bin: '970422', code: 'MB', name: 'MB Bank' },
  { bin: '970416', code: 'ACB', name: 'ACB' },
  { bin: '970432', code: 'VPB', name: 'VPBank' },
  { bin: '970423', code: 'TPB', name: 'TPBank' },
  { bin: '970403', code: 'STB', name: 'Sacombank' },
  { bin: '970437', code: 'HDB', name: 'HDBank' },
  { bin: '970443', code: 'SHB', name: 'SHB' },
  { bin: '970441', code: 'VIB', name: 'VIB' },
  { bin: '970426', code: 'MSB', name: 'MSB' },
  { bin: '970448', code: 'OCB', name: 'OCB' },
  { bin: '970431', code: 'EIB', name: 'Eximbank' },
  { bin: '970440', code: 'SEAB', name: 'SeABank' },
  { bin: '970449', code: 'LPB', name: 'LPBank' },
  { bin: '970428', code: 'NAB', name: 'Nam A Bank' },
  { bin: '970429', code: 'SCB', name: 'SCB' },
];
export const bankNameOf = (bin?: string) => VIETQR_BANKS.find((b) => b.bin === bin)?.name || (bin ? `BIN ${bin}` : '');

export const BANK_BIN_RE = /^\d{6}$/;
export const BANK_ACCOUNT_RE = /^[0-9A-Z]{4,19}$/;
export const TRANSFER_CONTENT_MAX = 50; // nhiều ngân hàng cắt nội dung QR dài hơn

const noAccent = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
/** Nội dung chuyển khoản an toàn cho mọi ngân hàng: không dấu, CHỮ HOA, chữ / số / dấu cách / gạch ngang */
export const transferContent = (s: string) =>
  noAccent(s || '').toUpperCase().replace(/[^A-Z0-9 -]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, TRANSFER_CONTENT_MAX);
/** Tên chủ tài khoản hiển thị: không dấu, CHỮ HOA (như app ngân hàng) */
export const accountHolderName = (s: string) => noAccent(s || '').toUpperCase().replace(/\s+/g, ' ').trim();

// TLV EMVCo: ID (2) + độ dài (2) + giá trị
const tlv = (id: string, value: string) => `${id}${String(value.length).padStart(2, '0')}${value}`;

/** CRC-16/CCITT-FALSE (đa thức 0x1021, khởi tạo 0xFFFF) — trường 63 của QR EMVCo */
export function crc16(s: string): string {
  let crc = 0xffff;
  for (let i = 0; i < s.length; i++) {
    crc ^= s.charCodeAt(i) << 8;
    for (let b = 0; b < 8; b++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export interface VietQrInput { bankBin: string; accountNo: string; amount: number; content: string }

// Lỗi cấu hình / dữ liệu (null = tạo được QR)
export function vietQrProblem(i: Partial<VietQrInput>): string | null {
  if (!BANK_BIN_RE.test(i.bankBin || '')) return 'Chưa cấu hình NGÂN HÀNG nhận tiền (Danh mục chung → Công ty).';
  if (!BANK_ACCOUNT_RE.test((i.accountNo || '').toUpperCase())) return 'Chưa cấu hình SỐ TÀI KHOẢN nhận tiền (Danh mục chung → Công ty).';
  if (!(Number.isInteger(i.amount) && (i.amount as number) > 0)) return 'Số tiền chuyển khoản phải là số nguyên dương (VND).';
  if (!transferContent(i.content || '')) return 'Thiếu nội dung chuyển khoản.';
  return null;
}

/** Chuỗi VietQR động (có số tiền): quét bằng app ngân hàng → tự điền tài khoản, số tiền, nội dung */
export function buildVietQr(i: VietQrInput): string {
  const problem = vietQrProblem(i);
  if (problem) throw new Error(problem);
  const merchant = tlv('00', 'A000000727') + tlv('01', tlv('00', i.bankBin) + tlv('01', i.accountNo.toUpperCase())) + tlv('02', 'QRIBFTTA');
  const body =
    tlv('00', '01') +            // phiên bản
    tlv('01', '12') +            // QR động (dùng 1 lần, có số tiền)
    tlv('38', merchant) +        // NAPAS 247 — chuyển nhanh đến tài khoản
    tlv('53', '704') +           // VND
    tlv('54', String(i.amount)) +
    tlv('58', 'VN') +
    tlv('62', tlv('08', transferContent(i.content))) + // nội dung chuyển khoản
    '6304';
  return body + crc16(body);
}
