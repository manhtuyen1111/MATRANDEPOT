import { GateInOrder, GateOutOrder, K80InternalTicket, PaymentReceipt } from '../types/depot';
import type { DepotState } from './depotStore';
import { appendAudit, assertPermission, nowIso } from './core';
import { formatDateTime } from './datetime';
import { hasReleasePhoto, needsReleasePhoto } from './releasePhoto';
import { getVesselRoute } from './vessel';

// ============================================================================
// LỘ TRÌNH LÁI XE TRÊN PHIẾU K80 & TRẢ CHỨNG TỪ (DEC-052)
//   HẠ VỎ : Văn phòng thu phí → (Vệ sinh) → Xe nâng hạ vỏ → Văn phòng trả chứng từ
//   CẤP VỎ: Văn phòng thu phí → Xe nâng cấp vỏ → (Giám định chụp ảnh cấp vỏ — cont MSK, DEC-198) → Văn phòng trả chứng từ
// Văn phòng quét QR lần cuối → ghi nhận trả chứng từ → in EEIR + phiếu thu (nếu có).
// ============================================================================

export interface RouteStep {
  key: 'OFFICE_PAY' | 'CLEANING' | 'FORKLIFT_PLACE' | 'FORKLIFT_RELEASE' | 'SURVEY_RELEASE_PHOTO' | 'OFFICE_RETURN';
  dept: string;
  action: string;
  done: boolean;
  doneAt?: string;
  doneBy?: string;
}

export interface TicketContext {
  ticket: K80InternalTicket;
  gateIn?: GateInOrder;
  gateOut?: GateOutOrder;
}

export function ticketContext(state: DepotState, ticket: K80InternalTicket): TicketContext {
  const gateIn = state.gateInOrders.find((o) => o.masterDossierCode === ticket.masterDossierCode);
  const gateOut =
    ticket.operationMode === 'CAP_VO'
      ? state.gateOutOrders.find((o) => o.gateOutCode === ticket.outDossierCode)
      : undefined;
  return { ticket, gateIn, gateOut };
}

export function getDriverRoute(state: DepotState, ticket: K80InternalTicket): RouteStep[] {
  const { gateIn, gateOut } = ticketContext(state, ticket);
  const visit = ticket.masterDossierCode;

  if (ticket.operationMode === 'CAP_VO') {
    const released = gateOut?.status === 'GATE_OUT_OK';
    return [
      { key: 'OFFICE_PAY', dept: 'VĂN PHÒNG', action: 'Thu phí & in phiếu', done: true, doneAt: ticket.issuedAt, doneBy: ticket.issuedBy },
      { key: 'FORKLIFT_RELEASE', dept: 'XE NÂNG', action: `Quét mã • nhận vỏ${ticket.targetBlock ? ` tại ${ticket.targetBlock}` : ''}`, done: released, doneAt: gateOut?.confirmedAt, doneBy: gateOut?.confirmedBy },
      ...(needsReleasePhoto(state, gateOut)
        ? [{ key: 'SURVEY_RELEASE_PHOTO' as const, dept: 'GIÁM ĐỊNH', action: 'Chụp ảnh cấp vỏ', done: hasReleasePhoto(gateOut), doneAt: gateOut?.releasePhotosAt, doneBy: gateOut?.releasePhotosBy }]
        : []),
      { key: 'OFFICE_RETURN', dept: 'VĂN PHÒNG', action: 'Quét mã • nhận EEIR / phiếu thu', done: Boolean(gateOut?.documentsReturnedAt), doneAt: gateOut?.documentsReturnedAt, doneBy: gateOut?.documentsReturnedBy },
    ];
  }

  const cleaningWo = state.workOrders.find((w) => w.masterDossierCode === visit && w.category === 'CLEANING');
  const placement = state.locationHistory.find((h) => h.masterDossierCode === visit && h.actionType === 'INITIAL_BLOCK');
  const steps: RouteStep[] = [
    { key: 'OFFICE_PAY', dept: 'VĂN PHÒNG', action: 'Thu phí & in phiếu', done: gateIn?.status === 'GATE_IN_OK', doneAt: gateIn?.gateInOkAt, doneBy: gateIn?.gateInOkBy },
  ];
  if (cleaningWo) {
    steps.push({ key: 'CLEANING', dept: 'VỆ SINH', action: `Quét mã • ${ticket.cleaningItems.join(' + ')}`, done: cleaningWo.workStatus === 'COMPLETED', doneAt: cleaningWo.completedAt, doneBy: cleaningWo.completedBy });
  }
  steps.push(
    { key: 'FORKLIFT_PLACE', dept: 'XE NÂNG', action: gateIn?.toInspectionRack ? 'Quét mã • HẠ KỆ GIÁM ĐỊNH' : 'Quét mã • hạ vỏ', done: Boolean(placement), doneAt: placement?.performedAt, doneBy: placement?.performedBy },
    { key: 'OFFICE_RETURN', dept: 'VĂN PHÒNG', action: 'Quét mã • nhận EEIR / phiếu thu', done: Boolean(gateIn?.documentsReturnedAt), doneAt: gateIn?.documentsReturnedAt, doneBy: gateIn?.documentsReturnedBy }
  );
  return steps;
}

