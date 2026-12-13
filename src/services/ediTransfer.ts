// ============================================================================
// DEC-240: GỬI EDI CODECO CHO HÃNG TÀU — file đã tạo, trạng thái gửi, thiết lập SFTP, tự động gửi.
//   • Mỗi giờ đúng xx:00 tạo 1 file yyyyMMddHH00.txt (như app cũ). Mỗi lượt hạ / cấp chỉ nằm trong ĐÚNG 1 file
//     (eventKeys) — lượt nhập muộn vào file kế tiếp, DTM giữ giờ thật (Q-055). Giờ không có lượt → không tạo file (Q-049).
//   • Trạng thái: CHỜ GỬI → ĐANG GỬI → ĐÃ GỬI / LỖI. Lỗi: tự thử lại retryCount lần, cách retryMinutes phút; hết lượt → LỖI,
//     Admin / Văn phòng bấm Gửi lại. Gửi lại file ĐÃ GỬI phải xác nhận + ghi lý do (Maersk sẽ nhận trùng).
//   • Upload chỉ chạy ở máy chủ (Edge Function) — mật khẩu / khóa SFTP chỉ ở supabase secrets, không bao giờ vào app / database.
// ============================================================================
import type { DepotState } from './depotStore';
import type { EdiCarrierSettings, EdiFile, EdiFileStatus } from '../types/depot';
import { appendAudit, assertPermission, newId, nowIso } from './core';
import { assertAdmin } from './depotOperations';
import { buildCodecoFile, codecoEvents, type CodecoConfig } from './carriers/standards/codeco';

export const EDI_STATUS_LABELS: Record<EdiFileStatus, string> = { PENDING: 'CHỜ GỬI', SENDING: 'ĐANG GỬI', SENT: 'ĐÃ GỬI', FAILED: 'LỖI' };
export const EDI_LOOKBACK_HOURS = 48; // lượt nhập muộn tối đa bao lâu vẫn được đưa vào file kế tiếp
const HOUR = 3600 * 1000;
export const hourStart = (d: Date) => new Date(Math.floor(d.getTime() / HOUR) * HOUR);

export const defaultEdiSettings = (carrier: string): EdiCarrierSettings => ({
  carrier,
  sftp: { host: '', port: 22, username: '', remoteDir: '/' },
  autoSend: false,
  retryCount: 3,
  retryMinutes: 5,
});
export const ediSettingsOf = (state: DepotState, carrier: string): EdiCarrierSettings =>
  (state.ediSettings || []).find((s) => s.carrier === carrier) || defaultEdiSettings(carrier);

// Thiết lập SFTP đủ để gửi chưa (mật khẩu kiểm ở máy chủ)
export const sftpReady = (s: EdiCarrierSettings) => Boolean(s.sftp.host && s.sftp.username && s.sftp.remoteDir);

// DỰNG NỘI DUNG FILE giờ `stamp` (hàm thuần — app + máy chủ Edge Function dùng chung, DEC-240):
//   các lượt trước giờ file, chưa nằm trong file nào (usedKeys), không quá EDI_LOOKBACK_HOURS; xếp theo giờ thật
export function buildEdiFileForHour(state: DepotState, cfg: CodecoConfig, stamp: Date, usedKeys: Iterable<string>) {
  const used = new Set(usedKeys);
  const events = codecoEvents(state, { from: new Date(stamp.getTime() - EDI_LOOKBACK_HOURS * HOUR), to: stamp }, cfg)
    .filter((e) => !used.has(e.key))
    .sort((a, b) => a.at.localeCompare(b.at));
  const file = buildCodecoFile(events, stamp, cfg);
  const skippedKeys = new Set(file.skipped.map((x) => x.event.key));
  return { ...file, eventKeys: events.filter((e) => !skippedKeys.has(e.key)).map((e) => e.key) };
}

