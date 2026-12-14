import React, { useMemo, useState } from 'react';
import { ArrowLeft, ChartColumn, Check, Droplets } from 'lucide-react';
import type { DepotState } from '../../services/depotStore';
import type { ContainerRecord } from '../../types/depot';
import { completeCleaningTask } from '../../services/api';
import { matchContainerNo, normalizeContainerQuery } from '../../services/containerSearch';
import { containerNoFromQr, qrNextStep, type QrNextStep } from '../../services/driverRoute';
import { formatDateTime, parseDateTime, QUICK_RANGE_OPTIONS, quickRange, type QuickRangeKey } from '../../services/datetime';
import { OpTile } from '../../components/DeptHome';
import {
  cardLeadCls, cardLine1Cls, cardLine2Cls, cardListCls, cardRowCls, CompactSelect, ContSearch, Feedback, QrGuideBox, LocationText, mScreenCls, mScrollCls, Pager, QUEUE_PAGE_SIZE,
} from '../../components/shared';

// ============================================================================
// VỆ SINH — MÀN NGOÀI như Xe nâng / M&R (người dùng 2026-12-12): ô tìm nhanh 7 số seri (gõ → chạm cont → hoàn tất)
//   + ô vuông VỆ SINH (danh sách chờ, chọn nhiều) | BÁO CÁO (đã vệ sinh, lọc thời gian). Nghiệp vụ: completeCleaningTask.
// ============================================================================
export const CleaningHome: React.FC<{ state: DepotState; queue: ContainerRecord[]; onUpdateState: (s: DepotState) => void; onOpenList: () => void }> = ({ state, queue, onUpdateState, onOpenList }) => {
  const [view, setView] = useState<'HOME' | 'REPORT'>('HOME');
  const [q, setQ] = useState('');
  const [range, setRange] = useState('TODAY');
  const [page, setPage] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [guide, setGuide] = useState<QrNextStep | null>(null);
  const term = normalizeContainerQuery(q);
  const hits = term ? queue.filter((c) => matchContainerNo(c.containerNo, term)).slice(0, 8) : [];

  const done = useMemo(() => {
    const r0 = range === 'ALL' ? null : quickRange(range as Exclude<QuickRangeKey, 'CUSTOM'>);
    const from = r0 ? parseDateTime(r0.dateFrom)!.getTime() : 0;
    const to = r0 ? parseDateTime(r0.dateTo, 'end')!.getTime() : Infinity;
    return state.workOrders
      .filter((w) => w.category === 'CLEANING' && w.workStatus === 'COMPLETED' && w.completedAt && new Date(w.completedAt).getTime() >= from && new Date(w.completedAt).getTime() <= to)
      .sort((a, b) => (b.completedAt || '').localeCompare(a.completedAt || ''));
  }, [state.workOrders, range]);
  const today = formatDateTime(new Date()).slice(0, 10);
  const doneToday = state.workOrders.filter((w) => w.category === 'CLEANING' && w.workStatus === 'COMPLETED' && formatDateTime(w.completedAt).slice(0, 10) === today).length;

  const finish = (c: ContainerRecord) => {
    if (!window.confirm(`HOÀN TẤT VỆ SINH cont ${c.containerNo}?\n${c.cleaningItems.join(' · ')}`)) return;
    setError(null);
    try {
      onUpdateState(completeCleaningTask(state, { containerNo: c.containerNo }));
      setSuccess(`Đã hoàn tất VỆ SINH ${c.containerNo}.`);
      setQ('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không hoàn tất được');
    }
  };

  if (view === 'REPORT') {
    const rows = term ? done.filter((w) => matchContainerNo(w.containerNo, term)) : done;
    const pages = Math.max(1, Math.ceil(rows.length / QUEUE_PAGE_SIZE));
    const cur = Math.min(page, pages);
    return (
      <div className={`mx-auto w-full max-w-lg space-y-2.5 ${mScreenCls}`} data-testid="cleaning-report">
        <div className="flex shrink-0 items-center gap-2 rounded-xl border border-line bg-white px-2 py-1.5 text-ink">
          <button type="button" onClick={() => { setView('HOME'); setQ(''); }} aria-label="Về màn Vệ sinh" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg hover:bg-canvas"><ArrowLeft className="h-[18px] w-[18px]" /></button>
          <span className="text-sm font-bold tracking-tight">Vệ sinh · Báo cáo</span>
          <span className="ml-auto rounded-full bg-success-bg px-2 py-0.5 text-[11px] font-bold text-success-fg">{rows.length} đã vệ sinh</span>
        </div>
        <div className="flex items-center gap-2">
          <ContSearch value={q} onChange={(v) => { setQ(v); setPage(1); }} ariaLabel="Tìm cont đã vệ sinh" className="min-w-0 flex-1" />
          <CompactSelect value={range} onChange={(v) => { setRange(v); setPage(1); }} ariaLabel="Thời gian"
            options={[...QUICK_RANGE_OPTIONS.filter((o) => o.key !== 'CUSTOM').map((o) => ({ value: o.key, label: o.label })), { value: 'ALL', label: 'Tất cả' }]} />
        </div>
        <ul className={`${cardListCls} ${mScrollCls}`}>
          {rows.slice((cur - 1) * QUEUE_PAGE_SIZE, cur * QUEUE_PAGE_SIZE).map((w) => (
            <li key={w.id} className={cardRowCls}>
              <span className={`${cardLeadCls} bg-success-bg text-success-fg`}><Check className="h-4 w-4" strokeWidth={3} /></span>
              <span className="min-w-0 flex-1 space-y-1">
                <span className={cardLine1Cls}>
                  <span className="font-mono text-sm font-bold">{w.containerNo}</span>
                  <span className="ml-auto font-mono text-xs">{formatDateTime(w.completedAt)}</span>
                </span>
                <span className={cardLine2Cls}>
                  <span className="min-w-0 truncate">{w.items.join(' · ')}</span>
                  <span className="ml-auto shrink-0">{w.completedBy || ''}</span>
                </span>
              </span>
            </li>
          ))}
          {!rows.length && <li className="px-3 py-8 text-center text-xs text-ink-muted">Chưa có cont nào vệ sinh xong trong khoảng thời gian này.</li>}
        </ul>
        {rows.length > 0 && <Pager page={cur} pageCount={pages} total={rows.length} onPage={setPage} pageSize={QUEUE_PAGE_SIZE} />}
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-sm space-y-3 pb-24" data-testid="cleaning-home">
      <Feedback error={error} success={success} onClose={() => { setError(null); setSuccess(null); }} />
      <div className="flex items-center gap-2 rounded-xl border border-line bg-white p-2.5">
        <span className="rounded-lg bg-navy-900 p-1.5 text-white"><Droplets className="h-4 w-4" /></span>
        <span className="text-sm font-bold tracking-tight text-ink">VỆ SINH</span>
        <span className="ml-auto font-mono text-xs text-ink-muted">{queue.length} việc chờ</span>
      </div>
      {/* Tìm nhanh 7 số seri → chạm cont để hoàn tất (như Giám định / Xe nâng) */}
      {/* 2026-12-14: QUÉT QR phiếu → chỉ còn thẻ cont đó (chạm thẻ = HOÀN TẤT ngay nên không tự ghi — chạm 1 lần để xác nhận) */}
      <ContSearch value={q} onChange={setQ} ariaLabel="Tìm nhanh cont chờ vệ sinh" onScanQr={(raw) => {
        setError(null); setSuccess(null); setGuide(null);
        const no = containerNoFromQr(state, raw);
        if (!no) return setError(`Mã "${raw}" không phải phiếu tác nghiệp.`);
        if (!queue.some((c) => c.containerNo === no)) {
          const g = qrNextStep(state, raw); // không phải việc Vệ sinh → chỉ đường bộ phận kế tiếp
          return g ? setGuide(g) : setError(`Cont ${no} không có trong danh sách chờ vệ sinh.`);
        }
        setQ(no);
      }} />
      {guide && <QrGuideBox guide={guide} myDept="Vệ sinh" onClose={() => setGuide(null)} />}
      {term && (
        <ul className={cardListCls} data-testid="cleaning-quick-hits">
          {hits.map((c) => (
            <li key={c.id}>
              <button type="button" onClick={() => finish(c)} className={cardRowCls}>
                <span className={`${cardLeadCls} bg-navy-50 text-op-ha-vo`}>VS</span>
                <span className="min-w-0 flex-1 space-y-1">
                  <span className={cardLine1Cls}>
                    <span className="font-mono text-sm font-bold">{c.containerNo}</span>
                    <span className="rounded bg-canvas px-1.5 py-0.5 text-[11px] font-bold text-ink-muted">{c.size}{c.type}</span>
                    <span className="ml-auto rounded bg-navy-900 px-2 py-0.5 text-[11px] font-bold text-white">HOÀN TẤT</span>
                  </span>
                  <span className={cardLine2Cls}>
                    <span className="min-w-0 truncate">{c.cleaningItems.join(' · ')}</span>
                    <LocationText loc={c} className="ml-auto shrink-0 font-mono" />
                  </span>
                </span>
              </button>
            </li>
          ))}
          {!hits.length && <li className="px-3 py-6 text-center text-xs text-ink-muted">Không có cont "{term}" trong danh sách chờ vệ sinh.</li>}
        </ul>
      )}
      {!term && (
        <div className="grid grid-cols-3 gap-x-2 gap-y-4 px-1 py-1">
          <OpTile task={{ id: 'VS', top: 'VỆ SINH', bottom: 'CHỜ VS', icon: Droplets, tone: 'KHAC', badge: queue.length }} onOpen={onOpenList} />
          <OpTile task={{ id: 'REPORT', top: 'BÁO CÁO', bottom: `${doneToday} HÔM NAY`, icon: ChartColumn, tone: 'KHAC' }} onOpen={() => { setView('REPORT'); setPage(1); }} />
        </div>
      )}
    </div>
  );
};
