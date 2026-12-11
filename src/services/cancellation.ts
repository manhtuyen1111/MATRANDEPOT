// DEC-229: HỦY lệnh Cấp vỏ / hồ sơ Hạ vỏ ĐÃ THANH TOÁN + phiếu hoàn tiền PHT-.
//   Ai: Văn phòng / Quản lý (RELEASE_ORDER cho Cấp vỏ, GATE_IN_OFFICE cho Hạ vỏ), bắt buộc lý do, không duyệt.
//   Cấp vỏ: từ khi lập lệnh đến khi đã OUT chưa Trả chứng từ — cont đã lên xe → Xe nâng hạ lại (swapReturn reason CANCEL).
//   Hạ vỏ: chỉ khi GATE IN OK mà Xe nâng CHƯA hạ (cont còn ngoài cổng).
//   Tiền: TT → hoàn toàn bộ, lập PHT- gắn phiếu thu gốc (ĐÃ HOÀN); TTR → cộng lại phiếu trả trước; TTS → hủy công nợ; chưa thu → hủy chứng từ.
//   Hủy là cuối cùng, không khôi phục (DEC-231). Database: migration 20261211000001 (cùng quy tắc).
import type { GateInOrder, GateOutOrder, PaymentVoucher, RefundSlip } from '../types/depot';
import type { DepotState } from './depotStore';
import { appendAudit, assertPermission, newId, nowIso, updateContainerById } from './core';
import { allocateCode } from './codes';
import { cancelPendingTransaction, pendingTransactionOf } from './payments';

export type RefundKind = 'REFUND_CASH' | 'RESTORE_PREPAID' | 'CANCEL_DEBT' | 'UNPAID';
export const REFUND_KIND_LABELS: Record<RefundKind, string> = {
  REFUND_CASH: 'Hoàn tiền (phiếu PHT-)',
  RESTORE_PREPAID: 'Cộng lại phiếu thu trả trước',
  CANCEL_DEBT: 'Hủy công nợ TTS',
  UNPAID: 'Chưa thu tiền — hủy chứng từ',
};

// Cách xử lý tiền khi hủy (để giao diện báo trước cho Văn phòng)
export function refundKindOf(v?: PaymentVoucher): RefundKind {
  if (!v) return 'UNPAID';
  if (v.status === 'DEFERRED') return 'CANCEL_DEBT';
  if (v.status === 'CONFIRMED' && v.paymentCategory === 'TTT') return 'RESTORE_PREPAID';
  if (v.status === 'CONFIRMED') return 'REFUND_CASH';
  return 'UNPAID';
}

// Xử lý tiền của 1 chứng từ khi hủy hồ sơ — trả về state + mã PHT- (nếu có)
function settleVoucherOnCancel(state: DepotState, v: PaymentVoucher | undefined, reason: string, dossierCode: string): { state: DepotState; refundNo?: string; kind: RefundKind } {
  const kind = refundKindOf(v);
  if (!v) return { state, kind };
  const actor = state.currentUser.fullName;
  const now = nowIso();
  let next = state;
  const setVoucher = (status: PaymentVoucher['status']) => ({ ...next, vouchers: next.vouchers.map((x) => (x.id === v.id ? { ...x, status } : x)) });
  if (kind === 'UNPAID') {
    const pending = pendingTransactionOf(next, v.id);
    if (pending) next = cancelPendingTransaction(next, { transactionId: pending.id, reason });
    return { state: setVoucher('CANCELLED'), kind };
  }
  if (kind === 'CANCEL_DEBT') return { state: setVoucher('CANCELLED'), kind };
  if (kind === 'RESTORE_PREPAID') {
    const master = next.masterReceipts.find((m) => m.receiptCode === v.masterReceiptCode);
    if (!master) throw new Error(`Không tìm thấy phiếu thu trả trước ${v.masterReceiptCode} để cộng lại.`);
    const balanceAfter = master.remainingAmount + v.amount;
    next = {
      ...next,
      masterReceipts: next.masterReceipts.map((m) => (m.id === master.id ? { ...m, remainingAmount: balanceAfter, status: 'ACTIVE' as const } : m)),
      receiptDeductions: [
        { id: newId('ded'), receiptCode: master.receiptCode, qrCode: master.qrCode, voucherNo: v.voucherNo, containerNo: v.containerNo, deductedAmount: -v.amount, balanceBefore: master.remainingAmount, balanceAfter, performedBy: actor, performedAt: now },
        ...next.receiptDeductions,
      ],
    };
    return { state: setVoucher('REFUNDED'), kind };
  }
  // REFUND_CASH: hoàn toàn bộ bằng PHT-
  const receipt = (next.paymentReceipts || []).find((r) => r.purpose === 'VOUCHER' && r.voucherId === v.id);
  const alloc = allocateCode(next, 'PHT');
  next = alloc.state;
  const slip: RefundSlip = {
    id: newId('pht'), refundNo: alloc.code, receiptId: receipt?.id, receiptNo: receipt?.receiptNo, voucherId: v.id, voucherNo: v.voucherNo,
    dossierCode, containerNo: v.containerNo, payerName: v.payerName, amount: v.amount, method: receipt?.method || v.directMethod, reason, issuedBy: actor, issuedAt: now,
  };
  next = {
    ...next,
    refunds: [slip, ...(next.refunds || [])],
    paymentReceipts: (next.paymentReceipts || []).map((r) => (r.id === receipt?.id ? { ...r, refundNo: slip.refundNo, refundedAt: now } : r)),
  };
  return { state: setVoucher('REFUNDED'), refundNo: slip.refundNo, kind };
}

