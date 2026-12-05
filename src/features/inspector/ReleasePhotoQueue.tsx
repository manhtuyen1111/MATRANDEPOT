import React, { useState } from 'react';
import { Camera, Clock, Search, X } from 'lucide-react';
import type { DepotState } from '../../services/depotStore';
import { conditionLabel } from '../../types/depot';
import { pendingReleasePhotos, releaseContainerOf } from '../../services/releasePhoto';
import { matchContainerNo, normalizeContainerQuery } from '../../services/containerSearch';
import { formatDateTime } from '../../services/datetime';
import { LocationText, Pager, usePageSize } from '../../components/shared';

// ============================================================================
// GIÁM ĐỊNH — CẤP VỎ (người dùng 2026-12-05: giao diện như màn Đảo chuyển của Xe nâng)
//   Ô tìm 7 số seri / tiếp đầu ngữ ở trên cùng → bên dưới DANH SÁCH CHỜ CHỤP ẢNH CẤP VỎ (thẻ, đủ thông tin, chia trang).
//   Bấm thẻ (hoặc gõ đủ số trúng 1 cont) → mở màn chụp ảnh GATE OUT cho cont đó. Danh sách = pendingReleasePhotos (DEC-198).
// ============================================================================
export const ReleasePhotoQueue: React.FC<{ state: DepotState; onPick: (containerNo: string) => void }> = ({ state, onPick }) => {
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = usePageSize('giam-dinh-cap-vo-cho-chup', 20);
  const queue = pendingReleasePhotos(state).sort((a, b) => (a.confirmedAt || a.createdAt).localeCompare(b.confirmedAt || b.createdAt));
  const term = normalizeContainerQuery(q);
  const rows = term ? queue.filter((o) => matchContainerNo(o.containerNo, term)) : queue;
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const cur = Math.min(page, pages);
  const pageRows = rows.slice((cur - 1) * pageSize, cur * pageSize);
  const type = (v: string) => {
    const next = v.toUpperCase();
    setQ(next);
    setPage(1);
    const n = normalizeContainerQuery(next);
    const hits = queue.filter((o) => matchContainerNo(o.containerNo, n));
    if ((/^\d{7}$/.test(n) || /^[A-Z]{4}\d{7}$/.test(n)) && hits.length === 1) onPick(hits[0].containerNo);
  };

  return (
    <div className="space-y-2.5" data-testid="release-photo-queue">
      <div className="rounded-xl border border-line bg-white p-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-muted" />
          <input value={q} onChange={(e) => type(e.target.value)} placeholder="Nhập 7 số seri" inputMode="numeric" pattern="[0-9]*" aria-label="Tìm cont chờ chụp ảnh cấp vỏ"
            autoComplete="off" spellCheck={false} autoFocus
            className="input-xl h-14 w-full rounded-xl border border-line-strong bg-white pl-11 pr-10 font-mono text-2xl font-bold uppercase tracking-[0.12em] text-ink placeholder:font-sans placeholder:text-base placeholder:font-normal placeholder:normal-case placeholder:tracking-normal" />
          {q && <button type="button" onClick={() => setQ('')} aria-label="Xóa ô tìm" className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-ink-muted"><X className="h-4 w-4" /></button>}
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-line bg-white">
        <div className="flex items-center gap-1.5 border-b border-line px-3 py-2.5 text-xs font-bold uppercase text-ink">
          <Camera className="h-4 w-4 text-ink-muted" />Danh sách chờ chụp ảnh cấp vỏ
          <span className={`ml-auto rounded-full px-2 py-px text-[11px] text-white ${queue.length ? 'bg-amber-500' : 'bg-navy-900'}`}>{rows.length}</span>
        </div>
        <ul className="divide-y divide-line">
          {pageRows.map((o) => {
            const c = releaseContainerOf(state, o);
            return (
              <li key={o.id}>
                <button type="button" onClick={() => onPick(o.containerNo)} className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left active:bg-canvas" data-testid="release-queue-row">
                  <span className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-op-cap-vo/10 text-[11px] font-extrabold text-op-cap-vo">
                    OUT
                    <span className="absolute -left-1 -top-1 grid h-3.5 w-3.5 place-items-center rounded-full bg-amber-500 text-white ring-2 ring-white"><Clock className="h-2.5 w-2.5" strokeWidth={3.5} /></span>
                  </span>
                  <span className="min-w-0 flex-1 space-y-0.5">
                    <span className="flex items-center gap-2 whitespace-nowrap">
                      <span className="font-mono text-sm font-bold text-ink">{o.containerNo}</span>
                      {c && <span className="rounded bg-canvas px-1.5 text-[10px] font-bold text-ink-muted">{c.size}{c.type}</span>}
                      {c?.shippingLineCode && <span className="text-[10px] font-bold text-ink-muted">{c.shippingLineCode}</span>}
                      <span className="ml-auto rounded-md bg-amber-50 px-1.5 py-0.5 text-[11px] font-bold text-amber-800">{c ? conditionLabel(c.conditionClass) : 'CHỜ CHỤP'}</span>
                    </span>
                    <span className="flex items-center gap-2 whitespace-nowrap text-[11px] text-ink-muted">
                      <span className="font-mono font-semibold text-navy-700">{o.gateOutCode}</span>
                      <span className="ml-auto shrink-0 font-mono">{formatDateTime(o.confirmedAt || o.createdAt)}</span>
                    </span>
                    <span className="flex items-center gap-2 whitespace-nowrap text-[11px] text-ink-muted">
                      <span>Xe <b className="font-semibold text-ink">{o.truckNo || '-'}</b></span>
                      {o.bookingNo && <span className="min-w-0 truncate">· BK {o.bookingNo}</span>}
                      {c?.currentBlock && <span className="ml-auto shrink-0 font-mono"><LocationText loc={c} /></span>}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
          {!rows.length && <li className="px-3 py-8 text-center text-xs text-ink-muted">{term ? `Không có cont "${q}" chờ chụp ảnh cấp vỏ.` : 'Không có cont chờ chụp ảnh cấp vỏ.'}</li>}
        </ul>
        {rows.length > 0 && <Pager page={cur} pageCount={pages} total={rows.length} onPage={setPage} pageSize={pageSize} onPageSize={setPageSize} />}
      </div>
    </div>
  );
};
