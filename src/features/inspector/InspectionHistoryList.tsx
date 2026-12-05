import React, { useMemo, useState } from 'react';
import { Check, ChevronDown, Clock, FileText, Search } from 'lucide-react';
import type { DepotState } from '../../services/depotStore';
import type { GateInOrder, GateOutOrder } from '../../types/depot';
import { conditionLabel } from '../../types/depot';
import { formatDateTime, parseDateTime, QUICK_RANGE_OPTIONS, quickRange, type QuickRangeKey } from '../../services/datetime';
import { pendingReleasePhotos, releaseContainerOf } from '../../services/releasePhoto';

// ============================================================================
// DANH SÁCH GIÁM ĐỊNH HẠ VỎ + CẤP VỎ (người dùng 2026-12-05: gộp, hiển thị y như app giám định giamdinhMTD)
//   1 dòng lọc: Gate in / Gate out · Thời gian (bộ đếm "x cont" ở góc) → ô tìm số cont → danh sách:
//   ô IN / OUT (dấu góc trên trái: ✓ xong · đồng hồ đang chờ) | số cont + AV / DAMAGE · giờ + hãng | người giám định | nút hồ sơ
//   IN  = phiếu Giám định Hạ vỏ (✓ khi Văn phòng đã GATE IN OK)
//   OUT = cont MSK Xe nâng đã cấp: chờ Giám định chụp ảnh cấp vỏ (đồng hồ) / đã chụp (✓) — DEC-198
// ============================================================================
type Move = 'ALL' | 'IN' | 'OUT';
type RangeKey = Exclude<QuickRangeKey, 'CUSTOM'> | 'ALL';
export type InspectionRow =
  | { kind: 'IN'; id: string; containerNo: string; condition: string; at: string; line?: string; staff: string; done: boolean; dossier: string; order: GateInOrder }
  | { kind: 'OUT'; id: string; containerNo: string; condition: string; at: string; line?: string; staff: string; done: boolean; dossier: string; order: GateOutOrder };

const colPill = 'inline-flex w-[4.5rem] shrink-0 items-center justify-start rounded-md px-1.5 py-0.5 text-xs font-semibold';
const condPill = (c: string) =>
  `${colPill} ${c === 'DAMAGE' ? 'bg-danger-bg text-danger-fg' : c === 'W-SURVEY' || c === 'CHỜ CHỤP' ? 'bg-amber-50 text-amber-800' : 'bg-success-bg text-success-fg'}`;
const shortTime = (iso?: string) => { const t = formatDateTime(iso); return t ? `${t.slice(0, 5)} ${t.slice(11, 16)}` : '-'; }; // 30/11 19:42
const COL1 = 'w-[6.5rem] shrink-0';
const selectCls = 'h-9 w-full appearance-none rounded-lg border border-line-strong bg-white pl-2.5 pr-7 text-xs font-semibold text-ink focus:outline-hidden';

// Ô VUÔNG IN / OUT + dấu nhỏ góc trên trái (như app giám định)
export const MoveBox: React.FC<{ move: 'IN' | 'OUT'; done: boolean }> = ({ move, done }) => (
  <span className={`relative flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[11px] font-extrabold ${move === 'OUT' ? 'bg-ink-muted/15 text-ink' : done ? 'bg-success-bg text-success-fg' : 'bg-amber-50 text-ink'}`}
    aria-label={`${move} · ${done ? 'Hoàn thành' : 'Đang chờ'}`} data-testid={`move-box-${move}`}>
    {move}
    <span className={`absolute -left-1 -top-1 grid h-3.5 w-3.5 place-items-center rounded-full text-white ring-2 ring-white ${done ? 'bg-success-fg' : 'animate-pulse bg-amber-500'}`} aria-hidden>
      {done ? <Check className="h-2.5 w-2.5" strokeWidth={3.5} /> : <Clock className="h-2.5 w-2.5" strokeWidth={3.5} />}
    </span>
  </span>
);

const Select: React.FC<React.SelectHTMLAttributes<HTMLSelectElement> & { wrap?: string }> = ({ wrap = '', className = '', children, ...rest }) => (
  <label className={`relative ${wrap}`}>
    <select {...rest} className={`${selectCls} ${className}`}>{children}</select>
    <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden />
  </label>
);

// Gom dữ liệu: phiếu Hạ vỏ (IN) + lệnh cấp vỏ cần ảnh (OUT chờ / đã chụp)
export function inspectionRows(state: DepotState): InspectionRow[] {
  const ins: InspectionRow[] = state.gateInOrders
    .filter((o) => o.status !== 'CANCELLED')
    .map((o) => ({
      kind: 'IN', id: o.id, containerNo: o.containerNo || o.initialContainerHint || '—', condition: o.conditionClass, at: o.fieldRecordedAt,
      line: o.shippingLineCode, staff: o.fieldStaffName, done: o.status === 'GATE_IN_OK', dossier: o.masterDossierCode, order: o,
    }));
  const pending = new Set(pendingReleasePhotos(state).map((o) => o.id));
  const outs: InspectionRow[] = state.gateOutOrders
    .filter((o) => pending.has(o.id) || Boolean(o.releasePhotosAt))
    .map((o) => {
      const c = releaseContainerOf(state, o);
      return {
        kind: 'OUT', id: o.id, containerNo: o.containerNo, condition: o.releasePhotosAt ? c?.conditionClass || 'AV' : 'CHỜ CHỤP',
        at: o.releasePhotosAt || o.confirmedAt || o.createdAt, line: c?.shippingLineCode, staff: o.releasePhotosBy || '—',
        done: Boolean(o.releasePhotosAt), dossier: o.gateOutCode, order: o,
      };
    });
  return [...ins, ...outs].sort((a, b) => (b.at || '').localeCompare(a.at || ''));
}