// Phiếu K80 mới nhất theo mã QR (cùng số container có thể có nhiều lượt — lấy lượt gần nhất)
export function findTicketByQr(state: DepotState, rawCode: string): K80InternalTicket | undefined {
  const code = rawCode.trim().toUpperCase();
  if (!code) return undefined;
  return state.k80Tickets.find(
    (t) => t.qrCode.toUpperCase() === code || t.ticketCode.toUpperCase() === code || t.outDossierCode?.toUpperCase() === code || t.masterDossierCode.toUpperCase() === code
  );
}

// 2026-12-14 (người dùng): Giám định / Xe nâng / Vệ sinh — nút QUÉT QR cạnh ô 7 số seri.
// Mã quét được → SỐ CONT của phiếu tác nghiệp: K80 (QR-HV- / QR-CV- / mã hồ sơ), Nhập / Xuất tàu (QR-NT- / QR-XT-),
// hoặc chính số cont (súng quét mã vạch số cont). Cấp vỏ đã đổi cont → cont hiện tại của lệnh. Không nhận ra → undefined.
export function containerNoFromQr(state: DepotState, raw: string): string | undefined {
  const t = findTicketByQr(state, raw);
  if (t) {
    if (t.operationMode === 'CAP_VO') return state.gateOutOrders.find((o) => o.gateOutCode === t.outDossierCode)?.containerNo || t.containerNo || undefined;
    return state.gateInOrders.find((g) => g.masterDossierCode === t.masterDossierCode)?.containerNo || t.containerNo || undefined;
  }
  const code = raw.trim().toUpperCase().replace(/^QR-/, '');
  if (!code) return undefined;
  const item = (state.vesselLists || []).flatMap((l) => l.items).find((i) => (i.dossierCode || '').toUpperCase() === code);
  if (item) return item.containerNo;
  return /^[A-Z]{4}\d{7}$/.test(code) ? code : undefined;
}

// 2026-12-14 (người dùng): quét QR phiếu KHÔNG phải việc của bộ phận mình → chỉ đường: bước tiếp theo ở bộ phận nào
//   (người quét hướng dẫn lái xe / khách). Lộ trình lấy đúng như phiếu K80 (getDriverRoute) / phiếu tàu (getVesselRoute).
export interface QrNextStep {
  containerNo: string;
  code: string; // mã hồ sơ của phiếu (HV- / CV- / NT- / XT-)
  next?: { dept: string; action: string }; // không có = đã xong lộ trình
}
export function qrNextStep(state: DepotState, raw: string): QrNextStep | undefined {
  const t = findTicketByQr(state, raw);
  if (t) {
    const step = getDriverRoute(state, t).find((s) => !s.done);
    return {
      containerNo: containerNoFromQr(state, raw) || t.containerNo,
      code: t.operationMode === 'CAP_VO' ? t.outDossierCode || t.masterDossierCode : t.masterDossierCode,
      next: step && { dept: step.dept, action: step.action },
    };
  }
  const code = raw.trim().toUpperCase().replace(/^QR-/, '');
  for (const l of state.vesselLists || []) {
    const item = l.items.find((i) => (i.dossierCode || '').toUpperCase() === code);
    if (!item) continue;
    const step = getVesselRoute(state, l, item).find((s) => !s.done);
    return { containerNo: item.containerNo, code: item.dossierCode || code, next: step && { dept: step.dept, action: step.action } };
  }
  return undefined;
}

