// DEC-227: IMPORT TỒN VỎ ĐẦU KỲ — chỉ Admin, tất cả hoặc không.
//   File mẫu 10 cột: Số container* | Size* | Type* | Hãng tàu* | Ngày vào bãi* | Trạng thái* | AGE | Phân loại | Booking / số lệnh hạ | Ghi chú giám định
//   Mỗi cont: hồ sơ HV- mới (mã theo NGÀY VÀO BÃI — tránh vượt 999 mã / ngày khi import vài nghìn cont), TRONG BÃI, vị trí trống,
//   không chứng từ / phiếu thu / K80 / việc chờ / CODECO. AGE được trống (ngoại lệ DEC-147), sửa ở Tồn vỏ.
//   Database: RPC import_opening_stock (migration 20261208000003) — cùng quy tắc.
import type { ContainerRecord, GateInOrder } from '../types/depot';
import type { DepotState } from './depotStore';
import { appendAudit, assertPermission, newId, nowIso } from './core';
import { allocateCode } from './codes';
import { assertAdmin } from './depotOperations';
import { isValidContainerNo } from './containerOcr';
import { formatDateTime, parseDateTime } from './datetime';
import { stuffingOptions } from './stuffing';

export const OPENING_STOCK_COLUMNS = [
  'Số container', 'Size', 'Type', 'Hãng tàu', 'Ngày vào bãi', 'Trạng thái', 'AGE', 'Phân loại', 'Booking / số lệnh hạ', 'Ghi chú giám định',
] as const;
export const OPENING_STOCK_LABEL = 'TỒN ĐẦU KỲ';

export interface OpeningStockRow {
  containerNo: string;
  size: string;
  type: string;
  shippingLineCode: string;
  gateInAt: string; // ISO
  conditionClass: 'AV' | 'DAMAGE';
  manufactureYear?: number;
  stuffingClass?: string;
  bookingNo?: string;
  inspectionNote?: string;
}
export interface OpeningStockPreview {
  rows: (OpeningStockRow & { line: number })[];
  errors: { row: number; message: string }[]; // row = số dòng trong file Excel
}

const up = (v?: string) => (v || '').trim().toUpperCase();
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]/g, '');
const HEADERS: Record<keyof OpeningStockRow, string[]> = {
  containerNo: ['socontainer', 'socont', 'container', 'containerno'],
  size: ['size'],
  type: ['type'],
  shippingLineCode: ['hangtau', 'line', 'hang'],
  gateInAt: ['ngayvaobai', 'datein', 'ngayvao'],
  conditionClass: ['trangthai', 'status', 'condition'],
  manufactureYear: ['age', 'namsanxuat'],
  stuffingClass: ['phanloai', 'grade'],
  bookingNo: ['bookingsolenhha', 'booking', 'solenhha', 'solenh'],
  inspectionNote: ['ghichugiamdinh', 'ghichu', 'remark'],
};

// Kiểm tra 1 dòng — trả về câu lỗi (null = hợp lệ). Dùng chung cho xem trước và ghi.
export function openingStockRowProblem(state: DepotState, r: OpeningStockRow, now = new Date()): string | null {
  if (!/^[A-Z]{4}\d{7}$/.test(r.containerNo)) return 'Số container sai định dạng (4 chữ + 7 số).';
  if (!isValidContainerNo(r.containerNo)) return 'Số container sai chữ số kiểm tra (ISO 6346).';
  if (!(state.containerSizes || []).includes(r.size)) return `Size "${r.size || '-'}" không có trong Danh mục.`;
  if (!(state.containerTypes || []).includes(r.type)) return `Type "${r.type || '-'}" không có trong Danh mục.`;
  if (!state.partners.some((p) => p.isShippingLine && p.code === r.shippingLineCode)) return `Hãng tàu "${r.shippingLineCode || '-'}" không có trong Danh mục.`;
  const at = new Date(r.gateInAt);
  if (!r.gateInAt || Number.isNaN(at.getTime())) return 'Ngày vào bãi sai định dạng (dd/MM/yyyy HH:mm:ss).';
  if (at.getTime() > now.getTime()) return 'Ngày vào bãi sau thời điểm import.';
  if (r.conditionClass !== 'AV' && r.conditionClass !== 'DAMAGE') return 'Trạng thái chỉ nhận AV hoặc DAMAGE.';
  if (r.manufactureYear !== undefined && !(Number.isInteger(r.manufactureYear) && r.manufactureYear >= 1980 && r.manufactureYear <= now.getFullYear()))
    return `AGE phải là năm 1980 → ${now.getFullYear()}.`;
  if (r.stuffingClass && !stuffingOptions(state, r.shippingLineCode).includes(r.stuffingClass))
    return `Phân loại "${r.stuffingClass}" không có trong Danh mục của hãng ${r.shippingLineCode}.`;
  if (state.containers.some((c) => c.containerNo === r.containerNo && c.status !== 'GATED_OUT')) return 'Container đang có trong bãi.';
  return null;
}

