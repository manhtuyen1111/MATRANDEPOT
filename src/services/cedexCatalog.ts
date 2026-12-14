// ============================================================================
// CODE CEDEX theo hãng tàu (DEC-206 — Danh mục chung → Sửa chữa → tab CODE CEDEX). Chỉ ADMIN sửa; khối Văn phòng xem.
//   MÃ VỊ TRÍ / MÃ HƯ HỎNG / MÃ VẬT LIỆU: Mã | Tên | Ghi chú | Trạng thái
//   MÃ SỬA CHỮA: đúng mẫu bảng giá hãng (AEMS Maersk) — Item Name | Repair Mode | Repair Name | Max Qty per work order |
//     Fixed man hour per work order | Repair Code | Material Rate (Excluding VAT)
// Mọi thêm / sửa / ngừng dùng / nhập Excel đi qua upsertCedexCodes / upsertRepairCodes (1 dòng hay nhiều dòng như nhau).
// Database khớp: catalog_upsert_cedex_codes / catalog_upsert_repair_codes (migration 20261127000001).
// Dùng cho Báo giá theo AEMS (Damage Code + Repair Code + Repair Loc code) — bước sau (docs/design/BAO_GIA_AEMS.md).
// ============================================================================
import type { CedexCode, CedexCodeKind, RepairCode } from '../types/depot';
import { CEDEX_CODE_KIND_LABELS, EEIR_DAMAGE_TYPES } from '../types/depot';
import type { DepotState } from './depotStore';
import { appendAudit, newId } from './core';
import { assertAdmin } from './depotOperations';

export const CEDEX_CODE_RE = /^[A-Z0-9]{1,10}$/;
export const REPAIR_ITEM_RE = /^[A-Z0-9-]{1,20}$/;
export const REPAIR_FIELD_RE = /^([A-Z0-9]{1,10}|-)$/; // Repair Mode / Repair Code: mã hoặc "-" (không áp dụng)
export const CEDEX_NAME_MAX = 255;

export type CedexCodeInput = {
  code: string; name: string; note?: string; isActive?: boolean;
  // DEC-209 — MÃ BỘ PHẬN: mặt / hàng / cột + mã hư / PP sửa dùng được; MÃ HƯ HỎNG: loại hư eEIR
  sides?: string[]; rows?: string[]; cols?: string[]; damageCodes?: string[]; methods?: string[]; eeirType?: number | null;
};
export const COMPONENT_SIDES = ['D', 'F', 'L', 'R', 'T', 'U', 'B'];
export const COMPONENT_ROWS = ['H', 'T', 'B', 'G', 'L', 'R'];
export const COMPONENT_COLS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];
export const codeList = (a?: string[]) => [...new Set((a || []).map((s) => s.trim().toUpperCase()).filter(Boolean))].sort();
export type RepairCodeInput = {
  itemName: string;
  repairMode: string;
  repairName: string;
  maxQty?: number | null;
  manHour: number;
  repairCode: string;
  materialRate: number;
  isActive?: boolean;
};

const up = (v?: string) => (v || '').trim().toUpperCase();
const isMoney = (n: number) => Number.isFinite(n) && n >= 0 && Math.round(n * 100) === Number((n * 100).toFixed(6));

function assertLine(state: DepotState, line: string) {
  if (!state.partners.some((p) => p.isShippingLine && p.code === line)) throw new Error('Vui lòng chọn HÃNG TÀU theo Danh mục chung.');
}

// Lỗi của 1 dòng (null = hợp lệ) — dùng cho xem trước khi nhập Excel và khi lưu
export function cedexCodeProblem(r: CedexCodeInput, kind?: CedexCodeKind): string | null {
  if (!CEDEX_CODE_RE.test(up(r.code))) return 'Mã gồm 1–10 chữ / số (không dấu cách).';
  if (!r.name?.trim()) return 'Thiếu tên.';
  if (r.name.trim().length > CEDEX_NAME_MAX || (r.note || '').trim().length > CEDEX_NAME_MAX) return `Tên / ghi chú tối đa ${CEDEX_NAME_MAX} ký tự.`;
  if (kind === 'COMPONENT') {
    const sides = codeList(r.sides);
    if (!sides.length || sides.some((s) => !COMPONENT_SIDES.includes(s))) return 'Mặt xuất hiện gồm D / F / L / R / T / U / B (ít nhất 1).';
    if (codeList(r.rows).some((s) => !COMPONENT_ROWS.includes(s))) return 'Hàng gồm H / T / B / G / L / R.';
    if (codeList(r.cols).some((s) => !COMPONENT_COLS.includes(s))) return 'Cột gồm 0–9 (0 = cột 10).';
  }
  if (kind === 'DAMAGE' && r.eeirType != null && !EEIR_DAMAGE_TYPES.some((t) => t.code === r.eeirType)) return 'Loại hư eEIR không hợp lệ.';
  return null;
}

