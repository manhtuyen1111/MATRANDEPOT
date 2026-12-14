import React, { useEffect, useState } from 'react';
import { CameraScanButton } from '../../components/Qr';
import { confirmDocumentsReturn, recordReceiptPrint } from '../../services/api';
import { Ban, Camera, Droplets, Eye, FileCheck2, Forklift, QrCode, Repeat, Wallet, X } from 'lucide-react';
import type { K80InternalTicket } from '../../types/depot';
import { DepotState } from '../../services/depotStore';

import { DocumentPack, RouteStep, previewDocumentPack, releaseTicketsInProgress, gateInTicketsInProgress, nextRouteStep } from '../../services/driverRoute';
import { linkCls, Feedback, miniBtn, inputCls, Pager, primaryBtn, ScrollTable, secondaryBtn, SectionCard, usePageSize } from '../../components/shared';
import { matchContainerNo, normalizeContainerQuery } from '../../services/containerSearch';
import { PrintPortal } from '../../components/ReceiptPrint';
import { CustomerSlipK80, slipPrintCount } from '../../components/K80TicketModal';
import { printNow } from '../../components/printNow';
import { canSwapGateOut } from '../../services/depotOperations';
import { canCancelGateIn, canCancelReleaseOrder } from '../../services/cancellation';
import { CancelPaidModal } from './CancelPaidModal';
import { SwapContainerModal } from './SwapContainerModal';

type Mode = 'HA_VO' | 'CAP_VO';
const MODE_LABEL: Record<Mode, string> = { HA_VO: 'HẠ VỎ', CAP_VO: 'CẤP VỎ' };