// ---------------------------------------------------------------------------
// CẤP VỎ
// ---------------------------------------------------------------------------
export function canCancelReleaseOrder(o?: GateOutOrder): boolean {
  return Boolean(o && (o.status === 'PAYMENT_PENDING' || o.status === 'PENDING_FORKLIFT' || (o.status === 'GATE_OUT_OK' && !o.documentsReturnedAt)));
}

export function cancelReleaseOrder(state: DepotState, input: { gateOutOrderId: string; reason: string }): DepotState {
  assertPermission(state, 'RELEASE_ORDER', 'chỉ Văn phòng / Quản lý được hủy lệnh cấp vỏ.');
  const reason = input.reason.trim();
  if (!reason) throw new Error('Bắt buộc nhập lý do hủy lệnh cấp vỏ.');
  const order = state.gateOutOrders.find((o) => o.id === input.gateOutOrderId);
  if (!order) throw new Error('Không tìm thấy lệnh cấp vỏ.');
  if (order.status === 'CANCELLED') throw new Error(`Lệnh ${order.gateOutCode} đã hủy.`);
  if (!canCancelReleaseOrder(order)) throw new Error(`Lệnh ${order.gateOutCode} đã trả chứng từ — không hủy được.`);
  const lifted = order.status === 'GATE_OUT_OK';
  const container = state.containers.find(
    (c) => c.masterDossierCode === order.masterDossierCode && c.containerNo === order.containerNo && c.status === (lifted ? 'GATED_OUT' : 'ALLOCATED')
  );
  if (!container) throw new Error(`Không tìm thấy container ${order.containerNo} của lệnh ${order.gateOutCode}.`);
  const voucher = state.vouchers.find((v) => v.id === order.voucherId);
  const money = settleVoucherOnCancel(state, voucher, reason, order.gateOutCode);
  let next = money.state;
  const actor = state.currentUser.fullName;
  const now = nowIso();
  next = {
    ...next,
    gateOutOrders: next.gateOutOrders.map((o) => (o.id === order.id ? { ...o, status: 'CANCELLED' as const, cancelReason: reason, cancelledAt: now } : o)),
    bookings: next.bookings.map((b) =>
      b.bookingNo === order.bookingNo
        ? {
            ...b,
            allocatedContainers: b.allocatedContainers.filter((no) => no !== container.containerNo),
            gatedOutContainers: b.gatedOutContainers.filter((no) => no !== container.containerNo),
            releasedContainers: [...(b.releasedContainers || []), { containerNo: container.containerNo, outDossierCode: order.gateOutCode, reason: `HỦY LỆNH: ${reason}`, releasedBy: actor, releasedAt: now }],
            status: b.status === 'FULLY_ALLOCATED' || b.status === 'COMPLETED' ? ('OPEN' as const) : b.status,
          }
        : b
    ),
  };
  const clearAlloc = { allocatedBookingNo: undefined, allocatedTruckNo: undefined, allocatedDriverPhone: undefined, allocatedAt: undefined, outDossierCode: undefined, activeQrCode: `QR-${container.masterDossierCode}` };
  next = lifted
    ? updateContainerById(next, container.id, {
        ...clearAlloc,
        status: 'WAITING_PLACEMENT',
        gateOutAt: undefined,
        swapReturn: { gateOutCode: order.gateOutCode, reason: 'CANCEL', note: reason, toContainerNo: '', requestedBy: actor, requestedAt: now },
      })
    : updateContainerById(next, container.id, { ...clearAlloc, status: 'IN_YARD' });
  return appendAudit(
    next,
    'RELEASE_ORDER_CANCELLED',
    'GATE_OUT',
    order.gateOutCode,
    `[Hồ sơ ${order.gateOutCode}] HỦY LỆNH CẤP ${container.containerNo}${lifted ? ' (đã lên xe → Xe nâng hạ lại)' : ''} — ${REFUND_KIND_LABELS[money.kind]}${money.refundNo ? ` ${money.refundNo}` : ''}. Lý do: ${reason}`,
    container.masterDossierCode
  );
}

