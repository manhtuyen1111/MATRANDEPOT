import React, { useMemo, useState } from 'react';
import { shiftContainer } from '../../services/api';
import { ArrowLeftRight, ChevronDown, ChevronUp, History, Search, X } from 'lucide-react';
import { DepotState } from '../../services/depotStore';

import { formatLocation } from '../../services/core';
import {
  YARD_PROGRESS_LABELS,
  YARD_PROGRESSES,
  yardCondition,
  yardProgress,
  YardProgress,
} from '../../services/yardStatus';
import {
  ContainerNo,
  EMPTY_SLOT,
  Feedback,
  formatViTime,
  inputCls,
  isSlotComplete,
  primaryBtn,
  secondaryBtn,
  SlotPicker,
  SlotValue,
  LocationText,
  BlockIcon,
  blockLabel,
  yardStatusTone,
} from '../../components/shared';
import { CONTAINER_SEARCH_HINT, matchContainerNo } from '../../services/containerSearch';

const PAGE_SIZE = 20;
// DEC-092: phần chi tiết vị trí "17-02-02" (bỏ chiều không có) — đi sau ô tên Block rộng cố định
const slotDetail = (c: { currentBay: string | null; currentRow: string | null; currentTier: string | null }) =>
  [c.currentBay, c.currentRow, c.currentTier].filter(Boolean).join("-");

