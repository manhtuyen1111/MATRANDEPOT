import { isSupabaseConfigured } from '../../lib/env';
import { InspectionPhotoSet, PhotoPdfSet } from '../../components/InspectionPhotoSet';
import React, { useMemo, useState } from 'react';
import { cancelPendingTransaction, confirmGateInPaymentAndComplete, confirmReleasePayment, createReleaseOrder, cancelReleaseOrder, simulateDemoBankTransfer, verifyGateInOfficeAndCreatePayment } from '../../services/api';
import { ClipboardList, Hourglass, Search, Truck } from 'lucide-react';
import {
  ContainerRecord,
  FieldConditionClass,
  GateInOrder,
  GateOutOrder,
  K80InternalTicket,
  RELEASE_PURPOSE_LABELS,
  ReleasePurpose,
} from '../../types/depot';
import { DepotState, formatVnd } from '../../services/depotStore';
import { gateInContainerConflict, getBookingSummary, blockedOnlyByHold, releaseBlocker } from '../../services/depotOperations';
import { pendingTransactionOf } from '../../services/payments';
import { stuffingOptions } from '../../services/stuffing';
import { linkCls, ScrollTable,
  ContainerNo,
  CustomerInput,
  EMPTY_PAYMENT,
  FeeLinesEditor,
  Feedback,
  formatViTime,
  inputCls,
  isPaymentChoiceComplete,
  labelCls,
  PaymentChoice,
  PaymentPanel,
  paymentSubmitLabel,
  PendingTransferPanel,
  primaryBtn,
  secondaryBtn,
  SectionCard,
  suggestLoloFee,
  LocationText,
ConditionBadge,
  yardStatusTone,
  CELL_MAX,
  CellText,
  Pager,
  usePageSize,
} from '../../components/shared';
import { CONTAINER_SEARCH_HINT, matchContainerNo } from '../../services/containerSearch';

interface OfficeProps {
  state: DepotState;
  onUpdateState: (next: DepotState) => void;
  onOpenK80Ticket: (ticket: K80InternalTicket) => void;
  onOpenDossier?: (code: string) => void;
}

