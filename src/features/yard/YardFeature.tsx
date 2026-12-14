import React, { useMemo, useState } from 'react';
import { bulkToggleContainerHold, bulkUpdateOfficeNote, correctContainerLocation, setContainerConditionAv, toggleContainerHold, updateContainerOfficeNote, updateOpeningStockAge } from '../../services/api';
import { Check, ListChecks, Lock, LockOpen, MessageSquarePlus, Pencil, Search, X } from 'lucide-react';
import { DepotState } from '../../services/depotStore';
import { BulkResult } from '../../services/depotOperations';
import { parseContainerList, storageDays } from '../../services/core';
import {
  YARD_CONDITIONS,
  YARD_PROGRESS_LABELS,
  YARD_PROGRESSES,
  yardCondition,
  YardCondition,
  yardProgress,
  YardProgress,
  enteredByVesselImport,
} from '../../services/yardStatus';
import { can } from '../../services/permissions';
import { yardStockSheet } from '../../services/reports';
import { containerPaymentInfo } from '../../services/payments';
import { fileStamp, formatDateTime } from '../../services/datetime';
import { ContainerRecord, K80InternalTicket } from '../../types/depot';
import { PaymentMethodCell } from '../../components/PaymentInfoCells';
import {
  linkCls,
  EMPTY_SLOT,
  ExportExcelButton,
  Feedback,
  inputCls,
  isSlotComplete,
  labelCls,
  Pager,
  usePageSize,
  primaryBtn,
  secondaryBtn,
  SlotPicker,
  SlotValue,
  CellText,
  ContainerNo,
  CELL_MAX,
  LocationText,
  yardStatusTone,
  useDossierAnchor,
  ScrollTable,
} from '../../components/shared';
import { CONTAINER_SEARCH_HINT, matchContainerNo } from '../../services/containerSearch';

interface Props {
  state: DepotState;
  onUpdateState: (next: DepotState) => void;
  onOpenDossier?: (code: string) => void;
  onOpenReceipt?: (key: string) => void; // DEC-105: mở phiếu thu thực tế
  onOpenK80Ticket?: (ticket: K80InternalTicket) => void;
}

type Panel = { id: string; kind: 'LOCATION' | 'LOCK' } | null;
type BulkAction = 'LOCK' | 'UNLOCK' | 'NOTE';

