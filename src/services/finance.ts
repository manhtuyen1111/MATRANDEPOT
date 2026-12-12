// DEC-230: TÀI CHÍNH — Báo cáo CÔNG NỢ TTS (chỉ báo cáo, thu nợ ngoài app) + ĐỐI SOÁT TIỀN theo ngày / nhân viên thu.
//   Tính trên dữ liệu đã tải theo khoảng ngày (useReportState — Demo / database như Báo cáo Tổng hợp).
import type { DepotState } from './depotStore';
import { formatDateTime, parseDateTime } from './datetime';
import type { SheetData } from './reports';

export interface FinanceRange { dateFrom: string; dateTo: string }
const inRange = (iso: string | undefined, r: FinanceRange) => {
  if (!iso) return false;
  const t = new Date(iso).getTime();
  const from = parseDateTime(r.dateFrom)?.getTime() ?? -Infinity;
  const to = parseDateTime(r.dateTo, 'end')?.getTime() ?? Infinity;
  return t >= from && t <= to;
};
const SERVICE_LABEL: Record<string, string> = { GATE_IN: 'HẠ VỎ', GATE_OUT: 'CẤP VỎ' };

// ---------------------------------------------------------------------------
// CÔNG NỢ TTS
// ---------------------------------------------------------------------------
export interface DebtRow { dossierCode: string; containerNo: string; shippingLineCode: string; payerName: string; operation: string; amount: number; note: string; at: string }
export interface DebtReport { rows: DebtRow[]; byPayer: { payerName: string; count: number; amount: number }[]; total: number }

export function debtReport(state: DepotState, input: FinanceRange & { payer?: string; shippingLineCode?: string }): DebtReport {
  const payer = (input.payer || '').trim().toLowerCase();
  const rows = state.vouchers
    .filter((v) => v.status === 'DEFERRED' && inRange(v.confirmedAt || v.createdAt, input))
    .filter((v) => !payer || v.payerName.toLowerCase().includes(payer))
    .filter((v) => !input.shippingLineCode || v.shippingLineCode === input.shippingLineCode)
    .map((v): DebtRow => ({
      dossierCode: v.referenceCode || v.masterDossierCode, containerNo: v.containerNo, shippingLineCode: v.shippingLineCode, payerName: v.payerName,
      operation: SERVICE_LABEL[v.serviceType] || v.serviceType, amount: v.amount, note: v.ttsNote || '', at: v.confirmedAt || v.createdAt,
    }))
    .sort((a, b) => b.at.localeCompare(a.at));
  const map = new Map<string, { payerName: string; count: number; amount: number }>();
  for (const r of rows) {
    const g = map.get(r.payerName) || { payerName: r.payerName, count: 0, amount: 0 };
    g.count += 1;
    g.amount += r.amount;
    map.set(r.payerName, g);
  }
  return { rows, byPayer: [...map.values()].sort((a, b) => b.amount - a.amount), total: rows.reduce((s, r) => s + r.amount, 0) };
}

export const DEBT_COLUMNS = ['Mã hồ sơ', 'Số container', 'Hãng tàu', 'Khách hàng', 'Tác nghiệp', 'Số tiền', 'Ghi chú TTS', 'Thời gian ghi công nợ'];
export function debtSheets(r: DebtReport): SheetData[] {
  return [
    { name: 'CONG NO TTS', columns: DEBT_COLUMNS, rows: r.rows.map((x) => [x.dossierCode, x.containerNo, x.shippingLineCode, x.payerName, x.operation, x.amount, x.note, formatDateTime(x.at)]) },
    { name: 'THEO KHACH', columns: ['Khách hàng', 'Số lượt', 'Số tiền'], rows: [...r.byPayer.map((g) => [g.payerName, g.count, g.amount]), ['TỔNG', r.rows.length, r.total]] },
  ];
}

// ---------------------------------------------------------------------------
// ĐỐI SOÁT TIỀN theo NGÀY + NHÂN VIÊN THU
// ---------------------------------------------------------------------------
export interface ReconRow { day: string; staff: string; cash: number; transfer: number; refund: number; net: number; prepaidUsed: number; receipts: number; refunds: number }
export interface ReconReport { rows: ReconRow[]; total: ReconRow }

export function reconciliationReport(state: DepotState, input: FinanceRange): ReconReport {
  const map = new Map<string, ReconRow>();
  const row = (iso: string, staff: string) => {
    const day = formatDateTime(iso).slice(0, 10);
    const key = `${day}|${staff}`;
    const r = map.get(key) || { day, staff, cash: 0, transfer: 0, refund: 0, net: 0, prepaidUsed: 0, receipts: 0, refunds: 0 };
    map.set(key, r);
    return r;
  };
  for (const p of state.paymentReceipts || []) {
    if (!inRange(p.issuedAt, input)) continue;
    const r = row(p.issuedAt, p.issuedBy);
    if (p.method === 'CASH') r.cash += p.amount;
    else r.transfer += p.amount;
    r.receipts += 1;
  }
  for (const s of state.refunds || []) {
    if (!inRange(s.issuedAt, input)) continue;
    const r = row(s.issuedAt, s.issuedBy);
    r.refund += s.amount;
    r.refunds += 1;
  }
  for (const d of state.receiptDeductions || []) {
    if (!inRange(d.performedAt, input)) continue;
    row(d.performedAt, d.performedBy).prepaidUsed += d.deductedAmount; // dòng cộng lại (hủy) là số âm
  }
  const rows = [...map.values()].map((r) => ({ ...r, net: r.cash + r.transfer - r.refund })).sort((a, b) => b.day.split('/').reverse().join('').localeCompare(a.day.split('/').reverse().join('')) || a.staff.localeCompare(b.staff));
  const total = rows.reduce(
    (t, r) => ({ ...t, cash: t.cash + r.cash, transfer: t.transfer + r.transfer, refund: t.refund + r.refund, net: t.net + r.net, prepaidUsed: t.prepaidUsed + r.prepaidUsed, receipts: t.receipts + r.receipts, refunds: t.refunds + r.refunds }),
    { day: 'TỔNG', staff: '', cash: 0, transfer: 0, refund: 0, net: 0, prepaidUsed: 0, receipts: 0, refunds: 0 } as ReconRow
  );
  return { rows, total };
}

export const RECON_COLUMNS = ['Ngày', 'Nhân viên thu', 'Số phiếu thu', 'Tiền mặt', 'Chuyển khoản', 'Số phiếu hoàn', 'Hoàn tiền (PHT-)', 'Thực thu', 'Trả trước đã dùng'];
export function reconSheets(r: ReconReport): SheetData[] {
  const line = (x: ReconRow) => [x.day, x.staff, x.receipts, x.cash, x.transfer, x.refunds, x.refund, x.net, x.prepaidUsed];
  return [{ name: 'DOI SOAT', columns: RECON_COLUMNS, rows: [...r.rows.map(line), line(r.total)] }];
}