export function repairCodeProblem(r: RepairCodeInput): string | null {
  if (!REPAIR_ITEM_RE.test(up(r.itemName))) return 'Item Name gồm 1–20 chữ / số / gạch (VD DR001).';
  if (!REPAIR_FIELD_RE.test(up(r.repairMode))) return 'Repair Mode là mã 1–10 chữ / số hoặc "-".';
  if (!r.repairName?.trim()) return 'Thiếu Repair Name.';
  if (r.repairName.trim().length > CEDEX_NAME_MAX) return `Repair Name tối đa ${CEDEX_NAME_MAX} ký tự.`;
  if (r.maxQty != null && !(Number.isInteger(r.maxQty) && r.maxQty >= 1)) return 'Max Qty là số nguyên ≥ 1 (bỏ trống = không giới hạn).';
  if (!isMoney(r.manHour)) return 'Fixed man hour là số ≥ 0, tối đa 2 số lẻ.';
  if (!REPAIR_FIELD_RE.test(up(r.repairCode))) return 'Repair Code là mã 1–10 chữ / số hoặc "-".';
  if (!isMoney(r.materialRate)) return 'Material Rate là số ≥ 0, tối đa 2 số lẻ.';
  return null;
}

function assertUnique<T>(rows: T[], key: (r: T) => string, label: string) {
  const seen = new Set<string>();
  for (const r of rows) {
    const k = key(r);
    if (seen.has(k)) throw new Error(`${label} ${k} bị trùng trong danh sách lưu.`);
    seen.add(k);
  }
}

// Thêm / sửa / ngừng dùng (trùng hãng + loại + mã → cập nhật dòng cũ)
export function upsertCedexCodes(state: DepotState, input: { shippingLineCode: string; kind: CedexCodeKind; rows: CedexCodeInput[] }): DepotState {
  assertAdmin(state);
  const line = input.shippingLineCode?.trim();
  assertLine(state, line);
  if (!CEDEX_CODE_KIND_LABELS[input.kind]) throw new Error('Loại mã không hợp lệ.');
  if (!input.rows.length) throw new Error('Không có dòng nào để lưu.');
  input.rows.forEach((r, i) => {
    const p = cedexCodeProblem(r, input.kind);
    if (p) throw new Error(`Dòng ${i + 1} (${r.code || '-'}): ${p}`);
  });
  const rows = input.rows.map((r) => ({
    code: up(r.code), name: r.name.trim(), note: r.note?.trim() || undefined, isActive: r.isActive ?? true,
    ...(input.kind === 'COMPONENT'
      ? { sides: codeList(r.sides), rows: codeList(r.rows), cols: codeList(r.cols), damageCodes: codeList(r.damageCodes), methods: codeList(r.methods) }
      : {}),
    ...(input.kind === 'DAMAGE' && r.eeirType != null ? { eeirType: r.eeirType } : {}),
  }));
  assertUnique(rows, (r) => r.code, 'Mã');
  let list = [...(state.cedexCodes || [])];
  for (const r of rows) {
    const i = list.findIndex((c) => c.shippingLineCode === line && c.kind === input.kind && c.code === r.code);
    const item: CedexCode = { id: i >= 0 ? list[i].id : newId('cdx'), shippingLineCode: line, kind: input.kind, ...r };
    if (i >= 0) list[i] = item;
    else list = [...list, item];
  }
  const label = CEDEX_CODE_KIND_LABELS[input.kind];
  return appendAudit({ ...state, cedexCodes: list }, 'ADMIN_UPSERT_CEDEX', 'CATALOG', `${line}-${input.kind}`,
    `[Admin Danh mục chung] CODE CEDEX ${label} hãng ${line}: lưu ${rows.length} mã${rows.length <= 3 ? ` (${rows.map((r) => r.code).join(', ')})` : ''}`);
}

