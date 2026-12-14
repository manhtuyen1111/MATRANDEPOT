// ============================================================================
// Edge Function edi-send — DEC-240 (giai đoạn 2): TẠO + GỬI file EDI CODECO lên SFTP hãng tàu.
//   • action "tick" (pg_cron mỗi 5 phút, khóa service_role):
//       1. Bật tự động gửi + đã qua xx:00 mà chưa có file giờ đó → dựng file (bundle CODECO của app) + lưu (edi_system_create_file).
//          Giờ không có lượt → không tạo (DEC-232).
//       2. Lấy file đến lượt gửi (edi_claim_due — CHỜ GỬI, hết thời gian chờ thử lại) → upload SFTP → edi_record_result.
//   • action "test" (Admin bấm Thử kết nối): kết nối SFTP + liệt kê thư mục đích, không ghi gì.
//   Mật khẩu / khóa SFTP CHỈ ở supabase secrets: EDI_MSK_SFTP_PASSWORD hoặc EDI_MSK_SFTP_KEY (không bao giờ vào database).
//   codeco.bundle.js là file TỰ SINH (npm run build:edge) — không sửa tay.
// ============================================================================
import SftpClient from 'npm:ssh2-sftp-client@11.0.0';
import { Buffer } from 'node:buffer';
import { json, serviceClient } from '../_shared/auth.ts';
import { buildHourlyFile, hourStart, MAERSK_CODECO } from './codeco.bundle.js';

const CARRIER = MAERSK_CODECO.partnerCode;
type Settings = { sftp_host: string; sftp_port: number; sftp_username: string; sftp_remote_dir: string; auto_send: boolean; auto_create?: boolean };

async function connect(s: Settings) {
  const password = Deno.env.get(`EDI_${CARRIER}_SFTP_PASSWORD`) || undefined;
  const privateKey = Deno.env.get(`EDI_${CARRIER}_SFTP_KEY`) || undefined;
  if (!password && !privateKey) throw new Error(`Chưa có mật khẩu / khóa SFTP trong secrets (EDI_${CARRIER}_SFTP_PASSWORD hoặc EDI_${CARRIER}_SFTP_KEY).`);
  const sftp = new SftpClient();
  await sftp.connect({ host: s.sftp_host, port: s.sftp_port, username: s.sftp_username, password, privateKey, readyTimeout: 20000 });
  return sftp;
}
const remotePath = (s: Settings, name: string) => `${s.sftp_remote_dir.replace(/\/+$/, '')}/${name}`;

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'Chỉ nhận POST.' }, 405);
  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const isService = Boolean(token) && token === Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const body = await req.json().catch(() => ({}));
  const action = String(body.action || 'tick');
  const admin = serviceClient();

  const { data: settings } = await admin.from('edi_settings').select('*').eq('carrier', CARRIER).maybeSingle<Settings>();

  // ---- Thử kết nối: chỉ Admin (JWT người dùng)
  if (action === 'test') {
    if (!token) return json({ error: 'Chưa đăng nhập.' }, 401);
    const { data: user } = await admin.auth.getUser(token);
    const { data: roles } = await admin.from('staff_roles').select('role').eq('staff_id', user.user?.id || '');
    if (!isService && !(roles || []).some((r: { role: string }) => r.role === 'ADMIN')) return json({ error: 'Chỉ Admin được thử kết nối SFTP.' }, 403);
    if (!settings?.sftp_host || !settings.sftp_username) return json({ error: 'Chưa thiết lập SFTP.' }, 400);
    try {
      const sftp = await connect(settings);
      const list = await sftp.list(settings.sftp_remote_dir);
      await sftp.end();
      return json({ ok: true, files: list.length });
    } catch (e) {
      return json({ ok: false, error: e instanceof Error ? e.message : String(e) }, 200);
    }
  }

  // ---- Lịch chạy: chỉ khóa service_role
  if (!isService) return json({ error: 'Không đủ quyền.' }, 403);
  const report: Record<string, unknown> = {};

  // 1. Tự tạo file giờ vừa qua (đúng xx:00) — DEC-247: khi Tự động TẠO hoặc Tự động GỬI bật.
  //    File giờ này đã có → bỏ qua; chỉ dựng trong 15 phút đầu giờ (3 lượt chạy — đủ thử lại khi lỗi mạng). Lượt nhập muộn vào file giờ sau.
  const stamp = hourStart(new Date());
  const { count: haveFile } = await admin.from('edi_files').select('id', { count: 'exact', head: true }).eq('carrier', CARRIER).eq('stamp', stamp.toISOString());
  const early = Date.now() - stamp.getTime() < 15 * 60e3;
  if ((settings?.auto_send || settings?.auto_create) && !haveFile && early) {
    const { data: used } = await admin.from('edi_files').select('event_keys').eq('carrier', CARRIER).gte('stamp', new Date(stamp.getTime() - 31 * 24 * 3600e3).toISOString()) // DEC-244 B: phủ hết 30 ngày gom lượt chưa gửi
      .limit(100000);
    const file = await buildHourlyFile(admin, stamp, (used || []).flatMap((r: { event_keys: string[] }) => r.event_keys));
    if (!file.empty) {
      const { error } = await admin.rpc('edi_system_create_file', {
        p_carrier: CARRIER, p_file_name: file.fileName, p_stamp: stamp.toISOString(), p_content: file.content, p_count: file.count, p_event_keys: file.eventKeys,
      });
      report.created = error ? `bỏ qua: ${error.message}` : file.fileName; // đã tạo rồi → bỏ qua (chạy lại trong cùng giờ)
    }
  }

  // 2. Gửi các file đến lượt
  const { data: due, error: claimErr } = await admin.rpc('edi_claim_due', { p_carrier: CARRIER });
  if (claimErr) return json({ error: claimErr.message }, 500);
  const files = (due || []) as { id: string; file_name: string; content: string }[];
  report.sent = [];
  if (files.length) {
    let sftp: Awaited<ReturnType<typeof connect>> | null = null;
    let connErr = '';
    try {
      if (!settings?.sftp_host) throw new Error('Chưa thiết lập SFTP.');
      sftp = await connect(settings);
    } catch (e) {
      connErr = e instanceof Error ? e.message : String(e);
    }
    for (const f of files) {
      let ok = false;
      let err = connErr;
      if (sftp) {
        try {
          await sftp.put(Buffer.from(f.content, 'utf8'), remotePath(settings!, f.file_name));
          ok = true;
        } catch (e) {
          err = e instanceof Error ? e.message : String(e);
        }
      }
      await admin.rpc('edi_record_result', { p_id: f.id, p_ok: ok, p_error: ok ? null : err });
      (report.sent as unknown[]).push({ file: f.file_name, ok, error: ok ? undefined : err });
    }
    if (sftp) await sftp.end().catch(() => undefined);
  }
  return json(report);
});