// Câu hướng dẫn hiển thị cho người quét (dept = bộ phận đang quét — để nói rõ "không phải việc của bộ phận này")
export function qrGuideText(g: QrNextStep, myDept: string): string {
  if (!g.next) return `Cont ${g.containerNo} (${g.code}) đã hoàn tất lộ trình — không còn bước nào.`;
  return `Cont ${g.containerNo} (${g.code}) không phải việc của ${myDept}. Hướng dẫn lái xe đến ${g.next.dept}: ${g.next.action}.`;
}

export interface DocumentPack {
  ticket: K80InternalTicket;
  dossierCode: string; // HV-... hoặc CV-...
  receipts: PaymentReceipt[];
}

export function documentPackOf(state: DepotState, ticket: K80InternalTicket): DocumentPack {
  const { gateIn, gateOut } = ticketContext(state, ticket);
  const voucherId = ticket.operationMode === 'CAP_VO' ? gateOut?.voucherId : gateIn?.voucherId;
  const txIds = state.paymentTransactions.filter((t) => t.voucherId && t.voucherId === voucherId).map((t) => t.id);
  return {
    ticket,
    dossierCode: ticket.operationMode === 'CAP_VO' ? ticket.outDossierCode || ticket.masterDossierCode : ticket.masterDossierCode,
    receipts: state.paymentReceipts.filter((r) => txIds.includes(r.transactionId)),
  };
}

// DEC-110: XEM TRƯỚC bộ chứng từ (EEIR + phiếu thu) — chỉ xem, KHÔNG ghi trả chứng từ, KHÔNG in, KHÔNG tăng số lần in
export function previewDocumentPack(state: DepotState, input: { scannedQrCode: string }): DocumentPack {
  assertPermission(state, 'GATE_IN_OFFICE', 'chỉ Văn phòng / Quản lý được xem chứng từ.');
  const ticket = findTicketByQr(state, input.scannedQrCode);
  if (!ticket) throw new Error('Không tìm thấy phiếu K80 khớp mã vừa quét.');
  return documentPackOf(state, ticket);
}

// Văn phòng quét QR lần cuối: chỉ khi các bước trước đã xong; mỗi phiếu trả chứng từ 1 lần
export function confirmDocumentsReturn(
  state: DepotState,
  input: { scannedQrCode: string }
): { state: DepotState; pack: DocumentPack } {
  assertPermission(state, 'GATE_IN_OFFICE', 'chỉ Văn phòng / Quản lý được trả chứng từ.');
  const ticket = findTicketByQr(state, input.scannedQrCode);
  if (!ticket) throw new Error('Không tìm thấy phiếu K80 khớp mã vừa quét.');
  const steps = getDriverRoute(state, ticket);
  const last = steps[steps.length - 1];
  if (last.done) throw new Error(`Đã trả chứng từ cho phiếu này lúc ${formatDateTime(last.doneAt)} (${last.doneBy}).`);
  const pendingStep = steps.slice(0, -1).find((s) => !s.done);
  if (pendingStep) throw new Error(`Chưa hoàn tất bước ${pendingStep.dept} — ${pendingStep.action}. Lái xe cần đến bộ phận này trước.`);

  const now = nowIso();
  const by = state.currentUser.fullName;
  const { gateIn, gateOut } = ticketContext(state, ticket);
  let next = state;
  if (ticket.operationMode === 'CAP_VO' && gateOut) {
    // Người dùng 2026-12-06: Giám định chụp lại cont vừa cấp ra và phát hiện hư → không trả chứng từ, phải đổi container
    const out = state.containers.find((c) => c.masterDossierCode === gateOut.masterDossierCode && c.containerNo === gateOut.containerNo);
    if (out?.releaseDamage && out.conditionClass === 'DAMAGE') {
      throw new Error(`Container ${out.containerNo} bị Giám định phát hiện HƯ HỎNG — không trả chứng từ; bấm ĐỔI CONTAINER để đổi cont khác cho khách.`);
    }
    next = { ...next, gateOutOrders: next.gateOutOrders.map((o) => (o.id === gateOut.id ? { ...o, documentsReturnedAt: now, documentsReturnedBy: by } : o)) };
  } else if (gateIn) {
    next = { ...next, gateInOrders: next.gateInOrders.map((o) => (o.id === gateIn.id ? { ...o, documentsReturnedAt: now, documentsReturnedBy: by } : o)) };
  } else {
    throw new Error('Không tìm thấy hồ sơ của phiếu K80.');
  }
  const pack = documentPackOf(next, ticket);
  next = appendAudit(
    next,
    'DOCUMENTS_RETURNED',
    ticket.operationMode === 'CAP_VO' ? 'GATE_OUT' : 'GATE_IN',
    pack.dossierCode,
    `[Hồ sơ ${pack.dossierCode}] Văn phòng trả chứng từ cho lái xe ${ticket.truckNo || ''} (EEIR${pack.receipts.length ? ` + ${pack.receipts.length} phiếu thu` : ''})`,
    ticket.masterDossierCode
  );
  return { state: next, pack };
}