export function upsertRepairCodes(state: DepotState, input: { shippingLineCode: string; rows: RepairCodeInput[] }): DepotState {
  assertAdmin(state);
  const line = input.shippingLineCode?.trim();
  assertLine(state, line);
  if (!input.rows.length) throw new Error('Không có dòng nào để lưu.');
  input.rows.forEach((r, i) => {
    const p = repairCodeProblem(r);
    if (p) throw new Error(`Dòng ${i + 1} (${r.itemName || '-'}): ${p}`);
  });
  const rows = input.rows.map((r) => ({
    itemName: up(r.itemName), repairMode: up(r.repairMode), repairName: r.repairName.trim(), maxQty: r.maxQty ?? undefined,
    manHour: r.manHour, repairCode: up(r.repairCode), materialRate: r.materialRate, isActive: r.isActive ?? true,
  }));
  assertUnique(rows, (r) => r.itemName, 'Item Name');
  let list = [...(state.repairCodes || [])];
  for (const r of rows) {
    const i = list.findIndex((c) => c.shippingLineCode === line && c.itemName === r.itemName);
    const item: RepairCode = { id: i >= 0 ? list[i].id : newId('rpc'), shippingLineCode: line, ...r };
    if (i >= 0) list[i] = item;
    else list = [...list, item];
  }
  return appendAudit({ ...state, repairCodes: list }, 'ADMIN_UPSERT_REPAIR_CODE', 'CATALOG', `${line}-REPAIR`,
    `[Admin Danh mục chung] MÃ SỬA CHỮA hãng ${line}: lưu ${rows.length} mã${rows.length <= 3 ? ` (${rows.map((r) => r.itemName).join(', ')})` : ''}`);
}

// 2026-12-14 (người dùng): XÓA 1 mã (chỉ Admin) — không bảng nào trỏ tới mã CEDEX / mã sửa chữa (báo giá chụp lại tên + giá)
export function deleteCedexCode(state: DepotState, input: { shippingLineCode: string; kind: CedexCodeKind; code: string }): DepotState {
  assertAdmin(state);
  const code = up(input.code);
  const hit = (state.cedexCodes || []).find((c) => c.shippingLineCode === input.shippingLineCode && c.kind === input.kind && c.code === code);
  if (!hit) throw new Error(`Không tìm thấy mã ${code}.`);
  return appendAudit({ ...state, cedexCodes: state.cedexCodes.filter((c) => c !== hit) }, 'ADMIN_DELETE_CEDEX', 'CATALOG', `${input.shippingLineCode}-${input.kind}`,
    `[Admin Cài đặt chung] Xóa ${CEDEX_CODE_KIND_LABELS[input.kind]} ${code} (${hit.name}) — hãng ${input.shippingLineCode}`);
}
export function deleteRepairCode(state: DepotState, input: { shippingLineCode: string; itemName: string }): DepotState {
  assertAdmin(state);
  const item = up(input.itemName);
  const hit = (state.repairCodes || []).find((c) => c.shippingLineCode === input.shippingLineCode && c.itemName === item);
  if (!hit) throw new Error(`Không tìm thấy mã sửa chữa ${item}.`);
  return appendAudit({ ...state, repairCodes: state.repairCodes.filter((c) => c !== hit) }, 'ADMIN_DELETE_REPAIR_CODE', 'CATALOG', `${input.shippingLineCode}-REPAIR`,
    `[Admin Cài đặt chung] Xóa MÃ SỬA CHỮA ${item} (${hit.repairName}) — hãng ${input.shippingLineCode}`);
}

// Danh sách theo hãng (+ loại), sắp theo mã
export const cedexCodesOf = (state: DepotState, line: string, kind: CedexCodeKind) =>
  (state.cedexCodes || []).filter((c) => c.shippingLineCode === line && c.kind === kind).sort((a, b) => a.code.localeCompare(b.code));
export const repairCodesOf = (state: DepotState, line: string) =>
  (state.repairCodes || []).filter((c) => c.shippingLineCode === line).sort((a, b) => a.itemName.localeCompare(b.itemName));

// ---------------------------------------------------------------------------
// EXCEL — cột màn hình = cột file (DEC-129). Nhập: tìm dòng tiêu đề trong 10 dòng đầu, đọc chữ hiển thị (giữ số 0 đầu: 0003)
// ---------------------------------------------------------------------------
export const REPAIR_COLUMNS = ['Item Name', 'Repair Mode', 'Repair Name', 'Max Qty per work order', 'Fixed man hour applicable per work order', 'Repair Code', 'Material Rate (Excluding VAT)', 'Trạng thái'];
const ACTIVE_TEXT = 'Đang dùng';
const INACTIVE_TEXT = 'Ngừng dùng';
export const activeText = (on: boolean) => (on ? ACTIVE_TEXT : INACTIVE_TEXT);

