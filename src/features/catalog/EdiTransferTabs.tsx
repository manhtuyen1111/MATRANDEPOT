import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Clock, Download, Loader2, PlugZap, RefreshCw, RotateCcw, Send, TriangleAlert, XCircle } from 'lucide-react';
import type { DepotState } from '../../services/depotStore';
import type { EdiFile, EdiFileStatus } from '../../types/depot';
import { can } from '../../services/permissions';
import { formatDateTime, parseDateTime, quickRange } from '../../services/datetime';
import { MAERSK_CODECO } from '../../services/carriers/maersk/config';
import { EDI_LOOKBACK_HOURS, EDI_STATUS_LABELS, ediSettingsOf, ediWaitsForClick, hourStart, recordEdiSendResult, sftpReady } from '../../services/ediTransfer';
import { createEdiFile, requestEdiResend, updateEdiAutoSend, updateEdiSftp } from '../../services/api';
import { ediStateFor, ediTransferRemote, loadEdiTransfer } from '../../services/remote/ediSource';
import { callEdgeFunction } from '../../services/remote/edge';
import { isSupabaseConfigured } from '../../lib/env';
import { DateRangeFilter, DetailDrawer, Feedback, inputCls, labelCls, Pager, primaryBtn, secondaryBtn, usePageSize } from '../../components/shared';

// ============================================================================
// DEC-240: Cài đặt chung → EDI hãng tàu — 3 tab mới: DANH SÁCH FILE | THIẾT LẬP SFTP | TỰ ĐỘNG GỬI.
//   Nghiệp vụ ở services/ediTransfer.ts. Upload SFTP chạy ở máy chủ (giai đoạn 2) — mật khẩu chỉ ở supabase secrets.
// ============================================================================
const CFG = MAERSK_CODECO;
const STATUS_TONE: Record<EdiFileStatus, string> = {
  PENDING: 'bg-warn-bg text-ink',
  SENDING: 'bg-navy-50 text-navy-700',
  SENT: 'bg-success-bg text-success-fg',
  FAILED: 'bg-danger-bg text-danger-fg',
};
// 2026-12-14: thẻ tổng hợp — vạch trái + ô biểu tượng + số theo màu trạng thái (token)
const STATUS_CARD: Record<EdiFileStatus, { bar: string; tile: string; num: string; ring: string }> = {
  PENDING: { bar: 'bg-pending', tile: 'bg-warn-bg text-ink', num: 'text-ink', ring: 'border-pending ring-pending/40' },
  SENDING: { bar: 'bg-navy-700', tile: 'bg-navy-50 text-navy-700', num: 'text-navy-700', ring: 'border-navy-700 ring-navy-700/30' },
  SENT: { bar: 'bg-success-fg', tile: 'bg-success-bg text-success-fg', num: 'text-success-fg', ring: 'border-success-fg ring-success-fg/30' },
  FAILED: { bar: 'bg-danger-fg', tile: 'bg-danger-bg text-danger-fg', num: 'text-danger-fg', ring: 'border-danger-fg ring-danger-fg/30' },
};
const StatusIcon: React.FC<{ s: EdiFileStatus }> = ({ s }) =>
  s === 'SENT' ? <CheckCircle2 className="h-3.5 w-3.5" /> : s === 'FAILED' ? <XCircle className="h-3.5 w-3.5" /> : s === 'SENDING' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Clock className="h-3.5 w-3.5" />;
