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
// DEC-244 B: lượt chưa gửi luôn được gom vào file sau, tối đa 30 ngày (trước: 48 giờ — giám định sau / bổ sung mã muộn bị mất lượt)
export const EDI_LOOKBACK_HOURS = 30 * 24;
export const EDI_STUCK_HOURS = 2; // DEC-244 B: lượt quá 2 giờ chưa vào file nào → cảnh báo ở Điều hành → EDI Maersk
const HOUR = 3600 * 1000;
export const hourStart = (d: Date) => new Date(Math.floor(d.getTime() / HOUR) * HOUR);

export const defaultEdiSettings = (carrier: string): EdiCarrierSettings => ({
  carrier,
  sftp: { host: '', port: 22, username: '', remoteDir: '/' },
  autoSend: false,
  autoCreate: false,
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
    .filter((e) => !e.requires || used.has(e.requires)) // DEC-244 C: lượt bù chỉ khi lượt gốc đã vào file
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

// DEC-244 B: LƯỢT CHỜ GỬI QUÁ 2 GIỜ — có ra / vào cổng mà sau 2 giờ vẫn chưa nằm trong file nào
//   (thiếu dữ liệu: giám định sau, mã sale, mã cảng đến, mã size / type…; hoặc chưa tạo file giờ đó). Kèm lý do để người xử lý.
export function stuckEdiEvents(state: DepotState, cfg: CodecoConfig, now = new Date()) {
  const used = new Set((state.ediFiles || []).filter((f) => f.carrier === cfg.partnerCode).flatMap((f) => f.eventKeys));
  const to = new Date(now.getTime() - EDI_STUCK_HOURS * HOUR);
  const events = codecoEvents(state, { from: new Date(now.getTime() - EDI_LOOKBACK_HOURS * HOUR), to }, cfg)
    .filter((e) => !used.has(e.key) && (!e.requires || used.has(e.requires)));
  const { skipped } = buildCodecoFile(events, hourStart(now), cfg);
  const why = new Map(skipped.map((x) => [x.event.key, x.reason]));
  return events.map((e) => ({ event: e, reason: why.get(e.key) || 'Chưa có file giờ chứa lượt này (chưa tạo file / chưa bật tự động gửi)' }));
}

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

// DEC-247: TỰ ĐỘNG TẠO FILE (không gửi) — chỉ Admin. Máy chủ tạo file mỗi giờ khi Tự động tạo HOẶC Tự động gửi bật;
//   file tạo khi Tự động gửi TẮT nằm ở "chờ bấm Gửi" (DEC-244 D). Không cần SFTP.
export function updateEdiAutoCreate(state: DepotState, input: { carrier: string; autoCreate: boolean }): DepotState {
  assertAdmin(state);
  return saveSettings(state, input.carrier, { autoCreate: Boolean(input.autoCreate) },
    `${input.autoCreate ? 'BẬT' : 'TẮT'} tự động tạo file EDI hãng ${input.carrier} (không gửi)`);
}
// Máy chủ có tự tạo file mỗi giờ không
export const ediCreatesHourly = (s: EdiCarrierSettings) => Boolean(s.autoSend || s.autoCreate);

function saveSettings(state: DepotState, carrier: string, p: Partial<EdiCarrierSettings>, text: string): DepotState {
  const cur = ediSettingsOf(state, carrier);
  const next: EdiCarrierSettings = { ...cur, ...p, updatedBy: state.currentUser.fullName, updatedAt: nowIso() };
  const list = (state.ediSettings || []).filter((s) => s.carrier !== carrier);
  return appendAudit({ ...state, ediSettings: [...list, next] }, 'EDI_SETTINGS', 'EDI', carrier, text);
}

// DEC-244 D: file CHỜ GỬI không tự gửi khi TỰ ĐỘNG GỬI đang TẮT và chưa ai bấm Gửi (máy chủ: edi_claim_due)
export const ediWaitsForClick = (f: EdiFile, s: EdiCarrierSettings) =>
  f.status === 'PENDING' && !s.autoSend && !f.attempts.some((a) => a.manual);

// DEC-244 E: ĐỐI CHIẾU — mọi lượt ra / vào cổng của hãng trong khoảng thời gian, kèm tình trạng gửi:
//   SENT = nằm trong file ĐÃ GỬI · IN_FILE = trong file chưa gửi được (CHỜ GỬI / ĐANG GỬI / LỖI) · NOT_IN_FILE = chưa vào file nào (kèm lý do)
export type EdiReconcileStatus = 'SENT' | 'IN_FILE' | 'NOT_IN_FILE';
export const EDI_RECONCILE_LABELS: Record<EdiReconcileStatus, string> = { SENT: 'ĐÃ GỬI', IN_FILE: 'TRONG FILE — CHƯA GỬI', NOT_IN_FILE: 'CHƯA VÀO FILE' };
export function ediReconcile(state: DepotState, cfg: CodecoConfig, range: { from: Date; to: Date }) {
  const files = (state.ediFiles || []).filter((f) => f.carrier === cfg.partnerCode);
  const fileOf = new Map<string, EdiFile>();
  for (const f of files) for (const k of f.eventKeys) if (!fileOf.has(k) || f.status === 'SENT') fileOf.set(k, f);
  const events = codecoEvents(state, range, cfg).filter((e) => !e.requires || fileOf.has(e.requires));
  const { skipped } = buildCodecoFile(events.filter((e) => !fileOf.has(e.key)), hourStart(range.to), cfg);
  const why = new Map(skipped.map((x) => [x.event.key, x.reason]));
  return events.map((e) => {
    const f = fileOf.get(e.key);
    const status: EdiReconcileStatus = !f ? 'NOT_IN_FILE' : f.status === 'SENT' ? 'SENT' : 'IN_FILE';
    const note = !f ? why.get(e.key) || 'Chờ file giờ kế tiếp' : f.status === 'SENT' ? '' : `File ${f.fileName}: ${EDI_STATUS_LABELS[f.status]}`;
    return { event: e, status, file: f, note };
  });
}
