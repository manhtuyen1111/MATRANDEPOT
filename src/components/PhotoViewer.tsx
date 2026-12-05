// ============================================================================
// XEM ẢNH TO trước khi lưu — bấm ảnh nhỏ để mở; vuốt / bấm mũi tên để xem ảnh khác;
// ảnh mờ / lóa → bấm XÓA rồi chụp lại.
// ============================================================================
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, Trash2, X, Download } from 'lucide-react';

export const PhotoViewer: React.FC<{
  photos: string[];
  start: number;
  title?: string;
  onClose: () => void;
  onRemove?: (i: number) => void;      // có → nút XÓA ẢNH (lúc chụp)
  saveName?: (i: number) => string;    // có → nút LƯU ẢNH NÀY (xem ảnh lẻ của phiếu đã lưu)
}> = ({ photos, start, title, onClose, onRemove, saveName }) => {
  const [i, setI] = useState(start);
  const touchX = useRef<number | null>(null);
  const n = photos.length;
  const idx = Math.min(i, n - 1);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft') setI((x) => Math.max(0, x - 1));
      if (e.key === 'ArrowRight') setI((x) => Math.min(n - 1, x + 1));
    };
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey); };
  }, [n, onClose]);

  useEffect(() => { if (!n) onClose(); }, [n, onClose]);
  if (!n) return null;

  const remove = () => {
    onRemove?.(idx);
    if (idx >= n - 1) setI(Math.max(0, n - 2));
  };
  const navBtn = 'absolute top-1/2 -translate-y-1/2 grid h-12 w-12 place-items-center rounded-full bg-black/50 text-white disabled:opacity-0';

  return createPortal(
    <div className="fixed inset-0 z-[90] flex flex-col bg-black" role="dialog" aria-label="Xem ảnh">
      <div className="flex items-center gap-2 p-3 pt-[max(0.75rem,env(safe-area-inset-top))] text-white">
        <button type="button" onClick={onClose} className="grid h-10 w-10 place-items-center rounded-full bg-white/10" aria-label="Đóng"><X className="h-6 w-6" /></button>
        <p className="min-w-0 flex-1 truncate text-sm font-semibold">{title} · {idx + 1}/{n}</p>
      </div>
      <div className="relative min-h-0 flex-1"
        onTouchStart={(e) => { touchX.current = e.touches[0].clientX; }}
        onTouchEnd={(e) => {
          if (touchX.current === null) return;
          const dx = e.changedTouches[0].clientX - touchX.current;
          touchX.current = null;
          if (dx > 50) setI(Math.max(0, idx - 1));
          if (dx < -50) setI(Math.min(n - 1, idx + 1));
        }}>
        <img src={photos[idx]} alt={`${title || 'Ảnh'} ${idx + 1}`} className="h-full w-full object-contain" />
        <button type="button" onClick={() => setI(idx - 1)} disabled={idx === 0} className={`${navBtn} left-2`} aria-label="Ảnh trước"><ChevronLeft className="h-7 w-7" /></button>
        <button type="button" onClick={() => setI(idx + 1)} disabled={idx >= n - 1} className={`${navBtn} right-2`} aria-label="Ảnh sau"><ChevronRight className="h-7 w-7" /></button>
      </div>
      <div className="flex justify-center gap-3 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {onRemove && (
          <button type="button" onClick={remove} className="inline-flex h-12 items-center gap-2 rounded-xl bg-danger-fg px-6 text-sm font-bold text-white active:opacity-80">
            <Trash2 className="h-5 w-5" /> XÓA ẢNH NÀY
          </button>
        )}
        {saveName && (
          <a href={photos[idx]} download={saveName(idx)} className="inline-flex h-12 items-center gap-2 rounded-xl bg-success-fg px-6 text-sm font-bold text-white active:opacity-80">
            <Download className="h-5 w-5" /> LƯU ẢNH NÀY
          </a>
        )}
        <button type="button" onClick={onClose} className="inline-flex h-12 items-center rounded-xl bg-white/15 px-6 text-sm font-bold text-white active:bg-white/25">{onRemove ? 'GIỮ ẢNH' : 'ĐÓNG'}</button>
      </div>
    </div>,
    document.body,
  );
};
