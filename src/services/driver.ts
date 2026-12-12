// ============================================================================
// DEC-236: LÁI XE — đăng ký cont NHẬP TÀU
//   • Admin gán cho mỗi tài khoản Lái xe 1 hoặc nhiều XE (số đầu kéo + rơ moóc) — updateDriverVehicles.
//     Số ĐẦU KÉO dùng để khớp danh sách xe Nhập tàu.
//   • Lái xe chọn cont từ danh sách Nhập tàu đang mở (chưa giám định, chưa có xe đăng ký) → gắn 1 số xe của mình.
//     Số xe phải nằm trong danh sách xe của tàu (Văn phòng lập). Mỗi cont chỉ 1 xe.
//   • Hủy đăng ký được khi cont chưa giám định (chính lái xe đó).
//   • Giám định Nhập tàu lấy số xe từ đăng ký (không nhập lại) — inspectVesselImportItem.
//   • Lái xe chỉ xem cont mình đã đăng ký.
// ============================================================================
import type { DepotState } from './depotStore';
import type { DriverVehicle, VesselList, VesselListItem } from '../types/depot';
import { appendAudit, assertPermission, nowIso } from './core';
import { assertAdmin } from './depotOperations';

const cleanTruck = (v: string) => v.trim().toUpperCase().replace(/\s+/g, '');

export const driverTruckNos = (u: { vehicles?: DriverVehicle[] }) => (u.vehicles || []).map((v) => v.truckNo);

export function updateDriverVehicles(state: DepotState, input: { userId: string; vehicles: DriverVehicle[] }): DepotState {
  assertAdmin(state);
  const target = state.staffUsers.find((u) => u.id === input.userId);
  if (!target) throw new Error('Không tìm thấy nhân viên.');
  if (!target.roles.includes('DRIVER')) throw new Error(`${target.fullName} không có vai trò Lái xe.`);
  const vehicles: DriverVehicle[] = [];
  for (const v of input.vehicles) {
    const truckNo = cleanTruck(v.truckNo || '');
    const trailerNo = cleanTruck(v.trailerNo || '') || undefined;
    if (!truckNo && !trailerNo) continue;
    if (!truckNo) throw new Error(`Xe rơ moóc ${trailerNo} thiếu SỐ ĐẦU KÉO.`);
    if (vehicles.some((x) => x.truckNo === truckNo)) throw new Error(`Số đầu kéo ${truckNo} bị trùng.`);
    vehicles.push({ truckNo, trailerNo });
  }
  if (!vehicles.length) throw new Error('Lái xe phải có ít nhất 1 xe (số đầu kéo).');
  const nos = vehicles.map((v) => v.truckNo);
  const owner = state.staffUsers.find((u) => u.id !== target.id && u.isActive && driverTruckNos(u).some((t) => nos.includes(t)));
  if (owner) throw new Error(`Đầu kéo ${driverTruckNos(owner).find((t) => nos.includes(t))} đã gán cho ${owner.fullName}.`);
  const updated = { ...target, vehicles };
  const text = vehicles.map((v) => (v.trailerNo ? `${v.truckNo} / ${v.trailerNo}` : v.truckNo)).join(', ');
  return appendAudit(
    {
      ...state,
      staffUsers: state.staffUsers.map((u) => (u.id === target.id ? updated : u)),
      currentUser: state.currentUser.id === target.id ? { ...state.currentUser, vehicles } : state.currentUser,
    },
    'ADMIN_UPDATE_DRIVER_VEHICLES',
    'USER',
    target.staffCode,
    `[Admin] Gán xe cho Lái xe ${target.staffCode} ${target.fullName}: ${text}`
  );
}

// Cont Nhập tàu lái xe có thể chọn: danh sách chưa duyệt, cont chưa giám định, chưa có xe đăng ký, tàu có xe của lái xe
export function driverOpenItems(state: DepotState): { list: VesselList; item: VesselListItem }[] {
  const mine = driverTruckNos(state.currentUser);
  return (state.vesselLists || [])
    .filter((l) => l.mode === 'NHAP_TAU' && !l.approvedAt && l.truckNos.some((t) => mine.includes(t)))
    .flatMap((list) => list.items.filter((i) => i.status === 'PENDING' && !i.registeredTruckNo).map((item) => ({ list, item })));
}

