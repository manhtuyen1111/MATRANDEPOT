// DEC-219: MÃ DANH MỤC TỰ SINH (không sửa) + KÝ HIỆU sửa được.
//   Mã: Hãng tàu HT01…, Khách hàng KH01…, Size SZ01…, Type TY01…, Phân loại đóng hàng PL01… — cấp tự động, duy nhất, không sửa.
//   Ký hiệu nghiệp vụ (MSK, 40, HC, S…) giữ nguyên trong `code` / danh sách size-type; Admin đổi được (không trùng) →
//   cập nhật mọi dữ liệu đang dùng ký hiệu đó. Database: migration 20261206000001_catalog_codes.sql (cùng quy tắc).
import type { DepotState } from './depotStore';
import { appendAudit } from './core';
import { assertAdmin } from './depotOperations';

export type CatalogSymbolKind = 'LINE' | 'CUSTOMER' | 'SIZE' | 'TYPE' | 'STUFFING';

// Mã kế tiếp theo tiền tố: HT01, HT02… (đủ 2 số)
export function nextCatalogCode(prefix: string, existing: (string | undefined)[]): string {
  const re = new RegExp(`^${prefix}(\\d+)$`);
  const max = existing.reduce((m, c) => {
    const hit = c ? re.exec(c) : null;
    return hit ? Math.max(m, Number(hit[1])) : m;
  }, 0);
  return `${prefix}${String(max + 1).padStart(2, '0')}`;
}

// Bổ sung mã cho dòng chưa có (không đổi mã đã có) — gọi sau khi thêm danh mục / khi nạp dữ liệu Demo
export function withCatalogCodes(state: DepotState): DepotState {
  let changed = false;
  const partnerCodes = state.partners.map((p) => p.catalogCode);
  const partners = state.partners.map((p) => {
    if (p.catalogCode) return p;
    changed = true;
    const catalogCode = nextCatalogCode(p.isShippingLine ? 'HT' : 'KH', partnerCodes);
    partnerCodes.push(catalogCode);
    return { ...p, catalogCode };
  });
  const fill = (list: string[], map: Record<string, string> | undefined, prefix: string) => {
    const next = { ...(map || {}) };
    for (const v of list) {
      if (next[v]) continue;
      changed = true;
      next[v] = nextCatalogCode(prefix, Object.values(next));
    }
    return next;
  };
  const sizeCodes = fill(state.containerSizes || [], state.sizeCatalogCodes, 'SZ');
  const typeCodes = fill(state.containerTypes || [], state.typeCatalogCodes, 'TY');
  const stuffCodes = (state.stuffingClasses || []).map((s) => s.catalogCode);
  const stuffingClasses = (state.stuffingClasses || []).map((s) => {
    if (s.catalogCode) return s;
    changed = true;
    const catalogCode = nextCatalogCode('PL', stuffCodes);
    stuffCodes.push(catalogCode);
    return { ...s, catalogCode };
  });
  return changed ? { ...state, partners, sizeCatalogCodes: sizeCodes, typeCatalogCodes: typeCodes, stuffingClasses } : state;
}

const SYMBOL_RE = /^[A-Z0-9_-]+$/;
// Trường dữ liệu dùng ký hiệu (cấp 1 của mỗi bản ghi trong các danh sách của state)
const FIELDS: Record<Exclude<CatalogSymbolKind, 'STUFFING'>, string[]> = {
  LINE: ['shippingLineCode'],
  CUSTOMER: ['customerCode'],
  SIZE: ['size'],
  TYPE: ['type'],
};

function replaceInLists(state: DepotState, fields: string[], from: string, to: string, filter?: (row: Record<string, unknown>) => boolean): DepotState {
  const next: Record<string, unknown> = { ...state };
  for (const [key, value] of Object.entries(state)) {
    if (!Array.isArray(value) || key === 'auditLogs') continue;
    let touched = false;
    const rows = value.map((row) => {
      if (!row || typeof row !== 'object') return row;
      const r = row as Record<string, unknown>;
      if (filter && !filter(r)) return row;
      let out: Record<string, unknown> | null = null;
      for (const f of fields) {
        if (r[f] === from) {
          out = out || { ...r };
          out[f] = to;
        }
      }
      if (out) touched = true;
      return out || row;
    });
    if (touched) next[key] = rows;
  }
  return next as unknown as DepotState;
}

// ĐỔI KÝ HIỆU (Admin) — giữ mã tự sinh; cập nhật mọi dữ liệu dùng ký hiệu cũ
export function renameCatalogSymbol(
  state: DepotState,
  input: { kind: CatalogSymbolKind; oldSymbol: string; newSymbol: string; shippingLineCode?: string }
): DepotState {
  assertAdmin(state);
  const from = input.oldSymbol.trim().toUpperCase();
  const to = input.newSymbol.trim().toUpperCase();
  if (!to || !SYMBOL_RE.test(to)) throw new Error('Ký hiệu mới chỉ gồm chữ / số (không dấu, không khoảng trắng).');
  if (to === from) return state;
  let next: DepotState;
  if (input.kind === 'LINE' || input.kind === 'CUSTOMER') {
    if (!state.partners.some((p) => p.code === from)) throw new Error(`Không tìm thấy ký hiệu ${from}.`);
    if (state.partners.some((p) => p.code === to)) throw new Error(`Ký hiệu ${to} đã tồn tại.`);
    next = { ...state, partners: state.partners.map((p) => (p.code === from ? { ...p, code: to } : p)) };
    next = replaceInLists(next, FIELDS[input.kind], from, to);
  } else if (input.kind === 'SIZE' || input.kind === 'TYPE') {
    const isSize = input.kind === 'SIZE';
    const list = (isSize ? state.containerSizes : state.containerTypes) || [];
    const label = isSize ? 'Size' : 'Type';
    if (!list.includes(from)) throw new Error(`Không tìm thấy ${label} ${from}.`);
    if (list.includes(to)) throw new Error(`${label} ${to} đã tồn tại.`);
    const renamed = list.map((v) => (v === from ? to : v));
    const map = { ...((isSize ? state.sizeCatalogCodes : state.typeCatalogCodes) || {}) };
    if (map[from]) { map[to] = map[from]; delete map[from]; }
    next = isSize
      ? { ...state, containerSizes: renamed, sizeCatalogCodes: map }
      : { ...state, containerTypes: renamed, typeCatalogCodes: map };
    next = replaceInLists(next, FIELDS[input.kind], from, to);
  } else {
    const line = input.shippingLineCode || '';
    const items = state.stuffingClasses || [];
    if (!items.some((s) => s.shippingLineCode === line && s.code === from)) throw new Error(`Không tìm thấy phân loại ${from}.`);
    if (items.some((s) => s.shippingLineCode === line && s.code === to)) throw new Error(`Phân loại ${to} đã tồn tại.`);
    next = { ...state, stuffingClasses: items.map((s) => (s.shippingLineCode === line && s.code === from ? { ...s, code: to } : s)) };
    next = replaceInLists(next, ['stuffingClass'], from, to, (r) => r.shippingLineCode === line);
  }
  return appendAudit(next, 'ADMIN_RENAME_SYMBOL', 'CATALOG', to, `[Admin Danh mục chung] Đổi ký hiệu ${input.kind}: ${from} → ${to}`);
}