// DEC-209: cột riêng theo loại — MÃ BỘ PHẬN: Mặt | Hàng | Cột | Mã hư | PP sửa (nhiều giá trị cách nhau dấu phẩy); MÃ HƯ HỎNG: Loại hư eEIR (số)
export const COMPONENT_EXTRA_COLUMNS = ['Mặt', 'Hàng', 'Cột', 'Mã hư hỏng', 'PP sửa chữa'];
export const DAMAGE_EXTRA_COLUMNS = ['Loại hư eEIR'];
export const cedexColumns = (kind?: CedexCodeKind) => [
  'Mã', 'Tên', ...(kind === 'COMPONENT' ? COMPONENT_EXTRA_COLUMNS : kind === 'DAMAGE' ? DAMAGE_EXTRA_COLUMNS : []), 'Ghi chú', 'Trạng thái',
];
const joinList = (a?: string[]) => (a || []).join(', ');
export const cedexSheetRows = (codes: CedexCode[], kind?: CedexCodeKind) =>
  codes.map((c) => [
    c.code, c.name,
    ...(kind === 'COMPONENT' ? [joinList(c.sides), joinList(c.rows), joinList(c.cols), joinList(c.damageCodes), joinList(c.methods)] : kind === 'DAMAGE' ? [c.eeirType ?? ''] : []),
    c.note || '', activeText(c.isActive),
  ]);
export const repairSheetRows = (codes: RepairCode[]) =>
  codes.map((c) => [c.itemName, c.repairMode, c.repairName, c.maxQty ?? '', c.manHour, c.repairCode, c.materialRate, activeText(c.isActive)]);

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]/g, '');
// Tên cột chấp nhận (tiếng Việt / tiếng Anh, không phân biệt hoa thường, dấu cách, xuống dòng)
const CEDEX_HEADERS: Record<string, string[]> = {
  code: ['ma', 'code'], name: ['ten', 'name', 'description'], note: ['ghichu', 'note', 'notes'], status: ['trangthai', 'status'],
  sides: ['mat', 'sides', 'side'], rows: ['hang', 'rows', 'row'], cols: ['cot', 'cols', 'col'],
  damageCodes: ['mahuhong', 'mahu', 'damagecodes'], methods: ['ppsuachua', 'ppsua', 'methods'], eeirType: ['loaihueeir', 'eeirtype', 'loaihu'],
};
const splitList = (s: string) => s.split(/[,;\s]+/).map((x) => x.trim().toUpperCase()).filter(Boolean);
const REPAIR_HEADERS: Record<string, string[]> = {
  itemName: ['itemname'], repairMode: ['repairmode', 'mode'], repairName: ['repairname'], maxQty: ['maxqtyperworkorder', 'maxqty'],
  manHour: ['fixedmanhourapplicableperworkorder', 'fixedmanhour', 'manhour'], repairCode: ['repaircode'],
  materialRate: ['materialrateexcludingvat', 'materialrate'], status: ['trangthai', 'status'],
};

export interface ImportPreview<T> {
  rows: T[];
  errors: { row: number; message: string }[]; // row = số dòng trong file Excel
  rounded?: number[]; // dòng Excel có số > 2 số lẻ (ô chỉ HIỂN THỊ làm tròn) → đã làm tròn 2 số lẻ như Excel hiển thị
}

const parseStatus = (s: string) => !/^(ngung|ngungdung|inactive|n|0|khong)$/.test(norm(s));
const parseNumber = (s: string): number => {
  const t = s.replace(/\s/g, '');
  if (!t) return NaN;
  // 9,215.85 / 28,000.00 (dấu phẩy nghìn) hoặc 9.215,85 (kiểu Việt)
  const v = /,\d{1,2}$/.test(t) && t.includes('.') ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '');
  return Number(v);
};

type Grid = string[][];
async function readGrid(buffer: ArrayBuffer): Promise<Grid> {
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const ws = wb.worksheets[0];
  if (!ws) throw new Error('File Excel không có trang tính nào.');
  const grid: Grid = [];
  ws.eachRow({ includeEmpty: true }, (row, n) => {
    const cells: string[] = [];
    row.eachCell({ includeEmpty: true }, (cell, c) => {
      // Mã lưu dạng số + định dạng "0000" (hiện 0003) → giữ số 0 đầu
      const fmt = cell.numFmt || '';
      cells[c - 1] =
        typeof cell.value === 'number' && /^0+$/.test(fmt) ? String(cell.value).padStart(fmt.length, '0') : (cell.text ?? '').toString().trim();
    });
    grid[n - 1] = cells;
  });
  return grid.map((r) => r || []);
}

