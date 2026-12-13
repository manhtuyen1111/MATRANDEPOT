import { REPAIR_PLACE_NOTE } from '../../services/repairPlacement';
import React, { useMemo, useState } from 'react';
import { shiftContainer } from '../../services/api';
import { ArrowLeftRight, Check, History, X } from 'lucide-react';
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
  Pager,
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
  QUEUE_PAGE_SIZE,
  useQueuePage, ContSearch, cardRowCls, cardLine1Cls, cardLine2Cls, mScreenCls, mScrollCls } from '../../components/shared';
import { matchContainerNo } from '../../services/containerSearch';
import { formatDateTime } from '../../services/datetime';
import { LOCATION_ACTION_LABELS } from '../../services/reports';

// DEC-092: phần chi tiết vị trí "17-02-02" (bỏ chiều không có) — đi sau ô tên Block rộng cố định
const slotDetail = (c: { currentBay: string | null; currentRow: string | null; currentTier: string | null }) =>
  [c.currentBay, c.currentRow, c.currentTier].filter(Boolean).join("-");

// BỘ PHẬN XE NÂNG — ĐẢO CHUYỂN (CR-01): tác nghiệp mobile (max-w-lg như các màn hiện trường), có lịch sử
export const YardShiftWorkspace: React.FC<{
  state: DepotState;
  onUpdateState: (next: DepotState) => void;
  onOpenDossier?: (code: string) => void;
  initialSearch?: string;
}> = ({ state, onUpdateState, onOpenDossier, initialSearch = '' }) => {
  const [search, setSearch] = useState(initialSearch);
  const [size, setSize] = useState('ALL');
  const [progress, setProgress] = useState<'ALL' | YardProgress>('ALL'); // DEC-202: lọc theo 1 tiến độ chờ thực tế
  // DEC-092: ô tên Block rộng đúng bằng mã Block dài nhất (đơn vị ch, chữ đều nét) → các phần Bay-Row-Tier thẳng cột
  const blockCh = Math.max(4, ...state.yardBlocks.map((b) => blockLabel(b.blockCode).length)) + 2; // DEC-136: icon thay chữ BLOCK-
  const [selectedId, setSelectedId] = useState('');
  const [slot, setSlot] = useState<SlotValue>(EMPTY_SLOT);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const inYard = useMemo(
    () =>
      state.containers
        .filter((c) => (c.status === 'IN_YARD' || c.status === 'ALLOCATED') && (c.currentBlock || c.openingStock)) // DEC-227: cont tồn đầu kỳ chưa có vị trí — Xe nâng xếp ô
        .filter((c) => matchContainerNo(c.containerNo, search))
        .filter((c) => size === 'ALL' || c.size === size)
        .filter((c) => progress === 'ALL' || yardProgress(state, c) === progress)
        .sort((a, b) => Number(Boolean(a.currentBlock)) - Number(Boolean(b.currentBlock)) || a.containerNo.localeCompare(b.containerNo)), // chưa có vị trí lên đầu
    [state.containers, state.gateOutOrders, search, size, progress]
  );
  const yardPage = useQueuePage(inYard); // tối đa 20 / trang (thay Xem thêm)
  const selected = state.containers.find((c) => c.id === selectedId);
  // 2026-12-05: LỊCH SỬ ĐẢO CHUYỂN (thẻ, chia trang) — chỉ cont còn trong bãi (đã OUT thì mất khỏi lịch sử)
  const stillIn = new Set(state.containers.filter((c) => c.status !== 'GATED_OUT').map((c) => c.masterDossierCode));
  // 2026-12-13 (người dùng): lưu MỌI tác nghiệp vị trí — hạ vỏ / nhập tàu / hạ kệ / hạ sửa chữa / đảo chuyển / đổi cont / cấp vỏ / xuất tàu
  //   (kể cả cont đã ra bãi); ô đầu thẻ ghi loại tác nghiệp (locationKind)
  void stillIn;
  const history = [...state.locationHistory].sort((a, b) => (b.performedAt || '').localeCompare(a.performedAt || ''));
  const [histPage, setHistPage] = useState(1);
  const [histCode, setHistCode] = useState<string | null>(null); // cont đang xem lịch sử vị trí
  const histSize = QUEUE_PAGE_SIZE; // danh sách chờ mobile: tối đa 20 / trang
  const histPages = Math.max(1, Math.ceil(history.length / histSize));
  const histRows = history.slice((Math.min(histPage, histPages) - 1) * histSize, Math.min(histPage, histPages) * histSize);
  const searching = search.trim().length > 0;
  const resetPage = () => undefined; // trang tự về hợp lệ khi lọc (useQueuePage)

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
    <div className={`mx-auto w-full max-w-lg space-y-3 pb-16 ${mScreenCls}`}>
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
          {/* 2026-12-06: GHI CHÚ đầy đủ (cont XUẤT TÀU chỉ có thông tin tàu ở ghi chú — DEC-131) */}
          {selected.officeNote?.trim() && (
            <p className="rounded bg-amber-50 px-2 py-1.5 uppercase text-danger-fg" data-testid="shift-selected-note">Ghi chú: {selected.officeNote}</p>
          )}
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

      {/* 2026-12-05: ô tìm 7 số seri / tiếp đầu ngữ mở sẵn (nút + Nâng hạ) — gõ mới hiện cont trong bãi khớp; không hiện cả danh sách tồn bãi */}
      {!selected && (
        <div className="space-y-2 rounded-xl border border-line bg-white p-3">
          <ContSearch sticky value={search} onChange={(v) => { setSearch(v); resetPage(); }} ariaLabel="Tìm container đảo chuyển" autoFocus />
          {searching && (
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
          )}
        </div>
      )}

      {searching && !selected && <ul className={`space-y-1.5 ${mScrollCls}`}>
        {inYard.length === 0 ? (
          <li className="rounded-lg border border-dashed border-line-strong bg-white p-6 text-center text-xs text-ink-muted">Không có container phù hợp.</li>
        ) : (
          yardPage.rows.map((c) => {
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
                          <span className="inline-flex shrink-0 items-center gap-0.5" style={{ width: `${blockCh}ch` }}>{c.currentBlock ? <><BlockIcon />{blockLabel(c.currentBlock)}</> : <span className="inline-flex items-center gap-0.5 text-ink-muted"><BlockIcon />Chưa có</span>}</span>
                          <span className="truncate">{slotDetail(c) ? ` / ${slotDetail(c)}` : ''}</span>
                        </span>
                        <span
                          data-testid="shift-note"
                          className={`min-w-0 flex-1 truncate rounded px-1.5 py-0.5 text-[11px] ${c.officeNote ? 'bg-amber-50 uppercase text-danger-fg' : 'text-ink-muted'}`}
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
      </ul>}
      {searching && !selected && yardPage.pager}

      {/* LỊCH SỬ ĐẢO CHUYỂN — thẻ 2 dòng như Giám định / Hạ vỏ, chia trang (Pager chung toàn app) */}
      {!searching && !selected && (
        <div className={`overflow-hidden rounded-xl border border-line bg-white ${mScreenCls}`} data-testid="shift-history">
          <div className="flex items-center gap-1.5 border-b border-line px-3 py-2.5 text-xs font-bold uppercase text-ink">
            <History className="h-4 w-4 text-ink-muted" />Lịch sử nâng hạ / đảo chuyển
            <span className="ml-auto rounded-full bg-navy-900 px-2 py-px text-[11px] text-white">{history.length}</span>
          </div>
          <ul className={`divide-y divide-line ${mScrollCls}`}>
            {histRows.map((h) => {
              const c = state.containers.find((x) => x.masterDossierCode === h.masterDossierCode && x.containerNo === h.containerNo);
              return (
                <li key={h.id}>
                  <button type="button" onClick={() => setHistCode(h.masterDossierCode)} className={cardRowCls} data-testid="shift-history-row">
                    <span className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-[11px] font-extrabold ${locationKind(state, h).cls}`} title={locationKind(state, h).label}>
                      {locationKind(state, h).code}
                      <span className="absolute -left-1 -top-1 grid h-4 w-4 place-items-center rounded-full bg-success-fg text-white ring-2 ring-white"><Check className="h-2.5 w-2.5" strokeWidth={3.5} /></span>
                    </span>
                    <span className="min-w-0 flex-1 space-y-0.5">
                      <span className={cardLine1Cls}>
                        <span className="font-mono text-sm font-bold text-ink">{h.containerNo}</span>
                        {c && <span className="rounded bg-canvas px-1.5 text-[10px] font-bold text-ink-muted">{c.size}{c.type}</span>}
                        {c && yardCondition(c) && <span className={`ml-auto rounded-md px-1.5 py-0.5 text-[11px] font-bold ${yardStatusTone(yardCondition(c)!)}`}>{yardCondition(c)}</span>}
                      </span>
                      <span className={cardLine2Cls}>
                        <span className="min-w-0 truncate font-mono">{blockLabel(h.fromLocation)} → {blockLabel(h.toLocation)}</span>
                        <span className="ml-auto shrink-0 font-mono">{formatDateTime(h.performedAt)}</span>
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
            {!history.length && <li className="px-3 py-8 text-center text-xs text-ink-muted">Chưa có tác nghiệp vị trí nào.</li>}
          </ul>
          {history.length > 0 && <Pager page={Math.min(histPage, histPages)} pageCount={histPages} total={history.length} onPage={setHistPage} pageSize={histSize} />}
        </div>
      )}
      {/* 2026-12-06 (người dùng): bấm cont trong Lịch sử đảo chuyển → lịch sử vị trí của RIÊNG cont đó
          (Tác nghiệp / Thời gian / Mô tả vị trí cũ → mới / Người tác nghiệp) */}
      {histCode && (() => {
        const rows = state.locationHistory
          .filter((h) => h.masterDossierCode === histCode)
          .sort((a, b) => (b.performedAt || '').localeCompare(a.performedAt || ''));
        const no = rows[0]?.containerNo || state.containers.find((c) => c.masterDossierCode === histCode)?.containerNo || '';
        return (
          <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/40 sm:items-center" onClick={() => setHistCode(null)} data-testid="shift-cont-history">
            <div className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl bg-white sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center gap-2 border-b border-line px-3 py-2.5">
                <History className="h-4 w-4 text-ink-muted" />
                <span className="min-w-0 flex-1">
                  <span className="block font-mono text-base font-bold text-ink">{no}</span>
                  <span className="block text-[11px] text-ink-muted">Lịch sử vị trí · {rows.length} lần</span>
                </span>
                <button type="button" onClick={() => setHistCode(null)} aria-label="Đóng" className="rounded-md p-1.5 text-ink-muted hover:bg-canvas"><X className="h-4 w-4" /></button>
              </div>
              <ul className="flex-1 divide-y divide-line overflow-y-auto">
                {rows.map((h) => (
                  <li key={h.id} className="space-y-0.5 px-3 py-2.5 text-xs">
                    <span className="flex items-center gap-2">
                      <span className="font-bold text-ink">{LOCATION_ACTION_LABELS[h.actionType] || h.actionType}</span>
                      <span className="ml-auto font-mono text-ink-muted">{formatDateTime(h.performedAt)}</span>
                    </span>
                    <span className="block font-mono font-semibold text-ink">
                      {h.fromLocation ? blockLabel(h.fromLocation) : '—'} → {h.toLocation ? blockLabel(h.toLocation) : '—'}
                    </span>
                    <span className="flex items-center gap-2 text-[11px] text-ink-muted">
                      <span className="min-w-0 truncate">{h.reason || ''}</span>
                      <span className="ml-auto shrink-0">{h.performedBy || '-'}</span>
                    </span>
                  </li>
                ))}
                {!rows.length && <li className="px-3 py-6 text-center text-xs text-ink-muted">Chưa có lịch sử vị trí.</li>}
              </ul>
              {onOpenDossier && (
                <div className="border-t border-line p-2.5">
                  <button type="button" onClick={() => { const c = histCode; setHistCode(null); onOpenDossier(c); }} className={`${secondaryBtn} w-full justify-center`}>Mở hồ sơ container</button>
                </div>
              )}
            </div>
          </div>
        );
      })()}
    </div>
  );
};

// Loại tác nghiệp vị trí cho ô đầu thẻ lịch sử (chỉ hiển thị — dữ liệu từ locationHistory)
function locationKind(state: DepotState, h: DepotState['locationHistory'][number]): { code: string; label: string; cls: string } {
  const rackBlocks = state.yardBlocks.filter((b) => b.isInspectionRack).map((b) => b.blockCode);
  const toRack = rackBlocks.some((b) => h.toLocation.startsWith(b));
  switch (h.actionType) {
    case 'GATE_OUT_CLEAR':
      return h.toLocation.startsWith('XUẤT TÀU') ? { code: 'XT', label: 'Xuất tàu', cls: 'bg-op-xuat-tau/15 text-ink' } : { code: 'OUT', label: 'Cấp vỏ', cls: 'bg-op-cap-vo/10 text-op-cap-vo' };
    case 'SWAP_RETURN':
      return { code: 'ĐỔI', label: 'Hạ lại cont đổi', cls: 'bg-danger-bg text-danger-fg' };
    case 'INITIAL_BLOCK':
      if (toRack) return { code: 'KỆ', label: 'Hạ kệ giám định', cls: 'bg-warn-bg text-ink' };
      return /NHẬP TÀU/i.test(h.reason) ? { code: 'NT', label: 'Nhập tàu', cls: 'bg-success-bg text-op-nhap-tau' } : { code: 'IN', label: 'Hạ vỏ', cls: 'bg-navy-50 text-op-ha-vo' };
    case 'YARD_SHIFT':
      if (h.reason === REPAIR_PLACE_NOTE) return { code: 'SC', label: 'Hạ sửa chữa', cls: 'bg-danger-bg text-danger-fg' };
      if (toRack) return { code: 'KỆ', label: 'Hạ kệ giám định', cls: 'bg-warn-bg text-ink' };
      return { code: 'ĐC', label: 'Đảo chuyển', cls: 'bg-navy-50 text-navy-700' };
    default:
      return { code: 'VT', label: 'Vị trí', cls: 'bg-canvas text-ink-muted' };
  }
}