export const EdiStatusBadge: React.FC<{ s: EdiFileStatus }> = ({ s }) => (
  <span className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-bold ${STATUS_TONE[s]}`} data-testid={`edi-status-${s}`}>
    <StatusIcon s={s} />{EDI_STATUS_LABELS[s]}
  </span>
);

const download = (f: EdiFile) => {
  const url = URL.createObjectURL(new Blob([f.content], { type: 'text/plain;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = f.fileName;
  a.click();
  URL.revokeObjectURL(url);
};

// ---------------------------------------------------------------- DANH SÁCH FILE
export const EdiFilesTab: React.FC<{ state: DepotState; onUpdateState: (s: DepotState) => void }> = ({ state, onUpdateState }) => {
  const [range, setRange] = useState(() => quickRange('TODAY'));
  const [status, setStatus] = useState<'ALL' | EdiFileStatus>('ALL');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = usePageSize('edi-files', 20);
  const [openId, setOpenId] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const settings = ediSettingsOf(state, CFG.partnerCode);
  const canManage = can(state.currentUser, 'EDI_MANAGE');
  // Database: tải danh sách file + thiết lập khi mở màn / bấm Làm mới (Demo: dữ liệu đang có)
  const [loading, setLoading] = useState(false);
  const refresh = () => {
    if (!ediTransferRemote()) return;
    setLoading(true);
    loadEdiTransfer(state).then(onUpdateState).catch((e) => setError(e instanceof Error ? e.message : 'Không tải được')).finally(() => setLoading(false));
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(refresh, []);

  const rows = useMemo(() => {
    const from = parseDateTime(range.dateFrom)?.getTime() ?? 0;
    const to = parseDateTime(range.dateTo, 'end')?.getTime() ?? Infinity;
    return (state.ediFiles || [])
      .filter((f) => f.carrier === CFG.partnerCode)
      .filter((f) => { const t = new Date(f.createdAt).getTime(); return t >= from && t <= to; })
      .filter((f) => status === 'ALL' || f.status === status)
      .sort((a, b) => b.stamp.localeCompare(a.stamp));
  }, [state.ediFiles, range, status]);
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const cur = Math.min(page, pages);
  const opened = (state.ediFiles || []).find((f) => f.id === openId);
  const counts = (state.ediFiles || []).reduce((m, f) => ({ ...m, [f.status]: (m[f.status] || 0) + 1 }), {} as Partial<Record<EdiFileStatus, number>>);

  const run = (fn: () => DepotState, msg: string) => {
    setError(null); setSuccess(null);
    try { onUpdateState(fn()); setSuccess(msg); return true; } catch (e) { setError(e instanceof Error ? e.message : 'Không thực hiện được'); return false; }
  };
  // DEC-244: dựng file từ ĐỦ dữ liệu 30 ngày (database: tải riêng — dữ liệu đang mở trên màn không đủ); chỉ ghi thêm file vào state
  const createNow = async () => {
    const stamp = hourStart(new Date());
    setError(null); setSuccess(null);
    try {
      const data = await ediStateFor(state, { from: new Date(stamp.getTime() - EDI_LOOKBACK_HOURS * 3600e3), to: stamp });
      const src = data === state ? state : { ...data, ediFiles: state.ediFiles, ediSettings: state.ediSettings, currentUser: state.currentUser };
      run(() => { const next = createEdiFile(src, { cfg: CFG, stamp }); return data === state ? next : { ...state, ediFiles: next.ediFiles }; },
        `Đã tạo file ${formatDateTime(stamp).slice(0, 16).replace(/[/: ]/g, '')}…${settings.autoSend ? '' : ' — Tự động gửi đang TẮT: mở file, bấm Gửi để gửi Maersk.'}`);
    } catch (e) { setError(e instanceof Error ? e.message : 'Không tải được dữ liệu'); }
  };

  const resend = (f: EdiFile) => {
    if (f.status === 'SENT') {
      if (!window.confirm(`File ${f.fileName} ĐÃ GỬI thành công. Gửi lại thì Maersk sẽ nhận TRÙNG tin. Tiếp tục?`)) return;
      if (run(() => requestEdiResend(state, { fileId: f.id, confirmDuplicate: true, reason }), `Đã đưa ${f.fileName} vào hàng chờ gửi lại.`)) setReason('');
    } else run(() => requestEdiResend(state, { fileId: f.id }), `Đã đưa ${f.fileName} vào hàng chờ gửi lại.`);
  };
  return (
    <div className="space-y-3" data-testid="edi-files">
      <Feedback error={error} success={success} onClose={() => (setError(null), setSuccess(null))} />
      {/* 2026-12-14: 4 thẻ tổng hợp trạng thái (bấm = lọc) + tình trạng tự động gửi. Cảnh báo "quá 2 giờ" bỏ — kiểm ở tab Đối chiếu */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5" data-testid="edi-summary">
        {(['PENDING', 'SENDING', 'SENT', 'FAILED'] as EdiFileStatus[]).map((s) => {
          const t = STATUS_CARD[s];
          const on = status === s;
          return (
            <button key={s} type="button" onClick={() => { setStatus(on ? 'ALL' : s); setPage(1); }} aria-pressed={on} data-testid={`edi-card-${s}`}
              className={`group relative flex items-center gap-3 overflow-hidden rounded-xl border bg-white px-4 py-3 text-left transition hover:shadow-sm ${on ? `${t.ring} ring-2` : 'border-line hover:border-line-strong'}`}>
              <span className={`absolute inset-y-0 left-0 w-1 ${t.bar}`} aria-hidden />
              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${t.tile}`}><StatusIcon s={s} /></span>
              <span className="min-w-0">
                <span className="block text-[11px] font-semibold uppercase tracking-wide text-ink-muted">{EDI_STATUS_LABELS[s]}</span>
                <span className={`block font-mono text-2xl font-bold leading-tight ${(counts[s] || 0) > 0 ? t.num : 'text-ink-muted'}`}>{counts[s] || 0}</span>
              </span>
              {on && <span className="ml-auto text-[10px] font-semibold uppercase text-ink-muted">đang lọc</span>}
            </button>
          );
        })}
        <div className={`col-span-2 flex items-center gap-3 rounded-xl border px-4 py-3 lg:col-span-1 ${settings.autoSend ? 'border-success-fg/30 bg-success-bg' : 'border-line bg-canvas'}`} data-testid="edi-auto-state">
          <span className="relative flex h-3 w-3 shrink-0">
            {settings.autoSend && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success-fg/40" />}
            <span className={`relative inline-flex h-3 w-3 rounded-full ${settings.autoSend ? 'bg-success-fg' : 'bg-line-strong'}`} />
          </span>
          <span className="min-w-0">
            <span className="block text-[11px] font-semibold uppercase tracking-wide text-ink-muted">Tự động gửi</span>
            <span className={`block text-sm font-bold ${settings.autoSend ? 'text-success-fg' : 'text-ink-muted'}`}>{settings.autoSend ? 'Đang bật · mỗi giờ xx:00' : 'Tắt · bấm Gửi từng file'}</span>
          </span>
        </div>
      </div>
      <div className="flex flex-wrap items-end gap-2 rounded-lg border border-line bg-white p-3">
        <DateRangeFilter label="Thời gian tạo" value={range} onChange={(r) => { setRange(r); setPage(1); }} />
        <label>
          <span className={labelCls}>Trạng thái</span>
          <select value={status} onChange={(e) => { setStatus(e.target.value as 'ALL' | EdiFileStatus); setPage(1); }} className={inputCls}>
            <option value="ALL">Tất cả</option>
            {(Object.keys(EDI_STATUS_LABELS) as EdiFileStatus[]).map((s) => <option key={s} value={s}>{EDI_STATUS_LABELS[s]}</option>)}
          </select>
        </label>
        {ediTransferRemote() && <button type="button" onClick={refresh} disabled={loading} className={`${secondaryBtn} ml-auto`}><RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />Làm mới</button>}
        {canManage && <button type="button" onClick={createNow} className={`${primaryBtn} ${ediTransferRemote() ? '' : 'ml-auto'}`}><Send className="h-3.5 w-3.5" />Tạo file giờ {formatDateTime(hourStart(new Date())).slice(11, 16)}</button>}
      </div>
      <div className="overflow-x-auto rounded-lg border border-line bg-white">
        <table className="data-table w-full whitespace-nowrap text-left text-xs">
          <thead className="border-b border-line bg-canvas text-[11px] uppercase text-ink-muted">
            <tr>
              <th className="px-3 py-2">Tên file</th>
              <th className="px-3 py-2">Giờ file</th>
              <th className="px-3 py-2">Thời gian tạo</th>
              <th className="px-3 py-2 text-right">Số tin</th>
              <th className="px-3 py-2">Trạng thái</th>
              <th className="px-3 py-2 text-right">Số lần gửi</th>
              <th className="px-3 py-2">Thời gian gửi xong</th>
              <th className="px-3 py-2">Lỗi gần nhất</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.slice((cur - 1) * pageSize, cur * pageSize).map((f) => {
              const lastErr = [...f.attempts].reverse().find((a) => !a.ok && !a.manual)?.error;
              return (
                <tr key={f.id} onClick={() => setOpenId(f.id)} className="cursor-pointer hover:bg-canvas" data-testid="edi-file-row">
                  <td className="px-3 py-2 font-mono font-bold">{f.fileName}</td>
                  <td className="px-3 py-2 font-mono">{formatDateTime(f.stamp)}</td>
                  <td className="px-3 py-2 font-mono">{formatDateTime(f.createdAt)}</td>
                  <td className="px-3 py-2 text-right font-mono">{f.count}</td>
                  <td className="px-3 py-2"><EdiStatusBadge s={f.status} />{ediWaitsForClick(f, settings) && <span className="ml-1 text-[11px] text-ink-muted">chờ bấm Gửi</span>}</td>
                  <td className="px-3 py-2 text-right font-mono">{f.attempts.filter((a) => !a.manual).length}</td>
                  <td className="px-3 py-2 font-mono">{f.sentAt ? formatDateTime(f.sentAt) : '-'}</td>
                  <td className="px-3 py-2 text-danger-fg">{lastErr || ''}</td>
                </tr>
              );
            })}
            {!rows.length && <tr><td colSpan={8} className="px-3 py-8 text-center text-ink-muted">Chưa có file nào trong khoảng thời gian này.</td></tr>}
          </tbody>
        </table>
      </div>
      <Pager page={cur} pageCount={pages} total={rows.length} onPage={setPage} pageSize={pageSize} onPageSize={(n) => { setPageSize(n); setPage(1); }} />

      <DetailDrawer open={Boolean(opened)} title={opened ? `File ${opened.fileName}` : ''} onClose={() => setOpenId(null)} wide
        actions={opened && (
          <>
            <button type="button" onClick={() => download(opened)} className={secondaryBtn}><Download className="h-3.5 w-3.5" />Tải file</button>
            {canManage && opened.status !== 'SENDING' && <button type="button" onClick={() => resend(opened)} className={primaryBtn} data-testid="edi-resend"><RotateCcw className="h-3.5 w-3.5" />{ediWaitsForClick(opened, settings) ? 'Gửi' : 'Gửi lại'}</button>}
          </>
        )}>
        {opened && (
          <div className="space-y-3 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <EdiStatusBadge s={opened.status} />
              <span>{opened.count} tin • tạo {formatDateTime(opened.createdAt)} bởi {opened.createdBy}</span>
            </div>
            {opened.status === 'SENT' && canManage && (
              <label className="block">
                <span className={labelCls}>Lý do gửi lại (bắt buộc với file đã gửi thành công)</span>
                <input value={reason} onChange={(e) => setReason(e.target.value)} className={inputCls} placeholder="VD: Maersk báo chưa nhận file" />
              </label>
            )}
            {/* Theo dõi gửi: từng lần gửi / thử lại / bấm gửi lại */}
            <div>
              <p className="mb-1 font-bold text-ink">Theo dõi gửi</p>
              <ol className="space-y-1" data-testid="edi-attempts">
                {opened.attempts.map((a, i) => (
                  <li key={i} className="flex items-center gap-2">
                    {a.manual ? <RotateCcw className="h-3.5 w-3.5 text-navy-700" /> : a.ok ? <CheckCircle2 className="h-3.5 w-3.5 text-success-fg" /> : <XCircle className="h-3.5 w-3.5 text-danger-fg" />}
                    <span className="font-mono">{formatDateTime(a.at)}</span>
                    <span>{a.manual ? `Gửi lại (bấm tay)${a.reason ? ` — ${a.reason}` : ''}` : a.ok ? 'Gửi thành công' : `Lỗi: ${a.error}`}</span>
                    <span className="ml-auto text-ink-muted">{a.by}</span>
                  </li>
                ))}
                {!opened.attempts.length && <li className="text-ink-muted">Chưa gửi lần nào — chờ máy chủ gửi.</li>}
              </ol>
            </div>
            {/* DEMO: chưa có máy chủ gửi → giả lập kết quả để thử luồng trạng thái */}
            {!isSupabaseConfigured && canManage && opened.status !== 'SENT' && (
              <div className="flex items-center gap-2 rounded-md border border-dashed border-line-strong p-2" data-testid="edi-demo-sim">
                <span className="text-[11px] font-bold text-ink-muted">DEMO — giả lập kết quả gửi:</span>
                <button type="button" className={secondaryBtn} onClick={() => run(() => recordEdiSendResult(state, { fileId: opened.id, ok: true }), 'Giả lập: gửi thành công.')}>Gửi OK</button>
                <button type="button" className={secondaryBtn} onClick={() => run(() => recordEdiSendResult(state, { fileId: opened.id, ok: false, error: 'Không kết nối được SFTP (giả lập)' }), 'Giả lập: gửi lỗi.')}>Gửi lỗi</button>
              </div>
            )}
            <div>
              <p className="mb-1 font-bold text-ink">Nội dung file</p>
              <pre className="max-h-80 overflow-auto rounded-md border border-line bg-canvas p-2 font-mono text-[11px] leading-snug">{opened.content}</pre>
            </div>
          </div>
        )}
      </DetailDrawer>
    </div>
  );
};