// VĂN PHÒNG — TRẢ CHỨNG TỪ (DEC-052, DEC-064): 1 ô quét chung; danh sách chờ chia 2 cột HẠ VỎ / CẤP VỎ
export const DocumentReturnWorkspace: React.FC<{
  state: DepotState;
  onUpdateState: (next: DepotState) => void;
  onOpenDossier?: (code: string) => void;
}> = ({ state, onUpdateState, onOpenDossier }) => {
  const [code, setCode] = useState('');
  const [pack, setPack] = useState<DocumentPack | null>(null);
  const [preview, setPreview] = useState<DocumentPack | null>(null); // DEC-110: xem trước, không in
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [swapOrderId, setSwapOrderId] = useState<string | null>(null); // DEC-185
  const [cancelTarget, setCancelTarget] = useState<{ kind: 'GATE_OUT' | 'GATE_IN'; id: string } | null>(null); // DEC-229
  const gateInTickets = gateInTicketsInProgress(state); // 2026-12-13: hiện ngay khi Văn phòng thu phí xong
  const releaseRows = releaseTicketsInProgress(state); // DEC-192
  // 2026-12-13: ô tìm lọc luôn 2 danh sách chờ — 7 số seri / số cont / mã hồ sơ / mã QR; mỗi danh sách phân trang + chỉ danh sách cuộn
  const [pages, setPages] = useState<Record<Mode, number>>({ HA_VO: 1, CAP_VO: 1 });
  const [sizeHv, setSizeHv] = usePageSize('doc-return-hv', 20);
  const [sizeCv, setSizeCv] = usePageSize('doc-return-cv', 20);
  const q = normalizeContainerQuery(code);
  // Số xe: gõ liền 4–5 số cuối (15C-679.89 → 67989) hoặc cả biển số
  const truckHit = (truckNo?: string) => {
    const tr = normalizeContainerQuery(truckNo);
    return q.length >= 4 && Boolean(tr) && (tr.endsWith(q) || (q.length >= 6 && tr.includes(q)));
  };
  const hit = (t: { containerNo?: string; truckNo?: string; qrCode: string; masterDossierCode: string; outDossierCode?: string }) =>
    !q || matchContainerNo(t.containerNo, code) || truckHit(t.truckNo) || [t.qrCode, t.masterDossierCode, t.outDossierCode].some((x) => normalizeContainerQuery(x).includes(q));
  const waitingOf = (m: Mode) => (m === 'CAP_VO' ? releaseRows.map((r) => r.ticket) : gateInTickets)
      .filter(hit)
      // 2026-12-13: phiếu đã xong hết thủ tục (tích xanh — chỉ còn trả chứng từ) lên đầu; giữ thứ tự cũ trong từng nhóm
      .map((t, i) => ({ t, i, ready: nextRouteStep(state, t)?.key === 'OFFICE_RETURN' }))
      .sort((x, y) => Number(y.ready) - Number(x.ready) || x.i - y.i)
      .map((x) => x.t);
  const submit = () => {
    // Gõ 7 số seri / số cont khớp đúng 1 phiếu đang chờ → trả chứng từ phiếu đó; mã QR / mã hồ sơ → như cũ
    const hits = [...waitingOf('HA_VO'), ...waitingOf('CAP_VO')];
    const isCode = /^(QR-)?[A-Z]{2}-/.test(code.trim().toUpperCase());
    if (!isCode && hits.length === 1) return confirm(hits[0].qrCode);
    if (!isCode && hits.length > 1) { setError(`Có ${hits.length} phiếu khớp "${code}" — chọn Trả chứng từ trong danh sách bên dưới.`); return; }
    confirm(code);
  };

  const confirm = (raw: string) => {
    setError(null);
    try {
      const res = confirmDocumentsReturn(state, { scannedQrCode: raw });
      // In tự động bộ chứng từ = 1 lần in của mỗi phiếu thu kèm theo (DEC-063)
      let next = res.state;
      for (const r of res.pack.receipts) next = recordReceiptPrint(next, { receiptNo: r.receiptNo });
      onUpdateState(next);
      setPack({ ...res.pack, receipts: next.paymentReceipts.filter((r) => res.pack.receipts.some((x) => x.id === r.id)) });
      setCode('');
    } catch (err) {
      setPack(null);
      setError(err instanceof Error ? err.message : 'Lỗi trả chứng từ');
    }
  };

  const showPreview = (raw: string) => {
    setError(null);
    try {
      setPreview(previewDocumentPack(state, { scannedQrCode: raw }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi xem chứng từ');
    }
  };

  return (
    <div className="space-y-4">
      <Feedback error={error} success={success} onClose={() => { setError(null); setSuccess(null); }} />
      {/* 2026-12-14: 1 thanh gọn — tiêu đề "Trả chứng từ" + ô quét / tìm + nút cùng 1 dòng (dành chiều cao cho danh sách) */}
      <section className="flex flex-col gap-2 rounded-xl border border-line bg-surface px-4 py-2.5 sm:flex-row sm:items-center sm:gap-3" data-testid="doc-return-bar">
        <h2 className="flex shrink-0 items-center gap-2 text-base font-semibold text-ink"><QrCode className="h-4 w-4 text-ink-muted" />Trả chứng từ</h2>
        <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="grid flex-1 grid-cols-[1fr_auto] gap-2 sm:flex">
          <input value={code} onChange={(e) => { setCode(e.target.value.toUpperCase()); setPages({ HA_VO: 1, CAP_VO: 1 }); }} autoFocus
            placeholder="Quét mã QR phiếu EEIR (K80) / mã hồ sơ / 7 số seri / số xe..."
            title="Quét được cả phiếu Hạ vỏ và Cấp vỏ. Chỉ trả được khi lái xe đã đi đủ các bộ phận trên lộ trình — hệ thống tự in PHIẾU TRẢ KHÁCH HÀNG (K80)."
            className={`${inputCls} col-span-2 font-mono text-sm uppercase sm:col-span-1 sm:min-w-0 sm:flex-1`} />
          <button type="button" disabled={!code.trim()} onClick={() => showPreview(code)} className={`${secondaryBtn} shrink-0`}><Eye className="h-3.5 w-3.5" />Xem trước</button>
          <button type="submit" disabled={!code.trim()} className={`${primaryBtn} shrink-0`}>Xác nhận & in</button>
          <CameraScanButton onResult={(c) => { setCode(c); confirm(c); }} />
        </form>
      </section>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {(['HA_VO', 'CAP_VO'] as Mode[]).map((m) => {
          // DEC-192: CẤP VỎ hiện đủ lệnh đã thu tiền chưa trả chứng từ (kể cả chưa nâng hạ); HẠ VỎ giữ như cũ
          const waiting = waitingOf(m);
          const size = m === 'HA_VO' ? sizeHv : sizeCv;
          const pageCount = Math.max(1, Math.ceil(waiting.length / size));
          const cur = Math.min(pages[m], pageCount);
          return (
            <SectionCard
              key={m}
              title={`Đang chờ TRẢ CHỨNG TỪ ${MODE_LABEL[m]}`}
              icon={<FileCheck2 className="h-4 w-4 text-ink-muted" />}
              right={<span className="rounded bg-navy-900 px-2 py-0.5 text-[11px] font-bold text-white">{waiting.length}</span>}
            >
              {waiting.length === 0 ? (
                <p className="text-xs text-ink-muted">{q ? 'Không có phiếu khớp ô tìm.' : 'Không có lái xe nào đang chờ.'}</p>
              ) : (
                <>
                <ScrollTable bottomGap={32} deps={[waiting.length, cur, size]} className="lg:-mr-3 lg:pr-2">{/* 2026-12-14: thanh cuộn sát mép thẻ (cách viền 4px), cách nút 8px */}
                <ul className="divide-y divide-line-strong text-xs">
                  {waiting.slice((cur - 1) * size, cur * size).map((t) => {
                    // DEC-185 / DEC-192: đổi container được cả khi chưa / đã nâng hạ; chưa nâng hạ thì chưa trả chứng từ. Icon nâng hạ: màu token success / trung tính (DEC-193)
                    const rel = m === 'CAP_VO' ? releaseRows.find((r) => r.ticket.ticketCode === t.ticketCode) : undefined;
                    const outOrder = rel?.order;
                    const nextStep = nextRouteStep(state, t);
                    const canReturn = nextStep?.key === 'OFFICE_RETURN'; // chỉ khi các bộ phận trước đã xong (gồm DEC-198 chụp ảnh cấp vỏ)
                    return (
                    <li key={t.ticketCode} className="flex h-12 items-center gap-2">
                      {/* 2026-12-14: đầu dòng = nút XEM TRƯỚC (mắt) → icon việc đang chờ; nút tác nghiệp 1 hàng; dòng cao 48px */}
                      <button type="button" onClick={() => showPreview(t.qrCode)} title="Xem trước chứng từ" aria-label="Xem trước" className={`${miniBtn.neutral} !h-7 w-7 !px-0`}><Eye className="h-3.5 w-3.5" /></button>
                      <NextStepIcon state={state} ticket={t} />
                      {/* 2 dòng sát nhau — số cont như Tồn vỏ + mã hồ sơ (link) bên phải; dòng dưới xe / SĐT chữ mờ */}
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline gap-2">
                          <span className="font-mono text-sm font-bold text-ink">{t.containerNo}</span>
                          <button type="button" onClick={() => onOpenDossier?.(t.outDossierCode || t.masterDossierCode)} className={`${linkCls} text-xs`}>{t.outDossierCode || t.masterDossierCode}</button>
                        </span>
                        <span className="block truncate text-[11px] leading-tight text-ink-muted">Xe {t.truckNo || '-'} • {t.driverPhone || '-'}</span>
                      </span>
                      <span className="flex shrink-0 items-center gap-1 [&>button]:!h-7">
                        <button type="button" onClick={() => confirm(t.qrCode)} disabled={!canReturn} title={canReturn ? undefined : nextStep?.key === 'FORKLIFT_RELEASE' ? 'Chưa nâng hạ — chờ Xe nâng cấp cont' : `Chờ ${nextStep?.dept} — ${nextStep?.action}`} className={miniBtn.plain}><FileCheck2 className="h-3.5 w-3.5" />Trả chứng từ</button>
                        {outOrder && canSwapGateOut(outOrder) && (
                          <button type="button" onClick={() => setSwapOrderId(outOrder.id)} title="Đổi container" className={miniBtn.plain}><Repeat className="h-3.5 w-3.5" />Đổi</button>
                        )}
                        {/* DEC-229: hủy lệnh / hồ sơ đã thu tiền (hoàn PHT- / cộng lại TTR / hủy công nợ) */}
                        {outOrder && canCancelReleaseOrder(outOrder) && (
                          <button type="button" onClick={() => setCancelTarget({ kind: 'GATE_OUT', id: outOrder.id })} title="Hủy lệnh" className={miniBtn.danger}><Ban className="h-3.5 w-3.5" />Hủy</button>
                        )}
                        {m === 'HA_VO' && (() => { const gi = state.gateInOrders.find((g) => g.masterDossierCode === t.masterDossierCode); return gi && canCancelGateIn(state, gi) ? (
                          <button type="button" onClick={() => setCancelTarget({ kind: 'GATE_IN', id: gi.id })} title="Hủy hồ sơ" className={miniBtn.danger}><Ban className="h-3.5 w-3.5" />Hủy</button>
                        ) : null; })()}
                      </span>
                    </li>
                    );
                  })}
                </ul>
                </ScrollTable>
                <div className="-mx-4 -mb-4 mt-2"><Pager page={cur} pageCount={pageCount} total={waiting.length} onPage={(p) => setPages({ ...pages, [m]: p })} pageSize={size} onPageSize={m === 'HA_VO' ? setSizeHv : setSizeCv} /></div>
                </>
              )}
            </SectionCard>
          );
        })}
      </div>

      {pack && <DocumentPackPrint state={state} pack={pack} onClose={() => setPack(null)} />}
      {cancelTarget && (
        <CancelPaidModal
          state={state}
          target={cancelTarget as { kind: 'GATE_OUT'; id: string } | { kind: 'GATE_IN'; id: string }}
          onClose={() => setCancelTarget(null)}
          onDone={(next, message) => { onUpdateState(next); setCancelTarget(null); setSuccess(message); }}
        />
      )}
      {swapOrderId && (
        <SwapContainerModal
          state={state}
          gateOutOrderId={swapOrderId}
          onClose={() => setSwapOrderId(null)}
          onDone={(next, message) => { onUpdateState(next); setSwapOrderId(null); setSuccess(message); }}
        />
      )}
      {preview && <DocumentPackPrint state={state} pack={preview} preview onClose={() => setPreview(null)} />}
    </div>
  );
};

// PHIẾU TRẢ KHÁCH HÀNG "MATRAN EEIR - PHIẾU THU" (DEC-162): 1 phiếu K80 gộp EEIR + phiếu thu
// preview (DEC-110): chỉ xem trên màn hình — không tự in, không có vùng in, không nút in
// Lần in = bộ đếm phiếu thu (đã ghi nhận khi Trả chứng từ); in lại có đếm → Hồ sơ container → PHIẾU TRẢ KHÁCH HÀNG
const DocumentPackPrint: React.FC<{ state: DepotState; pack: DocumentPack; preview?: boolean; onClose: () => void }> = ({ state, pack, preview, onClose }) => {
  useEffect(() => {
    if (preview) return;
    const id = setTimeout(printNow, 300);
    return () => clearTimeout(id);
  }, [pack]);
  const printed = slipPrintCount(pack.receipts);

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4" role="dialog" aria-modal="true" aria-label="Phiếu trả khách hàng">
      <div className="my-4 w-full max-w-2xl space-y-4 rounded-lg bg-white p-5 text-xs shadow-xl">
        <div className="no-print flex items-center justify-between">
          <h2 className="text-sm font-bold">{preview ? 'XEM TRƯỚC phiếu trả khách hàng (chưa trả, chưa in)' : 'Phiếu trả khách hàng'} — {pack.dossierCode}</h2>
          <button type="button" onClick={onClose} aria-label="Đóng" className={secondaryBtn}><X className="h-3.5 w-3.5" /></button>
        </div>
        <div className="flex justify-center rounded-xl bg-canvas p-4">
          <CustomerSlipK80 state={state} ticket={pack.ticket} receipts={pack.receipts} printNo={preview ? (pack.receipts.length ? printed + 1 : undefined) : printed || undefined} />
        </div>
        {!preview && (
          <PrintPortal>
            <CustomerSlipK80 state={state} ticket={pack.ticket} receipts={pack.receipts} printNo={printed || undefined} />
          </PrintPortal>
        )}
        <p className="no-print text-[11px] text-ink-muted">
          {preview
            ? 'Chỉ xem — chưa ghi nhận trả chứng từ, không in, không tính lần in. Bấm Trả chứng từ để trả và in.'
            : 'In lại sau này tại Hồ sơ container → PHIẾU TRẢ KHÁCH HÀNG, hoặc phiếu thu lẻ tại Văn phòng → Phiếu thu (hệ thống hỏi xác nhận, đánh dấu BẢN IN LẠI).'}
        </p>
      </div>
    </div>
  );
};

// 2026-12-13: đầu dòng chờ trả chứng từ — ĐÚNG 1 icon = việc cần làm tiếp theo của phiếu (bước đầu tiên chưa xong trong getDriverRoute).
// Còn chờ bộ phận khác → icon bộ phận đó màu VÀNG; xong hết, chỉ còn trả chứng từ → TÍCH XANH.
const STEP_ICON: Record<RouteStep['key'], React.ComponentType<{ className?: string }>> = {
  OFFICE_PAY: Wallet,
  CLEANING: Droplets,
  FORKLIFT_PLACE: Forklift,
  FORKLIFT_RELEASE: Forklift,
  SURVEY_RELEASE_PHOTO: Camera,
  OFFICE_RETURN: FileCheck2,
};
const NextStepIcon: React.FC<{ state: DepotState; ticket: K80InternalTicket }> = ({ state, ticket }) => {
  const next = nextRouteStep(state, ticket);
  if (!next) return null;
  const Icon = STEP_ICON[next.key];
  const ready = next.key === 'OFFICE_RETURN';
  const title = ready ? 'SẴN SÀNG TRẢ CHỨNG TỪ' : `CHỜ ${next.dept} — ${next.action}`;
  return (
    <span
      title={title}
      aria-label={title}
      data-testid={`next-${next.key}`}
      className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border ${ready ? 'border-success-fg/30 bg-success-bg text-success-fg' : 'border-amber-300 bg-amber-50 text-amber-700'}`}
    >
      <Icon className="h-4 w-4" />
    </span>
  );
};
