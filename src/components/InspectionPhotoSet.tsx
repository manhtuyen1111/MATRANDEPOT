import React, { useState } from 'react';
import { Clock, FileText, Loader2 } from 'lucide-react';
import type { GateInOrder } from '../types/depot';
import { usePhotoSrc } from './shared';

const THUMBS = 4; // số ảnh lẻ NO DAMAGE hiện trước dấu …

// ============================================================================
// HỒ SƠ ẢNH (người dùng 2026-12-06): vài ảnh lẻ NO DAMAGE (mặt cửa trước) → "…" → icon PDF.
//   Bấm ảnh lẻ hoặc icon PDF → tạo file PDF (inspectionPdf.ts, như app giamdinhMTD) → mở tab mới. Không nút phóng to.
//   Cont GIÁM ĐỊNH SAU (W-SURVEY) chưa giám định → chưa có hồ sơ.
// ============================================================================
type Order = Pick<GateInOrder, 'doorPhotoUrl' | 'survey' | 'masterDossierCode' | 'containerNo' | 'initialContainerHint' | 'shippingLineCode' | 'fieldStaffName' | 'fieldRecordedAt' | 'rackInspectedAt' | 'rackInspectedBy' | 'conditionClass' | 'size' | 'type'>;

const Thumb: React.FC<{ src: string; onClick: () => void }> = ({ src, onClick }) => {
  const url = usePhotoSrc(src);
  const [bad, setBad] = useState(false);
  return (
    <button type="button" onClick={onClick} className="h-12 w-12 shrink-0 overflow-hidden rounded-md border border-line bg-canvas" title="Xem phiếu PDF">
      {url && !bad ? <img src={url} alt="" className="h-full w-full object-cover" onError={() => setBad(true)} /> : null}
    </button>
  );
};

// Ô icon PDF dùng chung (Gate in / Sửa chữa)
export const PdfIcon: React.FC<{ onClick: () => void; busy?: boolean; label: string; testId?: string }> = ({ onClick, busy, label, testId }) => (
  <button type="button" onClick={onClick} disabled={busy} data-testid={testId} aria-label={label} title={label}
    className="inline-flex h-12 w-10 shrink-0 flex-col items-center justify-center rounded-md border border-danger-fg/40 bg-white text-danger-fg hover:bg-danger-bg disabled:opacity-60">
    {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <FileText className="h-5 w-5" />}
    <span className="text-[9px] font-black leading-none">PDF</span>
  </button>
);

export const InspectionPhotoSet: React.FC<{ order: Order; depot?: string; thumbs?: boolean; label?: string }> = ({ order, depot, thumbs, label = 'Hồ sơ ảnh giám định' }) => {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const s = order.survey;
  const total = (order.doorPhotoUrl ? 1 : 0) + (s ? s.noDamagePhotos.length + s.wearTearPhotos.length + s.damages.reduce((n, d) => n + d.photos.length, 0) : 0);
  const deferred = order.conditionClass === 'W-SURVEY';
  const noDamage = [order.doorPhotoUrl, ...(s?.noDamagePhotos || [])].filter(Boolean) as string[];

  const open = async () => {
    setErr(null);
    setBusy(true);
    try {
      const { buildInspectionPdf, openPdf } = await import('./inspectionPdf');
      await openPdf(() => buildInspectionPdf({ order, sizeType: order.size && order.type ? `${order.size}${order.type}` : undefined, depot }));
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Không tạo được file PDF.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-canvas px-2.5 py-2" data-testid="inspection-photo-set">
      <span className="text-[11px] font-bold uppercase text-ink-muted">{label}</span>
      {deferred ? (
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800"><Clock className="h-3.5 w-3.5" />Giám định sau — chưa có hồ sơ</span>
      ) : total > 0 ? (
        <span className="flex items-center gap-1.5">
          {thumbs && noDamage.slice(0, THUMBS).map((p, i) => <Thumb key={p + i} src={p} onClick={open} />)}
          {thumbs && total > THUMBS && <span className="px-0.5 text-sm font-black text-ink-muted" title={`${total} ảnh — xem đủ trong file PDF`}>…</span>}
          <PdfIcon onClick={open} busy={busy} label={`Phiếu giám định PDF (${total} ảnh)`} testId="inspection-pdf" />
        </span>
      ) : (
        <span className="text-[11px] text-ink-muted">Chưa có ảnh.</span>
      )}
      {err && <span className="text-[11px] text-danger-fg">{err}</span>}
    </div>
  );
};

// Ảnh đơn giản → PDF (ảnh sửa chữa…)
export const PhotoPdfSet: React.FC<{ label: string; title: string; info: [string, string][]; photos: string[]; thumbs?: boolean }> = ({ label, title, info, photos, thumbs = true }) => {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (!photos.length) return null;
  const open = async () => {
    setErr(null); setBusy(true);
    try { const m = await import('./inspectionPdf'); await m.openPdf(() => m.buildPhotosPdf(title, info, photos)); }
    catch (e) { setErr(e instanceof Error ? e.message : 'Không tạo được file PDF.'); }
    finally { setBusy(false); }
  };
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-canvas px-2.5 py-2">
      <span className="text-[11px] font-bold uppercase text-ink-muted">{label}</span>
      <span className="flex items-center gap-1.5">
        {thumbs && photos.slice(0, THUMBS).map((p, i) => <Thumb key={p + i} src={p} onClick={open} />)}
        {thumbs && photos.length > THUMBS && <span className="px-0.5 text-sm font-black text-ink-muted">…</span>}
        <PdfIcon onClick={open} busy={busy} label={`${title} (${photos.length} ảnh)`} />
      </span>
      {err && <span className="text-[11px] text-danger-fg">{err}</span>}
    </div>
  );
};