function locate(grid: Grid, headers: Record<string, string[]>, required: string[]) {
  for (let r = 0; r < Math.min(grid.length, 10); r++) {
    const keys = (grid[r] || []).map((h) => norm(h || ''));
    const idx: Record<string, number> = {};
    for (const [field, names] of Object.entries(headers)) {
      const i = keys.findIndex((k) => names.includes(k));
      if (i >= 0) idx[field] = i;
    }
    if (required.every((f) => idx[f] !== undefined)) return { headerRow: r, idx };
  }
  return null;
}

export function parseCedexGrid(grid: Grid, kind?: CedexCodeKind): ImportPreview<CedexCodeInput> {
  const found = locate(grid, CEDEX_HEADERS, kind === 'COMPONENT' ? ['code', 'name', 'sides'] : ['code', 'name']);
  if (!found) throw new Error(`Không thấy dòng tiêu đề — file cần các cột: ${cedexColumns(kind).join(' | ')}.`);
  const { headerRow, idx } = found;
  const out: ImportPreview<CedexCodeInput> = { rows: [], errors: [] };
  const get = (r: string[], f: string) => (idx[f] === undefined ? '' : r[idx[f]] || '');
  for (let n = headerRow + 1; n < grid.length; n++) {
    const r = grid[n] || [];
    if (r.every((v) => !v)) continue;
    const row: CedexCodeInput = { code: up(get(r, 'code')), name: get(r, 'name'), note: get(r, 'note') || undefined, isActive: parseStatus(get(r, 'status')) };
    if (kind === 'COMPONENT') Object.assign(row, { sides: splitList(get(r, 'sides')), rows: splitList(get(r, 'rows')), cols: splitList(get(r, 'cols')), damageCodes: splitList(get(r, 'damageCodes')), methods: splitList(get(r, 'methods')) });
    if (kind === 'DAMAGE' && get(r, 'eeirType').trim()) row.eeirType = Number(get(r, 'eeirType'));
    const p = cedexCodeProblem(row, kind);
    if (p) out.errors.push({ row: n + 1, message: `${row.code || '-'}: ${p}` });
    else if (out.rows.some((x) => x.code === row.code)) out.errors.push({ row: n + 1, message: `${row.code}: trùng mã trong file.` });
    else out.rows.push(row);
  }
  return out;
}

export function parseRepairGrid(grid: Grid): ImportPreview<RepairCodeInput> {
  const found = locate(grid, REPAIR_HEADERS, ['itemName', 'repairName', 'repairCode']);
  if (!found) throw new Error(`Không thấy dòng tiêu đề — file cần các cột: ${REPAIR_COLUMNS.slice(0, 7).join(' | ')}.`);
  const { headerRow, idx } = found;
  const out: ImportPreview<RepairCodeInput> = { rows: [], errors: [], rounded: [] };
  // Excel thường lưu số đầy đủ (VD công thức 1234.5678) nhưng ô định dạng 0.00 chỉ hiện 1,234.57 → lấy đúng số đang hiển thị
  const round2 = (v: number, n: number) => {
    const r = Math.round(v * 100) / 100;
    if (Number.isFinite(v) && Math.abs(r - v) > 1e-9 && !out.rounded!.includes(n)) out.rounded!.push(n);
    return r;
  };
  const get = (r: string[], f: string) => (idx[f] === undefined ? '' : r[idx[f]] || '');
  for (let n = headerRow + 1; n < grid.length; n++) {
    const r = grid[n] || [];
    if (r.every((v) => !v)) continue;
    const qty = get(r, 'maxQty');
    const row: RepairCodeInput = {
      itemName: up(get(r, 'itemName')), repairMode: up(get(r, 'repairMode')) || '-', repairName: get(r, 'repairName'),
      maxQty: qty ? parseNumber(qty) : null, manHour: round2(parseNumber(get(r, 'manHour') || '0'), n + 1), repairCode: up(get(r, 'repairCode')) || '-',
      materialRate: round2(parseNumber(get(r, 'materialRate') || '0'), n + 1), isActive: parseStatus(get(r, 'status')),
    };
    const p = repairCodeProblem(row);
    if (p) out.errors.push({ row: n + 1, message: `${row.itemName || '-'}: ${p}` });
    else if (out.rows.some((x) => x.itemName === row.itemName)) out.errors.push({ row: n + 1, message: `${row.itemName}: trùng Item Name trong file.` });
    else out.rows.push(row);
  }
  return out;
}

export async function readCedexExcel(buffer: ArrayBuffer, kind?: CedexCodeKind): Promise<ImportPreview<CedexCodeInput>> {
  return parseCedexGrid(await readGrid(buffer), kind);
}
export async function readRepairExcel(buffer: ArrayBuffer): Promise<ImportPreview<RepairCodeInput>> {
  return parseRepairGrid(await readGrid(buffer));
}