// ---------------------------------------------------------------------------
// HẠ VỎ
// ---------------------------------------------------------------------------
export function canCancelGateIn(state: DepotState, o?: GateInOrder): boolean {
  if (!o || o.status !== 'GATE_IN_OK') return false;
  const c = state.containers.find((x) => x.masterDossierCode === o.masterDossierCode && x.status !== 'GATED_OUT');
  return Boolean(c && c.status === 'WAITING_PLACEMENT' && !c.currentBlock && !c.swapReturn);
}

export function cancelGateIn(state: DepotState, input: { gateInId: string; reason: string }): DepotState {
  assertPermission(state, 'GATE_IN_OFFICE', 'chỉ Văn phòng / Quản lý được hủy hồ sơ Hạ vỏ.');
  const reason = input.reason.trim();
  if (!reason) throw new Error('Bắt buộc nhập lý do hủy hồ sơ Hạ vỏ.');
  const order = state.gateInOrders.find((o) => o.id === input.gateInId);
  if (!order) throw new Error('Không tìm thấy hồ sơ Hạ vỏ.');
  if (order.status === 'CANCELLED') throw new Error(`Hồ sơ ${order.masterDossierCode} đã hủy.`);
  if (order.status !== 'GATE_IN_OK') throw new Error(`Hồ sơ ${order.masterDossierCode} chưa GATE IN OK — dùng xóa / hủy thường.`);
  if (!canCancelGateIn(state, order)) throw new Error(`Container ${order.containerNo} đã được Xe nâng hạ bãi — không hủy hồ sơ Hạ vỏ được.`);
  const container = state.containers.find((x) => x.masterDossierCode === order.masterDossierCode && x.status !== 'GATED_OUT')!;
  const voucher = state.vouchers.find((v) => v.id === order.voucherId);
  const money = settleVoucherOnCancel(state, voucher, reason, order.masterDossierCode);
  const now = nowIso();
  let next: DepotState = {
    ...money.state,
    gateInOrders: money.state.gateInOrders.map((o) => (o.id === order.id ? { ...o, status: 'CANCELLED' as const, cancelReason: reason } : o)),
    workOrders: money.state.workOrders.map((w) =>
      w.masterDossierCode === order.masterDossierCode && (w.workStatus === 'OPEN' || w.workStatus === 'IN_PROGRESS') ? { ...w, workStatus: 'CANCELLED' as const } : w
    ),
  };
  // Cont chưa vào bãi → kết thúc lượt (không còn trong hàng chờ Xe nâng / Vệ sinh / Báo giá)
  next = updateContainerById(next, container.id, { status: 'GATED_OUT', gateOutAt: now, needsCleaning: false, needsQuotation: false, needsRepair: false, forkliftShiftTask: 'NONE' });
  return appendAudit(
    next,
    'GATE_IN_CANCELLED',
    'GATE_IN',
    order.masterDossierCode,
    `[Hồ sơ ${order.masterDossierCode}] HỦY HỒ SƠ HẠ VỎ ${order.containerNo} (chưa hạ bãi) — ${REFUND_KIND_LABELS[money.kind]}${money.refundNo ? ` ${money.refundNo}` : ''}. Lý do: ${reason}`,
    order.masterDossierCode
  );
}
