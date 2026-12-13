import React, { useEffect, useState } from 'react';
import { ScanField } from '../../components/Qr';
import { bulkCompleteCleaning, completeCleaningTask, completeRepairTask, executeGateOut, updateContainerLocation } from '../../services/api';
import { Camera, CheckCircle2, ChevronDown, ChevronUp, MapPin, QrCode, Search, X } from 'lucide-react';
import { ContainerRecord, RETURN_REASON_LABELS } from '../../types/depot';
import { conditionLabel } from '../../types/depot';
import { DepotState } from '../../services/depotStore';
import { REPAIR_PHOTO_MAX, REPAIR_PHOTO_MIN, swapPlacementBlocker } from '../../services/depotOperations';
import { PhotoCamera } from '../../components/PhotoCamera';
import { PhotoThumbs } from '../../components/EeirSurveyFields';
import { MoveBox, type MoveKind } from '../inspector/InspectionHistoryList';

import { findTicketByQr, isTicketClosed } from '../../services/driverRoute';
import { OperationBadge } from '../vessel/VesselShared';
import { containerOperation } from '../../services/vessel';
import { QuotationWorkspace } from '../quotation/QuotationWorkspace';
import { InfoGrid, PickBar, PickHeader, PickRow } from './PickQueue';
import { CleaningHome } from './CleaningHome';
import { ArrowLeft } from 'lucide-react';
import { formatDateTime } from '../../services/datetime';
import { storageDays } from '../../services/core';
import { cardListCls, ContSearch, linkCls, ContainerNo, EMPTY_SLOT, Feedback, inputCls, isSlotComplete, labelCls, primaryBtn, SlotPicker, SlotValue, LocationText, ConditionBadge, useQueuePage, cardRowCls, cardLine1Cls, cardLine2Cls, mScreenCls, mScrollCls, mPickPadCls } from '../../components/shared';
import { matchContainerNo } from '../../services/containerSearch';

export type FieldQueueMode = 'VS_CHO_VE_SINH' | 'XN_CHO_HA_VO' | 'XN_CHO_CAP_VO' | 'BG_CHO_BAO_GIA' | 'SC_CHO_SUA_CHUA';

interface Props {
  mode: FieldQueueMode;
  state: DepotState;
  onUpdateState: (next: DepotState) => void;
  initialScannedQr?: string;
  onOpenDossier?: (code: string) => void;
  startInList?: boolean; // Vệ sinh: mở thẳng danh sách chờ (bỏ qua màn ngoài)
}

const sortFifo = (arr: ContainerRecord[]) => [...arr].sort((a, b) => a.gateInAt.localeCompare(b.gateInAt));

// Hàng chờ của từng bộ phận — cùng điều kiện với kiểm tra nghiệp vụ trong services
export function getFieldQueue(state: DepotState, mode: FieldQueueMode): ContainerRecord[] {
  const active = state.containers.filter((c) => c.status !== 'GATED_OUT');
  switch (mode) {
    case 'VS_CHO_VE_SINH':
      return sortFifo(active.filter((c) => c.needsCleaning));
    case 'XN_CHO_HA_VO':
      // CR-03: có yêu cầu vệ sinh thì phải vệ sinh xong mới vào hàng chờ hạ vỏ
      return sortFifo(active.filter((c) => c.status === 'WAITING_PLACEMENT' && !c.needsCleaning));
    case 'XN_CHO_CAP_VO':
      return sortFifo(
        active.filter(
          (c) =>
            c.status === 'ALLOCATED' &&
            state.gateOutOrders.some(
              (o) => o.containerNo === c.containerNo && o.masterDossierCode === c.masterDossierCode && o.status === 'PENDING_FORKLIFT'
            )
        )
      );
    case 'BG_CHO_BAO_GIA':
      return sortFifo(active.filter((c) => c.conditionClass === 'DAMAGE' && c.needsQuotation));
    case 'SC_CHO_SUA_CHUA':
      return sortFifo(active.filter((c) => c.needsRepair));
  }
}

const TITLES: Record<FieldQueueMode, { dept: string; name: string }> = {
  VS_CHO_VE_SINH: { dept: 'Bộ phận Vệ sinh', name: 'Chờ vệ sinh' },
  XN_CHO_HA_VO: { dept: 'Bộ phận Xe nâng', name: 'Chờ hạ vỏ' },
  XN_CHO_CAP_VO: { dept: 'Bộ phận Xe nâng', name: 'Chờ cấp vỏ' },
  BG_CHO_BAO_GIA: { dept: 'Bộ phận Báo giá', name: 'Chờ báo giá' },
  SC_CHO_SUA_CHUA: { dept: 'Bộ phận Sửa chữa', name: 'Chờ sửa chữa' },
};

