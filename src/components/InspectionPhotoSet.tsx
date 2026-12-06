import React, { useState } from 'react';
import { Clock, FileText, Loader2 } from 'lucide-react';
import type { GateInOrder } from '../types/depot';

// ============================================================================
// HỒ SƠ ẢNH GIÁM ĐỊNH (người dùng 2026-12-06): ảnh giám định gom thành 1 FILE PDF như app giamdinhMTD —
//   bấm "PHIẾU GIÁM ĐỊNH (PDF)" → tạo PDF (inspectionPdf.ts) → mở tab mới để xem / tải / in. Không chia nhóm, không nút phóng to.
//   Cont GIÁM ĐỊNH SAU (W-SURVEY) chưa giám định → chưa có hồ sơ.
// ============================================================================
type Order = Pick<GateInOrder, 'doorPhotoUrl' | 'survey' | 'masterDossierCode' | 'containerNo' | 'initialContainerHint' | 'shippingLineCode' | 'fieldStaffName' | 'fieldRecordedAt' | 'rackInspectedAt' | 'rackInspectedBy' | 'conditionClass' | 'size' | 'type'>;

export const InspectionPhotoSet: React.FC<{ order: Order; depot?: string }> = ({ order, depot }) => {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const s = order.survey;
  const total = (order.doorPhotoUrl ? 1 : 0) + (s ? s.noDamagePhotos.length + s.wearTearPhotos.length + s.damages.reduce((n, d) => n + d.photos.length, 0) : 0);
  const deferred = order.conditionClass === 'W-SURVEY';

  const open = async () => {
    setErr(null);
    setBusy(true);
    const win = window.open('', '_blank'); // mở ngay trong lúc bấm (trình duyệt không chặn), nạp PDF sau
    try {
      const { buildInspectionPdf } = await import('./inspectionPdf');
      const blob = await buildInspectionPdf({ order, sizeType: order.size && order.type ? `${order.size}${order.type}` : undefined, depot });
      const url = URL.createObjectURL(blob);
      if (win) win.location.href = url; else window.open(url, '_blank');
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      win?.close();
      setErr(e instanceof Error ? e.message : 'Không tạo được file PDF.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-canvas px-2.5 py-2" data-testid="inspection-photo-set">
      <span className="text-[11px] font-bold uppercase text-ink-muted">Hồ sơ ảnh giám định</span>
      {deferred ? (
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800"><Clock className="h-3.5 w-3.5" />Giám định sau — chưa có hồ sơ</span>
      ) : total > 0 ? (
        <button type="button" onClick={open} disabled={busy} data-testid="inspection-pdf"
          className="inline-flex items-center gap-1.5 rounded-md border border-line-strong bg-white px-2.5 py-1.5 text-xs font-bold text-danger-fg hover:bg-danger-bg disabled:opacity-60">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
          PHIẾU GIÁM ĐỊNH (PDF · {total} ảnh)
        </button>
      ) : (
        <span className="text-[11px] text-ink-muted">Chưa có ảnh.</span>
      )}
      {err && <span className="text-[11px] text-danger-fg">{err}</span>}
    </div>
  );
};