// TẠO FILE của giờ `stamp` (làm tròn về đầu giờ) — bấm tay ở app; máy chủ tự tạo lúc xx:00 khi bật tự động gửi
export function createEdiFile(state: DepotState, input: { cfg: CodecoConfig; stamp: Date }): DepotState {
  assertPermission(state, 'EDI_MANAGE', 'chỉ Admin / Văn phòng / Quản lý được tạo file EDI.');
  const stamp = hourStart(input.stamp);
  if (stamp.getTime() > Date.now()) throw new Error('Chưa tới giờ của file này.');
  const files = (state.ediFiles || []).filter((f) => f.carrier === input.cfg.partnerCode);
  const name = buildCodecoFile([], stamp, input.cfg).fileName;
  if (files.some((f) => f.fileName === name)) throw new Error(`File ${name} đã tạo rồi.`);
  const file = buildEdiFileForHour(state, input.cfg, stamp, files.flatMap((f) => f.eventKeys));
  if (file.empty) throw new Error(`Giờ ${name.replace('.txt', '')} không có lượt nào cần gửi — không tạo file (DEC-232).`);
  const row: EdiFile = {
    id: newId('edi'),
    carrier: input.cfg.partnerCode,
    fileName: file.fileName,
    stamp: stamp.toISOString(),
    createdAt: nowIso(),
    createdBy: state.currentUser.fullName,
    content: file.content,
    count: file.count,
    eventKeys: file.eventKeys,
    status: 'PENDING',
    attempts: [],
  };
  return appendAudit({ ...state, ediFiles: [row, ...(state.ediFiles || [])] }, 'EDI_FILE_CREATE', 'EDI', row.fileName, `Tạo file EDI ${row.fileName} (${row.count} tin) — hãng ${row.carrier}`);
}

const patchFile = (state: DepotState, id: string, p: Partial<EdiFile>): DepotState => ({
  ...state,
  ediFiles: (state.ediFiles || []).map((f) => (f.id === id ? { ...f, ...p } : f)),
});
const findFile = (state: DepotState, id: string) => {
  const f = (state.ediFiles || []).find((x) => x.id === id);
  if (!f) throw new Error('Không tìm thấy file EDI.');
  return f;
};

// GỬI LẠI (bấm tay): file LỖI / CHỜ GỬI → về hàng chờ gửi; file ĐÃ GỬI bắt buộc xác nhận + lý do
export function requestEdiResend(state: DepotState, input: { fileId: string; reason?: string; confirmDuplicate?: boolean }): DepotState {
  assertPermission(state, 'EDI_MANAGE', 'chỉ Admin / Văn phòng / Quản lý được gửi lại file EDI.');
  const f = findFile(state, input.fileId);
  if (f.status === 'SENDING') throw new Error(`File ${f.fileName} đang gửi — chờ kết quả.`);
  const reason = (input.reason || '').trim();
  if (f.status === 'SENT') {
    if (!input.confirmDuplicate) throw new Error(`File ${f.fileName} đã gửi thành công — gửi lại Maersk sẽ nhận trùng tin. Phải xác nhận.`);
    if (!reason) throw new Error('Gửi lại file đã gửi thành công: bắt buộc nhập lý do.');
  }
  const next = patchFile(state, f.id, {
    status: 'PENDING',
    attempts: [...f.attempts, { at: nowIso(), by: state.currentUser.fullName, ok: false, manual: true, reason: reason || undefined, error: 'Yêu cầu gửi lại' }],
  });
  return appendAudit(next, 'EDI_FILE_RESEND', 'EDI', f.fileName, `Yêu cầu gửi lại ${f.fileName}${reason ? ` — Lý do: ${reason}` : ''}`);
}

