import type { DepotFeeCatalogItem, FeeTariffCategory } from '../types/depot';
import { appendAudit, newId } from './core';
import { DepotState, hasRolePermission } from './depotStore';
import { formatDateTime } from './datetime';

// ============================================================================
// BIỂU GIÁ — Cài đặt chung (DEC-248, người dùng chốt 2026-12-14)
//   - Mã tự nhảy BG-0001, 1 dãy chung, KHÔNG dùng lại số đã cấp (kể cả sau khi xóa).
//   - KHÔNG sửa đơn giá: đổi giá = tạo biểu giá mới + dừng biểu giá cũ. Chỉ sửa tên + thời gian sử dụng.
//   - Dừng sử dụng / dùng lại bất kỳ lúc nào. Xóa chỉ khi biểu giá chưa từng nằm trong chứng từ / phiếu thu.
//   - Thời gian sử dụng: Từ (bắt buộc) → Đến (trống = không thời hạn). Cùng Nhóm + Size + Type + Hãng tàu
//     không được có 2 biểu giá đang dùng có thời gian chồng nhau.
//   - Biểu giá đã dừng / ngoài thời gian KHÔNG được chọn khi lập chi phí (Hạ vỏ / Cấp vỏ / Phiếu thu trả trước).
//   Chứng từ đã lập giữ tên + đơn giá đã chụp (không đổi theo biểu giá).
// Database: supabase/migrations/20261214000003_fee_catalog_validity.sql
// ============================================================================

export const FEE_CODE_PREFIX = 'BG-';
const FEE_COUNTER_KEY = 'BG';

function assertAdmin(state: DepotState): void {
  if (!hasRolePermission(state.currentUser, ['ADMIN'])) {
    throw new Error('Từ chối quyền: Chỉ tài khoản Quản trị hệ thống (ADMIN) mới có quyền cấu hình BIỂU GIÁ.');
  }
}

const ms = (iso?: string) => (iso ? new Date(iso).getTime() : NaN);

// Biểu giá đang dùng được tại thời điểm `at`
export function isFeeUsable(f: DepotFeeCatalogItem, at: Date = new Date()): boolean {
  if (f.active === false) return false;
  const t = at.getTime();
  if (f.validFrom && ms(f.validFrom) > t) return false;
  if (f.validTo && ms(f.validTo) < t) return false;
  return true;
}

export function usableFees(catalog: DepotFeeCatalogItem[], at: Date = new Date()): DepotFeeCatalogItem[] {
  return (catalog || []).filter((f) => isFeeUsable(f, at));
}

export type FeeStatus = 'ACTIVE' | 'UPCOMING' | 'EXPIRED' | 'STOPPED';
export const FEE_STATUS_LABEL: Record<FeeStatus, string> = { ACTIVE: 'Đang dùng', UPCOMING: 'Chưa đến hạn', EXPIRED: 'Hết hạn', STOPPED: 'Đã dừng' };
export function feeStatus(f: DepotFeeCatalogItem, at: Date = new Date()): FeeStatus {
  if (f.active === false) return 'STOPPED';
  if (f.validFrom && ms(f.validFrom) > at.getTime()) return 'UPCOMING';
  if (f.validTo && ms(f.validTo) < at.getTime()) return 'EXPIRED';
  return 'ACTIVE';
}

// Mã biểu giá đã nằm trong chứng từ / phiếu thu nào chưa (chặn xóa)
export function isFeeUsed(state: DepotState, code: string): boolean {
  const owners: { feeLines?: { catalogCode: string }[] }[] = [
    ...(state.vouchers || []),
    ...(state.masterReceipts || []),
    ...(state.gateInOrders || []),
    ...(state.gateOutOrders || []),
  ];
  return owners.some((o) => (o.feeLines || []).some((l) => l.catalogCode === code));
}

const sameScope = (a: DepotFeeCatalogItem, b: Pick<DepotFeeCatalogItem, 'category' | 'size' | 'type' | 'shippingLineCode'>) =>
  (a.category || 'KHAC') === (b.category || 'KHAC') &&
  (a.size || '') === (b.size || '') &&
  (a.type || '') === (b.type || '') &&
  ((a.shippingLineCode || 'ALL') === (b.shippingLineCode || 'ALL'));

// 2 khoảng [from, to] chồng nhau (to trống = vô hạn)
const overlaps = (aFrom: string, aTo: string | undefined, bFrom: string | undefined, bTo: string | undefined) => {
  const af = ms(aFrom), at = aTo ? ms(aTo) : Infinity;
  const bf = bFrom ? ms(bFrom) : -Infinity, bt = bTo ? ms(bTo) : Infinity;
  return af <= bt && bf <= at;
};

