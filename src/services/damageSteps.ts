// ============================================================================
// DEC-209: NHẬP CHỖ HƯ "CHẠM TỪNG BƯỚC" (lấy từ app giám định giamdinhMTD) — mã lấy từ CODE CEDEX theo hãng (DEC-206):
//   ① Bộ phận (MÃ BỘ PHẬN, lọc theo mặt + hàng + cột của vị trí) → ② Mã hư hỏng (MÃ HƯ HỎNG → loại hư eEIR tự suy)
//   → ③ PP sửa chữa (MÃ PP SỬA CHỮA) → ④ Kích thước → ⑤ Số lượng → tự ghép Mô tả  BỘPHẬN/PP/KÍCHTHƯỚC/SL  (VD PAA/GS/30X20/1)
//   Bộ phận có gán mã hư / PP sửa → chỉ hiện các mã đó. Hay dùng lên đầu (tự học trên từng máy, localStorage).
//   Báo giá AEMS nhận sẵn Damage Code + Pcs (aemsDraftLines — services/aemsQuotation.ts).
// ============================================================================
import type { CedexCode, InspectionDamageItem } from '../types/depot';
import { EEIR_DAMAGE_TYPES } from '../types/depot';
import type { DepotState } from './depotStore';

export interface SurveyCatalog { components: CedexCode[]; damages: CedexCode[]; methods: CedexCode[] }
export const EMPTY_SURVEY_CATALOG: SurveyCatalog = { components: [], damages: [], methods: [] };

const byKind = (state: Pick<DepotState, 'cedexCodes'>, line: string, kind: CedexCode['kind']) =>
  (state.cedexCodes || []).filter((c) => c.shippingLineCode === line && c.kind === kind && c.isActive);
const catalogOfLine = (state: Pick<DepotState, 'cedexCodes'>, line: string): SurveyCatalog =>
  ({ components: byKind(state, line, 'COMPONENT'), damages: byKind(state, line, 'DAMAGE'), methods: byKind(state, line, 'METHOD') });
// DEC-211: mọi hãng giám định bằng ảnh — hãng chưa có danh mục riêng thì dùng danh mục của hãng đã có (mã bộ phận / hư / PP sửa là chung của depot)
export const surveyCatalogOf = (state: Pick<DepotState, 'cedexCodes'>, line?: string): SurveyCatalog => {
  if (!line) return EMPTY_SURVEY_CATALOG;
  const own = catalogOfLine(state, line);
  if (own.damages.length) return own;
  const other = (state.cedexCodes || []).find((c) => c.kind === 'DAMAGE' && c.isActive)?.shippingLineCode;
  return other ? catalogOfLine(state, other) : own;
};
export const hasSurveyCatalog = (cat?: SurveyCatalog) => Boolean(cat && cat.damages.length);

// Mã hư hỏng → loại hư eEIR (không gán → 16 Khác)
export const EEIR_OTHER = 16;
export const eeirTypeOf = (cat: SurveyCatalog, damageCode?: string): number => {
  const t = cat.damages.find((d) => d.code === damageCode)?.eeirType;
  return t && EEIR_DAMAGE_TYPES.some((x) => x.code === t) ? t : EEIR_OTHER;
};

/** Mặt + hàng của vị trí: LX23 → { side: 'L', row: 'X' }; mặt cố định E/I/N/X → row '' */
const SIDE_ROWS: Record<string, string[]> = {
  L: ['H', 'T', 'B', 'G'], R: ['H', 'T', 'B', 'G'], D: ['H', 'T', 'B', 'G'], F: ['H', 'T', 'B', 'G'],
  T: ['L', 'R'], U: ['L', 'R'], B: ['L', 'R'],
};
export function locationKey(location: string): { side: string; row: string } {
  const loc = (location || '').toUpperCase();
  const side = loc[0] || '';
  const row = SIDE_ROWS[side] && loc.length >= 2 && /[A-Z]/.test(loc[1]) ? loc[1] : '';
  return { side, row };
}
const colNum = (d: string) => (d === '0' ? 10 : Number(d));
/** Các cột của vị trí: LX23 → 2,3 · LT19 → 1…9 · LB0N → 0 (cột 10) */
export function locationCols(location: string): string[] {
  const loc = (location || '').toUpperCase();
  if (loc.length < 4 || !/[0-9]/.test(loc[2])) return [];
  const a = colNum(loc[2]);
  const b = /[0-9]/.test(loc[3]) ? colNum(loc[3]) : a;
  const out: string[] = [];
  for (let n = Math.min(a, b); n <= Math.max(a, b); n++) out.push(String(n % 10));
  return out;
}

