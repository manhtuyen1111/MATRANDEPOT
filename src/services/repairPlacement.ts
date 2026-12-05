// ============================================================================
// XE NÂNG — MNR LIST / CHỜ HẠ SỬA CHỮA (DEC-215, người dùng 2026-12-05):
//   Báo giá xác nhận CHỜ SỬA CHỮA (có lệnh sửa chữa REPAIR đang mở) → cont vào danh sách Xe nâng "CHỜ HẠ SC".
//   Rời danh sách khi: Xe nâng HẠ SỬA CHỮA (đảo chuyển có ghi chú REPAIR_PLACE_NOTE sau thời điểm lập lệnh sửa chữa)
//   hoặc đã nghiệm thu hoàn thành sửa chữa (needsRepair = false). Không thêm cột database — dùng lịch sử vị trí.
// ============================================================================
import type { DepotState } from './depotStore';
import type { ContainerRecord, ServiceWorkOrder } from '../types/depot';

export const REPAIR_PLACE_NOTE = 'HẠ SỬA CHỮA';

export const openRepairOrderOf = (state: DepotState, c: ContainerRecord): ServiceWorkOrder | undefined =>
  state.workOrders.find((w) => w.masterDossierCode === c.masterDossierCode && w.category === 'REPAIR' && w.workStatus === 'OPEN');

// Đã hạ sửa chữa sau khi lập lệnh sửa chữa
export function isPlacedForRepair(state: DepotState, c: ContainerRecord, wo = openRepairOrderOf(state, c)): boolean {
  if (!wo) return false;
  return state.locationHistory.some(
    (h) => h.masterDossierCode === c.masterDossierCode && h.actionType === 'YARD_SHIFT' && h.reason === REPAIR_PLACE_NOTE && (h.performedAt || '') >= (wo.createdAt || '')
  );
}

// Danh sách CHỜ HẠ SC (cũ nhất trước)
export function pendingRepairPlacement(state: DepotState): ContainerRecord[] {
  return state.containers
    .filter((c) => c.status !== 'GATED_OUT' && c.needsRepair)
    .filter((c) => {
      const wo = openRepairOrderOf(state, c);
      return Boolean(wo) && !isPlacedForRepair(state, c, wo);
    })
    .sort((a, b) => (openRepairOrderOf(state, a)?.createdAt || '').localeCompare(openRepairOrderOf(state, b)?.createdAt || ''));
}
