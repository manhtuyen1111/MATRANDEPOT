import React from 'react';
import { Camera, Clock } from 'lucide-react';
import type { GateInOrder } from '../types/depot';
import { PhotoGallery } from './shared';

// ============================================================================
// HỒ SƠ ẢNH GIÁM ĐỊNH (người dùng 2026-12-06): thay khung "Ảnh cửa cont" riêng — gom MỌI ảnh giám định của phiếu Hạ vỏ
//   theo nhóm: Mặt cửa (số cont — DEC-214) · Không hư · Hao mòn · Hư hỏng (từng chỗ hư). Ảnh chỉ tải khi bấm (DEC-178).
//   Cont GIÁM ĐỊNH SAU (W-SURVEY) chưa giám định → chưa có hồ sơ ảnh (chỉ ảnh mặt cửa lúc hạ).
// ============================================================================
export const InspectionPhotoSet: React.FC<{ order: Pick<GateInOrder, 'doorPhotoUrl' | 'survey' | 'conditionClass'> }> = ({ order }) => {
  const s = order.survey;
  const deferred = order.conditionClass === 'W-SURVEY';
  const groups: { label: string; photos: string[] }[] = [
    { label: 'Mặt cửa', photos: [order.doorPhotoUrl].filter(Boolean) as string[] },
    ...(s
      ? [
          { label: 'Không hư', photos: s.noDamagePhotos },
          { label: 'Hao mòn', photos: s.wearTearPhotos },
          ...s.damages.map((d) => ({ label: `Hư ${d.location}`, photos: d.photos })),
        ]
      : []),
  ].filter((g) => g.photos.length > 0);
  const total = groups.reduce((n, g) => n + g.photos.length, 0);
  return (
    <div className="rounded-lg border border-line bg-canvas p-2.5" data-testid="inspection-photo-set">
      <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold uppercase text-ink-muted">
        <Camera className="h-3.5 w-3.5" /> Hồ sơ ảnh giám định <span className="font-mono normal-case">({total} ảnh)</span>
      </p>
      {deferred && (
        <p className="mb-1.5 flex items-center gap-1 text-[11px] font-semibold text-amber-800"><Clock className="h-3.5 w-3.5" />Giám định sau — chưa có hồ sơ ảnh giám định (chỉ ảnh mặt cửa lúc hạ).</p>
      )}
      <div className="flex flex-wrap items-start gap-2">
        {groups.map((g) => (
          <div key={g.label} className="space-y-1">
            <span className="block text-[10px] font-bold uppercase text-ink-muted">{g.label}</span>
            <PhotoGallery photos={g.photos} alt={g.label} className="h-16 w-20" />
          </div>
        ))}
        {!groups.length && <span className="text-[11px] text-ink-muted">Chưa có ảnh.</span>}
      </div>
    </div>
  );
};