// TỒN VỎ (DEC-030, DEC-065, DEC-067): khóa tại icon cạnh số cont; sửa vị trí / ghi chú tại ô; tìm + khóa + ghi chú hàng loạt
export const YardFeature: React.FC<Props> = ({ state, onUpdateState, onOpenDossier, onOpenReceipt }) => {
  const [search, setSearch] = useState('');
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [bulkList, setBulkList] = useState<string[]>([]);
  const [size, setSize] = useState('ALL');
  const [type, setType] = useState('ALL');
  const [condition, setCondition] = useState<'ALL' | YardCondition>('ALL'); // DEC-202: lọc Trạng thái (DAMAGE / AV)
  const [progress, setProgress] = useState<'ALL' | YardProgress>('ALL'); // DEC-202: lọc Tiến độ (7 tiến độ chờ thực tế)
  const [page, setPage] = useState(1);
  const [PAGE_SIZE, setPageSize] = usePageSize("yard", 50); // DEC-080
  const lineThRef = React.useRef<HTMLTableCellElement>(null);
  useDossierAnchor(lineThRef);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [ageEditId, setAgeEditId] = useState<string | null>(null); // DEC-227: sửa AGE cont tồn đầu kỳ
  const [ageDraft, setAgeDraft] = useState('');
  const [avEditId, setAvEditId] = useState<string | null>(null); // DEC-221
  const [avReason, setAvReason] = useState('');
  const [noteDraft, setNoteDraft] = useState('');
  const [panel, setPanel] = useState<Panel>(null);
  const [slot, setSlot] = useState<SlotValue>(EMPTY_SLOT);
  const [lockNote, setLockNote] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkAction, setBulkAction] = useState<BulkAction>('LOCK');
  const [bulkNote, setBulkNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const canEditLocation = can(state.currentUser, 'YARD_LOCATION_CORRECT');
  const canLock = can(state.currentUser, 'CONTAINER_LOCK');
  const canNote = can(state.currentUser, 'OFFICE_NOTE');
  const canBulk = canLock || canNote;

  const active = state.containers.filter((c) => c.status !== 'GATED_OUT');
  const bulkSet = useMemo(() => new Set(bulkList), [bulkList]);
  const filtered = useMemo(
    () =>
      active
        .filter((c) => bulkList.length === 0 || bulkSet.has(c.containerNo))
        .filter((c) => matchContainerNo(c.containerNo, search))
        .filter((c) => size === 'ALL' || c.size === size)
        .filter((c) => type === 'ALL' || c.type === type)
        .filter((c) => condition === 'ALL' || yardCondition(c) === condition)
        .filter((c) => progress === 'ALL' || yardProgress(state, c) === progress)
        .sort((a, b) => {
          const an = Boolean(a.officeNote?.trim());
          const bn = Boolean(b.officeNote?.trim());
          if (an !== bn) return an ? -1 : 1;
          return b.gateInAt.localeCompare(a.gateInAt);
        }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state.containers, state.gateOutOrders, bulkList, search, size, type, condition, progress]
  );
  const notFound = bulkList.filter((no) => !active.some((c) => c.containerNo === no));
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const rows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const selectedIds = filtered.filter((c) => selected.has(c.id)).map((c) => c.id);
  const allFilteredSelected = filtered.length > 0 && selectedIds.length === filtered.length;
  const now = new Date();

  const run = (fn: () => DepotState, message: string): boolean => {
    setError(null);
    setSuccess(null);
    try {
      onUpdateState(fn());
      setSuccess(message);
      setPanel(null);
      setSlot(EMPTY_SLOT);
      setLockNote('');
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Thao tác thất bại');
      return false;
    }
  };

  const openPanel = (c: ContainerRecord, kind: 'LOCATION' | 'LOCK' | '') => {
    setPanel(kind ? { id: c.id, kind } : null);
    setSlot(EMPTY_SLOT);
    setLockNote(kind === 'LOCK' && !c.isOnHold ? c.officeNote || '' : '');
  };

  const toggleSelect = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id); else next.add(id);
    setSelected(next);
  };

  const applyBulkSearch = () => {
    setBulkList(parseContainerList(bulkText));
    setSelected(new Set());
    setPage(1);
  };

  const runBulk = () => {
    setError(null);
    setSuccess(null);
    try {
      let res: BulkResult;
      if (bulkAction === 'NOTE') res = bulkUpdateOfficeNote(state, { containerIds: selectedIds, officeNote: bulkNote });
      else res = bulkToggleContainerHold(state, { containerIds: selectedIds, hold: bulkAction === 'LOCK', reason: bulkNote });
      onUpdateState(res.state);
      const label = bulkAction === 'LOCK' ? 'khóa' : bulkAction === 'UNLOCK' ? 'mở khóa' : 'ghi chú';
      setSuccess(
        `Đã ${label} ${res.done.length} container.` +
          (res.skipped.length ? ` Bỏ qua ${res.skipped.length}: ${res.skipped.map((s) => `${s.containerNo} (${s.reason})`).join(', ')}.` : '')
      );
      setSelected(new Set());
      setBulkNote('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Thao tác hàng loạt thất bại');
    }
  };

  const colCount = canBulk ? 16 : 15;

  return (
    <div className="w-full space-y-3">
      <div className="space-y-3 rounded-lg border border-line bg-white px-4 py-3 text-xs">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-ink">Tồn vỏ ({filtered.length} / {active.length})</h2>
            <p className="text-[11px] text-ink-muted">Bấm vào dòng để mở hồ sơ container.</p>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            {/* 2026-12-13 (người dùng): nút Tìm hàng loạt đứng bên trái ô tìm 7 số seri */}
            <button type="button" onClick={() => setBulkOpen(!bulkOpen)} className={`${secondaryBtn} ${bulkList.length ? 'border-navy-900 text-navy-700' : ''}`}>
              <ListChecks className="h-3.5 w-3.5" />
              Tìm hàng loạt{bulkList.length ? ` (${bulkList.length})` : ''}
            </button>
            <label>
              <span className={labelCls}>Số container</span>
              <div className="relative">
                <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
                <input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder={CONTAINER_SEARCH_HINT} className={`${inputCls} w-44 pl-7 font-mono uppercase`} />
              </div>
            </label>
            <label>
              <span className={labelCls}>Size</span>
              <select value={size} onChange={(e) => { setSize(e.target.value); setPage(1); }} className={inputCls}>
                <option value="ALL">Tất cả</option>
                {state.containerSizes.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>
            <label>
              <span className={labelCls}>Type</span>
              <select value={type} onChange={(e) => { setType(e.target.value); setPage(1); }} className={inputCls}>
                <option value="ALL">Tất cả</option>
                {state.containerTypes.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </label>
            <label>
              <span className={labelCls}>Trạng thái</span>
              <select value={condition} onChange={(e) => { setCondition(e.target.value as 'ALL' | YardCondition); setPage(1); }} className={inputCls}>
                <option value="ALL">Tất cả</option>
                {YARD_CONDITIONS.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>
            <label>
              <span className={labelCls}>Tiến độ</span>
              <select value={progress} onChange={(e) => { setProgress(e.target.value as 'ALL' | YardProgress); setPage(1); }} className={inputCls}>
                <option value="ALL">Tất cả</option>
                {YARD_PROGRESSES.map((p) => <option key={p} value={p}>{YARD_PROGRESS_LABELS[p]}</option>)}
              </select>
            </label>
            <ExportExcelButton fileName={`MATRAN_TON_VO_${fileStamp(formatDateTime(new Date()))}.xlsx`} disabled={filtered.length === 0} getSheets={() => [yardStockSheet(filtered, state)]} />
          </div>
        </div>

        {bulkOpen && (
          <div className="flex flex-col gap-2 border-t border-line pt-3 sm:flex-row sm:items-end">
            <label className="flex-1">
              <span className={labelCls}>Danh sách số container (mỗi dòng 1 số, hoặc cách nhau bởi dấu phẩy / khoảng trắng)</span>
              <textarea value={bulkText} onChange={(e) => setBulkText(e.target.value)} rows={3} placeholder={'MSKU4089123\nTGHU2211457'} className={`${inputCls} font-mono uppercase`} />
            </label>
            <div className="flex gap-2">
              <button type="button" onClick={applyBulkSearch} disabled={!bulkText.trim()} className={primaryBtn}>Tìm</button>
              {bulkList.length > 0 && (
                <button type="button" onClick={() => { setBulkList([]); setBulkText(''); setSelected(new Set()); }} className={secondaryBtn}>Bỏ lọc</button>
              )}
            </div>
          </div>
        )}
        {bulkList.length > 0 && notFound.length > 0 && (
          <p className="rounded-md bg-danger-bg px-3 py-2 text-[11px] text-danger-fg">
            Không có trong tồn vỏ ({notFound.length}): <span className="font-mono">{notFound.join(', ')}</span>
          </p>
        )}
      </div>

      <Feedback error={error} success={success} onClose={() => (setError(null), setSuccess(null))} />

      {canBulk && selectedIds.length > 0 && (
        <div className="flex flex-col gap-2 rounded-lg border border-line-strong bg-navy-50 px-4 py-3 text-xs sm:flex-row sm:items-end">
          <p className="font-bold text-navy-900 sm:self-center">Đã chọn {selectedIds.length} container</p>
          <label>
            <span className={labelCls}>Thao tác</span>
            <select value={bulkAction} onChange={(e) => setBulkAction(e.target.value as BulkAction)} className={inputCls}>
              {canLock && <option value="LOCK">Khóa</option>}
              {canLock && <option value="UNLOCK">Mở khóa</option>}
              {canNote && <option value="NOTE">Ghi chú</option>}
            </select>
          </label>
          <label className="flex-1">
            <span className={labelCls}>{bulkAction === 'LOCK' ? 'Ghi chú (lý do khóa) *' : bulkAction === 'UNLOCK' ? 'Ghi chú mở khóa *' : 'Ghi chú (để trống = xóa ghi chú)'}</span>
            <input value={bulkNote} onChange={(e) => setBulkNote(e.target.value.toUpperCase())} className={inputCls} />
          </label>
          <button type="button" onClick={runBulk} disabled={bulkAction !== 'NOTE' && !bulkNote.trim()} className={primaryBtn}>Áp dụng</button>
          <button type="button" onClick={() => setSelected(new Set())} className={secondaryBtn}>Bỏ chọn</button>
        </div>
      )}

      {/* DEC-212: điện thoại — mỗi cont 1 thẻ gọn (số cont | trạng thái; size/type · hãng · AGE | tiến độ; vị trí | lưu bãi; ghi chú).
          Bấm thẻ mở hồ sơ; khóa / sửa vị trí / ghi chú làm trên máy tính hoặc trong hồ sơ. */}
      <ul className="space-y-2 lg:hidden" data-testid="yard-cards">
        {rows.length === 0 && <li className="rounded-xl border border-line bg-white p-6 text-center text-xs text-ink-muted">Không có container khớp bộ lọc.</li>}
        {rows.map((c) => {
          const cond = yardCondition(c);
          const prog = yardProgress(state, c);
          return (
            <li key={c.id}>
              <button type="button" onClick={() => onOpenDossier?.(c.masterDossierCode)} className={`w-full space-y-1 rounded-xl border px-3 py-2.5 text-left text-xs active:bg-canvas ${c.officeNote?.trim() ? 'border-amber-200 bg-amber-50' : 'border-line bg-white'}`}>
                <span className="flex items-center gap-2">
                  <span className="font-mono text-sm font-bold text-ink">{c.containerNo}</span>
                  {c.isOnHold && <Lock className="h-3.5 w-3.5 text-danger-fg" aria-label="Container đang bị khóa" />}
                  <span className="ml-auto">{cond ? <YardStatusBadge status={cond} /> : null}</span>
                </span>
                <span className="flex items-center gap-2 text-ink-muted">
                  <span className="font-mono">{c.size}{c.type}</span>
                  <span>· {c.shippingLineCode}</span>
                  {c.manufactureYear ? <span>· AGE {c.manufactureYear}</span> : null}
                  {c.stuffingClass ? <span>· {c.stuffingClass}</span> : null}
                  <span className="ml-auto">{prog ? <YardProgressBadge progress={prog} /> : null}</span>
                </span>
                <span className="flex items-center gap-2 font-mono text-[11px] text-ink-muted">
                  <LocationText loc={c} />
                  <span className="ml-auto">{c.masterDossierCode} · {storageDays(c.gateInAt, now)} ngày</span>
                </span>
                {c.officeNote?.trim() && <span className="block truncate text-[11px] uppercase text-danger-fg">Ghi chú: {c.officeNote}</span>}
              </button>
            </li>
          );
        })}
      </ul>

      <div className="hidden rounded-lg border border-line bg-white lg:block">
        <ScrollTable bottomGap={28} deps={[filtered.length, safePage, PAGE_SIZE]}>
        <table className="data-table w-full min-w-[1340px] text-left text-xs">{/* 2026-12-13: vị trí 2 cấp (DEC-238) gọn → bảng hẹp lại, Ghi chú rộng ra */}
          <thead className="border-b border-line bg-canvas text-[11px] uppercase text-ink-muted">
            <tr>
              {canBulk && (
                <th className="px-2 py-2.5">
                  <input
                    type="checkbox"
                    aria-label="Chọn tất cả theo bộ lọc"
                    checked={allFilteredSelected}
                    onChange={() => setSelected(allFilteredSelected ? new Set() : new Set(filtered.map((c) => c.id)))}
                  />
                </th>
              )}
              <th className="whitespace-nowrap px-2 py-2.5">Mã hồ sơ</th>
              <th className="whitespace-nowrap px-2 py-2.5">Số container</th>
              <th className="px-2 py-2.5 text-center">Size</th>
              <th className="px-2 py-2.5 text-center">Type</th>
              <th ref={lineThRef} className="whitespace-nowrap px-2 py-2.5">Hãng tàu</th>{/* 2026-12-12: Hồ sơ container phủ ngay sau cột này */}
              <th className="w-14 px-2 py-2.5 text-center">AGE</th>{/* DEC-129 */}
              <th className="w-40 whitespace-nowrap px-2 py-2.5">Thời gian hạ vỏ / nhập tàu</th>
              <th className="w-24 whitespace-nowrap px-2 py-2.5 text-center">Trạng thái</th>{/* DEC-202: DAMAGE / AV */}
              <th className="w-40 whitespace-nowrap px-2 py-2.5 text-center">Tiến độ</th>{/* DEC-202: 1 tiến độ chờ thực tế, ngay bên cạnh cột Trạng thái */}
              <th className="w-16 whitespace-nowrap px-2 py-2.5 text-center">Phân loại</th>{/* DEC-128: phân loại đóng hàng M / K / E */}
              <th className="w-16 whitespace-nowrap px-2 py-2.5 text-right">Lưu bãi</th>
              <th className="w-28 whitespace-nowrap px-2 py-2.5">Vị trí</th>
              <th className="w-32 whitespace-nowrap px-2 py-2.5">Thanh toán</th>
              <th className="min-w-[16rem] px-2 py-2.5">Ghi chú</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.length === 0 ? (
              <tr><td colSpan={colCount} className="px-4 py-8 text-center text-ink-muted">Không có container khớp bộ lọc.</td></tr>
            ) : (
              rows.map((c) => {
                const hasNote = Boolean(c.officeNote?.trim());
                const hasPosition = (Boolean(c.currentBlock) || Boolean(c.openingStock)) && (c.status === 'IN_YARD' || c.status === 'ALLOCATED'); // DEC-227
                const panelOpen = panel?.id === c.id;
                const cond = yardCondition(c);
                const prog = yardProgress(state, c);
                return (
                  <React.Fragment key={c.id}>
                    <tr onClick={() => onOpenDossier?.(c.masterDossierCode)} className={`cursor-pointer whitespace-nowrap hover:bg-canvas ${selected.has(c.id) ? 'bg-navy-50/60' : hasNote ? 'bg-amber-50' : ''}`} data-testid="yard-row">{/* DEC-132: mỗi cont 1 dòng */}
                      {canBulk && (
                        <td className="px-2 py-2.5" onClick={(e) => e.stopPropagation()}>
                          <input type="checkbox" aria-label={`Chọn ${c.containerNo}`} checked={selected.has(c.id)} onChange={() => toggleSelect(c.id)} />
                        </td>
                      )}
                      <td className="whitespace-nowrap px-2 py-2.5">
                        <button type="button" onClick={(e) => { e.stopPropagation(); onOpenDossier?.(c.masterDossierCode); }} className={linkCls}>{c.masterDossierCode}</button>
                      </td>
                      <td className="whitespace-nowrap px-2 py-2.5">
                        <span className="inline-flex items-center gap-1.5 font-mono text-sm font-bold text-ink">
                          {c.containerNo}
                          <button
                            type="button"
                            disabled={!canLock}
                            onClick={(e) => { e.stopPropagation(); openPanel(c, panelOpen && panel!.kind === 'LOCK' ? '' : 'LOCK'); }}
                            title={c.isOnHold ? `Đang khóa: ${c.holdReason || ''}${canLock ? ' — bấm để mở khóa' : ''}` : canLock ? 'Bấm để khóa container' : 'Không khóa'}
                            className={`inline-flex disabled:cursor-default ${c.isOnHold ? 'text-danger-fg' : 'text-ink-muted/40 hover:text-ink-muted'}`}
                          >
                            {c.isOnHold ? (
                              <Lock className="h-3.5 w-3.5" aria-label="Container đang bị khóa" />
                            ) : (
                              <LockOpen className="h-3.5 w-3.5" aria-label="Container không khóa" />
                            )}
                          </button>
                        </span>
                      </td>
                      <td className="px-2 py-2.5 text-center">{c.size}</td>
                      <td className="px-2 py-2.5 text-center">{c.type}</td>
                      <td className="whitespace-nowrap px-2 py-2.5">{c.shippingLineCode}</td>
                      <td className="px-2 py-2.5 text-center font-mono" onClick={(e) => e.stopPropagation()}>
                        {ageEditId === c.id ? (
                          <div className="flex items-center gap-1">
                            <input value={ageDraft} onChange={(e) => setAgeDraft(e.target.value.replace(/\D/g, '').slice(0, 4))} autoFocus inputMode="numeric" placeholder="Năm" aria-label="AGE" className={`${inputCls} w-20`} />
                            <button type="button" aria-label="Lưu AGE"
                              onClick={() => { if (run(() => updateOpeningStockAge(state, { containerId: c.id, manufactureYear: ageDraft ? Number(ageDraft) : null }), `Đã lưu AGE ${c.containerNo}.`)) setAgeEditId(null); }}
                              className="rounded bg-navy-900 p-1.5 text-white"><Check className="h-3.5 w-3.5" /></button>
                            <button type="button" aria-label="Hủy" onClick={() => setAgeEditId(null)} className="rounded border border-line-strong p-1.5 text-ink-muted"><X className="h-3.5 w-3.5" /></button>
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1.5">
                            {c.manufactureYear || '-'}
                            {canNote && c.openingStock && (
                              <button type="button" aria-label={`Sửa AGE ${c.containerNo}`} title="Sửa AGE (cont tồn đầu kỳ)"
                                onClick={() => { setAgeEditId(c.id); setAgeDraft(c.manufactureYear ? String(c.manufactureYear) : ''); }} className="text-ink-muted hover:text-ink">
                                <Pencil className="h-3 w-3" />
                              </button>
                            )}
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-2 py-2.5 font-mono" title="Thời gian vào bãi (Hạ vỏ / Nhập tàu)">
                        {formatDateTime(c.gateInAt).slice(0, 10)} <span className="text-ink-muted">{formatDateTime(c.gateInAt).slice(11)}</span>{enteredByVesselImport(c) && <span className="ml-1.5 rounded bg-canvas px-1 py-px font-sans text-[10px] font-bold text-ink-muted" title="Vào bãi bằng Nhập tàu">NT</span>}
                      </td>
                      <td className="px-2 py-2.5 text-center" onClick={(e) => e.stopPropagation()}>
                        {avEditId === c.id ? (
                          // DEC-221: DAMAGE → AV, bắt buộc lý do
                          <div className="flex items-center gap-1">
                            <input value={avReason} onChange={(e) => setAvReason(e.target.value)} autoFocus placeholder="Lý do chuyển AV *" aria-label="Lý do chuyển AV" className={`${inputCls} min-w-40`} />
                            <button type="button" aria-label="Lưu chuyển AV"
                              onClick={() => { if (run(() => setContainerConditionAv(state, { containerId: c.id, reason: avReason }), `Đã chuyển ${c.containerNo} sang AV.`)) setAvEditId(null); }}
                              className="rounded bg-navy-900 p-1.5 text-white"><Check className="h-3.5 w-3.5" /></button>
                            <button type="button" aria-label="Hủy" onClick={() => setAvEditId(null)} className="rounded border border-line-strong p-1.5 text-ink-muted"><X className="h-3.5 w-3.5" /></button>
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1.5">
                            {cond ? <YardStatusBadge status={cond} /> : <span className="text-ink-muted">-</span>}
                            {canLock && c.conditionClass === 'DAMAGE' && (
                              <button type="button" aria-label={`Chuyển AV ${c.containerNo}`} title="Cập nhật DAMAGE → AV (bắt buộc lý do)"
                                onClick={() => { setAvEditId(c.id); setAvReason(''); }} className="text-ink-muted hover:text-ink">
                                <Pencil className="h-3 w-3" />
                              </button>
                            )}
                          </span>
                        )}
                      </td>
                      <td className="px-2 py-2.5 text-center">
                        {prog ? <YardProgressBadge progress={prog} /> : <span className="text-ink-muted">-</span>}
                      </td>
                      <td className="px-2 py-2.5 text-center font-mono font-bold">{c.stuffingClass}</td>
                      <td className="px-2 py-2.5 text-right font-mono font-bold">{storageDays(c.gateInAt, now)}</td>
                      <td className="px-2 py-2.5 font-mono" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-between gap-2">
                          <LocationText loc={c} />
                          {canEditLocation && hasPosition && (
                            <button
                              type="button"
                              aria-label={`Sửa vị trí ${c.containerNo}`}
                              title="Sửa vị trí bãi"
                              onClick={() => openPanel(c, panelOpen && panel!.kind === 'LOCATION' ? '' : 'LOCATION')}
                              className="text-ink-muted hover:text-ink"
                            >
                              <Pencil className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      </td>
                      {/* DEC-245: 1 ô THANH TOÁN + nút mở phiếu thu (dùng chung Tồn vỏ / Báo cáo Hạ vỏ / Cấp vỏ) */}
                      <PaymentMethodCell info={containerPaymentInfo(state, c)} onOpenReceipt={onOpenReceipt} />
                      <td className="px-2 py-2.5" onClick={(e) => e.stopPropagation()}>
                        {editingNoteId === c.id ? (
                          <div className="flex items-center gap-1">
                            <input value={noteDraft} onChange={(e) => setNoteDraft(e.target.value.toUpperCase())} autoFocus className={inputCls} />
                            <button
                              type="button"
                              aria-label="Lưu ghi chú"
                              onClick={() => { run(() => updateContainerOfficeNote(state, { containerId: c.id, officeNote: noteDraft }), 'Đã lưu ghi chú.'); setEditingNoteId(null); }}
                              className="rounded bg-navy-900 p-1.5 text-white"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                            <button type="button" aria-label="Hủy" onClick={() => setEditingNoteId(null)} className="rounded border border-line-strong p-1.5 text-ink-muted">
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : hasNote ? (
                          <div className="flex items-center justify-between gap-2">
                            <CellText text={c.officeNote?.toUpperCase()} max={CELL_MAX.LONG} className="font-normal uppercase text-danger-fg" />
                            {canNote && (
                              <button type="button" aria-label="Sửa ghi chú" onClick={() => { setEditingNoteId(c.id); setNoteDraft(c.officeNote || ''); }} className="text-ink-muted hover:text-ink">
                                <Pencil className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        ) : canNote ? (
                          <button type="button" onClick={() => { setEditingNoteId(c.id); setNoteDraft(''); }} className="inline-flex items-center gap-1 text-[11px] text-ink-muted hover:text-ink">
                            <MessageSquarePlus className="h-3.5 w-3.5" />
                            Thêm ghi chú
                          </button>
                        ) : (
                          <span className="text-ink-muted">-</span>
                        )}
                      </td>
                    </tr>
                    {panelOpen && (
                      <tr className="bg-canvas">
                        <td colSpan={colCount} className="px-4 py-3">
                          {panel!.kind === 'LOCATION' ? (
                            /* DEC-138: khung SỬA VỊ TRÍ gọn như Đảo chuyển — thẻ rộng tối đa max-w-lg, dính trái (sticky) để không bị đẩy ra ngoài khi bảng cuộn ngang; nút Lưu full chiều rộng ở cuối */
                            <div className="sticky left-4 w-full max-w-lg space-y-3 whitespace-normal rounded-lg border border-navy-900 bg-white p-4 text-xs" data-testid="yard-location-editor">
                              <div className="flex items-center justify-between">
                                <ContainerNo no={c.containerNo} locked={c.isOnHold} lockReason={c.officeNote || c.holdReason} className="text-base" />
                                <button type="button" onClick={() => setPanel(null)} aria-label="Đóng" className="p-1 text-ink-muted hover:text-ink">
                                  <X className="h-4 w-4" />
                                </button>
                              </div>
                              <dl className="grid grid-cols-2 gap-x-3 gap-y-1">
                                <dt className="text-ink-muted">Size / Type</dt>
                                <dd className="font-semibold">{c.size}/{c.type}</dd>
                                <dt className="text-ink-muted">Trạng thái</dt>
                                <dd className="font-semibold">{[cond, prog ? YARD_PROGRESS_LABELS[prog] : null].filter(Boolean).join(' • ') || '-'}</dd>
                                <dt className="text-ink-muted">Vị trí hiện tại</dt>
                                <dd className="font-mono font-bold"><LocationText loc={c} /></dd>
                              </dl>
                              <div className="space-y-2 rounded-md border border-line bg-canvas p-3">
                                <span className="block font-bold text-ink">Vị trí mới *</span>
                                <SlotPicker state={state} value={slot} onChange={setSlot} />
                              </div>
                              <p className="text-[11px] text-ink-muted">Sửa vị trí hành chính — không ghi nhận là tác nghiệp ĐẢO CHUYỂN.</p>
                              <button
                                type="button"
                                disabled={!isSlotComplete(slot, state)}
                                onClick={() => run(() => correctContainerLocation(state, { containerId: c.id, ...slot }), `Đã sửa vị trí ${c.containerNo}.`)}
                                className={`${primaryBtn} w-full py-3`}
                              >
                                <Check className="h-4 w-4" />
                                Lưu vị trí
                              </button>
                            </div>
                          ) : (
                            <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                              <label className="flex-1">
                                <span className={labelCls}>{c.isOnHold ? `Mở khóa ${c.containerNo} — ghi chú mở khóa *` : `Khóa ${c.containerNo} — ghi chú (lý do khóa) *`}</span>
                                <input value={lockNote} onChange={(e) => setLockNote(e.target.value.toUpperCase())} placeholder={c.isOnHold ? `Đang khóa: ${c.holdReason}` : 'Ghi vào cột Ghi chú'} className={inputCls} />
                              </label>
                              <button
                                type="button"
                                disabled={!lockNote.trim()}
                                onClick={() =>
                                  run(
                                    () => toggleContainerHold(state, { containerNo: c.containerNo, hold: !c.isOnHold, reason: lockNote }),
                                    c.isOnHold ? `Đã mở khóa ${c.containerNo}.` : `Đã khóa ${c.containerNo} — không thể cấp vỏ / xuất vỏ.`
                                  )
                                }
                                className={primaryBtn}
                              >
                                {c.isOnHold ? 'Xác nhận mở khóa' : 'Xác nhận khóa'}
                              </button>
                              <button type="button" onClick={() => setPanel(null)} className={secondaryBtn}>Hủy</button>
                            </div>
                          )}
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })
            )}
          </tbody>
        </table>
        </ScrollTable>
        {filtered.length > 0 && <Pager page={safePage} pageCount={pageCount} total={filtered.length} onPage={setPage} pageSize={PAGE_SIZE} onPageSize={setPageSize} />}
      </div>
    </div>
  );
};

// DEC-202: ô TRẠNG THÁI (DAMAGE / AV) và ô TIẾN ĐỘ (1 tiến độ chờ thực tế)
const YardStatusBadge: React.FC<{ status: YardCondition }> = ({ status }) => (
  <span data-testid="yard-status" className={`inline-block rounded px-2 py-0.5 text-[11px] font-bold ${yardStatusTone(status)}`}>
    {status}
  </span>
);

const YardProgressBadge: React.FC<{ progress: YardProgress }> = ({ progress }) => (
  <span data-testid="yard-progress" className={`inline-block rounded px-2 py-0.5 text-[11px] font-bold ${yardStatusTone(progress)}`}>
    {YARD_PROGRESS_LABELS[progress]}
  </span>
);