/** Bộ phận ở vị trí này. Hàng X (chạm nhiều hàng): khớp nếu có ở ÍT NHẤT 1 hàng đã chạm (rows) */
export function componentsFor(components: CedexCode[], location: string, rows: string[] = []): CedexCode[] {
  const { side, row } = locationKey(location);
  const want = row === 'X' ? rows : row ? [row] : [];
  const cols = locationCols(location);
  return components.filter((p) => (p.sides || []).includes(side)
    && (!p.rows?.length || !want.length || p.rows.some((r) => want.includes(r)))
    && (!p.cols?.length || !cols.length || p.cols.some((c) => cols.includes(c))));
}

/** Mã hư / PP sửa hợp lệ của bộ phận (bộ phận không gán → tất cả) */
export const damagesFor = (cat: SurveyCatalog, component?: string) => {
  const p = cat.components.find((x) => x.code === component);
  const ok = p?.damageCodes?.length ? cat.damages.filter((d) => p.damageCodes!.includes(d.code)) : [];
  return ok.length ? ok : cat.damages;
};
export const methodsFor = (cat: SurveyCatalog, component?: string) => {
  const p = cat.components.find((x) => x.code === component);
  const ok = p?.methods?.length ? cat.methods.filter((d) => p.methods!.includes(d.code)) : [];
  return ok.length ? ok : cat.methods;
};

export type StepValue = Pick<InspectionDamageItem, 'component' | 'damageCode' | 'method' | 'dimension' | 'qty'>;
/** Mô tả tự ghép: BỘPHẬN/PP/KÍCHTHƯỚC/SL (phần trống bỏ) */
export const composeDescription = (v: StepValue) =>
  [v.component, v.method, v.dimension, v.qty ? String(v.qty) : ''].map((s) => (s || '').trim().toUpperCase()).filter(Boolean).join('/');
export const dimensionText = (a: string, b: string) => {
  const x = a.replace(/\D/g, '').slice(0, 4);
  const y = b.replace(/\D/g, '').slice(0, 4);
  return x && y ? `${x}X${y}` : x || y;
};

// ---- Tự học trên máy (hay dùng lên đầu) ----
const LEARN_KEY = 'matran_damage_learn'; // cùng khóa app giám định — dùng chung máy thì giữ thói quen
type Learn = Record<string, number>;
const readLearn = (): Learn => {
  try { return typeof localStorage === 'undefined' ? {} : JSON.parse(localStorage.getItem(LEARN_KEY) || '{}'); } catch { return {}; }
};
const learnKey = (field: string, ctx: string, value: string) => `${field}|${ctx}|${value}`;

export function rememberChoice(location: string, v: StepValue) {
  if (typeof localStorage === 'undefined') return;
  const { side, row } = locationKey(location);
  const m = readLearn();
  const bump = (k: string) => { m[k] = (m[k] || 0) + 1; };
  if (v.component) { bump(learnKey('part', side + row, v.component)); bump(learnKey('part', side, v.component)); }
  for (const c of [...new Set([v.component, side, '*'].filter(Boolean) as string[])]) {
    if (v.damageCode) bump(learnKey('dmg', c, v.damageCode));
    if (v.method) bump(learnKey('repair', c, v.method));
  }
  if (v.dimension) bump(learnKey('size', v.component || side, v.dimension));
  const keep = Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 400);
  try { localStorage.setItem(LEARN_KEY, JSON.stringify(Object.fromEntries(keep))); } catch { /* đầy → bỏ qua */ }
}

/** Hay dùng (ngữ cảnh đầu nặng nhất) lên trước, còn lại giữ thứ tự danh mục */
export function ranked<T>(items: T[], value: (t: T) => string, field: string, ctxs: string[], learn: Learn = readLearn()): T[] {
  const score = (t: T) => ctxs.reduce((s, c, i) => s + (learn[learnKey(field, c, value(t))] || 0) * 1000 ** (ctxs.length - 1 - i), 0);
  return items.map((t, i) => ({ t, i, s: score(t) })).sort((a, b) => b.s - a.s || a.i - b.i).map((x) => x.t);
}
export function dimensionTips(component: string | undefined, side: string, n = 4, learn: Learn = readLearn()): string[] {
  const out: string[] = [];
  for (const ctx of [component, side].filter(Boolean) as string[]) {
    const pre = `size|${ctx}|`;
    Object.entries(learn).filter(([k]) => k.startsWith(pre)).sort((a, b) => b[1] - a[1])
      .forEach(([k]) => { const s = k.slice(pre.length); if (!out.includes(s)) out.push(s); });
  }
  return out.slice(0, n);
}