function assertNoOverlap(state: DepotState, item: DepotFeeCatalogItem): void {
  // Nhóm Thu gom rác / Khác: nhiều mức (VD rác LV1 / LV2) cùng phạm vi → chỉ chặn khi trùng cả TÊN
  const clash = (state.feeCatalog || []).find(
    (f) =>
      f.id !== item.id &&
      f.active !== false &&
      sameScope(f, item) &&
      (item.category === 'NANG_HA' || f.name.trim().toUpperCase() === item.name.trim().toUpperCase()) &&
      overlaps(item.validFrom || '', item.validTo, f.validFrom, f.validTo)
  );
  if (clash) {
    throw new Error(
      `Trùng thời gian sử dụng với biểu giá ${clash.code} (${clash.name}, ${formatDateTime(clash.validFrom || '') || '—'} → ${clash.validTo ? formatDateTime(clash.validTo) : 'không thời hạn'}). ` +
        'Dừng biểu giá cũ hoặc đặt Đến ngày của biểu giá cũ trước Từ ngày của biểu giá mới.'
    );
  }
}

function checkPeriod(validFrom?: string, validTo?: string): void {
  if (!validFrom || Number.isNaN(ms(validFrom))) throw new Error('Vui lòng nhập thời gian bắt đầu sử dụng (Từ).');
  if (validTo && Number.isNaN(ms(validTo))) throw new Error('Thời gian kết thúc (Đến) không hợp lệ.');
  if (validTo && ms(validTo) <= ms(validFrom)) throw new Error('Thời gian kết thúc (Đến) phải sau thời gian bắt đầu (Từ).');
}

// Mã kế tiếp BG-NNNN: lớn hơn mọi mã BG- đã có và bộ đếm (không dùng lại số của biểu giá đã xóa)
export function nextFeeCode(state: DepotState): { code: string; seq: number } {
  let seq = state.codeCounters?.[FEE_COUNTER_KEY] ?? 0;
  for (const f of state.feeCatalog || []) {
    if (f.code?.startsWith(FEE_CODE_PREFIX)) {
      const n = Number(f.code.slice(FEE_CODE_PREFIX.length));
      if (Number.isFinite(n) && n > seq) seq = n;
    }
  }
  seq += 1;
  return { code: `${FEE_CODE_PREFIX}${String(seq).padStart(4, '0')}`, seq };
}

export function addDepotFeeCatalogItem(
  state: DepotState,
  input: {
    category?: FeeTariffCategory;
    size?: string;
    type?: string;
    shippingLineCode?: string;
    name?: string;
    defaultAmountInclVat: number;
    validFrom?: string; // ISO; trống = ngay bây giờ
    validTo?: string; // ISO; trống = không thời hạn
  }
): DepotState {
  assertAdmin(state);
  const amount = Number(input.defaultAmountInclVat);
  if (!Number.isFinite(amount) || amount < 0) throw new Error('Vui lòng nhập đơn giá (đã bao gồm VAT) hợp lệ.');

  const category: FeeTariffCategory = input.category || 'NANG_HA';
  const size = input.size?.trim() || undefined;
  const type = input.type?.trim() || undefined;
  const line = input.shippingLineCode?.trim().toUpperCase();
  const shippingLineCode = !line || line === 'ALL' ? 'ALL' : line;
  let name = input.name?.trim() || '';
  if (category === 'NANG_HA') {
    if (!name) name = `Nâng hạ vỏ ${size ? `${size}'` : ''} ${type || ''} — Hãng tàu ${shippingLineCode === 'ALL' ? 'Tất cả' : shippingLineCode} (Đã gồm VAT)`.replace(/\s+/g, ' ');
  } else if (category === 'THU_GOM_RAC') {
    if (!name) name = `Phí thu gom rác ${size ? `cont ${size}'` : 'tiêu chuẩn bãi'} (Đã gồm VAT)`;
  } else if (!name) {
    throw new Error('Vui lòng nhập tên biểu giá dịch vụ.');
  }
  const validFrom = input.validFrom || new Date().toISOString();
  const validTo = input.validTo || undefined;
  checkPeriod(validFrom, validTo);

  const { code, seq } = nextFeeCode(state);
  const item: DepotFeeCatalogItem = {
    id: newId('fee'),
    code,
    name,
    category,
    size: category === 'KHAC' ? undefined : size,
    type: category === 'NANG_HA' ? type : undefined,
    shippingLineCode: category === 'NANG_HA' ? shippingLineCode : undefined,
    defaultAmountInclVat: amount,
    active: true,
    validFrom,
    validTo,
  };
  assertNoOverlap(state, item);
  return appendAudit(
    { ...state, feeCatalog: [...(state.feeCatalog || []), item], codeCounters: { ...(state.codeCounters || {}), [FEE_COUNTER_KEY]: seq } },
    'ADMIN_ADD_FEE_CATALOG',
    'FEE_CATALOG',
    code,
    `[Admin Cài đặt chung] Thêm BIỂU GIÁ ${code}: ${name} (${amount.toLocaleString('vi-VN')}đ — Đã gồm VAT; ${formatDateTime(validFrom)} → ${validTo ? formatDateTime(validTo) : 'không thời hạn'})`
  );
}

