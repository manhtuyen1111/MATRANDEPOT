// ============================================================================
// MÀN QUÉT SỐ CONTAINER (lấy từ app giám định) — camera toàn màn hình, đưa số cont vào khung, tự nhận.
//   Quét liên tục (mỗi khung hình đọc xong → đọc khung kế tiếp), xen kẽ chữ tối / chữ sáng.
//   Chỉ nhận khi số đúng ISO 6346 VÀ 2 lần đọc liên tiếp ra cùng số → không điền nhầm.
// ============================================================================
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Zap, ZapOff } from 'lucide-react';
import { readContainerNo, ocrWorker, prepareForOcr } from '../services/containerOcr';

// Khung ngắm vừa đủ: rộng 90%, cao 40% chiều rộng — đủ số 1 hoặc 2 dòng, ít nền thừa → đọc nhanh
const BOX_W = 0.9;
const BOX_RATIO = 0.4;
const OCR_W = 720; // ảnh gửi OCR: chữ số cao ~35–50px là Tesseract đọc nhanh + chuẩn nhất; to hơn chỉ chậm thêm

export const ContainerScanner: React.FC<{ onResult: (no: string) => void; onClose: () => void }> = ({ onResult, onClose }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [status, setStatus] = useState('Đang mở camera…');
  const [seen, setSeen] = useState<string | null>(null);
  const [torch, setTorch] = useState<{ ok: boolean; on: boolean }>({ ok: false, on: false });
  const doneRef = useRef(false);
  const finish = (no: string) => {
    if (doneRef.current) return;
    doneRef.current = true;
    navigator.vibrate?.(80);
    onResult(no);
  };

  useEffect(() => {
    document.body.style.overflow = 'hidden';
    let stop = false;
    (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        });
        if (stop) return stream.getTracks().forEach((t) => t.stop());
        streamRef.current = stream;
        const v = videoRef.current!;
        v.srcObject = stream;
        await v.play().catch(() => undefined);
        const t = stream.getVideoTracks()[0];
        const caps = (t.getCapabilities?.() || {}) as { torch?: boolean; focusMode?: string[] };
        setTorch({ ok: Boolean(caps.torch), on: false });
        if (caps.focusMode?.includes('continuous')) void t.applyConstraints({ advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet] }).catch(() => undefined);
      } catch {
        setStatus('Không mở được camera — kiểm tra quyền camera.');
        return;
      }
      setStatus('Đang tải bộ nhận diện…');
      let worker;
      try {
        worker = await ocrWorker();
      } catch {
        setStatus('Không tải được bộ nhận diện (cần mạng lần đầu).');
        return;
      }
      setStatus('Đưa số container vào khung');
      const canvas = document.createElement('canvas');
      let last: string | null = null;
      let invert = true;
      while (!stop && !doneRef.current) {
        const v = videoRef.current;
        if (!v || !v.videoWidth) {
          await new Promise((r) => setTimeout(r, 100));
          continue;
        }
        // Cắt đúng vùng khung ngắm (video hiển thị object-cover)
        const sw = window.innerWidth, sh = window.innerHeight;
        const scale = Math.max(sw / v.videoWidth, sh / v.videoHeight);
        const offX = (v.videoWidth * scale - sw) / 2, offY = (v.videoHeight * scale - sh) / 2;
        const bw = sw * BOX_W, bh = bw * BOX_RATIO;
        const bx = (sw - bw) / 2, by = sh * 0.38 - bh / 2;
        const cx = (bx + offX) / scale, cy = (by + offY) / scale, cw = bw / scale, ch = bh / scale;
        canvas.width = OCR_W;
        canvas.height = Math.round((OCR_W * ch) / cw);
        canvas.getContext('2d', { willReadFrequently: true })!.drawImage(v, cx, cy, cw, ch, 0, 0, canvas.width, canvas.height);
        prepareForOcr(canvas, invert);
        let hit: { no: string; exact: boolean } | null = null;
        try {
          hit = readContainerNo((await worker.recognize(canvas)).data.text);
        } catch {
          /* khung lỗi → khung kế */
        }
        if (stop || doneRef.current) break;
        if (hit) {
          setSeen(hit.no);
          // Nhận NGAY khi: đọc đúng nguyên văn (đã qua chữ số kiểm tra) hoặc lần 2 ra cùng số
          if (hit.exact || hit.no === last) {
            finish(hit.no);
            return;
          }
          last = hit.no; // giữ kiểu xử lý ảnh vừa đọc ra số → lần sau đọc lại đúng kiểu đó
        } else {
          invert = !invert; // chưa ra → thử kiểu chữ sáng / chữ tối còn lại
        }
      }
    })();
    return () => {
      stop = true;
      document.body.style.overflow = '';
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleTorch = async () => {
    const t = streamRef.current?.getVideoTracks()[0];
    if (!t) return;
    const on = !torch.on;
    try {
      await t.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] });
      setTorch({ ok: true, on });
    } catch {
      /* máy không cho bật */
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[80] bg-black" role="dialog" aria-label="Quét số container">
      <video ref={videoRef} playsInline muted className="absolute inset-0 h-full w-full object-cover" />
      {/* Khung ngắm */}
      <div className="pointer-events-none absolute left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-xl border-[3px] border-white shadow-[0_0_0_9999px_rgba(0,0,0,0.55)]"
        style={{ top: '38%', width: `${BOX_W * 100}vw`, height: `${BOX_W * BOX_RATIO * 100}vw` }} />
      <div className="absolute inset-x-0 top-0 flex items-center justify-between p-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <button type="button" onClick={onClose} className="grid h-11 w-11 place-items-center rounded-full bg-black/50 text-white" aria-label="Đóng"><X className="h-6 w-6" /></button>
        {torch.ok && (
          <button type="button" onClick={() => void toggleTorch()} className={`grid h-11 w-11 place-items-center rounded-full ${torch.on ? 'bg-amber-300 text-black' : 'bg-black/50 text-white'}`} aria-label="Đèn">
            {torch.on ? <Zap className="h-6 w-6" /> : <ZapOff className="h-6 w-6" />}
          </button>
        )}
      </div>
      <div className="absolute inset-x-0 text-center" style={{ top: `calc(38% + ${BOX_W * BOX_RATIO * 50}vw + 16px)` }}>
        <p className="text-base font-semibold text-white drop-shadow">{status}</p>
        {seen && (
          <button type="button" onClick={() => finish(seen)} className="mt-2 inline-flex flex-col items-center rounded-xl bg-success-fg px-5 py-2 text-white shadow-lg active:opacity-90">
            <span className="font-mono text-2xl font-bold tracking-wider">{seen}</span>
            <span className="text-xs font-semibold opacity-90">Bấm để chọn số này</span>
          </button>
        )}
        <p className="mx-6 mt-2 text-xs text-white/70">Giữ máy thẳng, số cont nằm ngang trong khung. Chỉ nhận số đúng chữ số kiểm tra.</p>
      </div>
    </div>,
    document.body,
  );
};