// Cont lái xe đã đăng ký (chỉ của mình)
export function driverRegisteredItems(state: DepotState): { list: VesselList; item: VesselListItem }[] {
  const me = state.currentUser.fullName;
  const mine = driverTruckNos(state.currentUser);
  return (state.vesselLists || [])
    .filter((l) => l.mode === 'NHAP_TAU')
    .flatMap((list) => list.items.filter((i) => i.registeredTruckNo && mine.includes(i.registeredTruckNo) && i.registeredBy === me).map((item) => ({ list, item })))
    .sort((a, b) => (b.item.registeredAt || '').localeCompare(a.item.registeredAt || ''));
}

const findItem = (state: DepotState, listId: string, itemId: string) => {
  const list = (state.vesselLists || []).find((l) => l.id === listId && l.mode === 'NHAP_TAU');
  const item = list?.items.find((i) => i.id === itemId);
  if (!list || !item) throw new Error('Không tìm thấy cont trong danh sách Nhập tàu.');
  return { list, item };
};
const patch = (state: DepotState, listId: string, itemId: string, p: Partial<VesselListItem>): DepotState => ({
  ...state,
  vesselLists: (state.vesselLists || []).map((l) => (l.id !== listId ? l : { ...l, items: l.items.map((i) => (i.id === itemId ? { ...i, ...p } : i)) })),
});

export function registerVesselImportTruck(state: DepotState, input: { listId: string; itemId: string; truckNo: string }): DepotState {
  assertPermission(state, 'VESSEL_TRUCK_REGISTER', 'chỉ Lái xe được đăng ký nhận cont Nhập tàu.');
  const { list, item } = findItem(state, input.listId, input.itemId);
  const truckNo = cleanTruck(input.truckNo);
  if (!(driverTruckNos(state.currentUser)).includes(truckNo)) throw new Error(`Số xe ${truckNo || '(trống)'} không được gán cho bạn — liên hệ Admin.`);
  if (!list.truckNos.includes(truckNo)) throw new Error(`Xe ${truckNo} không có trong danh sách xe nhập tàu ${list.vesselName}.`);
  if (list.approvedAt) throw new Error(`Danh sách tàu ${list.vesselName} đã duyệt.`);
  if (item.status !== 'PENDING') throw new Error(`Cont ${item.containerNo} đã giám định — không đăng ký được.`);
  if (item.registeredTruckNo) throw new Error(`Cont ${item.containerNo} đã có xe ${item.registeredTruckNo} đăng ký.`);
  const next = patch(state, list.id, item.id, { registeredTruckNo: truckNo, registeredBy: state.currentUser.fullName, registeredAt: nowIso() });
  return appendAudit(next, 'VESSEL_TRUCK_REGISTER', 'VESSEL', item.containerNo, `Lái xe ${state.currentUser.fullName} đăng ký xe ${truckNo} nhận cont ${item.containerNo} (Nhập tàu ${list.vesselName})`);
}

export function cancelVesselImportTruck(state: DepotState, input: { listId: string; itemId: string }): DepotState {
  assertPermission(state, 'VESSEL_TRUCK_REGISTER', 'chỉ Lái xe được hủy đăng ký cont Nhập tàu.');
  const { list, item } = findItem(state, input.listId, input.itemId);
  if (!item.registeredTruckNo || item.registeredBy !== state.currentUser.fullName) throw new Error(`Bạn chưa đăng ký cont ${item.containerNo}.`);
  if (item.status !== 'PENDING') throw new Error(`Cont ${item.containerNo} đã giám định — không hủy đăng ký được.`);
  const next = patch(state, list.id, item.id, { registeredTruckNo: undefined, registeredBy: undefined, registeredAt: undefined });
  return appendAudit(next, 'VESSEL_TRUCK_CANCEL', 'VESSEL', item.containerNo, `Lái xe ${state.currentUser.fullName} hủy đăng ký xe ${item.registeredTruckNo} cho cont ${item.containerNo} (Nhập tàu ${list.vesselName})`);
}
