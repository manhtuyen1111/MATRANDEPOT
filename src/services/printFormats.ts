// ============================================================================
// DEC-242 — MẪU IN: chọn khổ giấy K80 / A5 / A4 cho từng loại phiếu.
//   Danh mục chung → Mẫu in, CHỈ ADMIN, chung cả depot (lưu company_profile.print_formats).
//   Chưa chọn = K80 (như cũ). Giao diện in chỉ hỏi printFormatOf — không tự đọc companyProfile.
// ============================================================================
import type { DepotState } from './depotStore';
import type { PrintDocKey, PrintFormat } from '../types/depot';
import { appendAudit } from './core';
import { assertAdmin } from './depotOperations';

export const PRINT_FORMATS: PrintFormat[] = ['K80', 'A5', 'A4'];
export const PRINT_FORMAT_LABELS: Record<PrintFormat, string> = {
  K80: 'K80 — giấy in nhiệt 80mm',
  A5: 'A5 — 148 × 210mm',
  A4: 'A4 — 210 × 297mm',
};
export const PRINT_DOC_LABELS: Record<PrintDocKey, string> = {
  EEIR_HA_VO: 'Phiếu EEIR Hạ vỏ',
  EEIR_CAP_VO: 'Phiếu EEIR Cấp vỏ',
  EEIR_NHAP_TAU: 'Phiếu EEIR Nhập tàu',
  EEIR_XUAT_TAU: 'Phiếu EEIR Xuất tàu',
  CUSTOMER_SLIP: 'Phiếu trả khách hàng',
  RECEIPT: 'Phiếu thu',
};
export const PRINT_DOC_KEYS = Object.keys(PRINT_DOC_LABELS) as PrintDocKey[];

export const printFormatOf = (state: DepotState | undefined, key: PrintDocKey): PrintFormat =>
  state?.companyProfile?.printFormats?.[key] || 'K80';

export function updatePrintFormats(state: DepotState, input: Partial<Record<PrintDocKey, PrintFormat>>): DepotState {
  assertAdmin(state);
  const next: Partial<Record<PrintDocKey, PrintFormat>> = {};
  for (const [k, v] of Object.entries(input)) {
    if (!PRINT_DOC_KEYS.includes(k as PrintDocKey)) throw new Error(`Loại phiếu không hợp lệ: ${k}`);
    if (!PRINT_FORMATS.includes(v as PrintFormat)) throw new Error(`Mẫu in không hợp lệ: ${v} (chỉ K80 / A5 / A4)`);
    next[k as PrintDocKey] = v as PrintFormat;
  }
  const summary = PRINT_DOC_KEYS.map((k) => `${PRINT_DOC_LABELS[k]}: ${next[k] || 'K80'}`).join('; ');
  return appendAudit(
    { ...state, companyProfile: { ...state.companyProfile, printFormats: next } },
    'ADMIN_UPDATE_COMPANY', 'CATALOG', 'COMPANY', `[Admin Danh mục chung] Mẫu in — ${summary}`,
  );
}