// ---------------------------------------------------------------- THIẾT LẬP SFTP
export const EdiSftpTab: React.FC<{ state: DepotState; onUpdateState: (s: DepotState) => void }> = ({ state, onUpdateState }) => {
  const cur = ediSettingsOf(state, CFG.partnerCode);
  const isAdmin = state.currentUser.roles.includes('ADMIN');
  const [f, setF] = useState({ host: cur.sftp.host, port: String(cur.sftp.port), username: cur.sftp.username, remoteDir: cur.sftp.remoteDir });
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const test = () => {
    setError(null); setSuccess(null); setTesting(true);
    callEdgeFunction<{ ok: boolean; error?: string; files?: number }>('edi-send', { action: 'test' })
      .then((r) => (r.ok ? setSuccess(`Kết nối SFTP thành công — thư mục đích có ${r.files} file.`) : setError(`Không kết nối được SFTP: ${r.error}`)))
      .catch((e) => setError(e instanceof Error ? e.message : 'Không thử được kết nối'))
      .finally(() => setTesting(false));
  };
  const save = () => {
    setError(null); setSuccess(null);
    try {
      onUpdateState(updateEdiSftp(state, { carrier: CFG.partnerCode, host: f.host, port: Number(f.port), username: f.username, remoteDir: f.remoteDir }));
      setSuccess('Đã lưu thiết lập SFTP.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Không lưu được'); }
  };
  return (
    <div className="max-w-2xl space-y-3 text-xs" data-testid="edi-sftp">
      <Feedback error={error} success={success} onClose={() => (setError(null), setSuccess(null))} />
      <div className="rounded-lg border border-line bg-white p-4">
        <p className="mb-3 text-sm font-bold text-ink">Máy chủ SFTP hãng {CFG.partnerCode}</p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label><span className={labelCls}>Địa chỉ máy chủ *</span><input value={f.host} disabled={!isAdmin} onChange={(e) => setF({ ...f, host: e.target.value })} placeholder="sftp.example.com" className={`${inputCls} font-mono`} /></label>
          <label><span className={labelCls}>Cổng *</span><input value={f.port} disabled={!isAdmin} inputMode="numeric" onChange={(e) => setF({ ...f, port: e.target.value.replace(/\D/g, '') })} className={`${inputCls} font-mono`} /></label>
          <label><span className={labelCls}>Tài khoản *</span><input value={f.username} disabled={!isAdmin} onChange={(e) => setF({ ...f, username: e.target.value })} className={`${inputCls} font-mono`} /></label>
          <label><span className={labelCls}>Thư mục đích *</span><input value={f.remoteDir} disabled={!isAdmin} onChange={(e) => setF({ ...f, remoteDir: e.target.value })} placeholder="/in" className={`${inputCls} font-mono`} /></label>
        </div>
        <div className="mt-3 flex items-start gap-2 rounded-md bg-warn-bg p-2.5 text-ink">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            <b>Mật khẩu / khóa SFTP không nhập ở đây</b> (không lưu trong app hay database). Admin tự nhập 1 lần trên máy tính:
            <code className="mt-1 block font-mono">npx supabase secrets set EDI_MSK_SFTP_PASSWORD=…</code>
          </span>
        </div>
        <p className="mt-2 text-ink-muted">Trạng thái: {sftpReady(cur) ? <b className="text-success-fg">Đã nhập thông số ✓</b> : <b>Chưa đủ thông số</b>}{cur.updatedAt ? ` • cập nhật ${formatDateTime(cur.updatedAt)} bởi ${cur.updatedBy}` : ''}.</p>
        {isAdmin ? (
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={save} className={primaryBtn}>Lưu thiết lập</button>
            {/* Thử kết nối: máy chủ dùng mật khẩu trong secrets, kết nối + đọc thư mục đích, không ghi gì */}
            <button type="button" onClick={test} disabled={!isSupabaseConfigured || !sftpReady(cur) || testing} className={secondaryBtn} data-testid="edi-sftp-test">
              <PlugZap className="h-3.5 w-3.5" />{testing ? 'Đang thử…' : 'Thử kết nối'}
            </button>
            {!isSupabaseConfigured && <span className="self-center text-ink-muted">Thử kết nối chỉ có ở bản database.</span>}
          </div>
        ) : <p className="mt-3 text-ink-muted">Chỉ Admin sửa thiết lập SFTP.</p>}
      </div>
    </div>
  );
};

