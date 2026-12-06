import React, { useMemo, useState } from 'react';
import { Check, ChevronDown, Clock, Search } from 'lucide-react';
import type { DepotState } from '../../services/depotStore';
import type { GateInOrder, GateOutOrder } from '../../types/depot';
import { conditionLabel } from '../../types/depot';
import { formatDateTime, parseDateTime, QUICK_RANGE_OPTIONS, quickRange, type QuickRangeKey } from '../../services/datetime';
import { pendingReleasePhotos, releaseContainerOf } from '../../services/releasePhoto';
import { ExportExcelButton, Pager, usePageSize , ConditionBadge, QUEUE_PAGE_SIZE } from '../../components/shared';
import { createPortal } from 'react-dom';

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

const colPill = 'inline-flex min-w-[4.5rem] shrink-0 items-center justify-start whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px] font-bold';
const condPill = (c: string) =>
  `${colPill} ${c === 'DAMAGE' ? 'bg-danger-bg text-danger-fg' : c === 'W-SURVEY' || c === 'CHỜ CHỤP' ? 'bg-amber-50 text-amber-800' : 'bg-success-bg text-success-fg'}`;
const selectCls = 'h-9 w-full appearance-none rounded-lg border border-line-strong bg-white pl-2.5 pr-7 text-xs font-semibold text-ink focus:outline-hidden';

