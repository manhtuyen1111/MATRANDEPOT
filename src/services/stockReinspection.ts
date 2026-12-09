// DEC-220 (người dùng 2026-12-06): GIÁM ĐỊNH HẠ VỎ một cont ĐANG TỒN BÃI → GỘP vào hồ sơ đang tồn (không tạo HV- mới):
//   - gộp ẢNH (thêm vào bộ ảnh giám định cũ) + cập nhật KẾT QUẢ (AV / DAMAGE, hư hỏng, đóng hàng, AGE);
//     DAMAGE → hàng chờ Báo giá như Hạ vỏ thường. Không thu phí, không K80, không qua Văn phòng.
//   - cont đang W-SURVEY → tính là GIÁM ĐỊNH SAU (completeRackInspection).
//   Cont KHÔNG tồn bãi → tạo hồ sơ HV- mới như cũ (recordGateInFieldStep).
// Database: RPC reinspect_stock_container (migration 20261206000002).
import type { DepotState } from './depotStore';
import type { ContainerRecord, FieldConditionClass, FieldStuffingClass, InspectionSurvey } from '../types/depot';
import { appendAudit, assertPermission, findActiveContainer, newId, nowIso, updateContainerById } from './core';
import { CONDITION_DEFERRED, conditionLabel } from '../types/depot';
import { completeRackInspection } from './depotOperations';
import { resolveStuffing } from './stuffing';
import { validateSurvey, surveyCondition, surveyRemarks } from './inspectionSurvey';
import { addYardEvent } from './yardEvents'; // DEC-221

// Cont đang tồn bãi có số này (để màn Giám định báo "sẽ gộp vào hồ sơ …")
export function stockContainerFor(state: DepotState, containerNo: string): ContainerRecord | undefined {
  const no = containerNo.trim().toUpperCase();
  if (!/^[A-Z]{4}\d{7}$/.test(no)) return undefined;
  return findActiveContainer(state, no) || justReleasedContainer(state, no);
}

// Người dùng 2026-12-06: cont VỪA CẤP RA (lệnh GATE_OUT_OK, chưa trả chứng từ) mà Giám định chụp Hạ vỏ lại
//   → gộp vào hồ sơ cũ; ra DAMAGE thì Văn phòng không trả chứng từ được, phải đổi container
export function pendingReleaseOrderOf(state: DepotState, c: ContainerRecord) {
  return state.gateOutOrders.find((o) => o.containerNo === c.containerNo && o.masterDossierCode === c.masterDossierCode && o.status === 'GATE_OUT_OK' && !o.documentsReturnedAt);
}
function justReleasedContainer(state: DepotState, no: string): ContainerRecord | undefined {
  const o = state.gateOutOrders.find((x) => x.containerNo === no && x.status === 'GATE_OUT_OK' && !x.documentsReturnedAt);
  return o ? state.containers.find((c) => c.masterDossierCode === o.masterDossierCode && c.containerNo === no && c.status === 'GATED_OUT') : undefined;
}

export function mergeSurvey(old: InspectionSurvey | undefined, add: InspectionSurvey | undefined, doorPhoto?: string): InspectionSurvey | undefined {
  if (!old && !add && !doorPhoto) return undefined;
  return {
    size: old?.size || add?.size,
    noDamagePhotos: [...(old?.noDamagePhotos || []), ...(doorPhoto ? [doorPhoto] : []), ...(add?.noDamagePhotos || [])],
    wearTearPhotos: [...(old?.wearTearPhotos || []), ...(add?.wearTearPhotos || [])],
    damages: [...(old?.damages || []), ...(add?.damages || [])],
  };
}