function errMsg(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

// ============================================================================
// BỘ PHẬN VĂN PHÒNG — HẠ VỎ
// ============================================================================
export const OfficeHaVoWorkspace: React.FC<OfficeProps> = ({ state, onUpdateState, onOpenK80Ticket, onOpenDossier }) => {
  const shippingLines = state.partners.filter((p) => p.isShippingLine);

  const pendingOrders = [...state.gateInOrders]
    .filter((o) => o.status !== 'GATE_IN_OK' && o.status !== 'CANCELLED')
    .sort((a, b) => b.fieldRecordedAt.localeCompare(a.fieldRecordedAt));

  const [selectedId, setSelectedId] = useState<string>(pendingOrders[0]?.id || '');
  const order: GateInOrder | undefined = pendingOrders.find((o) => o.id === selectedId) || pendingOrders[0];

  const blankForm = (o?: GateInOrder) => ({
    contNo: o?.containerNo || o?.initialContainerHint || '', // DEC-204: số cont Giám định nhập — Văn phòng sửa được
    size: o?.size || o?.survey?.size || '', // DEC-203: cont MSK — size do Giám định chọn
    type: o?.type || '',
    shippingLineCode: o?.shippingLineCode || '',
    customerName: o?.customerRep || '',
    orderDocNo: o?.orderDocNo || '',
    truckNo: o?.truckNo || '',
    driverPhone: o?.driverPhone || '',
    stuffing: o?.stuffingClass || '', // DEC-166
  });
  const [form, setForm] = useState(blankForm(order));
  const [feeIds, setFeeIds] = useState<string[]>(
    () =>
      order?.feeLines
        ?.map((l) => state.feeCatalog.find((f) => f.code === l.catalogCode)?.id)
        .filter((x): x is string => Boolean(x)) || []
  );
  const [payment, setPayment] = useState<PaymentChoice>(EMPTY_PAYMENT);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));
  const selectOrder = (o: GateInOrder) => {
    setSelectedId(o.id);
    setForm(blankForm(o));
    setFeeIds(
      o.feeLines
        ?.map((l) => state.feeCatalog.find((f) => f.code === l.catalogCode)?.id)
        .filter((x): x is string => Boolean(x)) || []
    );
    setPayment(EMPTY_PAYMENT);
    setError(null);
    setSuccess(null);
  };

  const voucher = order?.voucherId ? state.vouchers.find((v) => v.id === order.voucherId) : undefined;
  const pendingTx = voucher ? pendingTransactionOf(state, voucher.id) : undefined;
  // DEC-060: kiểm tra Tồn vỏ ngay khi nhập số container — trùng thì chặn, không mở các bước tiếp
  const contConflict = order ? gateInContainerConflict(state, form.contNo, order.id) : null;
  // DEC-166: Văn phòng đổi sang hãng có bộ phân loại khác lúc Giám định → chọn lại Phân loại đóng hàng
  const lineStuffing = order && order.conditionClass !== 'W-SURVEY' ? stuffingOptions(state, form.shippingLineCode) : [];
  const needStuffing = lineStuffing.length > 0 && !lineStuffing.includes(order?.stuffingClass || '');
  const section1Done = !contConflict && Boolean(
    form.contNo.trim() && form.size && form.type && form.shippingLineCode && form.customerName && form.truckNo.trim() && form.driverPhone.trim() &&
      (!needStuffing || lineStuffing.includes(form.stuffing))
  );
  const suggested = suggestLoloFee(state.feeCatalog, form.size, form.type, form.shippingLineCode)?.id;

  const openTicket = (s: DepotState, code: string) => {
    const t = s.k80Tickets.find((k) => k.masterDossierCode === code && k.operationMode === 'HA_VO');
    if (t) onOpenK80Ticket(t);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!order) return;
    setError(null);
    setSuccess(null);
    try {
      const afterVerify = verifyGateInOfficeAndCreatePayment(state, {
        gateInId: order.id,
        containerNo: form.contNo,
        size: form.size,
        type: form.type,
        truckNo: form.truckNo,
        driverPhone: form.driverPhone,
        customerName: form.customerName,
        shippingLineCode: form.shippingLineCode,
        orderDocNo: form.orderDocNo,
        feeCatalogIds: feeIds,
        stuffingClass: needStuffing ? form.stuffing : undefined,
      });
      const next = confirmGateInPaymentAndComplete(afterVerify, { gateInId: order.id, ...payment });
      onUpdateState(next);
      const done = next.gateInOrders.find((o) => o.id === order.id);
      if (done?.status === 'GATE_IN_OK') {
        setSuccess(`GATE IN OK — ${done.containerNo} (hồ sơ ${done.masterDossierCode}). Đã mở phiếu EEIR (K80).`);
        openTicket(next, done.masterDossierCode);
      } else {
        setSuccess('Đã tạo yêu cầu chuyển khoản QR. Hồ sơ hoàn tất khi ngân hàng xác nhận đã nhận tiền.');
      }
    } catch (err) {
      setError(errMsg(err, 'Lỗi xử lý Hạ vỏ'));
    }
  };

  const handleSimulate = () => {
    if (!pendingTx || !order) return;
    try {
      const next = simulateDemoBankTransfer(state, { transactionId: pendingTx.id });
      onUpdateState(next);
      setSuccess(isSupabaseConfigured ? 'Đã xác nhận nhận tiền chuyển khoản — GATE IN OK.' : 'Ngân hàng (giả lập) đã xác nhận — GATE IN OK.');
      openTicket(next, order.masterDossierCode);
    } catch (err) {
      setError(errMsg(err, 'Lỗi giả lập ngân hàng'));
    }
  };

  const handleCancelTransfer = (reason: string) => {
    if (!pendingTx) return;
    try {
      onUpdateState(cancelPendingTransaction(state, { transactionId: pendingTx.id, reason }));
      setSuccess('Đã hủy yêu cầu chuyển khoản. Có thể chọn lại hình thức thanh toán.');
    } catch (err) {
      setError(errMsg(err, 'Lỗi hủy yêu cầu'));
    }
  };

  return (
    <div className="space-y-4">
      <Feedback error={error} success={success} onClose={() => (setError(null), setSuccess(null))} />
      <div className="grid grid-cols-1 gap-4 lg:flex lg:items-start">{/* 2026-12-09: hàng chờ rộng vừa nội dung, Hồ sơ chiếm phần còn lại */}
        <SectionCard
          className="lg:sticky lg:top-16 lg:w-max lg:min-w-[300px] lg:max-w-[420px] lg:shrink-0 lg:self-start"
          title="Hàng chờ Hạ vỏ"
          icon={<ClipboardList className="h-4 w-4 text-ink-muted" />}
          right={<span className="rounded bg-navy-900 px-2 py-0.5 text-[11px] font-bold text-white">{pendingOrders.length}</span>}
        >
          {pendingOrders.length === 0 ? (
            <p className="py-6 text-center text-xs text-ink-muted">Không có hồ sơ nào đang chờ.</p>
          ) : (
            // DEC-212: điện thoại — hàng chờ là dải thẻ kéo ngang (form xử lý ngay bên dưới, không phải kéo xuống); máy tính — cột trái
            <ul className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 lg:mx-0 lg:block lg:max-h-[calc(100vh-12rem)] lg:space-y-1 lg:overflow-y-auto lg:px-0 lg:pb-0">
              {pendingOrders.map((o) => (
                <li key={o.id} className="w-80 shrink-0 lg:w-auto">
                  {/* 2026-12-07 (người dùng): icon chờ thủ tục | Số cont (to) / Mã hồ sơ (xám) | Trạng thái / Thời gian vào bãi */}
                  <button
                    type="button"
                    onClick={() => selectOrder(o)}
                    className={`grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-0.5 rounded-lg border px-2 py-2 text-left text-xs ${
                      order?.id === o.id ? 'border-navy-900 bg-navy-50' : 'border-line hover:bg-canvas'
                    }`}
                  >
                    <span className="row-span-2 grid h-9 w-9 place-items-center rounded-full bg-warn-bg text-amber-800" title="Chờ làm thủ tục" aria-label="Chờ làm thủ tục">
                      <Hourglass className="h-4 w-4" />
                    </span>
                    <span className="truncate whitespace-nowrap font-mono text-base font-black leading-tight text-ink">{o.containerNo || o.initialContainerHint || 'Chưa có số cont'}</span>
                    {/* W-SURVEY / hạ kệ giám định: chỉ hiện GIÁM ĐỊNH SAU */}
                    <span className="justify-self-end">
                      {o.toInspectionRack || o.conditionClass === 'W-SURVEY'
                        ? <span className={`inline-block whitespace-nowrap rounded px-2 py-0.5 text-[11px] font-bold ${yardStatusTone('W-SURVEY')}`}>GIÁM ĐỊNH SAU</span>
                        : <ConditionBadge condition={o.conditionClass} />}
                    </span>
                    <span className="truncate whitespace-nowrap font-mono text-[11px] text-ink-muted">{o.masterDossierCode}</span>
                    <span className="justify-self-end whitespace-nowrap text-[10px] tabular-nums text-ink-muted" title="Thời gian giám định">{formatViTime(o.fieldRecordedAt)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>

        <div className="space-y-4 lg:min-w-0 lg:flex-1">
          {!order ? (
            <div className="rounded-lg border border-line bg-white py-12 text-center text-xs text-ink-muted">
              Tất cả hồ sơ Hạ vỏ đã được xử lý.
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <SectionCard
                title={
                  <button type="button" onClick={() => onOpenDossier?.(order.masterDossierCode)} className={linkCls}>
                    Hồ sơ {order.masterDossierCode}
                  </button>
                }
                right={<span className="text-[11px] text-ink-muted">Giám định: <b className="text-ink">{order.fieldStaffName}</b> · {formatViTime(order.fieldRecordedAt)}</span>}
              >
                {/* 2026-12-06: bỏ khung Ảnh cửa cont riêng — THÔNG TIN CƠ BẢN dạng ô + HỒ SƠ ẢNH GIÁM ĐỊNH (Mặt cửa / Không hư / Hao mòn / Hư hỏng) */}
                <div className="space-y-2.5">
                  <dl className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-5">
                    {([
                      ['Trạng thái', <ConditionBadge condition={order.toInspectionRack ? 'W-SURVEY' : order.conditionClass} />],
                      ['Hãng tàu', order.shippingLineCode || '-'],
                      ['Đóng hàng', order.stuffingClass || '-'],
                      ['AGE', order.manufactureYear || '-'],
                      ['Vệ sinh', order.cleaningItems.join(' + ') || '-'],
                    ] as [string, React.ReactNode][]).map(([k, v]) => (
                      <div key={k} className="min-w-0 rounded-lg bg-canvas px-2.5 py-1.5">
                        <dt className="text-[10px] font-bold uppercase text-ink-muted">{k}</dt>
                        <dd className="truncate font-semibold text-ink">{v}</dd>
                      </div>
                    ))}
                  </dl>
                  {order.damageRemarks.length > 0 && (
                    <p className="flex flex-wrap gap-2 text-xs">
                      {order.damageRemarks.length > 0 && <span className="rounded bg-danger-bg px-2 py-0.5 font-semibold text-danger-fg">Hư hỏng: {order.damageRemarks.join(', ')}</span>}
                    </p>
                  )}
                  <InspectionPhotoSet order={order} depot={state.companyProfile?.shortName} />
                </div>
              </SectionCard>

              <SectionCard title="1. Thông tin hồ sơ">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 xl:grid-cols-4">
                  <label>
                    <span className={labelCls}>Số container *</span>
                    <input value={form.contNo} onChange={(e) => set({ contNo: e.target.value.toUpperCase() })} placeholder="MSKU6829104" aria-invalid={Boolean(contConflict)} className={`${inputCls} font-mono font-bold uppercase ${contConflict ? "border-danger-fg bg-danger-bg" : ""}`} />
                    {contConflict && <span role="alert" className="mt-1 block text-[11px] font-semibold text-danger-fg">{contConflict}</span>}
                  </label>
                  <label>
                    <span className={labelCls}>Size *{order?.survey?.size ? ' (Giám định chọn)' : ''}</span>
                    <select value={form.size} onChange={(e) => set({ size: e.target.value })} disabled={Boolean(order?.survey?.size)} className={inputCls} data-testid="office-size">
                      <option value="">-- Chọn --</option>
                      {state.containerSizes.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </label>
                  <label>
                    <span className={labelCls}>Type *</span>
                    <select value={form.type} onChange={(e) => set({ type: e.target.value })} className={inputCls}>
                      <option value="">-- Chọn --</option>
                      {state.containerTypes.map((t) => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </label>
                  <label>
                    <span className={labelCls}>Hãng tàu *</span>
                    <select value={form.shippingLineCode} onChange={(e) => set({ shippingLineCode: e.target.value })} className={inputCls}>
                      <option value="">-- Chọn --</option>
                      {shippingLines.map((l) => <option key={l.id} value={l.code}>{l.code} — {l.name}</option>)}
                    </select>
                  </label>
                  {needStuffing && (
                    <label>
                      <span className={labelCls}>Phân loại đóng hàng * (hãng {form.shippingLineCode})</span>
                      <select value={form.stuffing} onChange={(e) => set({ stuffing: e.target.value })} className={inputCls}>
                        <option value="">-- Chọn --</option>
                        {lineStuffing.map((s) => <option key={s} value={s}>{s}</option>)}
                      </select>
                    </label>
                  )}
                  <label>
                    <span className={labelCls}>Khách hàng *</span>
                    <CustomerInput id="havo-customer" state={state} value={form.customerName} onChange={(v) => set({ customerName: v })} />
                  </label>
                  <label>
                    <span className={labelCls}>Số lệnh / chứng từ</span>
                    <input value={form.orderDocNo} onChange={(e) => set({ orderDocNo: e.target.value })} className={inputCls} />
                  </label>
                  <label>
                    <span className={labelCls}>Số xe *</span>
                    <input value={form.truckNo} onChange={(e) => set({ truckNo: e.target.value.toUpperCase() })} placeholder="15C-882.19" className={`${inputCls} uppercase`} />
                  </label>
                  <label>
                    <span className={labelCls}>SĐT lái xe *</span>
                    <input type="tel" inputMode="tel" value={form.driverPhone} onChange={(e) => set({ driverPhone: e.target.value })} placeholder="0912345678" className={inputCls} />
                  </label>
                </div>
              </SectionCard>

              {/* 2026-12-07: đang chờ chuyển khoản → Chi phí + khung QR xếp dọc, full chiều ngang (không ép 2 cột làm co QR) */}
              <div className={`grid grid-cols-1 items-start gap-4 ${pendingTx ? '' : 'xl:grid-cols-2'}`}>
              {section1Done && (
                <FeeLinesEditor catalog={state.feeCatalog} selectedIds={feeIds} onChange={setFeeIds} suggestedId={suggested} disabled={Boolean(pendingTx)} />
              )}

              {section1Done && feeIds.length > 0 && (
                pendingTx ? (
                  <PendingTransferPanel state={state} transaction={pendingTx} onSimulate={handleSimulate} onCancel={handleCancelTransfer} />
                ) : (
                  <>
                    <PaymentPanel state={state} value={payment} onChange={setPayment} />
                    <button type="submit" disabled={!isPaymentChoiceComplete(payment)} className={`${primaryBtn} sticky bottom-7 z-10 w-full py-3 shadow-lg lg:static lg:shadow-none`}>
                      {paymentSubmitLabel(payment)}
                    </button>
                  </>
                )
              )}
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// BỘ PHẬN VĂN PHÒNG — CẤP VỎ
// ============================================================================
type ConditionFilter = 'ALL' | FieldConditionClass;

export const OfficeCapVoWorkspace: React.FC<OfficeProps> = ({ state, onUpdateState, onOpenK80Ticket, onOpenDossier }) => {
  const shippingLines = state.partners.filter((p) => p.isShippingLine);

  const [filters, setFilters] = useState({ search: '', line: 'ALL', size: 'ALL', type: 'ALL', condition: 'AV' as ConditionFilter });
  const [bookingNo, setBookingNo] = useState('');
  // DEC-194: Tác nghiệp — Release for customer (mặc định) / Release for sale (bắt buộc Sale code); giữ khi lập nhiều cont cùng booking
  const [releasePurpose, setReleasePurpose] = useState<ReleasePurpose>('CUSTOMER');
  const [saleCode, setSaleCode] = useState('');
  const [showBookingList, setShowBookingList] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [selectedContainerId, setSelectedContainerId] = useState('');
  const [truckNo, setTruckNo] = useState('');
  const [driverPhone, setDriverPhone] = useState('');
  const [feeIds, setFeeIds] = useState<string[]>([]);
  const [payment, setPayment] = useState<PaymentChoice>(EMPTY_PAYMENT);
  const [resumeOrderId, setResumeOrderId] = useState<string>('');
  const [cancelReason, setCancelReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [readyPage, setReadyPage] = useState(1);
  const [readySize, setReadySize] = usePageSize('cap-vo-san-sang', 20);
  const ready = useMemo(
    () =>
      state.containers
        .filter((c) => releaseBlocker(c) === null || blockedOnlyByHold(c))
        .filter((c) => matchContainerNo(c.containerNo, filters.search))
        .filter((c) => filters.line === 'ALL' || c.shippingLineCode === filters.line)
        .filter((c) => filters.size === 'ALL' || c.size === filters.size)
        .filter((c) => filters.type === 'ALL' || c.type === filters.type)
        .filter((c) => filters.condition === 'ALL' || c.conditionClass === filters.condition)
        .sort((a, b) => a.gateInAt.localeCompare(b.gateInAt)),
    [state.containers, filters]
  );
  const readyPages = Math.max(1, Math.ceil(ready.length / readySize));
  const readyCur = Math.min(readyPage, readyPages);
  const selected: ContainerRecord | undefined = state.containers.find((c) => c.id === selectedContainerId);
  const summary = bookingNo.trim() ? getBookingSummary(state, bookingNo) : undefined;
  const pendingOrders = state.gateOutOrders.filter((o) => o.status === 'PAYMENT_PENDING');
  const resumeOrder = pendingOrders.find((o) => o.id === resumeOrderId);
  const resumeVoucher = resumeOrder ? state.vouchers.find((v) => v.id === resumeOrder.voucherId) : undefined;
  const resumeTx = resumeVoucher ? pendingTransactionOf(state, resumeVoucher.id) : undefined;

  const suggested = selected
    ? suggestLoloFee(state.feeCatalog, selected.size, selected.type, selected.shippingLineCode)?.id
    : undefined;
  const part1Done = Boolean(bookingNo.trim() && customerName && selected && (releasePurpose === 'CUSTOMER' || saleCode.trim()));
  const part2Done = part1Done && Boolean(truckNo.trim() && driverPhone.trim());

  const resetForm = () => {
    setSelectedContainerId('');
    setTruckNo('');
    setDriverPhone('');
    setFeeIds([]);
    setPayment(EMPTY_PAYMENT);
  };

  const openTicket = (s: DepotState, gateOutCode: string) => {
    const t = s.k80Tickets.find((k) => k.outDossierCode === gateOutCode);
    if (t) onOpenK80Ticket(t);
  };

  const afterPayment = (next: DepotState, order: GateOutOrder) => {
    onUpdateState(next);
    const updated = next.gateOutOrders.find((o) => o.id === order.id)!;
    if (updated.status === 'PENDING_FORKLIFT') {
      setSuccess(`Đã lập lệnh CẤP VỎ ${updated.gateOutCode} cho ${updated.containerNo} — phiếu EEIR (K80) đã mở, chuyển Xe nâng.`);
      openTicket(next, updated.gateOutCode);
      setResumeOrderId('');
    } else {
      setSuccess(`Đã lập hồ sơ ${updated.gateOutCode}. Đang chờ ngân hàng xác nhận chuyển khoản.`);
      setResumeOrderId(updated.id);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setError(null);
    setSuccess(null);
    try {
      const created = createReleaseOrder(state, {
        bookingNo,
        customerName,
        containerNo: selected.containerNo,
        truckNo,
        driverPhone,
        feeCatalogIds: feeIds,
        releasePurpose,
        saleCode,
      });
      const order = created.gateOutOrders[0];
      const next = confirmReleasePayment(created, { gateOutOrderId: order.id, ...payment });
      afterPayment(next, order);
      resetForm();
    } catch (err) {
      setError(errMsg(err, 'Lỗi lập lệnh cấp vỏ'));
    }
  };

  const handleResumePay = () => {
    if (!resumeOrder) return;
    setError(null);
    try {
      afterPayment(confirmReleasePayment(state, { gateOutOrderId: resumeOrder.id, ...payment }), resumeOrder);
    } catch (err) {
      setError(errMsg(err, 'Lỗi thanh toán'));
    }
  };

  const handleCancelOrder = (o: GateOutOrder) => {
    setError(null);
    try {
      const next = cancelReleaseOrder(state, { gateOutOrderId: o.id, reason: cancelReason }); // DEC-229: cả lệnh đã thu tiền
      onUpdateState(next);
      const slip = (next.refunds || []).find((r) => r.voucherId === o.voucherId);
      if (slip) { setSuccess(`Đã hủy lệnh ${o.gateOutCode}; hoàn tiền ${slip.refundNo} (${formatVnd(slip.amount)}) — Văn phòng trả khách. ${o.containerNo} trở lại tồn bãi.`); setCancelReason(''); setResumeOrderId(''); return; }
      setSuccess(`Đã hủy lệnh ${o.gateOutCode}; ${o.containerNo} trở lại tồn bãi.`);
      setCancelReason('');
      setResumeOrderId('');
    } catch (err) {
      setError(errMsg(err, 'Lỗi hủy lệnh'));
    }
  };

  const statusLabel: Record<GateOutOrder['status'], string> = {
    PAYMENT_PENDING: 'Chờ thanh toán',
    PENDING_FORKLIFT: 'Chờ xe nâng',
    GATE_OUT_OK: 'Đã OUT',
    CANCELLED: 'Đã hủy',
  };

  return (
    <div className="space-y-4">
      <Feedback error={error} success={success} onClose={() => (setError(null), setSuccess(null))} />

      {/* 2026-12-06 (người dùng): BỎ danh sách 'Hồ sơ cấp vỏ chờ thanh toán' — chỉ còn khung thanh toán của LỆNH VỪA LẬP (QR chờ ngân hàng / hủy), làm xong mới sang việc khác */}
      {resumeOrder && (
        <SectionCard title="Đang thanh toán lệnh cấp vỏ — làm xong mới sang việc khác">
          <ul className="space-y-2 text-xs">
            {[resumeOrder].map((o) => (
              <li key={o.id} className="rounded-md border border-line p-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <button type="button" onClick={() => onOpenDossier?.(o.gateOutCode)} className={linkCls}>
                      {o.gateOutCode}
                    </button>{' '}
                    • <span className="font-mono">{o.containerNo}</span> • {o.bookingNo} • {formatVnd(o.feeAmount)}
                  </span>
                  <button type="button" onClick={() => { setResumeOrderId(resumeOrderId === o.id ? '' : o.id); setPayment(EMPTY_PAYMENT); }} className={secondaryBtn}>
                    {resumeOrderId === o.id ? 'Đóng' : 'Tiếp tục'}
                  </button>
                </div>
                {resumeOrderId === o.id && (
                  <div className="mt-3 space-y-3">
                    {resumeTx ? (
                      <PendingTransferPanel
                        state={state}
                        transaction={resumeTx}
                        onSimulate={() => {
                          try {
                            afterPayment(simulateDemoBankTransfer(state, { transactionId: resumeTx.id }), o);
                          } catch (err) {
                            setError(errMsg(err, 'Lỗi giả lập ngân hàng'));
                          }
                        }}
                        onCancel={(reason) => {
                          try {
                            onUpdateState(cancelPendingTransaction(state, { transactionId: resumeTx.id, reason }));
                          } catch (err) {
                            setError(errMsg(err, 'Lỗi hủy yêu cầu'));
                          }
                        }}
                      />
                    ) : (
                      <>
                        <PaymentPanel state={state} value={payment} onChange={setPayment} />
                        <button type="button" onClick={handleResumePay} disabled={!isPaymentChoiceComplete(payment)} className={`${primaryBtn} w-full`}>
                          {paymentSubmitLabel(payment)}
                        </button>
                      </>
                    )}
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <input value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} placeholder="Lý do hủy lệnh cấp..." className={inputCls} />
                      <button type="button" disabled={!cancelReason.trim()} onClick={() => handleCancelOrder(o)} className={`${secondaryBtn} shrink-0`}>
                        Hủy lệnh cấp
                      </button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </SectionCard>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <SectionCard
          className="lg:col-span-6"
          title="Danh sách container sẵn sàng CẤP VỎ"
          right={<span className="rounded bg-navy-900 px-2 py-0.5 text-[11px] font-bold text-white">{ready.length}</span>}
        >
          <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
            <label className="col-span-2 sm:col-span-1">
              <span className={labelCls}>Số cont</span>
              <div className="relative">
                <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
                <input value={filters.search} onChange={(e) => setFilters({ ...filters, search: e.target.value })} placeholder={CONTAINER_SEARCH_HINT} className={`${inputCls} pl-7 font-mono uppercase`} />
              </div>
            </label>
            <label>
              <span className={labelCls}>Hãng tàu</span>
              <select value={filters.line} onChange={(e) => setFilters({ ...filters, line: e.target.value })} className={inputCls}>
                <option value="ALL">Tất cả</option>
                {shippingLines.map((l) => <option key={l.id} value={l.code}>{l.code}</option>)}
              </select>
            </label>
            <label>
              <span className={labelCls}>Size</span>
              <select value={filters.size} onChange={(e) => setFilters({ ...filters, size: e.target.value })} className={inputCls}>
                <option value="ALL">Tất cả</option>
                {state.containerSizes.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>
            <label>
              <span className={labelCls}>Type</span>
              <select value={filters.type} onChange={(e) => setFilters({ ...filters, type: e.target.value })} className={inputCls}>
                <option value="ALL">Tất cả</option>
                {state.containerTypes.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </label>
            <label>
              <span className={labelCls}>Trạng thái</span>
              <select value={filters.condition} onChange={(e) => setFilters({ ...filters, condition: e.target.value as ConditionFilter })} className={inputCls}>
                <option value="AV">AV</option>
                <option value="DAMAGE">DAMAGE</option>
                <option value="ALL">ALL</option>
              </select>
            </label>
          </div>

          <ScrollTable bottomGap={32} deps={[ready.length, readyCur, readySize]}>
            <table className="data-table w-full whitespace-nowrap text-left text-xs">
              <thead className="border-b border-line bg-canvas text-[11px] uppercase text-ink-muted">
                <tr>
                  <th className="whitespace-nowrap px-2 py-2.5">Mã hồ sơ</th>
                  <th className="whitespace-nowrap px-2 py-2.5">Số container</th>
                  <th className="whitespace-nowrap px-2 py-2.5 text-center">Size</th>
                  <th className="whitespace-nowrap px-2 py-2.5 text-center">Type</th>
                  <th className="whitespace-nowrap px-2 py-2.5">Hãng tàu</th>
                  <th className="whitespace-nowrap px-2 py-2.5">Trạng thái</th>
                  <th className="whitespace-nowrap px-2 py-2.5">Đóng hàng</th>
                  <th className="whitespace-nowrap px-2 py-2.5">Vị trí</th>
                  <th className="whitespace-nowrap px-2 py-2.5">Ghi chú</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {ready.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-6 text-center text-ink-muted">Không có container phù hợp bộ lọc.</td>
                  </tr>
                ) : (
                  ready.slice((readyCur - 1) * readySize, readyCur * readySize).map((c) => (
                    <tr
                      key={c.id}
                      onClick={() => {
                        if (c.isOnHold) { setError(`Container ${c.containerNo} đang KHÓA (${c.officeNote || c.holdReason || ""}) — mở khóa ở Tồn vỏ trước khi cấp.`); return; }
                        setError(null); setSelectedContainerId(c.id); setFeeIds([]);
                      }}
                      className={`${c.isOnHold ? "cursor-not-allowed bg-danger-bg/60 text-ink-muted" : "cursor-pointer"} ${selectedContainerId === c.id ? "bg-navy-50" : c.isOnHold ? "" : "hover:bg-canvas"}`}
                    >
                      <td className="whitespace-nowrap px-2 py-2.5"><button type="button" onClick={(e) => { e.stopPropagation(); onOpenDossier?.(c.masterDossierCode); }} className={linkCls}>{c.masterDossierCode}</button></td>
                      <td className="px-2 py-2.5"><ContainerNo no={c.containerNo} locked={c.isOnHold} lockReason={c.officeNote || c.holdReason} className="gap-1.5 text-sm" /></td>
                      <td className="px-2 py-2.5 text-center">{c.size}</td>
                      <td className="px-2 py-2.5 text-center">{c.type}</td>
                      <td className="px-2 py-2.5">{c.shippingLineCode}</td>
                      <td className="px-2 py-2.5"><ConditionBadge condition={c.conditionClass} /></td>
                      <td className="px-2 py-2.5">{c.stuffingClass}</td>
                      <td className="px-2 py-2.5 font-mono"><LocationText loc={c} /></td>
                      <td className="px-2 py-2.5 text-[11px] uppercase text-danger-fg"><CellText text={c.officeNote || '-'} max={CELL_MAX.SHORT} /></td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </ScrollTable>
          {/* 2026-12-06: phân trang gọn (Pager chung) */}
          {ready.length > 0 && <div className="-mx-4 -mb-4 mt-2"><Pager page={readyCur} pageCount={readyPages} total={ready.length} onPage={setReadyPage} pageSize={readySize} onPageSize={setReadySize} /></div>}
        </SectionCard>

        <form onSubmit={handleSubmit} className="space-y-4 lg:col-span-6">
          <SectionCard title="1. Booking & container" icon={<Truck className="h-4 w-4 text-ink-muted" />}>
            {/* DEC-194: Tác nghiệp cấp vỏ — các bước sau giống nhau */}
            <div className="mb-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label>
                <span className={labelCls}>Tác nghiệp *</span>
                <select value={releasePurpose} onChange={(e) => setReleasePurpose(e.target.value as ReleasePurpose)} className={inputCls} data-testid="release-purpose">
                  {(Object.keys(RELEASE_PURPOSE_LABELS) as ReleasePurpose[]).map((p) => (
                    <option key={p} value={p}>{RELEASE_PURPOSE_LABELS[p]}</option>
                  ))}
                </select>
              </label>
              {releasePurpose === 'SALE' && (
                <label>
                  <span className={labelCls}>Sale code *</span>
                  <input value={saleCode} onChange={(e) => setSaleCode(e.target.value.toUpperCase())} maxLength={40} className={`${inputCls} font-mono uppercase`} data-testid="sale-code" />
                </label>
              )}
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label>
                <span className={labelCls}>Số booking *</span>
                <input value={bookingNo} onChange={(e) => setBookingNo(e.target.value.toUpperCase())} placeholder="BK-MSK-2026-109" className={`${inputCls} font-mono uppercase`} />
              </label>
              <label>
                <span className={labelCls}>Khách hàng nhận vỏ *</span>
                <CustomerInput id="capvo-customer" state={state} value={customerName} onChange={setCustomerName} />
              </label>
            </div>

            {summary && (
              <div className="mt-3 rounded-md border border-line bg-canvas p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Đã cấp theo booking: <strong className="text-sm">{summary.issued.length}</strong>
                    {summary.booking?.requestedQty ? ` / ${summary.booking.requestedQty}` : ''} container
                    <span className="text-ink-muted">
                      {' '}(Chờ TT {summary.waitingPayment.length} • Chờ xe nâng {summary.waitingForklift.length} • Đã OUT {summary.gatedOut.length})
                      {summary.cancelled.length > 0 && ` • Đã hủy ${summary.cancelled.length}`}
                    </span>
                  </span>
                  {summary.orders.length > 0 && (
                    <button type="button" onClick={() => setShowBookingList((v) => !v)} className={secondaryBtn}>
                      {showBookingList ? 'Ẩn danh sách' : 'Xem danh sách'}
                    </button>
                  )}
                </div>
                {!summary.booking && <p className="mt-1 text-[11px] text-ink-muted">Booking mới — sẽ được tạo khi lập lệnh đầu tiên.</p>}
                {showBookingList && (
                  <table className="mt-2 w-full text-left text-[11px]">
                    <tbody className="divide-y divide-line">
                      {summary.orders.map((o) => (
                        <tr key={o.id}>
                          <td className="py-1 pr-2 font-mono">
                            <button type="button" onClick={() => onOpenDossier?.(o.gateOutCode)} className={linkCls}>{o.gateOutCode}</button>
                          </td>
                          <td className="py-1 pr-2 font-mono text-sm font-bold text-ink">{o.containerNo}</td>
                          <td className="py-1 pr-2">{statusLabel[o.status]}</td>
                          <td className="py-1">{formatViTime(o.confirmedAt || o.createdAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}

            {/* DEC-137: container được chọn — chia ô rõ ràng (chỉ đọc), tự điền khi bấm chọn ở danh sách bên trái */}
            <div className="mt-3 text-xs" data-testid="selected-container">
              <span className={labelCls}>Container được chọn {!selected && <span className="normal-case font-normal text-ink-muted">— bấm chọn ở danh sách bên trái</span>}</span>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {([
                  ['Số container', selected ? <ContainerNo no={selected.containerNo} /> : null],
                  ['Size/Type', selected ? `${selected.size}/${selected.type}` : null],
                  ['Hãng tàu', selected?.shippingLineCode],
                  ['Trạng thái', selected ? <ConditionBadge condition={selected.conditionClass} /> : null],
                  ['Đóng hàng', selected?.stuffingClass],
                  ['Vị trí', selected ? <LocationText loc={selected} /> : null],
                ] as [string, React.ReactNode][]).map(([label, value]) => (
                  <div key={label}>
                    <span className="mb-0.5 block text-[10px] font-semibold uppercase text-ink-muted">{label}</span>
                    <div className="flex min-h-[2.25rem] items-center whitespace-nowrap rounded-md border border-line bg-canvas px-2.5 font-mono text-xs font-semibold text-ink">
                      {value || <span className="font-normal text-ink-muted">-</span>}
                    </div>
                  </div>
                ))}
                {/* 2026-12-06: THÔNG TIN HÌNH ẢNH của cont đã chọn — Gate in (phiếu giám định) + Sửa chữa (nếu có), dạng PDF */}
                {selected && (() => {
                  const gi = state.gateInOrders.find((g) => g.masterDossierCode === selected.masterDossierCode);
                  const repairs = state.workOrders.filter((w) => w.masterDossierCode === selected.masterDossierCode && w.category === 'REPAIR' && (w.repairPhotos?.length || 0) > 0);
                  return (
                    <div className="col-span-full space-y-1.5" data-testid="release-photo-info">
                      <span className="block text-[10px] font-semibold uppercase text-ink-muted">Thông tin hình ảnh</span>
                      <div className="flex flex-wrap gap-2">
                        {gi ? <InspectionPhotoSet order={{ ...gi, size: selected.size, type: selected.type }} depot={state.companyProfile?.shortName} label="Ảnh giám định" /> : <span className="text-[11px] text-ink-muted">Chưa có ảnh Gate in.</span>}
                        {repairs.map((w) => (
                          <PhotoPdfSet key={w.id} label="Ảnh sửa chữa" title={`PHIEU SUA CHUA ${w.workOrderCode}`} photos={w.repairPhotos || []}
                            info={[['Container', selected.containerNo], ['Ho so', w.masterDossierCode], ['To sua chua', w.repairTeamName || ''], ['Hoan thanh', formatViTime(w.completedAt)]]} />
                        ))}
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>
          </SectionCard>

          {part1Done && (
            <SectionCard title="2. Phương tiện">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label>
                  <span className={labelCls}>Số xe *</span>
                  <input value={truckNo} onChange={(e) => setTruckNo(e.target.value.toUpperCase())} placeholder="15H-686.88" className={`${inputCls} uppercase`} />
                </label>
                <label>
                  <span className={labelCls}>SĐT lái xe *</span>
                  <input type="tel" inputMode="tel" value={driverPhone} onChange={(e) => setDriverPhone(e.target.value)} placeholder="0912345678" className={inputCls} />
                </label>
              </div>
            </SectionCard>
          )}

          {part2Done && <FeeLinesEditor catalog={state.feeCatalog} selectedIds={feeIds} onChange={setFeeIds} suggestedId={suggested} />}

          {part2Done && feeIds.length > 0 && (
            <>
              <PaymentPanel state={state} value={payment} onChange={setPayment} />
              <button type="submit" disabled={!isPaymentChoiceComplete(payment)} className={`${primaryBtn} sticky bottom-7 z-10 w-full py-3 shadow-lg lg:static lg:shadow-none`}>
                Lập lệnh cấp vỏ — {paymentSubmitLabel(payment)}
              </button>
            </>
          )}
        </form>
      </div>
    </div>
  );
};
