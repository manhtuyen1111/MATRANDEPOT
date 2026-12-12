// DEC-231: SỬA SAI hồ sơ Hạ vỏ đã GATE IN OK / lệnh Cấp vỏ đã lập — Văn phòng / Quản lý, bắt buộc lý do.
//   Sửa được: Khách hàng, Số xe, SĐT lái xe, Số lệnh / chứng từ (Hạ vỏ). KHÔNG sửa số cont / size / type / hãng / tiền
//   (sai những ô này → hủy DEC-229 rồi làm lại). Ghi nhật ký cũ → mới vào Hồ sơ container (yardEvents) + audit.
//   Database: RPC correct_gate_in_info / correct_release_order_info (migration 20261211000002) — cùng quy tắc.
import type { DepotState } from './depotStore';
import { appendAudit, assertPermission, normalizeDriverPhone } from './core';
import { addYardEvent } from './yardEvents';

type Change = [label: string, from: string, to: string];
const clean = (v?: string) => (v || '').trim();
const diff = (label: string, from?: string, to?: string): Change[] => (to === undefined || clean(from) === clean(to) ? [] : [[label, clean(from) || '—', clean(to) || '—']]);
const phoneOrEmpty = (v?: string) => (v === undefined ? undefined : clean(v) ? normalizeDriverPhone(v) : '');
const describe = (changes: Change[]) => changes.map(([l, f, t]) => `${l}: ${f} → ${t}`).join('; ');

export function correctGateInInfo(
  state: DepotState,
  input: { gateInId: string; customerRep?: string; truckNo?: string; driverPhone?: string; orderDocNo?: string; reason: string }
): DepotState {
  assertPermission(state, 'GATE_IN_OFFICE', 'chỉ Văn phòng / Quản lý được sửa hồ sơ Hạ vỏ.');
  const reason = clean(input.reason);
  if (!reason) throw new Error('Bắt buộc nhập lý do sửa hồ sơ.');
  const o = state.gateInOrders.find((x) => x.id === input.gateInId);
  if (!o) throw new Error('Không tìm thấy hồ sơ Hạ vỏ.');
  if (o.status !== 'GATE_IN_OK') throw new Error(`Hồ sơ ${o.masterDossierCode} chưa GATE IN OK hoặc đã hủy — sửa ở bước Văn phòng.`);
  const truckNo = input.truckNo === undefined ? undefined : clean(input.truckNo).toUpperCase();
  const driverPhone = phoneOrEmpty(input.driverPhone);
  const customerRep = input.customerRep === undefined ? undefined : clean(input.customerRep);
  if (customerRep !== undefined && !customerRep) throw new Error('Khách hàng không được để trống.');
  const changes = [
    ...diff('Khách hàng', o.customerRep, customerRep),
    ...diff('Số xe', o.truckNo, truckNo),
    ...diff('SĐT lái xe', o.driverPhone, driverPhone),
    ...diff('Số lệnh', o.orderDocNo, input.orderDocNo === undefined ? undefined : clean(input.orderDocNo)),
  ];
  if (!changes.length) throw new Error('Không có thông tin nào thay đổi.');
  const patch = {
    ...(customerRep !== undefined ? { customerRep } : {}),
    ...(truckNo !== undefined ? { truckNo: truckNo || undefined } : {}),
    ...(driverPhone !== undefined ? { driverPhone: driverPhone || undefined } : {}),
  };
  let next: DepotState = {
    ...state,
    gateInOrders: state.gateInOrders.map((x) => (x.id === o.id ? { ...x, ...patch, ...(input.orderDocNo !== undefined ? { orderDocNo: clean(input.orderDocNo) || undefined } : {}) } : x)),
    containers: state.containers.map((c) => (c.masterDossierCode === o.masterDossierCode ? { ...c, ...patch } : c)),
    k80Tickets: state.k80Tickets.map((t) => (t.masterDossierCode === o.masterDossierCode && t.operationMode === 'HA_VO' ? { ...t, ...patch } : t)),
  };
  const text = `${describe(changes)} — Lý do: ${reason}`;
  const cont = next.containers.find((c) => c.masterDossierCode === o.masterDossierCode);
  if (cont) next = addYardEvent(next, cont.id, { dept: 'Văn phòng', task: 'Sửa sai hồ sơ Hạ vỏ', action: 'SỬA', detail: text });
  return appendAudit(next, 'GATE_IN_CORRECTED', 'GATE_IN', o.masterDossierCode, `[Hồ sơ ${o.masterDossierCode}] Sửa sai: ${text}`, o.masterDossierCode);
}