// KẾT QUẢ GỬI (máy chủ ghi): thành công → ĐÃ GỬI; lỗi → còn lượt thử lại thì CHỜ GỬI, hết lượt → LỖI
export function recordEdiSendResult(state: DepotState, input: { fileId: string; ok: boolean; error?: string; at?: string; by?: string }): DepotState {
  const f = findFile(state, input.fileId);
  const at = input.at || nowIso();
  const attempts = [...f.attempts, { at, by: input.by || 'Tự động', ok: input.ok, error: input.ok ? undefined : input.error || 'Lỗi không rõ' }];
  if (input.ok) return patchFile(state, f.id, { status: 'SENT', sentAt: at, attempts });
  const s = ediSettingsOf(state, f.carrier);
  const autoFails = attempts.slice(attempts.map((a) => a.manual).lastIndexOf(true) + 1).filter((a) => !a.ok).length; // lỗi kể từ lần bấm gửi lại gần nhất
  return patchFile(state, f.id, { status: autoFails > s.retryCount ? 'FAILED' : 'PENDING', attempts });
}

// Số file LỖI (số đỏ trên menu EDI)
export const ediFailedCount = (state: DepotState) => (state.ediFiles || []).filter((f) => f.status === 'FAILED').length;

// THIẾT LẬP SFTP (chỉ Admin) — KHÔNG có ô mật khẩu: mật khẩu / khóa chỉ ở supabase secrets
export function updateEdiSftp(state: DepotState, input: { carrier: string; host: string; port: number; username: string; remoteDir: string }): DepotState {
  assertAdmin(state);
  const host = input.host.trim();
  const username = input.username.trim();
  const remoteDir = input.remoteDir.trim() || '/';
  const port = Number(input.port);
  if (!host) throw new Error('Nhập địa chỉ máy chủ SFTP.');
  if (/\s/.test(host) || /^[a-z]+:\/\//i.test(host)) throw new Error('Địa chỉ máy chủ chỉ gồm tên miền hoặc IP (không có sftp://, không dấu cách).');
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Cổng SFTP phải là số 1 → 65535.');
  if (!username) throw new Error('Nhập tài khoản SFTP.');
  if (!remoteDir.startsWith('/')) throw new Error('Thư mục đích phải bắt đầu bằng "/".');
  return saveSettings(state, input.carrier, { sftp: { host, port, username, remoteDir } }, `Cập nhật SFTP hãng ${input.carrier}: ${username}@${host}:${port}${remoteDir}`);
}

// TỰ ĐỘNG GỬI (chỉ Admin): bật / tắt + số lần thử lại + khoảng cách
export function updateEdiAutoSend(state: DepotState, input: { carrier: string; autoSend: boolean; retryCount: number; retryMinutes: number }): DepotState {
  assertAdmin(state);
  const retryCount = Number(input.retryCount);
  const retryMinutes = Number(input.retryMinutes);
  if (!Number.isInteger(retryCount) || retryCount < 0 || retryCount > 10) throw new Error('Số lần tự thử lại: 0 → 10.');
  if (!Number.isInteger(retryMinutes) || retryMinutes < 1 || retryMinutes > 60) throw new Error('Thử lại cách nhau: 1 → 60 phút.');
  const cur = ediSettingsOf(state, input.carrier);
  if (input.autoSend && !sftpReady(cur)) throw new Error('Chưa thiết lập SFTP — vào tab Thiết lập SFTP trước khi bật tự động gửi.');
  return saveSettings(state, input.carrier, { autoSend: input.autoSend, retryCount, retryMinutes },
    `${input.autoSend ? 'BẬT' : 'TẮT'} tự động gửi EDI hãng ${input.carrier} (thử lại ${retryCount} lần, cách ${retryMinutes} phút)`);
}

function saveSettings(state: DepotState, carrier: string, p: Partial<EdiCarrierSettings>, text: string): DepotState {
  const cur = ediSettingsOf(state, carrier);
  const next: EdiCarrierSettings = { ...cur, ...p, updatedBy: state.currentUser.fullName, updatedAt: nowIso() };
  const list = (state.ediSettings || []).filter((s) => s.carrier !== carrier);
  return appendAudit({ ...state, ediSettings: [...list, next] }, 'EDI_SETTINGS', 'EDI', carrier, text);
}