export function reinspectStockContainer(
  state: DepotState,
  input: {
    containerId: string;
    doorPhotoUrl?: string;
    conditionClass: FieldConditionClass;
    damageRemarks?: string[];
    stuffingClass?: FieldStuffingClass;
    manufactureYear: number;
    survey?: InspectionSurvey;
  }
): DepotState {
  assertPermission(state, 'GATE_IN_FIELD', 'chỉ Bộ phận Giám định / Hiện trường / Quản lý mới được giám định.');
  const c = state.containers.find((x) => x.id === input.containerId);
  const outOrder = c && c.status === 'GATED_OUT' ? pendingReleaseOrderOf(state, c) : undefined;
  if (!c || (c.status === 'GATED_OUT' && !outOrder)) throw new Error('Không tìm thấy container đang tồn bãi.');
  // W-SURVEY → hoàn tất Giám định sau
  if (c.conditionClass === CONDITION_DEFERRED) {
    return completeRackInspection(state, {
      containerId: c.id, conditionClass: input.conditionClass, damageRemarks: input.damageRemarks,
      stuffingClass: input.stuffingClass, manufactureYear: input.manufactureYear,
      survey: mergeSurvey(undefined, input.survey ? { ...input.survey, size: input.survey.size || c.size } : undefined, input.doorPhotoUrl), // 2026-12-09: size đổi được
    });
  }
  if (input.conditionClass !== 'AV' && input.conditionClass !== 'DAMAGE') throw new Error('Cont đang tồn bãi: chọn TRẠNG THÁI AV hoặc DAMAGE.');
  if (c.conditionClass === 'DAMAGE' && input.conditionClass === 'AV') {
    throw new Error(`Container ${c.containerNo} đang DAMAGE (chờ báo giá / sửa chữa) — không chuyển AV bằng giám định; AV sau khi sửa chữa xong.`);
  }
  if (!Number.isInteger(input.manufactureYear) || input.manufactureYear < 1980 || input.manufactureYear > new Date().getFullYear() + 1) {
    throw new Error('Năm sinh container (AGE) phải theo định dạng 4 chữ số hợp lệ (VD: 2001, 2002...).');
  }
  const stuffing = resolveStuffing(state, c.shippingLineCode, input.stuffingClass);
  const added = input.survey ? validateSurvey({ ...input.survey, size: c.size }) : undefined;
  if (added && input.conditionClass !== surveyCondition(added) && !(c.conditionClass === 'DAMAGE')) {
    throw new Error(`Trạng thái phải là ${surveyCondition(added)} theo ảnh giám định (có hư bên thứ 3 → DAMAGE, còn lại → AV).`);
  }
  const isDamage = input.conditionClass === 'DAMAGE';
  const newRemarks = added ? surveyRemarks(added) : isDamage ? (input.damageRemarks || []).map((r) => r.trim()).filter(Boolean) : [];
  const remarks = isDamage ? Array.from(new Set([...(c.damageRemarks || []), ...newRemarks])) : [];
  if (isDamage && remarks.length === 0) throw new Error('Container DAMAGE: chụp ít nhất 1 chỗ hư hoặc nhập ghi chú.');

  const order = state.gateInOrders.find((o) => o.masterDossierCode === c.masterDossierCode);
  const survey = mergeSurvey(order?.survey, added, input.doorPhotoUrl);
  const becameDamage = isDamage && c.conditionClass !== 'DAMAGE';
  const patch = { conditionClass: input.conditionClass, damageRemarks: remarks, stuffingClass: stuffing, manufactureYear: input.manufactureYear };
  const now = nowIso();
  // Người dùng 2026-12-06: cont ĐÃ LẬP LỆNH CẤP mà giám định ra DAMAGE → vẫn chuyển DAMAGE như bình thường,
  //   gắn PHÁT SINH CẤP VỎ (releaseDamage) → Xe nâng không xuất; Văn phòng phải ĐỔI CONTAINER khác cho khách (DEC-185 / DEC-192)
  const onOrder = becameDamage && (c.status === 'ALLOCATED' || Boolean(outOrder));
  // cont đã ra cổng: chưa vào Báo giá — đổi container (lý do hư) sẽ đưa cont về bãi + Chờ báo giá (DEC-185)
  let next = updateContainerById(state, c.id, { ...patch, ...(becameDamage && !outOrder ? { needsQuotation: true } : {}), ...(onOrder ? { releaseDamage: true } : {}) });
  next = {
    ...next,
    gateInOrders: next.gateInOrders.map((o) => (o.masterDossierCode === c.masterDossierCode ? { ...o, ...patch, ...(survey ? { survey } : {}) } : o)),
    k80Tickets: next.k80Tickets.map((t) => (t.masterDossierCode === c.masterDossierCode ? { ...t, ...patch } : t)),
    workOrders: becameDamage && !outOrder
      ? [{
          id: newId('wo'), masterDossierCode: c.masterDossierCode, workOrderCode: `INSP-${c.masterDossierCode}-${now.slice(0, 10).replace(/-/g, '')}`,
          containerNo: c.containerNo, category: 'INSPECTION' as const, sourceOrderCode: c.masterDossierCode, items: [...remarks],
          estimateCost: 0, approvalStatus: 'NOT_REQUIRED' as const, workStatus: 'OPEN' as const, assignedTo: 'Bộ phận Báo giá', createdAt: now,
        }, ...next.workOrders]
      : next.workOrders,
  };
  next = addYardEvent(next, c.id, {
    dept: 'Giám định', task: outOrder ? 'Giám định lại cont vừa cấp ra' : 'Giám định cont tồn bãi', action: 'SỬA', at: now,
    detail: `${conditionLabel(c.conditionClass)} → ${input.conditionClass}${remarks.length ? ` (${remarks.join(', ')})` : ''}${outOrder && becameDamage ? ` — lệnh ${outOrder.gateOutCode}: Văn phòng đổi container` : becameDamage ? ' → Chờ báo giá' : ''}`,
  });
  const photos = (added ? added.noDamagePhotos.length + added.wearTearPhotos.length + added.damages.reduce((s, d) => s + (d.photos?.length || 0), 0) : 0) + (input.doorPhotoUrl ? 1 : 0);
  return appendAudit(next, 'GIAM_DINH_GOP_TON_BAI', 'GATE_IN', c.masterDossierCode,
    `[Hồ sơ ${c.masterDossierCode}] Giám định cont đang tồn bãi ${c.containerNo}: gộp ${photos} ảnh, Trạng thái ${input.conditionClass}${
      remarks.length ? ` (${remarks.join(', ')})` : ''}, Đóng hàng ${stuffing || '-'}, AGE ${input.manufactureYear}${becameDamage ? ' → BÁO GIÁ - CHỜ BÁO GIÁ' : ''}`,
    c.masterDossierCode);
}
