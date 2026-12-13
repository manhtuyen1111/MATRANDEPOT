// DEC-242: KHUNG PHIẾU IN theo mẫu in (K80 / A5 / A4) — dùng chung mọi phiếu (EEIR, phiếu trả khách, phiếu thu).
//   K80: khung nét đứt 76mm như cũ (DEC-161). A5 / A4: bố cục chứng từ văn phòng — đầu phiếu 2 cột (công ty | tên phiếu),
//   thông tin 2 cột, chân phiếu (xác nhận | QR) cạnh nhau; CSS ở src/index.css (.paper-sheet). printNow đặt khổ giấy.
import type { PrintFormat } from '../types/depot';

const BODY = 'mx-auto bg-white font-mono text-[11px] leading-snug text-ink';
export const sheetCls = (format: PrintFormat): string =>
  format === 'K80'
    ? `k80-sheet ${BODY} border-2 border-dashed border-ink px-2 py-2`
    : `paper-sheet paper-${format.toLowerCase()} ${BODY} border border-ink px-5 py-4`;