// ---------------------------------------------------------------- TỰ ĐỘNG GỬI
export const EdiAutoTab: React.FC<{ state: DepotState; onUpdateState: (s: DepotState) => void }> = ({ state, onUpdateState }) => {
  const cur = ediSettingsOf(state, CFG.partnerCode);
  const isAdmin = state.currentUser.roles.includes('ADMIN');
  const [f, setF] = useState({ autoSend: cur.autoSend, retryCount: String(cur.retryCount), retryMinutes: String(cur.retryMinutes) });
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const save = () => {
    setError(null); setSuccess(null);
    try {
      onUpdateState(updateEdiAutoSend(state, { carrier: CFG.partnerCode, autoSend: f.autoSend, retryCount: Number(f.retryCount), retryMinutes: Number(f.retryMinutes) }));
      setSuccess('Đã lưu cài đặt tự động gửi.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Không lưu được'); }
  };
  return (
    <div className="max-w-2xl space-y-3 text-xs" data-testid="edi-auto">
      <Feedback error={error} success={success} onClose={() => (setError(null), setSuccess(null))} />
      <div className="space-y-3 rounded-lg border border-line bg-white p-4">
        <label className="flex items-center gap-2 text-sm font-bold text-ink">
          <input type="checkbox" checked={f.autoSend} disabled={!isAdmin} onChange={(e) => setF({ ...f, autoSend: e.target.checked })} className="h-5 w-5" />
          Tự động tạo + gửi file EDI mỗi giờ (đúng xx:00 như app cũ)
        </label>
        <p className="text-ink-muted">File giờ HH:00 gồm các lượt từ (HH-1):00 đến HH:59 của giờ trước; lượt nhập muộn vào file kế tiếp, giữ giờ thật. Giờ không có lượt thì không tạo file.</p>
        <div className="grid grid-cols-2 gap-3">
          <label><span className={labelCls}>Gửi lỗi: tự thử lại (lần)</span><input value={f.retryCount} disabled={!isAdmin} inputMode="numeric" onChange={(e) => setF({ ...f, retryCount: e.target.value.replace(/\D/g, '') })} className={`${inputCls} font-mono`} /></label>
          <label><span className={labelCls}>Cách nhau (phút)</span><input value={f.retryMinutes} disabled={!isAdmin} inputMode="numeric" onChange={(e) => setF({ ...f, retryMinutes: e.target.value.replace(/\D/g, '') })} className={`${inputCls} font-mono`} /></label>
        </div>
        <p className="text-ink-muted">Hết lượt thử lại mà vẫn lỗi → trạng thái <b>LỖI</b>, menu EDI hiện số đỏ để Admin / Văn phòng bấm <b>Gửi lại</b>.</p>
        {isAdmin ? <button type="button" onClick={save} className={primaryBtn}>Lưu cài đặt</button> : <p className="text-ink-muted">Chỉ Admin sửa cài đặt tự động gửi.</p>}
      </div>
    </div>
  );
};
