import React, { useState } from 'react';
import { Search, Wrench, X } from 'lucide-react';
import { InfoGrid, PickBar, PickHeader, PickRow } from '../field-queues/PickQueue';
import { formatDateTime } from '../../services/datetime';
import { REPAIR_STATUS_LABELS } from '../../services/reports';
import type { DepotState } from '../../services/depotStore';
import { bulkPlaceRepair } from '../../services/api';
import { openRepairOrderOf, pendingRepairPlacement } from '../../services/repairPlacement';
import { matchContainerNo, normalizeContainerQuery } from '../../services/containerSearch';
import { storageDays } from '../../services/core';
import { EMPTY_SLOT, Feedback, isSlotComplete, LocationText, Pager, primaryBtn, SlotPicker, SlotValue, QUEUE_PAGE_SIZE } from '../../components/shared';

// XE NÂNG — MNR LIST / CHỜ HẠ SC (DEC-215): ô tìm 7 số → danh sách thẻ (chia trang) → chọn cont → vị trí khu sửa chữa → HẠ SỬA CHỮA
export const RepairPlacementList: React.FC<{ state: DepotState; onUpdateState: (s: DepotState) => void; onOpenDossier?: (code: string) => void }> = ({ state, onUpdateState }) => {
  const queue = pendingRepairPlacement(state);
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = QUEUE_PAGE_SIZE; // danh sách chờ mobile: tối đa 20 / trang
  // 2026-12-12 (người dùng): chạm dòng = chọn (nhiều cont), HẠ SỬA CHỮA cả nhóm vào 1 vị trí; nút > bên phải mở hồ sơ
  const [selIds, setSelIds] = useState<string[]>([]);
  const [placing, setPlacing] = useState(false);
  const [openId, setOpenId] = useState(''); // nút > : xem thông tin sửa chữa ngay dưới dòng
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
          <PickHeader
            title={<><Wrench className="h-4 w-4 text-ink-muted" />MNR LIST<span className={`rounded-full px-2 py-px text-[11px] text-white ${queue.length ? 'bg-amber-500' : 'bg-navy-900'}`}>{rows.length}</span></>}
            total={rows.length} selected={rows.filter((c) => selIds.includes(c.id)).length}
            onAll={() => setSelIds(rows.map((c) => c.id))} onNone={() => setSelIds([])}
          />
          <ul className="divide-y divide-line">
            {pageRows.map((c) => {
              const wo = openRepairOrderOf(state, c);
              return (
                <PickRow
                  key={c.id}
                  code="SC" codeCls="bg-danger-bg text-danger-fg" testId="repair-placement-row"
                  selected={selIds.includes(c.id)} expanded={openId === c.id}
                  onToggle={() => toggle(c.id)} onExpand={() => setOpenId(openId === c.id ? '' : c.id)}
                  line1={<>
                    <span className="font-mono text-sm font-bold text-ink">{c.containerNo}</span>
                    <span className="rounded bg-canvas px-1.5 text-[10px] font-bold text-ink-muted">{c.size}{c.type}</span>
                    <span className="text-[10px] font-bold text-ink-muted">{c.shippingLineCode}</span>
                    <span className="ml-auto font-mono text-xs font-bold text-ink">{hoursOf(c) ?? '-'}H</span>
                  </>}
                  line2={<>
                    <span className="min-w-0 truncate font-mono"><LocationText loc={c} /></span>
                    <span className="ml-auto shrink-0">{storageDays(c.gateInAt)} ngày</span>
                  </>}
                  detail={<InfoGrid cells={[
                    ['Mã hồ sơ', <span className="font-mono">{c.masterDossierCode}</span>],
                    ['Số container', <span className="font-mono">{c.containerNo}</span>],
                    ['Size', c.size],
                    ['Type', c.type],
                    ['Thời gian hạ vỏ', <span className="font-mono">{formatDateTime(c.gateInAt)}</span>],
                    ['Giờ công sửa chữa', `${hoursOf(c) ?? '-'}H`],
                    ['Trạng thái sửa chữa', wo ? REPAIR_STATUS_LABELS[wo.workStatus] || wo.workStatus : 'Chờ sửa chữa'],
                    ['Tình trạng sửa chữa', (wo?.items || c.quotationItems || []).join(', ') || '-'],
                  ]} />}
                />
              );
            })}
            {!rows.length && <li className="px-3 py-8 text-center text-xs text-ink-muted">Không có cont chờ hạ sửa chữa.</li>}
          </ul>
          {rows.length > 0 && <Pager page={cur} pageCount={pages} total={rows.length} onPage={setPage} pageSize={pageSize} />}
        </div>
      )}
      {!placing && <PickBar count={selIds.length} total={queue.length} onClear={() => setSelIds([])} label={<><Wrench className="h-5 w-5" /> Hạ sửa chữa</>} onAction={() => { setPlacing(true); setSlot(EMPTY_SLOT); setSuccess(null); }} />}
    </div>
  );
};
