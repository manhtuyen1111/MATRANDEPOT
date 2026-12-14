import type { DepotState } from './depotStore';
import { appendAudit } from './core';
import { assertAdmin } from './depotOperations';

// ============================================================================
// CÀI ĐẶT CHUNG → SỬA CHỮA: Admin THÊM / SỬA / XÓA mọi mã (người dùng 2026-12-14).
//   Tổ: sửa tên; xóa khi CHƯA có phiếu sửa chữa nào của tổ (đã có → chỉ Ngưng — phiếu cũ / sản lượng giữ nguyên).
//   Bậc thợ: xóa khi CHƯA gán cho thợ nào (đang gán → đổi bậc cho thợ trước, hoặc Ngưng).
//   (Mã CEDEX / mã sửa chữa: xóa ở services/cedexCatalog.ts — không bảng nào trỏ tới.)
// Database: migration 20261214000004_repair_catalog_delete.sql kiểm tra lại trên TOÀN BỘ dữ liệu (app chỉ tải phần đang làm).
// ============================================================================

export function renameRepairTeam(state: DepotState, input: { teamId: string; name: string }): DepotState {
  assertAdmin(state);
  const team = state.repairTeams.find((t) => t.id === input.teamId);
  if (!team) throw new Error('Không tìm thấy tổ sửa chữa.');
  const name = input.name.trim();
  if (!name) throw new Error('Vui lòng nhập tên tổ sửa chữa.');
  if (state.repairTeams.some((t) => t.id !== team.id && t.name.trim().toUpperCase() === name.toUpperCase())) throw new Error(`Tên tổ "${name}" đã có.`);
  return appendAudit(
    { ...state, repairTeams: state.repairTeams.map((t) => (t.id === team.id ? { ...t, name } : t)) },
    'ADMIN_RENAME_REPAIR_TEAM', 'CATALOG', team.code,
    `[Admin Cài đặt chung] Sửa tên TỔ SỬA CHỮA [${team.code}]: ${team.name} → ${name}`
  );
}

export const repairTeamUsed = (state: DepotState, code: string) => state.workOrders.some((w) => w.repairTeamCode === code);

export function deleteRepairTeam(state: DepotState, teamId: string): DepotState {
  assertAdmin(state);
  const team = state.repairTeams.find((t) => t.id === teamId);
  if (!team) throw new Error('Không tìm thấy tổ sửa chữa.');
  if (repairTeamUsed(state, team.code)) throw new Error(`Tổ ${team.code} đã có phiếu sửa chữa — không xóa được (giữ sản lượng). Hãy bấm Ngưng.`);
  return appendAudit(
    { ...state, repairTeams: state.repairTeams.filter((t) => t.id !== team.id) },
    'ADMIN_DELETE_REPAIR_TEAM', 'CATALOG', team.code,
    `[Admin Cài đặt chung] Xóa TỔ SỬA CHỮA [${team.code}] ${team.name}`
  );
}

export const repairGradeUsed = (state: DepotState, gradeId: string) => state.repairTeams.some((t) => t.members.some((m) => m.gradeId === gradeId));

export function deleteRepairGrade(state: DepotState, gradeId: string): DepotState {
  assertAdmin(state);
  const g = (state.repairGrades || []).find((x) => x.id === gradeId);
  if (!g) throw new Error('Không tìm thấy bậc thợ.');
  if (repairGradeUsed(state, g.id)) throw new Error(`Bậc thợ ${g.name} đang gán cho thợ — đổi bậc cho thợ trước, hoặc bấm Ngưng.`);
  return appendAudit(
    { ...state, repairGrades: state.repairGrades.filter((x) => x.id !== g.id) },
    'ADMIN_DELETE_REPAIR_GRADE', 'CATALOG', g.code,
    `[Admin Cài đặt chung] Xóa BẬC THỢ ${g.name}`
  );
}