// Sửa TÊN + THỜI GIAN SỬ DỤNG (không sửa đơn giá / nhóm / size / type / hãng — đổi giá thì tạo biểu giá mới)
export function updateFeeCatalogItem(
  state: DepotState,
  feeId: string,
  input: { name: string; validFrom: string; validTo?: string }
): DepotState {
  assertAdmin(state);
  const target = (state.feeCatalog || []).find((f) => f.id === feeId);
  if (!target) throw new Error('Không tìm thấy biểu giá.');
  const name = input.name.trim();
  if (!name) throw new Error('Vui lòng nhập tên biểu giá.');
  const validTo = input.validTo || undefined;
  checkPeriod(input.validFrom, validTo);
  const next: DepotFeeCatalogItem = { ...target, name, validFrom: input.validFrom, validTo };
  assertNoOverlap(state, next);
  return appendAudit(
    { ...state, feeCatalog: state.feeCatalog.map((f) => (f.id === feeId ? next : f)) },
    'ADMIN_UPDATE_FEE_CATALOG',
    'FEE_CATALOG',
    target.code,
    `[Admin Cài đặt chung] Sửa BIỂU GIÁ ${target.code}: ${name} (${formatDateTime(input.validFrom)} → ${validTo ? formatDateTime(validTo) : 'không thời hạn'})`
  );
}

// Dừng sử dụng / dùng lại
export function setFeeCatalogActive(state: DepotState, feeId: string, active: boolean): DepotState {
  assertAdmin(state);
  const target = (state.feeCatalog || []).find((f) => f.id === feeId);
  if (!target) throw new Error('Không tìm thấy biểu giá.');
  if ((target.active !== false) === active) return state;
  const next: DepotFeeCatalogItem = { ...target, active };
  if (active) assertNoOverlap(state, next);
  return appendAudit(
    { ...state, feeCatalog: state.feeCatalog.map((f) => (f.id === feeId ? next : f)) },
    'ADMIN_SET_FEE_ACTIVE',
    'FEE_CATALOG',
    target.code,
    `[Admin Cài đặt chung] ${active ? 'Dùng lại' : 'Dừng sử dụng'} biểu giá ${target.code} — ${target.name}`
  );
}

// Xóa: chỉ biểu giá CHƯA từng dùng trong chứng từ / phiếu thu
export function deleteDepotFeeCatalogItem(state: DepotState, feeId: string): DepotState {
  assertAdmin(state);
  const target = (state.feeCatalog || []).find((f) => f.id === feeId);
  if (!target) return state;
  if (isFeeUsed(state, target.code)) {
    throw new Error(`Biểu giá ${target.code} đã dùng trong chứng từ / phiếu thu — không xóa được. Hãy bấm Dừng sử dụng.`);
  }
  return appendAudit(
    { ...state, feeCatalog: state.feeCatalog.filter((f) => f.id !== feeId) },
    'ADMIN_DELETE_FEE_CATALOG',
    'FEE_CATALOG',
    target.code,
    `[Admin Cài đặt chung] Xóa BIỂU GIÁ [${target.code}] ${target.name}`
  );
}

// Dùng khi lập chi phí: biểu giá phải còn trong danh mục VÀ đang dùng được
export function requireUsableFee(state: DepotState, catalogId: string, at: Date = new Date()): DepotFeeCatalogItem {
  const cat = (state.feeCatalog || []).find((f) => f.id === catalogId);
  if (!cat) throw new Error('Biểu giá đã chọn không còn trong Danh mục chung. Vui lòng chọn lại.');
  if (!isFeeUsable(cat, at)) throw new Error(`Biểu giá ${cat.code} (${cat.name}) đã dừng hoặc ngoài thời gian sử dụng. Vui lòng chọn lại.`);
  return cat;
}