type Grid = string[][];
export function parseOpeningStockGrid(state: DepotState, grid: Grid, now = new Date()): OpeningStockPreview {
  let headerRow = -1;
  const idx: Partial<Record<keyof OpeningStockRow, number>> = {};
  for (let r = 0; r < Math.min(grid.length, 10) && headerRow < 0; r++) {
    const keys = (grid[r] || []).map((h) => norm(h || ''));
    for (const [f, names] of Object.entries(HEADERS)) {
      const i = keys.findIndex((k) => names.includes(k));
      if (i >= 0) idx[f as keyof OpeningStockRow] = i;
    }
    if (['containerNo', 'size', 'type', 'shippingLineCode', 'gateInAt', 'conditionClass'].every((f) => idx[f as keyof OpeningStockRow] !== undefined)) headerRow = r;
    else for (const k of Object.keys(idx)) delete idx[k as keyof OpeningStockRow];
  }
  if (headerRow < 0) throw new Error(`Không thấy dòng tiêu đề — file cần các cột: ${OPENING_STOCK_COLUMNS.join(' | ')}.`);
  const out: OpeningStockPreview = { rows: [], errors: [] };
  const get = (r: string[], f: keyof OpeningStockRow) => (idx[f] === undefined ? '' : (r[idx[f]!] || '').trim());
  for (let n = headerRow + 1; n < grid.length; n++) {
    const r = grid[n] || [];
    if (r.every((v) => !v || !String(v).trim())) continue;
    const at = parseDateTime(get(r, 'gateInAt'));
    const age = get(r, 'manufactureYear');
    const row: OpeningStockRow = {
      containerNo: up(get(r, 'containerNo')).replace(/[\s.-]/g, ''),
      size: up(get(r, 'size')),
      type: up(get(r, 'type')),
      shippingLineCode: up(get(r, 'shippingLineCode')),
      gateInAt: at ? at.toISOString() : '',
      conditionClass: up(get(r, 'conditionClass')) as OpeningStockRow['conditionClass'],
      manufactureYear: age ? (/^\d+$/.test(age) ? Number(age) : NaN) : undefined,
      stuffingClass: up(get(r, 'stuffingClass')) || undefined,
      bookingNo: get(r, 'bookingNo') || undefined,
      inspectionNote: get(r, 'inspectionNote') || undefined,
    };
    const p = openingStockRowProblem(state, row, now);
    if (p) out.errors.push({ row: n + 1, message: `${row.containerNo || '-'}: ${p}` });
    else if (out.rows.some((x) => x.containerNo === row.containerNo)) out.errors.push({ row: n + 1, message: `${row.containerNo}: trùng số container trong file.` });
    else out.rows.push({ ...row, line: n + 1 });
  }
  return out;
}

// Đọc trang tính đầu tiên; ô ngày Excel → chuỗi dd/MM/yyyy HH:mm:ss (ExcelJS trả Date theo UTC = giờ ghi trong ô)
export async function readOpeningStockExcel(state: DepotState, buffer: ArrayBuffer): Promise<OpeningStockPreview> {
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const ws = wb.worksheets[0];
  if (!ws) throw new Error('File Excel không có trang tính nào.');
  const grid: Grid = [];
  ws.eachRow({ includeEmpty: true }, (row, n) => {
    const cells: string[] = [];
    row.eachCell({ includeEmpty: true }, (cell, c) => {
      const v = cell.value;
      cells[c - 1] =
        v instanceof Date
          ? formatDateTime(new Date(v.getUTCFullYear(), v.getUTCMonth(), v.getUTCDate(), v.getUTCHours(), v.getUTCMinutes(), v.getUTCSeconds()))
          : (cell.text ?? '').toString().trim();
    });
    grid[n - 1] = cells;
  });
  return parseOpeningStockGrid(state, grid.map((r) => r || []));
}