// Ô VUÔNG IN (Hạ vỏ) / OUT (Cấp vỏ) / NT (Nhập tàu) / XT (Xuất tàu) + dấu nhỏ góc trên trái (như app giám định)
export type MoveKind = 'IN' | 'OUT' | 'NT' | 'XT';
export const MoveBox: React.FC<{ move: MoveKind; done: boolean }> = ({ move, done }) => (
  <span className={`relative flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[11px] font-extrabold ${move === 'OUT' || move === 'XT' ?'bg-ink-muted/15 text-ink' : done ? 'bg-success-bg text-success-fg' : 'bg-amber-50 text-ink'}`}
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
      kind: 'IN', id: o.id, containerNo: o.containerNo || o.initialContainerHint || '—', condition: o.conditionClass, at: o.rackInspectedAt || o.fieldRecordedAt, // giám định sau xong → lên đầu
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
  // 2026-12-05: lọc thời gian ở cuối dòng tìm kiếm, mặc định HÔM NAY
  const [range, setRange] = useState<RangeKey>('TODAY');
  const outDossiers = useMemo(() => new Set(state.containers.filter((c) => c.status === 'GATED_OUT').map((c) => c.masterDossierCode)), [state.containers]);
  const [q, setQ] = useState('');
  const all = useMemo(() => inspectionRows(state), [state]);
  const { from, to } = useMemo(() => {
    if (range === 'ALL') return { from: null, to: null };
    const r = quickRange(range);
    return { from: parseDateTime(r.dateFrom), to: parseDateTime(r.dateTo, 'end') };
  }, [range]);
  const term = q.trim().toUpperCase();
  const filtered = all.filter((r) => {
    if (move !== 'ALL' && r.kind !== move) return false;
    if (only === 'IN' && outDossiers.has(r.dossier)) return false; // cont đã OUT khỏi bãi → ẩn
    if (only === 'IN' && r.condition === 'W-SURVEY') return false; // còn chờ GIÁM ĐỊNH SAU → ở tab Giám định sau; xong mới sang Đã giám định
    if (term && !r.containerNo.includes(term)) return false;
    // việc còn CHỜ luôn hiện (không bị lọc thời gian) — như hàng chờ app giám định
    if (!r.done || !from || !to) return true;
    const t = new Date(r.at);
    return t >= from && t <= to;
  });
  // 2026-12-06 (người dùng): việc CÒN CHỜ lên đầu — chờ lâu nhất trước; việc đã xong bên dưới (mới nhất trước)
  const rows = [
    ...filtered.filter((r) => !r.done).sort((a, b) => (a.at || '').localeCompare(b.at || '')),
    ...filtered.filter((r) => r.done),
  ];
  const waiting = rows.filter((r) => !r.done).length;
  // Chia trang thống nhất toàn app (Pager — 20 / 50 / 100 dòng)
  const [page, setPage] = useState(1);
  const pageSize = QUEUE_PAGE_SIZE; // danh sách chờ mobile: tối đa 20 / trang
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const cur = Math.min(page, pages);
  const pageRows = rows.slice((cur - 1) * pageSize, cur * pageSize);

  return (
    <div className="space-y-2" data-testid="inspection-history">
      {/* 1 dòng: MoveType · Thời gian (bộ đếm ở góc) */}
      {!only && <div className="flex items-center gap-2">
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
      </div>}
      <div className="flex items-center gap-2">
      <div className="relative min-w-0 flex-1">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden />
        <input value={q} onChange={(e) => { setQ(e.target.value.toUpperCase()); setPage(1); }} placeholder="Tìm số container" enterKeyHint="search"
          className="h-9 w-full rounded-lg border border-line-strong bg-white py-1 pl-9 pr-3 font-mono text-sm text-ink" />
      </div>
      {only && <Select wrap="w-28 shrink-0" value={range} onChange={(e) => { setRange(e.target.value as RangeKey); setPage(1); }} aria-label="Thời gian">
        {QUICK_RANGE_OPTIONS.filter((o) => o.key !== 'CUSTOM').map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
        <option value="ALL">Tất cả</option>
      </Select>}
      </div>
      {only === 'IN' && <ExportToBackBar rows={rows} state={state} waiting={waiting} />}

      <ul className="divide-y divide-line rounded-xl border border-line bg-white">
        {pageRows.map((r) => (
          // 2026-12-05: thẻ 2 dòng — số cont + hãng | trạng thái ; mã hồ sơ | thời gian đầy đủ (dd/MM/yyyy HH:mm:ss — DEC-054).
          //   Không hiện người làm / nút hồ sơ: bấm thẻ để xem chi tiết.
          <li key={`${r.kind}-${r.id}`} className={!r.done && r.kind === 'OUT' ? 'bg-amber-50/40' : ''}>
            <button type="button" onClick={() => onOpen(r)} className="flex w-full min-w-0 items-center gap-2.5 px-3 py-2.5 text-left active:bg-canvas" aria-label={`${r.kind} ${r.containerNo}`}>
              <MoveBox move={r.kind} done={r.done} />
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex items-center gap-2 whitespace-nowrap">
                  <span className="font-mono text-sm font-bold tracking-wide text-ink">{r.containerNo}</span>
                  {r.line && <span className="rounded bg-canvas px-1.5 py-px text-[10px] font-bold text-ink-muted">{r.line}</span>}
                  {r.condition === 'CHỜ CHỤP' ? <span className={`ml-auto ${condPill(r.condition)} justify-center`}>{r.condition}</span> : <ConditionBadge condition={r.condition} className="ml-auto" />}
                </div>
                <div className="flex items-center gap-2 whitespace-nowrap text-[11px] text-ink-muted">
                  <span className="min-w-0 truncate font-mono font-semibold">{r.dossier || '—'}</span>
                  <span className="ml-auto shrink-0 font-mono tabular-nums">{formatDateTime(r.at) || '—'}</span>
                </div>
              </div>
            </button>
          </li>
        ))}
        {!rows.length && <li className="px-3 py-8 text-center text-xs text-ink-muted">Không có phiếu. Bấm + để giám định mới.</li>}
      </ul>
      {rows.length > 0 && <Pager page={cur} pageCount={pages} total={rows.length} onPage={setPage} pageSize={pageSize} />}
    </div>
  );
};

// Nút XUẤT EXCEL (icon) đặt lên dòng "‹ Giám định · Hạ vỏ" (DeptBackBar #dept-back-actions) — full thông tin theo bộ lọc đang xem
const ExportToBackBar: React.FC<{ rows: InspectionRow[]; state: DepotState; waiting: number }> = ({ rows, state, waiting }) => {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  // thanh tiêu đề có thể xuất hiện SAU khi danh sách đã mở (từ màn ô vuông) → kiểm tra lại mỗi lần vẽ
  React.useEffect(() => { const el = document.getElementById('dept-back-actions'); if (el !== slot) setSlot(el); });
  const btn = (<span className="flex items-center gap-1.5">
    {waiting > 0 && <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-50 px-1.5 py-px text-[11px] font-semibold text-ink"><Clock className="h-3 w-3" />{waiting}</span>}
    <span className="rounded-full bg-navy-900 px-2 py-px text-[11px] font-bold text-white" data-testid="inspection-count">{rows.length} cont</span>
    <ExportExcelButton iconOnly fileName={`GIAM-DINH-HA-VO-${new Date().toISOString().slice(0, 10)}.xlsx`} getSheets={() => [{
      name: 'GIÁM ĐỊNH HẠ VỎ',
      columns: ['Mã hồ sơ', 'Số container', 'Size', 'Type', 'Hãng tàu', 'Trạng thái', 'Đóng hàng', 'AGE', 'Vệ sinh', 'Hư hỏng / Remark', 'Ảnh không hư', 'Ảnh hao mòn', 'Số chỗ hư', 'Thời gian giám định', 'Người giám định', 'Văn phòng xác nhận'],
      rows: rows.filter((r) => r.kind === 'IN').map((r) => {
        const o = r.order as GateInOrder;
        const c = state.containers.find((x) => x.masterDossierCode === o.masterDossierCode);
        return [
          o.masterDossierCode, r.containerNo, c?.size || o.size || '', c?.type || o.type || '', o.shippingLineCode || '', conditionLabel(o.conditionClass),
          o.stuffingClass || '', o.manufactureYear || '', (o.cleaningItems || []).join(', '), (o.damageRemarks || []).join('; '),
          (o.survey?.noDamagePhotos.length || 0) + (o.doorPhotoUrl ? 1 : 0), o.survey?.wearTearPhotos.length || 0, o.survey?.damages.length || 0,
          formatDateTime(o.rackInspectedAt || o.fieldRecordedAt), o.fieldStaffName || '', o.officeVerifiedAt ? formatDateTime(o.officeVerifiedAt) : 'Chưa',
        ];
      }),
    }]} />
  </span>);
  // điện thoại: trên thanh tiêu đề; máy tính (thanh tiêu đề ẩn): cuối dòng tìm kiếm
  return <>{slot && createPortal(btn, slot)}<div className="hidden justify-end lg:flex">{btn}</div></>;
};