// DEC-221 (người dùng 2026-12-06):
//   - "Tất cả các cập nhật đối với 1 container trong bãi đều ghi trong hồ sơ container theo dòng thời gian" → yardEvents.
//   - "Trạng thái DAMAGE cũng có thể cập nhật thành AV tại Tồn vỏ (cột Trạng thái); khi cập nhật phải điền Lý do" → setContainerConditionAv.
// Database: bảng container_events (trigger ghi chú / khóa; RPC yard_set_condition_av, reinspect_stock_container ghi trực tiếp) —
//   migration 20261206000003.
import type { DepotState } from './depotStore';
import type { ContainerYardEvent } from '../types/depot';
import { appendAudit, assertPermission, nowIso, updateContainerById } from './core';

export function addYardEvent(state: DepotState, containerId: string, ev: Omit<ContainerYardEvent, 'at' | 'staff'> & { at?: string; staff?: string }): DepotState {
  const c = state.containers.find((x) => x.id === containerId);
  if (!c) return state;
  const event: ContainerYardEvent = { at: ev.at || nowIso(), staff: ev.staff || state.currentUser.fullName, dept: ev.dept, task: ev.task, action: ev.action, detail: ev.detail };
  return updateContainerById(state, containerId, { yardEvents: [...(c.yardEvents || []), event] });
}

// Tồn vỏ: DAMAGE → AV bằng tay, bắt buộc lý do; đóng hàng chờ Báo giá / Sửa chữa đang mở của lượt này
export function setContainerConditionAv(state: DepotState, input: { containerId: string; reason: string }): DepotState {
  assertPermission(state, 'CONTAINER_LOCK', 'chỉ Văn phòng / Quản lý được cập nhật trạng thái container.');
  const reason = input.reason.trim();
  if (!reason) throw new Error('Bắt buộc nhập LÝ DO khi cập nhật trạng thái sang AV.');
  const c = state.containers.find((x) => x.id === input.containerId);
  if (!c || c.status === 'GATED_OUT') throw new Error('Không tìm thấy container đang tồn bãi.');
  if (c.conditionClass !== 'DAMAGE') throw new Error(`Container ${c.containerNo} không ở trạng thái DAMAGE.`);
  const now = nowIso();
  const actor = state.currentUser.fullName;
  let next = updateContainerById(state, c.id, { conditionClass: 'AV', damageRemarks: [], needsQuotation: false, needsRepair: false, releaseDamage: undefined });
  next = {
    ...next,
    workOrders: next.workOrders.map((w) =>
      w.masterDossierCode === c.masterDossierCode && (w.category === 'INSPECTION' || w.category === 'REPAIR') && w.workStatus !== 'COMPLETED' && w.workStatus !== 'CANCELLED'
        ? { ...w, workStatus: 'CANCELLED' as const, completedAt: now, completedBy: actor }
        : w
    ),
  };
  next = addYardEvent(next, c.id, { dept: 'Văn phòng', task: 'Cập nhật trạng thái', action: 'SỬA', detail: `DAMAGE → AV — Lý do: ${reason}`, at: now });
  return appendAudit(next, 'YARD_SET_AV', 'CONTAINER', c.masterDossierCode,
    `[Hồ sơ ${c.masterDossierCode}] Tồn vỏ cập nhật trạng thái ${c.containerNo}: DAMAGE → AV — Lý do: ${reason}`, c.masterDossierCode);
}
