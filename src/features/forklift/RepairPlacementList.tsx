import React, { useState } from 'react';
import { Clock, Search, Wrench, X } from 'lucide-react';
import type { DepotState } from '../../services/depotStore';
import { shiftContainer } from '../../services/api';
import { openRepairOrderOf, pendingRepairPlacement, REPAIR_PLACE_NOTE } from '../../services/repairPlacement';
import { matchContainerNo, normalizeContainerQuery } from '../../services/containerSearch';
import { formatDateTime } from '../../services/datetime';
import { EMPTY_SLOT, Feedback, isSlotComplete, LocationText, Pager, primaryBtn, SlotPicker, SlotValue, QUEUE_PAGE_SIZE } from '../../components/shared';
import { ConfirmSheet } from '../../components/MobileSelect';

// XE NÂNG — MNR LIST / CHỜ HẠ SC (DEC-215): ô tìm 7 số → danh sách thẻ (chia trang) → chọn cont → vị trí khu sửa chữa → HẠ SỬA CHỮA
export const RepairPlacementList: React.FC<{ state: DepotState; onUpdateState: (s: DepotState) => void; onOpenDossier?: (code: string) => void }> = ({ state, onUpdateState }) => {
  const queue = pendingRepairPlacement(state);
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = QUEUE_PAGE_SIZE; // danh sách chờ mobile: tối đa 20 / trang
  const [selId, setSelId] = useState('');
  const [slot, setSlot] = useState<SlotValue>(EMPTY_SLOT);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const term = normalizeContainerQuery(q);
  const rows = term ? queue.filter((c) => matchContainerNo(c.containerNo, term)) : queue;
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const cur = Math.min(page, pages);
  const pageRows = rows.slice((cur - 1) * pageSize, cur * pageSize);
  const sel = queue.find((c) => c.id === selId);

  const [askSave, setAskSave] = React.useState(false);
  const place = () => {
    if (!sel) return;
    setError(null);
    try {
      onUpdateState(shiftContainer(state, { containerId: sel.id, ...slot, note: REPAIR_PLACE_NOTE }));
      setSuccess(`Đã HẠ SỬA CHỮA ${sel.containerNo} → ${slot.blockCode}${slot.bay ? ` / ${slot.bay}-${slot.row}-${slot.tier}` : ''}.`);
      setSelId('');
      setSlot(EMPTY_SLOT);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không hạ sửa chữa được');
    }
  };

  return (
    <div className="mx-auto w-full max-w-lg space-y-2.5 pb-24" data-testid="repair-placement">
      <Feedback error={error} success={success} onClose={() => { setError(null); setSuccess(null); }} />
      {sel ? (
        <div className="space-y-3 rounded-xl border border-navy-900 bg-white p-3 text-xs">
          <div className="flex items-center gap-2">
            <span className="font-mono text-lg font-black"><span className="text-amber-600">{sel.containerNo.slice(0, 4)}</span> {sel.containerNo.slice(4)}</span>
            <span className="rounded bg-canvas px-1.5 text-[11px] font-bold">{sel.size}{sel.type}</span>
            <button type="button" onClick={() => setSelId('')} aria-label="Bỏ chọn" className="ml-auto rounded-lg p-1.5 text-ink-muted"><X className="h-4 w-4" /></button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg bg-canvas px-2.5 py-1.5"><span className="block text-[10px] font-bold uppercase text-ink-muted">Vị trí hiện tại</span><span className="font-mono font-bold"><LocationText loc={sel} /></span></div>
            <div className="rounded-lg bg-canvas px-2.5 py-1.5"><span className="block text-[10px] font-bold uppercase text-ink-muted">Giờ công</span><span className="font-bold">{openRepairOrderOf(state, sel)?.laborHours ?? sel.quotationLaborHours ?? '-'}H</span></div>
          </div>
          <div className="space-y-2 rounded-lg border border-line bg-canvas p-3">
            <span className="block font-bold text-ink">Vị trí khu sửa chữa *</span>
            <SlotPicker state={state} value={slot} onChange={setSlot} />
          </div>
          <ConfirmSheet open={askSave} title="Xác nhận hạ sửa chữa?" message={<>Hạ vào <b className="font-mono">{slot.blockCode}{slot.bay ? ` / ${slot.bay}-${slot.row}-${slot.tier}` : ""}</b></>} items={sel ? [sel.containerNo] : []} confirmLabel="Hạ sửa chữa" onConfirm={() => { setAskSave(false); place(); }} onCancel={() => setAskSave(false)} />
          <button type="button" onClick={() => setAskSave(true)} disabled={!isSlotComplete(slot, state)} className={`${primaryBtn} sticky bottom-7 w-full py-3 text-sm shadow-lg lg:static lg:shadow-none`}>
            <Wrench className="h-4 w-4" /> HẠ SỬA CHỮA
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

      {!sel && (
        <div className="overflow-hidden rounded-xl border border-line bg-white">
          <div className="flex items-center gap-1.5 border-b border-line px-3 py-2.5 text-xs font-bold uppercase text-ink">
            <Wrench className="h-4 w-4 text-ink-muted" />MNR LIST · Chờ hạ SC
            <span className={`ml-auto rounded-full px-2 py-px text-[11px] text-white ${queue.length ? 'bg-amber-500' : 'bg-navy-900'}`}>{rows.length}</span>
          </div>
          <ul className="divide-y divide-line">
            {pageRows.map((c) => {
              const wo = openRepairOrderOf(state, c);
              return (
                <li key={c.id}>
                  <button type="button" onClick={() => { setSelId(c.id); setSlot(EMPTY_SLOT); setSuccess(null); }} className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left active:bg-canvas" data-testid="repair-placement-row">
                    <span className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-danger-bg text-[11px] font-extrabold text-danger-fg">
                      SC
                      <span className="absolute -left-1 -top-1 grid h-3.5 w-3.5 place-items-center rounded-full bg-amber-500 text-white ring-2 ring-white"><Clock className="h-2.5 w-2.5" strokeWidth={3.5} /></span>
                    </span>
                    <span className="min-w-0 flex-1 space-y-0.5">
                      <span className="flex items-center gap-2 whitespace-nowrap">
                        <span className="font-mono text-sm font-bold text-ink">{c.containerNo}</span>
                        <span className="rounded bg-canvas px-1.5 text-[10px] font-bold text-ink-muted">{c.size}{c.type}</span>
                        <span className="text-[10px] font-bold text-ink-muted">{c.shippingLineCode}</span>
                        <span className="ml-auto rounded-md bg-amber-50 px-1.5 py-0.5 text-[11px] font-bold text-amber-800">CHỜ HẠ SC</span>
                      </span>
                      <span className="flex items-center gap-2 whitespace-nowrap text-[11px] text-ink-muted">
                        <span className="font-mono font-semibold">{c.masterDossierCode}</span>
                        <span>· {wo?.laborHours ?? c.quotationLaborHours ?? '-'}H</span>
                        <span className="ml-auto shrink-0 font-mono">{formatDateTime(wo?.createdAt)}</span>
                      </span>
                      <span className="block font-mono text-[11px] text-ink-muted"><LocationText loc={c} /></span>
                    </span>
                  </button>
                </li>
              );
            })}
            {!rows.length && <li className="px-3 py-8 text-center text-xs text-ink-muted">Không có cont chờ hạ sửa chữa.</li>}
          </ul>
          {rows.length > 0 && <Pager page={cur} pageCount={pages} total={rows.length} onPage={setPage} pageSize={pageSize} />}
        </div>
      )}
    </div>
  );
};