export const FieldQueueWorkspaces: React.FC<Props> = ({ mode, state, onUpdateState, initialScannedQr = '', onOpenDossier, startInList }) => {
  const [scannedQr, setScannedQr] = useState(initialScannedQr);
  const [scanned, setScanned] = useState<ContainerRecord | null>(null);
  const [slot, setSlot] = useState<SlotValue>(EMPTY_SLOT);
  const [showList, setShowList] = useState(true); // mobile 2026-12-05: danh sách chờ mở sẵn — thấy ngay việc cần làm
  // 2026-12-12 (người dùng): Vệ sinh chọn nhiều cont như Xe nâng / MNR LIST → HOÀN TẤT VỆ SINH cả nhóm
  const [pickIds, setPickIds] = useState<string[]>([]);
  const [vsView, setVsView] = useState<'HOME' | 'LIST'>(startInList ? 'LIST' : 'HOME'); // 2026-12-12: Vệ sinh có màn ngoài (VỆ SINH | BÁO CÁO)
  const [openId, setOpenId] = useState('');
  const [teamId, setTeamId] = useState('');
  const [memberIds, setMemberIds] = useState<string[]>([]);
  // DEC-176: ảnh HOÀN THÀNH SỬA CHỮA (đã nén < 200 KB khi chụp)
  const [photos, setPhotos] = useState<string[]>([]);
  const [cameraOpen, setCameraOpen] = useState(false);
  const activeTeams = state.repairTeams.filter((t) => t.isActive);
  const selectedTeam = activeTeams.find((t) => t.id === teamId);
  // Chọn tổ → mặc định chọn hết nhân viên đang hoạt động trong tổ (DEC-043)
  const chooseTeam = (id: string) => {
    setTeamId(id);
    setMemberIds(activeTeams.find((t) => t.id === id)?.members.filter((m) => m.isActive).map((m) => m.id) || []);
  };
  const repairWoOf = (c: ContainerRecord) =>
    state.workOrders.find(
      (w) =>
        w.masterDossierCode === c.masterDossierCode &&
        w.category === 'REPAIR' &&
        w.workStatus === 'OPEN'
    );
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const queue = getFieldQueue(state, mode); // việc chờ lâu nhất lên đầu (sortFifo)
  const queuePage = useQueuePage(queue); // tối đa 20 / trang
  const title = TITLES[mode];

  useEffect(() => {
    setScanned(null);
    setShowList(true);
    setError(null);
    setSuccess(null);
    setSlot(EMPTY_SLOT);
  }, [mode]);

  // DEC-176: Sửa chữa không quét QR — tìm theo số container; DEC-178: 7 số seri, gợi ý theo đầu seri khi đang gõ
  const [search, setSearch] = useState('');
  const searchKey = search.replace(/[\s-]/g, '').toUpperCase();
  const matches = searchKey ? queue.filter((c) => matchContainerNo(c.containerNo, searchKey)) : [];

  // Chỉ nhận container đang nằm trong hàng chờ của bộ phận này
  const lookup = (raw: string) => {
    setError(null);
    setSuccess(null);
    const code = raw.trim().toUpperCase();
    if (!code) return setError(mode === 'SC_CHO_SUA_CHUA' ? 'Vui lòng nhập số container.' : 'Vui lòng quét hoặc nhập mã QR trên phiếu EEIR (K80).');
    const found = queue.find(
      (c) =>
        c.activeQrCode.toUpperCase() === code ||
        c.masterDossierCode.toUpperCase() === code ||
        c.outDossierCode?.toUpperCase() === code ||
        c.containerNo === code
    );
    // 2026-12-13 (người dùng): ô Quét QR cũng tìm được theo 7 số seri (matchContainerNo — như các màn khác)
    const bySerial = !found && /^[A-Z]{0,4}\d+$/.test(code.replace(/[\s-]/g, '')) ? queue.filter((c) => matchContainerNo(c.containerNo, code)) : [];
    if (bySerial.length === 1) return lookup(bySerial[0].activeQrCode);
    if (bySerial.length > 1) return setError(`Có ${bySerial.length} cont khớp "${code}" — chọn trong danh sách gợi ý.`);
    if (!found) {
      setScanned(null);
      const t = findTicketByQr(state, code);
      if (t && isTicketClosed(state, t)) return setError(`Mã "${code}" thuộc phiếu đã hoàn tất & trả chứng từ — mã đã đóng, không dùng lại được.`);
      return setError(`Mã "${code}" không có trong danh sách ${title.name.toLowerCase()} của ${title.dept}.`);
    }
    setScannedQr(found.activeQrCode);
    if (found.id !== scanned?.id) setPhotos([]);
    setScanned(found);
    setSearch('');
    setSlot(EMPTY_SLOT);
  };

  useEffect(() => {
    if (initialScannedQr) lookup(initialScannedQr);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialScannedQr]);

  const run = (fn: () => DepotState, message: string) => {
    setError(null);
    setSuccess(null);
    try {
      onUpdateState(fn());
      setSuccess(message);
      setScanned(null);
      setScannedQr('');
      setSlot(EMPTY_SLOT);
      setTeamId('');
      setMemberIds([]);
      setPhotos([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi xác nhận hoàn tất');
    }
  };

  const confirm = () => {
    if (!scanned) return;
    const no = scanned.containerNo;
    if (mode === 'VS_CHO_VE_SINH') {
      run(() => completeCleaningTask(state, { containerNo: no }), `Đã xác nhận hoàn tất VỆ SINH cho ${no}.`);
    } else if (mode === 'XN_CHO_HA_VO') {
      run(
        () =>
          updateContainerLocation(state, {
            containerNo: no,
            ...slot,
            reason: `Xe nâng quét QR K80 (${scanned.activeQrCode}) hạ vỏ`,
          }),
        `Đã hạ vỏ ${no} vào ${slot.blockCode}${slot.bay ? ` / ${slot.bay}-${slot.row}-${slot.tier}` : ''}.`
      );
    } else if (mode === 'XN_CHO_CAP_VO') {
      run(
        () => executeGateOut(state, { containerNo: no, pickupBlock: scanned.currentBlock || undefined }),
        `Đã hoàn tất CẤP VỎ — ${no} đã OUT khỏi bãi.`
      );
    } else if (mode === 'SC_CHO_SUA_CHUA') {
      run(
        () => completeRepairTask(state, { containerNo: no, teamId, memberIds, photos }),
        `Đã hoàn tất SỬA CHỮA ${no} → AV (${selectedTeam?.name}).`
      );
    }
  };

  const completePicked = () => {
    const conts = queue.filter((c) => pickIds.includes(c.id));
    if (!conts.length) return;
    if (!window.confirm(`HOÀN TẤT VỆ SINH ${conts.length} cont?
${conts.map((c) => c.containerNo).join(', ')}`)) return;
    setError(null);
    setSuccess(null);
    try {
      const res = bulkCompleteCleaning(state, { containerIds: conts.map((c) => c.id) });
      onUpdateState(res.state);
      setPickIds([]);
      setSuccess(`Đã hoàn tất VỆ SINH ${res.done.length} cont: ${res.done.join(', ')}.`);
      if (res.skipped.length) setError(`Bỏ qua: ${res.skipped.map((x) => `${x.containerNo} (${x.reason})`).join('; ')}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi xác nhận hoàn tất');
    }
  };

  // DEC-084: Chờ báo giá hiển thị như Tồn vỏ (bảng + cửa sổ trượt nhập báo giá)
  if (mode === 'BG_CHO_BAO_GIA') {
    return <QuotationWorkspace state={state} queue={queue} onUpdateState={onUpdateState} onOpenDossier={onOpenDossier} />;
  }

  if (mode === 'VS_CHO_VE_SINH' && !scanned && vsView === 'HOME') {
    return <CleaningHome state={state} queue={queue} onUpdateState={onUpdateState} onOpenList={() => setVsView('LIST')} />;
  }

  const needsSlot = mode === 'XN_CHO_HA_VO';
  const isForklift = mode === 'XN_CHO_HA_VO' || mode === 'XN_CHO_CAP_VO';
  // DEC-186: lệnh đã ĐỔI CONTAINER mà cont cũ chưa hạ → chưa cấp được (kiểm tra ở service, đây chỉ hiển thị lý do)
  const swapWait = (c: ContainerRecord) => swapPlacementBlocker(state, state.gateOutOrders.find((o) => o.gateOutCode === c.outDossierCode));
  const isRepair = mode === 'SC_CHO_SUA_CHUA';
  const canConfirm =
    scanned && (!needsSlot || isSlotComplete(slot, state)) && (!isRepair || (selectedTeam && memberIds.length > 0 && photos.length >= REPAIR_PHOTO_MIN));

  const scannedRepair = scanned && isRepair ? repairWoOf(scanned) : undefined;

  return (
    <div className={`mx-auto w-full max-w-lg space-y-2.5 ${mScreenCls} ${pickIds.length ? `pb-24 ${mPickPadCls}` : 'pb-4'}`}>
      {mode === 'VS_CHO_VE_SINH' && (
        <div className="flex shrink-0 items-center gap-2 rounded-xl border border-line bg-white px-2 py-1.5 text-ink">
          <button type="button" onClick={() => { setVsView('HOME'); setScanned(null); setPickIds([]); }} aria-label="Về màn Vệ sinh" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg hover:bg-canvas"><ArrowLeft className="h-[18px] w-[18px]" /></button>
          <span className="text-sm font-bold tracking-tight">Vệ sinh · Danh sách chờ</span>
        </div>
      )}
      <QueueHeader dept={title.dept} name={title.name} count={queue.length} />
      <Feedback error={error} success={success} onClose={() => (setError(null), setSuccess(null))} />

      {scanned ? null : isRepair ? (
        <div className="space-y-2 rounded-xl border border-line bg-white p-3" data-testid="repair-search">
          <span className="flex items-center gap-1.5 text-xs font-bold uppercase text-ink">
            <Search className="h-4 w-4 text-ink-muted" />
            Tìm theo số container
          </span>
          <ContSearch sticky value={search} onChange={setSearch} onSubmit={() => lookup(matches.length === 1 ? matches[0].containerNo : searchKey)} />
          {searchKey && (
            <ul className="divide-y divide-line overflow-hidden rounded-md border border-line">
              {matches.length === 0 ? (
                <li className="p-3 text-center text-xs text-ink-muted">Không có cont "{searchKey}" trong danh sách chờ sửa chữa.</li>
              ) : (
                matches.slice(0, 20).map((c) => (
                  <li key={c.id}>
                    <QueueListRow state={state} container={c} label="CHỜ SỬA CHỮA" extra={`${repairWoOf(c)?.laborHours ?? c.quotationLaborHours ?? '-'} giờ công`} onClick={() => lookup(c.activeQrCode)} />
                  </li>
                ))
              )}
            </ul>
          )}
        </div>
      ) : (
        <div className="space-y-2 rounded-xl border border-line bg-white p-3 lg:static">
          <span className="flex items-center gap-1.5 text-xs font-bold uppercase text-ink">
            <QrCode className="h-4 w-4 text-ink-muted" />
            Quét mã QR trên phiếu EEIR (K80)
          </span>
          <ScanField value={scannedQr} onChange={setScannedQr} onSubmit={lookup} placeholder="Quét QR phiếu EEIR (K80) / 7 số seri…" />
          {/* gợi ý theo 7 số seri khi gõ tay (không phải mã QR / mã hồ sơ) */}
          {(() => {
            const q = scannedQr.trim().toUpperCase().replace(/[\s-]/g, '');
            if (!q || !/^[A-Z]{0,4}\d+$/.test(q)) return null;
            const hits = queue.filter((c) => matchContainerNo(c.containerNo, q)).slice(0, 8);
            return (
              <ul className={cardListCls} data-testid="scan-serial-hits">
                {hits.map((c) => (
                  <li key={c.id}><QueueListRow state={state} container={c} hideOp={mode === 'XN_CHO_CAP_VO'} onClick={() => lookup(c.activeQrCode)} /></li>
                ))}
                {!hits.length && <li className="px-3 py-4 text-center text-xs text-ink-muted">Không có cont "{q}" trong danh sách {title.name.toLowerCase()}.</li>}
              </ul>
            );
          })()}
        </div>
      )}

      {scanned && (
        <div className="space-y-3 rounded-xl border border-navy-900 bg-white p-3 text-xs">
          <div className="flex items-center justify-between">
            {isForklift ? (
              <OperationBadge state={state} container={scanned} large />
            ) : (
              <span className="flex flex-wrap items-center gap-2">
                <OperationBadge state={state} container={scanned} large label={isRepair ? 'CHỜ SỬA CHỮA' : undefined} />
                <ContainerNo no={scanned.containerNo} locked={scanned.isOnHold} lockReason={scanned.holdReason} className="text-base" />
              </span>
            )}
            <button type="button" onClick={() => setScanned(null)} aria-label="Bỏ chọn" className="text-ink-muted hover:text-ink">
              <X className="h-4 w-4" />
            </button>
          </div>
          {/* DEC-061: khung nổi bật dùng chung cho Xe nâng (Chờ hạ vỏ / Chờ cấp vỏ) — tối ưu đọc nhanh trên điện thoại */}
          {(mode === 'XN_CHO_HA_VO' || mode === 'XN_CHO_CAP_VO') && (
            <div className="space-y-2 rounded-lg bg-navy-900 p-3 text-white" data-testid="forklift-focus">
              <div>
                <span className="block text-[10px] font-semibold uppercase text-white/70">Số container</span>
                <span className="block break-all font-mono text-2xl font-black leading-tight tracking-wide">
                  {scanned.containerNo}
                  {scanned.isOnHold && <span className="ml-2 align-middle text-xs font-bold text-danger-bg">ĐANG KHÓA</span>}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 border-t border-white/20 pt-2">
                <div>
                  <span className="block text-[10px] font-semibold uppercase text-white/70">Size / Type</span>
                  <span className="font-mono text-lg font-black">{scanned.size} / {scanned.type}</span>
                </div>
                {mode === 'XN_CHO_HA_VO' ? (
                  <div className="text-right">
                    <span className="block text-[10px] font-semibold uppercase text-white/70">Trạng thái / Đóng hàng</span>
                    <span className={`font-mono text-lg font-black ${scanned.conditionClass === 'DAMAGE' ? 'text-danger-bg' : 'text-success-bg'}`}>
                      {conditionLabel(scanned.conditionClass)} / {scanned.stuffingClass}
                    </span>
                  </div>
                ) : (
                  <div className="text-right">
                    <span className="block text-[10px] font-semibold uppercase text-white/70">Vị trí hiện tại</span>
                    <LocationText loc={scanned} className="font-mono text-lg font-black text-amber-300" iconClassName="h-5 w-5" />
                  </div>
                )}
              </div>
              {mode === 'XN_CHO_HA_VO' && scanned.forkliftShiftTask === 'HA_KE_GIAM_DINH' && (
                <div className="rounded bg-amber-400 px-2 py-1.5 text-center text-base font-black text-ink" data-testid="ha-ke-giam-dinh">
                  HẠ KỆ GIÁM ĐỊNH — không hạ về bay
                </div>
              )}
              {/* DEC-186: cont cấp thay — phải hạ cont cũ (Chờ hạ vỏ) xong mới cấp được */}
              {mode === 'XN_CHO_CAP_VO' && swapWait(scanned) && (
                <div className="rounded bg-danger-fg px-2 py-1.5 text-center text-sm font-black text-white" data-testid="swap-wait">
                  ĐỔI CONT — {swapWait(scanned)}
                </div>
              )}
              {/* DEC-185: cont trả về sau ĐỔI CONTAINER — hạ lại, chọn vị trí mới; hư hỏng → hạ khu sửa chữa */}
              {mode === 'XN_CHO_HA_VO' && scanned.swapReturn && (
                <div className={`rounded px-2 py-1.5 text-center text-base font-black ${scanned.swapReturn.reason === 'DAMAGE' ? 'bg-danger-fg text-white' : 'bg-amber-400 text-ink'}`} data-testid="swap-return">
                  ĐỔI CONTAINER — {scanned.swapReturn.reason === 'DAMAGE' ? 'HẠ KHU SỬA CHỮA' : 'HẠ LẠI, CHỌN VỊ TRÍ MỚI'}
                  <span className="block text-xs font-semibold">{RETURN_REASON_LABELS[scanned.swapReturn.reason]}{scanned.swapReturn.note ? ` — ${scanned.swapReturn.note}` : ''}</span>
                </div>
              )}
            </div>
          )}
          <dl className="grid grid-cols-2 gap-x-3 gap-y-1">
            {isForklift ? (
              <>
                <dt className="text-ink-muted">AGE</dt>
                <dd className="font-semibold">{scanned.manufactureYear}</dd>
              </>
            ) : (
              <>
                <dt className="text-ink-muted">Size / Type / AGE</dt>
                <dd className="font-semibold">{scanned.size}/{scanned.type} • {scanned.manufactureYear}</dd>
                <dt className="text-ink-muted">Trạng thái / Đóng hàng</dt>
                <dd className="font-semibold"><ConditionBadge condition={scanned.conditionClass} /> • {scanned.stuffingClass}</dd>
              </>
            )}
            <dt className="text-ink-muted">Vệ sinh</dt>
            <dd className="font-semibold">{scanned.cleaningItems.join(', ')}</dd>
            {mode !== "XN_CHO_CAP_VO" && (
              <>
                <dt className="text-ink-muted">Vị trí hiện tại</dt>
                <dd className="font-mono font-semibold"><LocationText loc={scanned} /></dd>
              </>
            )}
            {mode === 'XN_CHO_CAP_VO' && (
              <>
                <dt className="text-ink-muted">Số xe nhận vỏ</dt>
                <dd className="font-bold text-ink">{scanned.allocatedTruckNo || '-'}</dd>
                <dt className="text-ink-muted">SĐT lái xe</dt>
                <dd className="font-bold text-ink">
                  {scanned.allocatedDriverPhone ? <a href={`tel:${scanned.allocatedDriverPhone}`} className="text-navy-700">{scanned.allocatedDriverPhone}</a> : '-'}
                </dd>
                <dt className="text-ink-muted">Booking</dt>
                <dd className="font-mono">{scanned.allocatedBookingNo || '-'}</dd>
              </>
            )}
            {isRepair && (
              <>
                <dt className="text-ink-muted">Remark sửa chữa</dt>
                <dd className="font-semibold">{(scannedRepair?.items || scanned.quotationItems || []).join(', ') || '-'}</dd>
                <dt className="text-ink-muted">Giờ công</dt>
                <dd className="font-semibold">{scannedRepair?.laborHours ?? scanned.quotationLaborHours ?? '-'}</dd>
              </>
            )}
            <dt className="text-ink-muted">Hồ sơ</dt>
            <dd>
              <button type="button" onClick={() => onOpenDossier?.(scanned.masterDossierCode)} className={linkCls}>
                {scanned.outDossierCode || scanned.masterDossierCode}
              </button>
            </dd>
          </dl>
          {needsSlot && (
            <div className="space-y-2 rounded-md border border-line bg-canvas p-3">
              <span className="flex items-center gap-1.5 font-bold text-ink">
                <MapPin className="h-4 w-4 text-ink-muted" />
                Vị trí hạ vỏ *
              </span>
              <SlotPicker
                state={state}
                value={slot}
                onChange={setSlot}
                onlyBlocks={scanned.forkliftShiftTask === 'HA_KE_GIAM_DINH' ? state.yardBlocks.filter((b) => b.isInspectionRack).map((b) => b.blockCode) : undefined}
              />
            </div>
          )}
          {isRepair && (
            <div className="space-y-2 rounded-md border border-line bg-canvas p-3">
              <label className="block">
                <span className={labelCls}>Tổ sửa chữa *</span>
                <select value={teamId} onChange={(e) => chooseTeam(e.target.value)} className={inputCls}>
                  <option value="">-- Chọn tổ --</option>
                  {activeTeams.map((t) => <option key={t.id} value={t.id}>{t.code} — {t.name}</option>)}
                </select>
              </label>
              {activeTeams.length === 0 && <p className="text-[11px] text-amber-700">Chưa có tổ sửa chữa. Admin cấu hình tại Danh mục chung → Sửa chữa.</p>}
              {selectedTeam && (
                <fieldset>
                  <legend className={labelCls}>Nhân viên thực hiện * ({memberIds.length}/{selectedTeam.members.filter((m) => m.isActive).length})</legend>
                  <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
                    {selectedTeam.members.filter((m) => m.isActive).map((m) => (
                      <label key={m.id} className="flex items-center gap-2 rounded border border-line bg-white px-2 py-1.5">
                        <input
                          type="checkbox"
                          checked={memberIds.includes(m.id)}
                          onChange={(e) => setMemberIds((prev) => (e.target.checked ? [...prev, m.id] : prev.filter((x) => x !== m.id)))}
                        />
                        {m.fullName}
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}
              {/* DEC-176: chọn tổ + xác nhận nhân viên xong → CHỤP ẢNH HOÀN THÀNH SỬA CHỮA (1–30 ảnh) */}
              {selectedTeam && memberIds.length > 0 && (
                <div className="space-y-2 border-t border-line pt-3" data-testid="repair-photos">
                  <span className={labelCls}>Ảnh hoàn thành sửa chữa * ({photos.length}/{REPAIR_PHOTO_MAX})</span>
                  <button type="button" onClick={() => setCameraOpen(true)} disabled={photos.length >= REPAIR_PHOTO_MAX} className={`${primaryBtn} w-full py-3`}>
                    <Camera className="h-5 w-5" />
                    CHỤP ẢNH HOÀN THÀNH SỬA CHỮA
                  </button>
                  <PhotoThumbs photos={photos} alt="Ảnh hoàn thành sửa chữa" cols="grid-cols-4" onRemove={(i) => setPhotos((prev) => prev.filter((_, k) => k !== i))} />

                </div>
              )}
            </div>
          )}
          {cameraOpen && (
            <PhotoCamera
              title="Hoàn thành sửa chữa"
              count={photos.length}
              max={REPAIR_PHOTO_MAX}
              lastPhoto={photos[photos.length - 1]}
              onAdd={(ps) => setPhotos((prev) => [...prev, ...ps].slice(0, Math.max(REPAIR_PHOTO_MAX, prev.length)))}
              onClose={() => setCameraOpen(false)}
            />
          )}
          {/* Nút xác nhận dính đáy (trên thanh tab điện thoại) — không phải kéo xuống tìm */}
          <div className="sticky bottom-7 z-10 -mx-3 -mb-3 rounded-b-xl border-t border-line bg-white/95 p-3 backdrop-blur lg:bottom-0">
            <button type="button" onClick={confirm} disabled={!canConfirm} className={`${primaryBtn} w-full py-3 text-sm`}>
              <CheckCircle2 className="h-4 w-4" />
              Xác nhận hoàn tất
            </button>
          </div>
        </div>
      )}

      {!scanned && mode === 'VS_CHO_VE_SINH' && (
        <div className={`overflow-hidden rounded-xl border border-line bg-white ${mScreenCls}`} data-testid="cleaning-pick-list">
          <PickHeader title={<>Danh sách vệ sinh<span className={`rounded-full px-2 py-px text-[11px] text-white ${queue.length ? 'bg-amber-500' : 'bg-navy-900'}`}>{queue.length}</span></>}
            total={queue.length} selected={pickIds.length} onAll={() => setPickIds(queue.map((c) => c.id))} onNone={() => setPickIds([])} />
          <ul className={`divide-y divide-line ${mScrollCls}`}>
            {queuePage.rows.map((c) => {
              const op = containerOperation(state, c);
              return (
                <PickRow
                  key={c.id}
                  code={op.code === 'NHAP_TAU' ? 'NT' : 'HV'} codeCls={op.code === 'NHAP_TAU' ? 'bg-success-bg text-op-nhap-tau' : 'bg-navy-50 text-op-ha-vo'} testId="cleaning-row"
                  selected={pickIds.includes(c.id)} expanded={openId === c.id}
                  onToggle={() => setPickIds((p) => (p.includes(c.id) ? p.filter((x) => x !== c.id) : [...p, c.id]))}
                  onExpand={() => setOpenId(openId === c.id ? '' : c.id)}
                  line1={<>
                    <ContainerNo no={c.containerNo} locked={c.isOnHold} lockReason={c.holdReason} className="text-sm" />
                    <span className="w-12 shrink-0 rounded bg-canvas px-1.5 py-0.5 text-center text-[11px] font-bold text-ink-muted">{c.size}{c.type}</span>
                    <ConditionBadge condition={c.conditionClass} className="ml-auto" />
                  </>}
                  line2={<>
                    <span className="min-w-0 truncate">{c.cleaningItems.join(' · ')}</span>
                    <LocationText loc={c} className="ml-auto shrink-0 font-mono" />
                  </>}
                  detail={<InfoGrid cells={[
                    ['Mã hồ sơ', <span className="font-mono">{c.masterDossierCode}</span>],
                    ['Số container', <span className="font-mono">{c.containerNo}</span>],
                    ['Size', c.size],
                    ['Type', c.type],
                    ['Thời gian hạ vỏ', <span className="font-mono">{formatDateTime(c.gateInAt)}</span>],
                    ['Lưu bãi', `${storageDays(c.gateInAt)} ngày`],
                    ['Tác nghiệp', `${op.label}${op.vesselName ? ` · ${op.vesselName}` : ''}`],
                    ['Trạng thái', <ConditionBadge condition={c.conditionClass} />],
                    ['Tình trạng vệ sinh', c.cleaningItems.join(', ') || '-'],
                  ]} />}
                />
              );
            })}
            {queue.length === 0 && <li className="p-6 text-center text-xs text-ink-muted">Không có container nào trong danh sách chờ.</li>}
          </ul>
          {queuePage.pager}
        </div>
      )}
      {mode === 'VS_CHO_VE_SINH' && !scanned && <PickBar count={pickIds.length} total={queue.length} onClear={() => setPickIds([])} label={<><CheckCircle2 className="h-5 w-5" /> Hoàn tất vệ sinh</>} onAction={completePicked} />}

      {!scanned && mode !== 'VS_CHO_VE_SINH' && <div className={`overflow-hidden rounded-xl border border-line bg-white ${mScreenCls}`}>
        <button type="button" onClick={() => setShowList((v) => !v)} className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-bold text-ink hover:bg-canvas">
          <span>Danh sách chờ ({queue.length})</span>
          {showList ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>
        {showList && (
          <ul className={`divide-y divide-line border-t border-line ${mScrollCls}`}>
            {queue.length === 0 ? (
              <li className="p-6 text-center text-xs text-ink-muted">Không có container nào trong danh sách chờ.</li>
            ) : (
              queuePage.rows.map((c) => (
                <li key={c.id}>
                  <QueueListRow
                    state={state}
                    container={c}
                    hideOp={mode === 'XN_CHO_CAP_VO'}
                    label={isRepair ? 'CHỜ SỬA CHỮA' : undefined} // nhãn đầu dòng Chờ sửa chữa (không hiện HẠ VỎ)
                    extra={
                      mode === 'XN_CHO_CAP_VO'
                        ? swapWait(c) ? 'CHỜ HẠ CONT CŨ TRƯỚC' : `${c.allocatedTruckNo || '-'} • ${c.allocatedDriverPhone || '-'}`
                        : isRepair
                        ? `${c.releaseDamage ? 'PHÁT SINH CẤP VỎ • ' : ''}${repairWoOf(c)?.laborHours ?? c.quotationLaborHours ?? '-'} giờ công` // DEC-185
                        : mode === 'XN_CHO_HA_VO' && c.forkliftShiftTask === 'HA_KE_GIAM_DINH'
                        ? 'HẠ KỆ GIÁM ĐỊNH'
                        : mode === 'XN_CHO_HA_VO' && c.swapReturn
                        ? c.swapReturn.reason === 'DAMAGE' ? 'HẠ KHU SỬA CHỮA (cont hư)' : 'HẠ LẠI (khách kén vỏ)'
                        : undefined
                    }
                    onClick={() => lookup(c.activeQrCode)}
                  />
                </li>
              ))
            )}
          </ul>
        )}
        {showList && queuePage.pager}
      </div>}
    </div>
  );
};

// Tiêu đề màn hiện trường 1 dòng gọn: Bộ phận · tên màn | ô số đang chờ
export const QueueHeader: React.FC<{ dept: string; name: string; count: number }> = ({ dept, name, count }) => (
  <div className="hidden items-center justify-between gap-2 rounded-xl border border-line bg-white px-3 py-2 lg:flex">
    <div className="flex min-w-0 items-baseline gap-2">
      <h2 className="truncate text-sm font-bold text-ink">{name}</h2>
      <span className="truncate text-[11px] font-semibold uppercase text-ink-muted">{dept}</span>
    </div>
    <span className={`shrink-0 rounded-lg px-2.5 py-1 font-mono text-xs font-bold text-white ${count > 0 ? 'bg-amber-500' : 'bg-navy-900'}`}>{count} chờ</span>
  </div>
);

// 2026-12-06 (người dùng): danh sách chờ Vệ sinh / Xe nâng hiển thị như danh sách HẠ VỎ / CẤP VỎ của Giám định —
//   ô IN (hạ vỏ / nhập tàu) | OUT (cấp vỏ / xuất tàu) có đồng hồ chờ; 2 dòng:
//   dòng 1 SỐ CONT · size/type · trạng thái (badge) ; dòng 2 tác nghiệp · tàu / xe · thông tin phụ | vị trí
//   (thay bố cục DEC-089 — ô tác nghiệp cột 5rem)
export const QueueListRow: React.FC<{ state: DepotState; container: ContainerRecord; extra?: string; label?: string; hideOp?: boolean; onClick: () => void }> = ({ state, container: c, extra, label, hideOp, onClick }) => {
  const op = containerOperation(state, c);
  const move: MoveKind = op.code === 'XUAT_TAU' ? 'XT' : op.code === 'NHAP_TAU' ? 'NT' : op.code === 'CAP_VO' ? 'OUT' : 'IN';
  return (
    <button type="button" onClick={onClick} className={cardRowCls} data-testid="queue-row">
      <MoveBox move={move} done={false} />
      <span className="min-w-0 flex-1 space-y-0.5">
        <span className={cardLine1Cls}>
          <ContainerNo no={c.containerNo} locked={c.isOnHold} lockReason={c.holdReason} className="text-sm" />
          <span className="rounded bg-canvas px-1.5 text-[10px] font-bold text-ink-muted">{c.size}{c.type}</span>
          <ConditionBadge condition={c.conditionClass} className="ml-auto" />
        </span>
        <span className={cardLine2Cls}>
          <span className="min-w-0 truncate">
            {/* hideOp: bỏ chữ tác nghiệp (ô OUT / IN đã rõ) — 2026-12-13 Xe nâng Chờ cấp vỏ */}
            {!hideOp && <b className="font-semibold">{label || op.label}</b>}
            {[op.vesselName && `Tàu ${op.vesselName}`, op.truckNo && `Xe ${op.truckNo}`, extra].filter(Boolean).map((x, i) => `${i || !hideOp ? ' · ' : ''}${x}`).join('')}
          </span>
          <LocationText loc={c} className="ml-auto shrink-0 font-mono" />
        </span>
      </span>
    </button>
  );
};