export function correctReleaseOrderInfo(
  state: DepotState,
  input: { gateOutOrderId: string; receiverRep?: string; truckNo?: string; driverPhone?: string; reason: string }
): DepotState {
  assertPermission(state, 'RELEASE_ORDER', 'chỉ Văn phòng / Quản lý được sửa lệnh Cấp vỏ.');
  const reason = clean(input.reason);
  if (!reason) throw new Error('Bắt buộc nhập lý do sửa lệnh.');
  const o = state.gateOutOrders.find((x) => x.id === input.gateOutOrderId);
  if (!o) throw new Error('Không tìm thấy lệnh Cấp vỏ.');
  if (o.status === 'CANCELLED') throw new Error(`Lệnh ${o.gateOutCode} đã hủy.`);
  const truckNo = input.truckNo === undefined ? undefined : clean(input.truckNo).toUpperCase();
  if (truckNo !== undefined && !truckNo) throw new Error('Số xe không được để trống.');
  const receiverRep = input.receiverRep === undefined ? undefined : clean(input.receiverRep);
  if (receiverRep !== undefined && !receiverRep) throw new Error('Khách hàng không được để trống.');
  const driverPhone = phoneOrEmpty(input.driverPhone);
  const changes = [...diff('Khách hàng', o.receiverRep, receiverRep), ...diff('Số xe', o.truckNo, truckNo), ...diff('SĐT lái xe', o.driverPhone, driverPhone)];
  if (!changes.length) throw new Error('Không có thông tin nào thay đổi.');
  const ticketPatch = { ...(truckNo !== undefined ? { truckNo } : {}), ...(driverPhone !== undefined ? { driverPhone: driverPhone || undefined } : {}), ...(receiverRep !== undefined ? { customerRep: receiverRep } : {}) };
  let next: DepotState = {
    ...state,
    gateOutOrders: state.gateOutOrders.map((x) =>
      x.id === o.id ? { ...x, ...(receiverRep !== undefined ? { receiverRep } : {}), ...(truckNo !== undefined ? { truckNo } : {}), ...(driverPhone !== undefined ? { driverPhone: driverPhone || undefined } : {}) } : x
    ),
    containers: state.containers.map((c) =>
      c.outDossierCode === o.gateOutCode ? { ...c, ...(truckNo !== undefined ? { allocatedTruckNo: truckNo } : {}), ...(driverPhone !== undefined ? { allocatedDriverPhone: driverPhone || undefined } : {}) } : c
    ),
    k80Tickets: state.k80Tickets.map((t) => (t.outDossierCode === o.gateOutCode ? { ...t, ...ticketPatch } : t)),
  };
  const text = `${describe(changes)} — Lý do: ${reason}`;
  const cont = next.containers.find((c) => c.masterDossierCode === o.masterDossierCode && c.containerNo === o.containerNo);
  if (cont) next = addYardEvent(next, cont.id, { dept: 'Văn phòng', task: `Sửa sai lệnh ${o.gateOutCode}`, action: 'SỬA', detail: text });
  return appendAudit(next, 'RELEASE_ORDER_CORRECTED', 'GATE_OUT', o.gateOutCode, `[Hồ sơ ${o.gateOutCode}] Sửa sai: ${text}`, o.masterDossierCode);
}

// Người dùng 2026-12-12: sửa hồ sơ NHẬP TÀU — chỉ Số xe kéo của dòng danh sách tàu (+ cont NT- đổi theo). Văn phòng / Quản lý, bắt buộc lý do.
export function correctVesselImportInfo(state: DepotState, input: { itemId: string; truckNo?: string; reason: string }): DepotState {
  assertPermission(state, 'VESSEL_LIST_MANAGE', 'chỉ Văn phòng / Quản lý được sửa hồ sơ Nhập tàu.');
  const reason = clean(input.reason);
  if (!reason) throw new Error('Bắt buộc nhập lý do sửa hồ sơ.');
  const list = (state.vesselLists || []).find((l) => l.mode === 'NHAP_TAU' && l.items.some((i) => i.id === input.itemId));
  const item = list?.items.find((i) => i.id === input.itemId);
  if (!list || !item) throw new Error('Không tìm thấy cont trong danh sách Nhập tàu.');
  if (!item.dossierCode) throw new Error(`Cont ${item.containerNo} chưa có hồ sơ NT- (chưa giám định) — sửa trong danh sách tàu.`);
  const truckNo = input.truckNo === undefined ? undefined : clean(input.truckNo).toUpperCase();
  if (truckNo !== undefined && !truckNo) throw new Error('Số xe không được để trống.');
  const changes = diff('Số xe', item.truckNo, truckNo);
  if (!changes.length) throw new Error('Không có thông tin nào thay đổi.');
  let next: DepotState = {
    ...state,
    vesselLists: (state.vesselLists || []).map((l) => (l.id !== list.id ? l : { ...l, items: l.items.map((i) => (i.id === item.id ? { ...i, truckNo } : i)) })),
    containers: state.containers.map((c) => (c.masterDossierCode === item.dossierCode ? { ...c, truckNo } : c)),
  };
  const text = `${describe(changes)} — Lý do: ${reason}`;
  const cont = next.containers.find((c) => c.masterDossierCode === item.dossierCode);
  if (cont) next = addYardEvent(next, cont.id, { dept: 'Văn phòng', task: 'Sửa sai hồ sơ Nhập tàu', action: 'SỬA', detail: text });
  return appendAudit(next, 'VESSEL_IMPORT_CORRECTED', 'VESSEL', item.dossierCode, `[Hồ sơ ${item.dossierCode}] Sửa sai: ${text}`, item.dossierCode);
}