export const InspectionHistoryList: React.FC<{
  state: DepotState;
  onOpen: (row: InspectionRow) => void;      // bấm dòng
  onOpenDossier?: (code: string) => void;    // nút hồ sơ cuối dòng
  only?: 'IN' | 'OUT';                       // tab Hạ vỏ / Cấp vỏ: chỉ 1 loại, ẩn ô lọc MoveType
}> = ({ state, onOpen, onOpenDossier, only }) => {
  const [moveSel, setMove] = useState<Move>('ALL');
  const move: Move = only || moveSel;
  const [range, setRange] = useState<RangeKey>('TODAY');
  const [q, setQ] = useState('');
  const all = useMemo(() => inspectionRows(state), [state]);
  const { from, to } = useMemo(() => {
    if (range === 'ALL') return { from: null, to: null };
    const r = quickRange(range);
    return { from: parseDateTime(r.dateFrom), to: parseDateTime(r.dateTo, 'end') };
  }, [range]);
  const term = q.trim().toUpperCase();
  const rows = all.filter((r) => {
    if (move !== 'ALL' && r.kind !== move) return false;
    if (term && !r.containerNo.includes(term)) return false;
    // việc còn CHỜ luôn hiện (không bị lọc thời gian) — như hàng chờ app giám định
    if (!r.done || !from || !to) return true;
    const t = new Date(r.at);
    return t >= from && t <= to;
  });
  const waiting = rows.filter((r) => !r.done).length;

  return (
    <div className="space-y-2" data-testid="inspection-history">
      {/* 1 dòng: MoveType · Thời gian (bộ đếm ở góc) */}
      <div className="flex items-center gap-2">
        {!only && <Select wrap="w-28 shrink-0" value={move} onChange={(e) => setMove(e.target.value as Move)} aria-label="Lọc MoveType" className={move !== 'ALL' ? 'border-navy-900 text-navy-900' : ''}>
          <option value="ALL">Tất cả</option>
          <option value="IN">Gate in</option>
          <option value="OUT">Gate out</option>
        </Select>}
        <div className="relative min-w-0 flex-1">
          <Select wrap="block" value={range} onChange={(e) => setRange(e.target.value as RangeKey)} aria-label="Thời gian">
            {QUICK_RANGE_OPTIONS.filter((o) => o.key !== 'CUSTOM').map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
            <option value="ALL">Tất cả (dữ liệu trên máy)</option>
          </Select>
          <span className="pointer-events-none absolute -top-2 right-2 z-10 flex items-center gap-1">
            {waiting > 0 && <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-50 px-1.5 py-px text-[11px] font-semibold text-ink shadow-sm"><Clock className="h-3 w-3" />{waiting} chờ</span>}
            <span className="rounded-full bg-navy-900 px-2 py-px text-[11px] font-bold text-white shadow-sm" data-testid="inspection-count">{rows.length} cont</span>
          </span>
        </div>
      </div>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden />
        <input value={q} onChange={(e) => setQ(e.target.value.toUpperCase())} placeholder="Tìm số container" enterKeyHint="search"
          className="h-9 w-full rounded-lg border border-line-strong bg-white py-1 pl-9 pr-3 font-mono text-sm text-ink" />
      </div>

      <ul className="divide-y divide-line rounded-xl border border-line bg-white">
        {rows.map((r) => (
          <li key={`${r.kind}-${r.id}`} className={`flex items-center gap-2 px-3 py-2.5 ${!r.done && r.kind === 'OUT' ? 'bg-amber-50/40' : ''}`}>
            <button type="button" onClick={() => onOpen(r)} className="flex min-w-0 flex-1 items-center gap-2 text-left" aria-label={`${r.kind} ${r.containerNo}`}>
              <MoveBox move={r.kind} done={r.done} />
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-1.5 overflow-hidden whitespace-nowrap">
                  <span className={`${COL1} font-mono text-[13px] font-bold text-ink`}>{r.containerNo}</span>
                  <span className={condPill(r.condition)}>{r.condition === 'CHỜ CHỤP' ? r.condition : conditionLabel(r.condition)}</span>
                </div>
                <div className="flex items-center gap-1.5 overflow-hidden whitespace-nowrap">
                  <span className={`${COL1} font-mono text-xs tabular-nums text-ink-muted`} title={formatDateTime(r.at)}>{shortTime(r.at)}</span>
                  {r.line && <span className="min-w-0 truncate text-xs text-ink-muted">{r.line}</span>}
                </div>
              </div>
              <div className="w-20 shrink-0 text-right leading-tight sm:w-28">
                <p className="truncate text-xs font-semibold text-ink" title={r.staff}>{r.staff}</p>
                <p className="mt-0.5 truncate font-mono text-[11px] text-ink-muted">{r.dossier}</p>
              </div>
            </button>
            {onOpenDossier && (
              <button type="button" onClick={() => onOpenDossier(r.kind === 'IN' ? r.dossier : (r.order as GateOutOrder).masterDossierCode || r.dossier)} aria-label={`Hồ sơ ${r.containerNo}`} title="Xem hồ sơ"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line-strong bg-white text-success-fg active:bg-navy-50">
                <FileText className="h-[18px] w-[18px]" />
              </button>
            )}
          </li>
        ))}
        {!rows.length && <li className="px-3 py-8 text-center text-xs text-ink-muted">Không có phiếu. Bấm + để giám định mới.</li>}
      </ul>
    </div>
  );
};