// BỘ PHẬN XE NÂNG — ĐẢO CHUYỂN (CR-01): tác nghiệp mobile (max-w-lg như các màn hiện trường), có lịch sử
export const YardShiftWorkspace: React.FC<{
  state: DepotState;
  onUpdateState: (next: DepotState) => void;
  onOpenDossier?: (code: string) => void;
}> = ({ state, onUpdateState, onOpenDossier }) => {
  const [search, setSearch] = useState('');
  const [size, setSize] = useState('ALL');
  const [progress, setProgress] = useState<'ALL' | YardProgress>('ALL'); // DEC-202: lọc theo 1 tiến độ chờ thực tế
  const [shown, setShown] = useState(PAGE_SIZE);
  // DEC-092: ô tên Block rộng đúng bằng mã Block dài nhất (đơn vị ch, chữ đều nét) → các phần Bay-Row-Tier thẳng cột
  const blockCh = Math.max(4, ...state.yardBlocks.map((b) => blockLabel(b.blockCode).length)) + 2; // DEC-136: icon thay chữ BLOCK-
  const [selectedId, setSelectedId] = useState('');
  const [slot, setSlot] = useState<SlotValue>(EMPTY_SLOT);
  const [showHistory, setShowHistory] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const inYard = useMemo(
    () =>
      state.containers
        .filter((c) => (c.status === 'IN_YARD' || c.status === 'ALLOCATED') && c.currentBlock)
        .filter((c) => matchContainerNo(c.containerNo, search))
        .filter((c) => size === 'ALL' || c.size === size)
        .filter((c) => progress === 'ALL' || yardProgress(state, c) === progress)
        .sort((a, b) => a.containerNo.localeCompare(b.containerNo)),
    [state.containers, state.gateOutOrders, search, size, progress]
  );
  const selected = state.containers.find((c) => c.id === selectedId);
  const recent = state.locationHistory.filter((h) => h.actionType === 'YARD_SHIFT').slice(0, 10);
  const resetPage = () => setShown(PAGE_SIZE);

  const handleShift = () => {
    if (!selected) return;
    setError(null);
    setSuccess(null);
    try {
      onUpdateState(shiftContainer(state, { containerId: selected.id, ...slot }));
      setSuccess(`Đã ĐẢO CHUYỂN ${selected.containerNo}: ${formatLocation(selected)} → ${slot.blockCode}${slot.bay ? ` / ${slot.bay}-${slot.row}-${slot.tier}` : ''}.`);
      setSlot(EMPTY_SLOT);
      setSelectedId('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi đảo chuyển');
    }
  };

  return (
    <div className="mx-auto w-full max-w-lg space-y-3 pb-16">
      <div className="hidden items-center justify-between rounded-lg border border-line bg-white px-4 py-2.5 lg:flex">
        <div>
          <span className="block text-[11px] font-semibold uppercase text-ink-muted">Bộ phận Xe nâng</span>
          <h2 className="text-sm font-bold text-ink">Đảo chuyển</h2>
        </div>
        <span className="rounded bg-navy-900 px-2.5 py-1 text-xs font-bold text-white">{inYard.length}</span>
      </div>

      <Feedback error={error} success={success} onClose={() => (setError(null), setSuccess(null))} />

      {/* Container đang chọn — đặt trên cùng để thao tác một tay trên điện thoại */}
      {selected && (
        <div className="space-y-3 rounded-lg border border-navy-900 bg-white p-4 text-xs">
          <div className="flex items-center justify-between">
            <ContainerNo no={selected.containerNo} locked={selected.isOnHold} lockReason={selected.holdReason} className="text-base" />
            <button type="button" onClick={() => setSelectedId('')} aria-label="Bỏ chọn" className="p-1 text-ink-muted hover:text-ink">
              <X className="h-4 w-4" />
            </button>
          </div>
          <dl className="grid grid-cols-2 gap-x-3 gap-y-1">
            <dt className="text-ink-muted">Size / Type</dt>
            <dd className="font-semibold">{selected.size}/{selected.type}</dd>
            <dt className="text-ink-muted">Trạng thái</dt>
            <dd className="font-semibold">
              {[yardCondition(selected), yardProgress(state, selected) ? YARD_PROGRESS_LABELS[yardProgress(state, selected)!] : null]
                .filter(Boolean)
                .join(' • ') || '-'}
            </dd>
            <dt className="text-ink-muted">Vị trí hiện tại</dt>
            <dd className="font-mono font-bold"><LocationText loc={selected} /></dd>
          </dl>
          <div className="space-y-2 rounded-md border border-line bg-canvas p-3">
            <span className="block font-bold text-ink">Vị trí mới *</span>
            {/* DEC-116: không nhập ghi chú tác nghiệp khi đảo chuyển */}
            <SlotPicker state={state} value={slot} onChange={setSlot} />
          </div>
          <button type="button" disabled={!isSlotComplete(slot, state)} onClick={handleShift} className={`${primaryBtn} w-full py-3`}>
            <ArrowLeftRight className="h-4 w-4" />
            Xác nhận đảo chuyển
          </button>
        </div>
      )}

      <div className="space-y-2 rounded-lg border border-line bg-white p-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
          <input
            value={search}
            onChange={(e) => { setSearch(e.target.value); resetPage(); }}
            placeholder={CONTAINER_SEARCH_HINT}
            className={`${inputCls} py-2.5 pl-8 font-mono text-sm uppercase`}
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <select value={size} onChange={(e) => { setSize(e.target.value); resetPage(); }} className={inputCls} aria-label="Lọc size">
            <option value="ALL">Size: Tất cả</option>
            {state.containerSizes.map((s) => <option key={s} value={s}>Size {s}</option>)}
          </select>
          <select value={progress} onChange={(e) => { setProgress(e.target.value as 'ALL' | YardProgress); resetPage(); }} className={inputCls} aria-label="Lọc tiến độ">
            <option value="ALL">Tiến độ: Tất cả</option>
            {YARD_PROGRESSES.map((p) => <option key={p} value={p}>{YARD_PROGRESS_LABELS[p]}</option>)}
          </select>
        </div>
      </div>

      <ul className="space-y-1.5">
        {inYard.length === 0 ? (
          <li className="rounded-lg border border-dashed border-line-strong bg-white p-6 text-center text-xs text-ink-muted">Không có container phù hợp.</li>
        ) : (
          inYard.slice(0, shown).map((c) => {
            const cond = yardCondition(c);
            const prog = yardProgress(state, c);
            return (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => { setSelectedId(c.id); setSlot(EMPTY_SLOT); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
                  className={`w-full rounded-lg border px-3 py-2.5 text-left text-xs ${selectedId === c.id ? 'border-navy-900 bg-navy-50' : 'border-line bg-white active:bg-canvas'}`}
                >
                  {/* DEC-094: ô TRẠNG THÁI riêng bên trái (DAMAGE / AV, cùng kích thước ô tác nghiệp — DEC-096) */}
                  <div className="grid grid-cols-[5rem_1fr] items-center gap-2.5" data-testid="shift-row">
                    <span
                      data-testid="shift-status"
                      className={`flex w-full flex-wrap items-center justify-center rounded px-1.5 py-1 text-center text-[10px] font-black uppercase ${cond ? yardStatusTone(cond) : 'bg-canvas text-ink-muted'}`}
                    >
                      {cond || '-'}
                    </span>
                    <span className="min-w-0">
                      {/* DEC-115 / DEC-202: tối ưu mobile — đúng 2 dòng, không xuống dòng:
                          dòng 1 SỐ CONT | SIZE/TYPE | TIẾN ĐỘ (1 tiến độ chờ thực tế bên phải); dòng 2 VỊ TRÍ (ô Block rộng cố định, thẳng cột — DEC-092) | GHI CHÚ */}
                      <span className="flex items-center gap-2 overflow-hidden whitespace-nowrap">
                        <span className="shrink-0"><ContainerNo no={c.containerNo} locked={c.isOnHold} lockReason={c.holdReason} className="text-sm" /></span>
                        <span className="shrink-0 font-mono text-[11px] text-ink-muted">{c.size}/{c.type}</span>
                        <span className="ml-auto flex min-w-0 justify-end gap-1 overflow-hidden" data-testid="shift-progress">
                          {prog && (
                            <span className={`shrink-0 whitespace-nowrap rounded px-1.5 py-0.5 text-[10px] font-bold ${yardStatusTone(prog)}`}>
                              {YARD_PROGRESS_LABELS[prog]}
                            </span>
                          )}
                        </span>
                      </span>
                      <span className="mt-1 flex items-center gap-2 overflow-hidden whitespace-nowrap">
                        <span className="flex shrink-0 font-mono text-[11px] font-bold text-ink" data-testid="shift-slot">
                          <span className="inline-flex shrink-0 items-center gap-0.5" style={{ width: `${blockCh}ch` }}>{c.currentBlock && <BlockIcon />}{blockLabel(c.currentBlock)}</span>
                          <span className="truncate">{slotDetail(c) ? ` / ${slotDetail(c)}` : ''}</span>
                        </span>
                        <span
                          data-testid="shift-note"
                          className={`min-w-0 flex-1 truncate rounded px-1.5 py-0.5 text-[11px] ${c.officeNote ? 'bg-yellow-200 font-semibold text-ink' : 'text-ink-muted'}`}
                          title={c.officeNote || ''}
                        >
                          {c.officeNote ? `Ghi chú: ${c.officeNote}` : ''}
                        </span>
                      </span>
                    </span>
                  </div>
                </button>
              </li>
            );
          })
        )}
      </ul>
      {inYard.length > shown && (
        <button type="button" onClick={() => setShown((n) => n + PAGE_SIZE)} className={`${secondaryBtn} w-full`}>
          Xem thêm ({inYard.length - shown})
        </button>
      )}

      <div className="overflow-hidden rounded-lg border border-line bg-white">
        <button type="button" onClick={() => setShowHistory((v) => !v)} className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-bold text-ink">
          <span className="flex items-center gap-1.5"><History className="h-4 w-4 text-ink-muted" />Lịch sử đảo chuyển gần đây ({recent.length})</span>
          {showHistory ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>
        {showHistory && (
          <ul className="divide-y divide-line border-t border-line text-xs">
            {recent.length === 0 ? (
              <li className="p-4 text-center text-ink-muted">Chưa có tác nghiệp đảo chuyển.</li>
            ) : (
              recent.map((h) => (
                <li key={h.id} className="px-4 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <button type="button" onClick={() => onOpenDossier?.(h.masterDossierCode)} className="font-mono font-bold text-ink">{h.containerNo}</button>
                    <span className="text-[11px] text-ink-muted">{formatViTime(h.performedAt)}</span>
                  </div>
                  <div className="font-mono text-[11px] text-ink">{h.fromLocation} → {h.toLocation}</div>
                  <div className="text-[11px] text-ink-muted">{h.performedBy} • {h.reason}</div>
                </li>
              ))
            )}
          </ul>
        )}
      </div>
    </div>
  );
};
