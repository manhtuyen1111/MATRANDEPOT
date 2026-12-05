import React from 'react';
import { Search, X } from 'lucide-react';
import type { DepotState } from '../services/depotStore';
import { CONTAINER_SEARCH_HINT, matchContainerNo, normalizeContainerQuery } from '../services/containerSearch';
import { conditionLabel } from '../types/depot';
import { LocationText } from './shared';

// ============================================================================
// Ô TÌM SỐ CONT Ở ĐẦU TRANG (người dùng 2026-12-05, bước 2 sắp xếp lại app): từ bất kỳ màn nào gõ số cont / 7 số seri
//   → danh sách lượt (đang trong bãi trước, mới nhất trước) → bấm mở HỒ SƠ CONTAINER. Chỉ tìm dữ liệu đã tải trên máy
//   (chế độ database: hồ sơ tải đủ khi mở — DEC-178). PC: ô tìm trên header; điện thoại: icon kính lúp mở ô tìm toàn chiều ngang.
// ============================================================================
const MAX = 8;

export function searchContainers(state: DepotState, query: string) {
  if (normalizeContainerQuery(query).length < 3) return [];
  return state.containers
    .filter((c) => matchContainerNo(c.containerNo, query))
    .sort((a, b) => Number(a.status === 'GATED_OUT') - Number(b.status === 'GATED_OUT') || (b.gateInAt || '').localeCompare(a.gateInAt || ''))
    .slice(0, MAX);
}

export const GlobalContainerSearch: React.FC<{ state: DepotState; onOpenDossier: (code: string) => void }> = ({ state, onOpenDossier }) => {
  const [q, setQ] = React.useState('');
  const [open, setOpen] = React.useState(false); // điện thoại: đang mở ô tìm
  const results = searchContainers(state, q);
  const pick = (code: string) => {
    onOpenDossier(code);
    setQ('');
    setOpen(false);
  };
  const box = (
    <div className="relative w-full">
      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden />
      <input
        value={q}
        onChange={(e) => setQ(e.target.value.toUpperCase())}
        onKeyDown={(e) => { if (e.key === 'Enter' && results[0]) pick(results[0].masterDossierCode); if (e.key === 'Escape') { setQ(''); setOpen(false); } }}
        placeholder={`Tìm cont: ${CONTAINER_SEARCH_HINT}`}
        aria-label="Tìm số container"
        autoComplete="off"
        spellCheck={false}
        enterKeyHint="search"
        autoFocus={open}
        className="h-9 w-full rounded-lg border border-line-strong bg-canvas pl-8 pr-8 font-mono text-sm uppercase text-ink focus:bg-white focus:outline-hidden"
      />
      {q && (
        <button type="button" onClick={() => setQ('')} aria-label="Xóa ô tìm" className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-1 text-ink-muted">
          <X className="h-3.5 w-3.5" />
        </button>
      )}
      {normalizeContainerQuery(q).length >= 3 && (
        <ul className="absolute inset-x-0 top-10 z-50 max-h-[60vh] overflow-y-auto rounded-xl border border-line bg-white shadow-xl" data-testid="global-search-results">
          {results.map((c) => (
            <li key={c.id}>
              <button type="button" onClick={() => pick(c.masterDossierCode)} className="flex w-full items-center gap-2 border-b border-line px-3 py-2 text-left text-xs last:border-0 hover:bg-canvas">
                <span className="min-w-0 flex-1 leading-tight">
                  <span className="block font-mono text-sm font-bold text-ink">{c.containerNo} <span className="text-[11px] font-normal text-ink-muted">{c.size}/{c.type} · {c.shippingLineCode}</span></span>
                  <span className="block font-mono text-[11px] text-ink-muted">{c.masterDossierCode}{c.status !== 'GATED_OUT' && <> · <LocationText loc={c} /></>}</span>
                </span>
                <span className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${c.status === 'GATED_OUT' ? 'bg-canvas text-ink-muted' : c.conditionClass === 'DAMAGE' ? 'bg-danger-bg text-danger-fg' : 'bg-success-bg text-success-fg'}`}>
                  {c.status === 'GATED_OUT' ? 'ĐÃ OUT' : conditionLabel(c.conditionClass)}
                </span>
              </button>
            </li>
          ))}
          {!results.length && <li className="px-3 py-4 text-center text-xs text-ink-muted">Không có cont "{q}" trong dữ liệu đã tải.</li>}
        </ul>
      )}
    </div>
  );
  return (
    <>
      <div className="hidden w-64 lg:block xl:w-80" data-testid="global-search">{box}</div>
      <button type="button" onClick={() => setOpen(true)} aria-label="Tìm container" className="shrink-0 rounded-md border border-line p-1.5 text-ink-muted lg:hidden">
        <Search className="h-4 w-4" />
      </button>
      {open && (
        <div className="fixed inset-x-0 top-0 z-50 flex items-center gap-2 border-b border-line bg-white p-2 shadow-lg lg:hidden">
          {box}
          <button type="button" onClick={() => { setQ(''); setOpen(false); }} className="shrink-0 px-2 text-xs font-semibold text-ink-muted">Đóng</button>
        </div>
      )}
    </>
  );
};
