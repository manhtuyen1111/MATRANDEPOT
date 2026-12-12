import React, { useState } from 'react';
import { Check, ChevronRight, Clock, Search, Wrench, X } from 'lucide-react';
import type { DepotState } from '../../services/depotStore';
import { bulkPlaceRepair } from '../../services/api';
import { openRepairOrderOf, pendingRepairPlacement } from '../../services/repairPlacement';
import { matchContainerNo, normalizeContainerQuery } from '../../services/containerSearch';
import { storageDays } from '../../services/core';
import { EMPTY_SLOT, Feedback, isSlotComplete, LocationText, Pager, primaryBtn, SlotPicker, SlotValue, QUEUE_PAGE_SIZE } from '../../components/shared';

// XE NÂNG — MNR LIST / CHỜ HẠ SC (DEC-215): ô tìm 7 số → danh sách thẻ (chia trang) → chọn cont → vị trí khu sửa chữa → HẠ SỬA CHỮA
export const RepairPlacementList: React.FC<{ state: DepotState; onUpdateState: (s: DepotState) => void; onOpenDossier?: (code: string) => void }> = ({ state, onUpdateState, onOpenDossier }) => {
  const queue = pendingRepairPlacement(state);
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = QUEUE_PAGE_SIZE; // danh sách chờ mobile: tối đa 20 / trang
  // 2026-12-12 (người dùng): chạm dòng = chọn (nhiều cont), HẠ SỬA CHỮA cả nhóm vào 1 vị trí; nút > bên phải mở hồ sơ
  const [selIds, setSelIds] = useState<string[]>([]);
  const [placing, setPlacing] = useState(false);
  const [slot, setSlot] = useState<SlotValue>(EMPTY_SLOT);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const term = normalizeContainerQuery(q);
  const rows = term ? queue.filter((c) => matchContainerNo(c.containerNo, term)) : queue;
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const cur = Math.min(page, pages);
  const pageRows = rows.slice((cur - 1) * pageSize, cur * pageSize);
  const selected = queue.filter((c) => selIds.includes(c.id));
  const toggle = (id: string) => setSelIds((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const hoursOf = (c: (typeof queue)[number]) => openRepairOrderOf(state, c)?.laborHours ?? c.quotationLaborHours;

  const place = () => {
    if (!selected.length) return;
    const where = `${slot.blockCode}${slot.bay ? ` / ${slot.bay}-${slot.row}-${slot.tier}` : ''}`;
    if (selected.length > 1 && !window.confirm(`HẠ SỬA CHỮA ${selected.length} cont vào ${where}?\n${selected.map((c) => c.containerNo).join(', ')}`)) return;
    setError(null);
    try {
      const res = bulkPlaceRepair(state, { containerIds: selected.map((c) => c.id), ...slot });
      onUpdateState(res.state);
      if (res.done.length) setSuccess(`Đã HẠ SỬA CHỮA ${res.done.join(', ')} → ${where}.`);
      if (res.skipped.length) setError(`Chưa hạ: ${res.skipped.map((x) => `${x.containerNo} (${x.reason})`).join('; ')}`);
      setSelIds(res.skipped.map((x) => queue.find((c) => c.containerNo === x.containerNo)?.id || '').filter(Boolean));
      if (!res.skipped.length) setPlacing(false);
      setSlot(EMPTY_SLOT);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không hạ sửa chữa được');
    }
  };

  return (
    <div className="mx-auto w-full max-w-lg space-y-2.5 pb-24" data-testid="repair-placement">
      <Feedback error={error} success={success} onClose={() => { setError(null); setSuccess(null); }} />
      {placing && selected.length ? (
        <div className="space-y-3 rounded-xl border border-navy-900 bg-white p-3 text-xs">
          <div className="flex items-center gap-2">
            <span className="text-sm font-black text-ink">HẠ SỬA CHỮA · {selected.length} cont</span>
            <button type="button" onClick={() => setPlacing(false)} aria-label="Quay lại danh sách" className="ml-auto rounded-lg p-1.5 text-ink-muted"><X className="h-4 w-4" /></button>
          </div>
          <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line">
            {selected.map((c) => (
              <li key={c.id} className="flex items-center gap-2 px-2.5 py-1.5">
                <span className="font-mono text-sm font-black"><span className="text-amber-600">{c.containerNo.slice(0, 4)}</span>{c.containerNo.slice(4)}</span>
                <span className="rounded bg-canvas px-1.5 text-[10px] font-bold">{c.size}{c.type}</span>
                <span className="font-mono text-[11px] text-ink-muted"><LocationText loc={c} /></span>
                <span className="ml-auto font-bold">{hoursOf(c) ?? '-'}H</span>
              </li>
            ))}
          </ul>
          <div className="space-y-2 rounded-lg border border-line bg-canvas p-3">
            <span className="block font-bold text-ink">Vị trí khu sửa chữa *</span>
            <SlotPicker state={state} value={slot} onChange={setSlot} />
          </div>
          <button type="button" onClick={place} disabled={!isSlotComplete(slot, state)} className={`${primaryBtn} sticky bottom-7 w-full py-3 text-sm shadow-lg lg:static lg:shadow-none`}>
            <Wrench className="h-4 w-4" /> HẠ SỬA CHỮA {selected.length > 1 ? `(${selected.length} cont)` : ''}
          </button>
        </div>
      ) : (
        <div className="rounded-xl border border-line bg-white p-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-muted" />
            <input value={q} onChange={(e) => { setQ(e.target.value.toUpperCase()); setPage(1); }} placeholder="Nhập 7 số seri" inputMode="numeric" pattern="[0-9]*"
              aria-label="Tìm cont chờ hạ sửa chữa" autoComplete="off" spellCheck={false}
              className="input-xl h-14 w-full rounded-xl border border-line-strong bg-white pl-11 pr-10 font-mono text-2xl font-bold tracking-[0.12em] text-ink placeholder:font-sans placeholder:text-base placeholder:font-normal placeholder:tracking-normal" />
            {q && <button type="button" onClick={() => setQ('')} aria-label="Xóa ô tìm" className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-ink-muted"><X className="h-4 w-4" /></button>}
          </div>
        </div>
      )}

      {!placing && (
        <div className="overflow-hidden rounded-xl border border-line bg-white">
          <div className="flex items-center gap-1.5 border-b border-line px-3 py-2.5 text-xs font-bold uppercase text-ink">
            <Wrench className="h-4 w-4 text-ink-muted" />MNR LIST
            <span className={`ml-auto rounded-full px-2 py-px text-[11px] text-white ${queue.length ? 'bg-amber-500' : 'bg-navy-900'}`}>{rows.length}</span>
          </div>
          <ul className="divide-y divide-line">
            {pageRows.map((c) => {
              const on = selIds.includes(c.id);
              return (
                <li key={c.id} className={`flex items-stretch border-l-4 ${on ? 'border-accent bg-accent-soft' : 'border-transparent'}`}>
                  <button type="button" onClick={() => toggle(c.id)} aria-pressed={on} className="flex min-w-0 flex-1 items-center gap-2.5 py-2.5 pl-2 pr-1 text-left active:bg-canvas" data-testid="repair-placement-row">
                    <span className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-danger-bg text-[11px] font-extrabold text-danger-fg">
                      SC
                      <span className={`absolute -left-1 -top-1 grid h-4 w-4 place-items-center rounded-full text-white ring-2 ring-white ${on ? 'bg-accent' : 'bg-amber-500'}`}>
                        {on ? <Check className="h-3 w-3" strokeWidth={3.5} /> : <Clock className="h-2.5 w-2.5" strokeWidth={3.5} />}
                      </span>
                    </span>
                    <span className="min-w-0 flex-1 space-y-0.5">
                      <span className="flex items-center gap-2 whitespace-nowrap">
                        <span className="font-mono text-sm font-bold text-ink">{c.containerNo}</span>
                        <span className="rounded bg-canvas px-1.5 text-[10px] font-bold text-ink-muted">{c.size}{c.type}</span>
                        <span className="text-[10px] font-bold text-ink-muted">{c.shippingLineCode}</span>
                        <span className="ml-auto font-mono text-xs font-bold text-ink">{hoursOf(c) ?? '-'}H</span>
                      </span>
                      <span className="flex items-center gap-2 whitespace-nowrap text-[11px] text-ink-muted">
                        <span className="min-w-0 truncate font-mono"><LocationText loc={c} /></span>
                        <span className="ml-auto shrink-0">{storageDays(c.gateInAt)} ngày</span>
                      </span>
                    </span>
                  </button>
                  <button type="button" onClick={() => onOpenDossier?.(c.masterDossierCode)} aria-label={`Xem chi tiết ${c.containerNo}`} className="flex w-10 shrink-0 items-center justify-center text-ink-muted active:bg-canvas" data-testid="repair-placement-detail">
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </li>
              );
            })}
            {!rows.length && <li className="px-3 py-8 text-center text-xs text-ink-muted">Không có cont chờ hạ sửa chữa.</li>}
          </ul>
          {rows.length > 0 && <Pager page={cur} pageCount={pages} total={rows.length} onPage={setPage} pageSize={pageSize} />}
        </div>
      )}
      {!placing && selIds.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 px-3 pt-2.5 backdrop-blur" style={{ paddingBottom: 'max(0.625rem, env(safe-area-inset-bottom, 0px))' }} data-testid="repair-placement-bar">
          <div className="mx-auto flex w-full max-w-lg items-center gap-3">
            <button type="button" onClick={() => setSelIds([])} aria-label="Bỏ chọn" className="grid h-12 w-12 place-items-center rounded-xl border border-line-strong"><X className="h-5 w-5" /></button>
            <span className="flex-1 text-sm font-bold text-ink">Đã chọn {selIds.length}<span className="text-ink-muted">/{queue.length}</span></span>
            <button type="button" onClick={() => { setPlacing(true); setSlot(EMPTY_SLOT); setSuccess(null); }} className="flex h-12 items-center gap-2 rounded-xl bg-navy-900 px-5 text-sm font-black text-white">
              <Wrench className="h-5 w-5" /> Hạ sửa chữa
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