// GHI VÀO HỆ THỐNG — kiểm tra lại toàn bộ; còn 1 dòng lỗi thì không ghi gì.
export function importOpeningStock(state: DepotState, rows: OpeningStockRow[], now = new Date()): DepotState {
  assertAdmin(state);
  if (rows.length === 0) throw new Error('Không có dòng nào để import.');
  const seen = new Set<string>();
  rows.forEach((r, i) => {
    const p = openingStockRowProblem(state, r, now);
    if (p) throw new Error(`Dòng ${i + 1} (${r.containerNo || '-'}): ${p}`);
    if (seen.has(r.containerNo)) throw new Error(`Dòng ${i + 1}: ${r.containerNo} trùng trong danh sách.`);
    seen.add(r.containerNo);
  });
  const actor = state.currentUser.fullName;
  const at = nowIso();
  let next = state;
  const orders: GateInOrder[] = [];
  const containers: ContainerRecord[] = [];
  for (const r of rows) {
    const alloc = allocateCode(next, 'HV', new Date(r.gateInAt));
    const code = alloc.code;
    // Ghi tạm hồ sơ để bộ cấp mã thấy mã đã dùng
    next = { ...alloc.state, gateInOrders: [{ masterDossierCode: code } as GateInOrder, ...next.gateInOrders] };
    orders.push({
      id: newId('gin'),
      masterDossierCode: code,
      orderCode: code,
      gateInType: 'CUSTOMER_RETURN',
      openingStock: true,
      doorPhotoUrl: '',
      conditionClass: r.conditionClass,
      damageRemarks: [],
      stuffingClass: r.stuffingClass,
      cleaningItems: ['KHÔNG VỆ SINH'],
      manufactureYear: r.manufactureYear,
      fieldStaffName: actor,
      fieldRecordedAt: r.gateInAt,
      containerNo: r.containerNo,
      size: r.size,
      type: r.type,
      shippingLineCode: r.shippingLineCode,
      orderDocNo: r.bookingNo,
      officeStaffName: actor,
      officeVerifiedAt: at,
      feeAmount: 0,
      status: 'GATE_IN_OK',
      gateInOkAt: r.gateInAt,
      gateInOkBy: actor,
      nextDepartments: [],
    });
    containers.push({
      id: newId('cnt'),
      masterDossierCode: code,
      containerNo: r.containerNo,
      size: r.size,
      type: r.type,
      manufactureYear: r.manufactureYear,
      shippingLineCode: r.shippingLineCode,
      customerRep: '',
      status: 'IN_YARD',
      conditionClass: r.conditionClass,
      damageRemarks: [],
      stuffingClass: r.stuffingClass,
      cleaningItems: ['KHÔNG VỆ SINH'],
      activeQrCode: `QR-${code}`,
      isPaid: false,
      currentBlock: null,
      currentBay: null,
      currentRow: null,
      currentTier: null,
      needsCleaning: false,
      needsQuotation: false,
      needsRepair: false,
      forkliftShiftTask: 'NONE',
      isOnHold: false,
      openingStock: true,
      inspectionNote: r.inspectionNote,
      gateInAt: r.gateInAt,
    });
  }
  const done: DepotState = {
    ...next,
    gateInOrders: [...orders, ...state.gateInOrders],
    containers: [...containers, ...state.containers],
  };
  return appendAudit(done, 'ADMIN_IMPORT_OPENING_STOCK', 'CONTAINER', `${rows.length}`, `[Admin] Import ${OPENING_STOCK_LABEL}: ${rows.length} container`);
}

// Sửa AGE ở Tồn vỏ (DEC-227) — chỉ cont tồn đầu kỳ đang trong bãi
export function updateOpeningStockAge(state: DepotState, input: { containerId: string; manufactureYear: number | null }, now = new Date()): DepotState {
  assertPermission(state, 'OFFICE_NOTE', 'chỉ Văn phòng / Quản lý được sửa AGE ở Tồn vỏ.');
  const c = state.containers.find((x) => x.id === input.containerId);
  if (!c || c.status === 'GATED_OUT') throw new Error('Không tìm thấy container đang trong bãi.');
  if (!c.openingStock) throw new Error(`Chỉ sửa AGE cho container ${OPENING_STOCK_LABEL}.`);
  const y = input.manufactureYear;
  if (y !== null && !(Number.isInteger(y) && y >= 1980 && y <= now.getFullYear())) throw new Error(`AGE phải là năm 1980 → ${now.getFullYear()}.`);
  const next = { ...state, containers: state.containers.map((x) => (x.id === c.id ? { ...x, manufactureYear: y ?? undefined } : x)) };
  return appendAudit(next, 'UPDATE_AGE', 'CONTAINER', c.containerNo, `[Tồn vỏ] ${c.containerNo}: AGE ${c.manufactureYear ?? '—'} → ${y ?? '—'}`, c.masterDossierCode);
}