// Phiếu đang chờ trả chứng từ (các bước trước đã xong)
export function ticketsAwaitingReturn(state: DepotState): K80InternalTicket[] {
  const seen = new Set<string>();
  return state.k80Tickets.filter((t) => {
    const key = `${t.operationMode}-${t.outDossierCode || t.masterDossierCode}`;
    if (seen.has(key)) return false;
    seen.add(key);
    const steps = getDriverRoute(state, t);
    return !steps[steps.length - 1].done && steps.slice(0, -1).every((s) => s.done);
  });
}

// DEC-192: Văn phòng → Trả chứng từ, cột CẤP VỎ hiện ĐỦ lệnh đã thu tiền chưa trả chứng từ — kèm đã / chưa nâng hạ.
// Chưa nâng hạ (Xe nâng chưa cấp) thì chưa trả chứng từ được (lộ trình chặn), nhưng vẫn ĐỔI CONTAINER được.
// DEC-198: photoWait = cont MSK đã nâng hạ nhưng Giám định chưa chụp ảnh cấp vỏ (lộ trình cũng chặn trả chứng từ).
export interface ReleaseTicketRow { ticket: K80InternalTicket; order: GateOutOrder; lifted: boolean; photoWait: boolean }
export function releaseTicketsInProgress(state: DepotState): ReleaseTicketRow[] {
  const out: ReleaseTicketRow[] = [];
  const seen = new Set<string>();
  for (const t of state.k80Tickets) {
    if (t.operationMode !== 'CAP_VO' || !t.outDossierCode || seen.has(t.outDossierCode)) continue;
    seen.add(t.outDossierCode);
    const order = state.gateOutOrders.find((o) => o.gateOutCode === t.outDossierCode);
    if (!order || order.documentsReturnedAt || (order.status !== 'PENDING_FORKLIFT' && order.status !== 'GATE_OUT_OK')) continue;
    const lifted = order.status === 'GATE_OUT_OK';
    out.push({ ticket: t, order, lifted, photoWait: lifted && needsReleasePhoto(state, order) && !hasReleasePhoto(order) });
  }
  return out;
}

// DEC-057: phiếu đã trả chứng từ (đi hết lộ trình) → đóng, không được in lại / quét lại
export function isTicketClosed(state: DepotState, ticket: K80InternalTicket): boolean {
  const steps = getDriverRoute(state, ticket);
  return steps[steps.length - 1].done;
}

// 2026-12-13 (như DEC-192 cho Hạ vỏ): Văn phòng → Trả chứng từ, cột HẠ VỎ hiện phiếu NGAY KHI Văn phòng thu phí xong
// (chưa trả chứng từ) — icon đầu dòng cho biết đang chờ bộ phận nào. Trả chứng từ vẫn chỉ khi đi đủ lộ trình (confirmDocumentsReturn chặn).
export function gateInTicketsInProgress(state: DepotState): K80InternalTicket[] {
  const seen = new Set<string>();
  return state.k80Tickets.filter((t) => {
    if (t.operationMode !== 'HA_VO' || seen.has(t.masterDossierCode)) return false;
    seen.add(t.masterDossierCode);
    const steps = getDriverRoute(state, t);
    return steps[0].done && !steps[steps.length - 1].done;
  });
}

// Bước kế tiếp chưa xong của phiếu (undefined = đã trả chứng từ)
export const nextRouteStep = (state: DepotState, ticket: K80InternalTicket): RouteStep | undefined =>
  getDriverRoute(state, ticket).find((s) => !s.done);
