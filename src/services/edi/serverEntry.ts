// ============================================================================
// DEC-240 (giai đoạn 2): ĐIỂM VÀO CHO EDGE FUNCTION edi-send — đóng gói bằng esbuild (npm run build:edge)
//   thành supabase/functions/edi-send/codeco.bundle.js. Dùng lại ĐÚNG bộ dựng file CODECO của app (không viết lại ở máy chủ).
//   Không sửa file bundle bằng tay — sửa ở src rồi chạy lại npm run build:edge.
// ============================================================================
import type { SupabaseClient } from '@supabase/supabase-js';
import { loadCatalogState } from '../remote/loadState';
import { loadEdiState } from '../remote/loadWorking';
import type { StaffSession } from '../remote/session';
import { buildEdiFileForHour, EDI_LOOKBACK_HOURS, hourStart } from '../ediTransfer';
import { MAERSK_CODECO } from '../carriers/maersk/config';

export { hourStart, MAERSK_CODECO };

// Phiên "hệ thống" để tải Danh mục (khóa service_role — bỏ qua RLS)
const SYSTEM: StaffSession = {
  id: '00000000-0000-0000-0000-000000000000', staffCode: 'SYS', username: 'system', fullName: 'Tự động',
  email: '', roles: ['ADMIN'], isActive: true, mustChangePassword: false,
};

// Dựng file giờ `stamp` từ database; usedKeys = eventKeys của các file đã tạo (mỗi lượt chỉ 1 file)
export async function buildHourlyFile(client: SupabaseClient, stamp: Date, usedKeys: string[]) {
  const at = hourStart(stamp);
  const base = await loadCatalogState(client, SYSTEM);
  const data = await loadEdiState(client, base, { from: new Date(at.getTime() - EDI_LOOKBACK_HOURS * 3600e3).toISOString(), to: at.toISOString() });
  return buildEdiFileForHour(data, MAERSK_CODECO, at, usedKeys);
}
