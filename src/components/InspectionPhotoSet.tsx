import React, { useState } from 'react';
import { Clock, FileText, Loader2 } from 'lucide-react';
import type { GateInOrder } from '../types/depot';


// ============================================================================
// ẢNH GIÁM ĐỊNH (người dùng 2026-12-13): 1 dòng "Ảnh giám định · n ảnh [PDF]" — bấm PDF tạo file (inspectionPdf.ts) mở tab mới.
//   Cont GIÁM ĐỊNH SAU (W-SURVEY) chưa giám định → chưa có hồ sơ.
// ============================================================================
type Order = Pick<GateInOrder, 'doorPhotoUrl' | 'survey' | 'masterDossierCode' | 'containerNo' | 'initialContainerHint' | 'shippingLineCode' | 'fieldStaffName' | 'fieldRecordedAt' | 'rackInspectedAt' | 'rackInspectedBy' | 'conditionClass' | 'size' | 'type'>;


// Ô icon PDF dùng chung (Gate in / Sửa chữa)
// 2026-12-13 (người dùng): ảnh chỉ còn REMARK + nút PDF bên cạnh (gọn) — bỏ ảnh nhỏ / XEM ẢNH
export const PdfIcon: React.FC<{ onClick: () => void; busy?: boolean; label: string; testId?: string }> = ({ onClick, busy, label, testId }) => (
  <button type="button" onClick={onClick} disabled={busy} data-testid={testId} aria-label={label} title={label}
    className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md border border-danger-fg/40 bg-white px-1.5 text-danger-fg hover:bg-danger-bg disabled:opacity-60">
    {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileText className="h-3.5 w-3.5" />}
    <span className="text-[10px] font-black leading-none">PDF</span>
  </button>
);

// 1 dòng ảnh: "Ảnh giám định · 12 ảnh [PDF]"
const PhotoLine: React.FC<{ label: string; count: number; children: React.ReactNode; err?: string | null; testId?: string }> = ({ label, count, children, err, testId }) => (
  <span className="inline-flex flex-wrap items-center gap-1.5 text-xs" data-testid={testId}>
    <span className="font-semibold text-ink">{label}</span>
    {count > 0 && <span className="text-ink-muted">· {count} ảnh</span>}
    {children}
    {err && <span className="text-[11px] text-danger-fg">{err}</span>}
  </span>
);

export const InspectionPhotoSet: React.FC<{ order: Order; depot?: string; label?: string }> = ({ order, depot, label = 'Ảnh giám định' }) => {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const s = order.survey;
  const total = (order.doorPhotoUrl ? 1 : 0) + (s ? s.noDamagePhotos.length + s.wearTearPhotos.length + s.damages.reduce((n, d) => n + d.photos.length, 0) : 0);
  const deferred = order.conditionClass === 'W-SURVEY';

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
    <PhotoLine label={label} count={deferred ? 0 : total} err={err} testId="inspection-photo-set">
      {deferred ? (
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800"><Clock className="h-3.5 w-3.5" />Giám định sau — chưa có ảnh</span>
      ) : total > 0 ? (
        <PdfIcon onClick={open} busy={busy} label={`${label} PDF (${total} ảnh)`} testId="inspection-pdf" />
      ) : (
        <span className="text-[11px] text-ink-muted">Chưa có ảnh.</span>
      )}
    </PhotoLine>
  );
};

// Ảnh đơn giản → PDF (ảnh sửa chữa…)
export const PhotoPdfSet: React.FC<{ label: string; title: string; info: [string, string][]; photos: string[] }> = ({ label, title, info, photos }) => {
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
    <PhotoLine label={label} count={photos.length} err={err} testId="photo-pdf-set">
      <PdfIcon onClick={open} busy={busy} label={`${title} (${photos.length} ảnh)`} />
    </PhotoLine>
  );
};
