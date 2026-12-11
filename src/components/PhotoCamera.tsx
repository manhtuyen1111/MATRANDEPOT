import React from 'react';
import { createPortal } from 'react-dom';
import { Camera, X, Zap, ZapOff } from 'lucide-react';
import { BLUR_THRESHOLD, CAPTURE, sharpenFor, sharpnessOf, blobToDataUrl, fullFrame, cachedThumb, compressToJpeg, fileToPhoto, thumbOf } from '../services/photo';

// ============================================================================
// MÀN CHỤP ẢNH TÁC NGHIỆP (DEC-176) — bố cục theo Camera iPhone:
//   trên: đèn (trái) • số ảnh (giữa) • đóng (phải)
//   giữa: khung ngắm toàn màn, chụm 2 ngón để zoom
//   dưới: ống kính 0.5 / 1× / 2× / 3× → ảnh vừa chụp (trái) • nút chụp tròn trắng (giữa) • Xong (phải)
// Chụp liên tục: mỗi lần bấm lấy khung hình ngay, nén < 200 KB chạy ngầm (không chặn nút chụp).
// Bản này lấy từ app giám định giamdinhMTD (02/12/2026): chống rung 4 khung, cảnh báo mờ, khung 3:4 + lưới 3×3,
// dò camera chính có đèn (Android), gom ảnh khi chụp liên tục, ảnh thu nhỏ — ảnh vẫn theo chuẩn kho ERP (CAPTURE, DEC-176).
// Zoom xa 0.5: camera có zoom < 1 (Android) hoặc có camera góc siêu rộng (iPhone) — không có thì ẩn nút 0.5.
// Đèn: bật đèn liên tục khi máy / trình duyệt hỗ trợ (trình duyệt web không điều khiển được đèn nháy lúc chụp).
// ============================================================================

type ZoomCaps = { min: number; max: number; step?: number };
type TrackCaps = MediaTrackCapabilities & { zoom?: ZoomCaps; torch?: boolean };
type Constraint = MediaTrackConstraintSet & { zoom?: number; torch?: boolean };

const DIGITAL_MAX = 4; // zoom số khi camera không hỗ trợ zoom thật
// Chống rung: số khung lấy mỗi lần bấm + khoảng cách (máy yếu bị chậm → giảm BURST xuống 3 hoặc 1 = tắt)
const BURST = 4;
const BURST_GAP = 70; // ms
const WIDE_LABEL = /ultra|siêu rộng|sieu rong|0[.,]5/i; // iPhone: "Back Ultra Wide Camera" (KHÔNG khớp "Dual Wide")
const FRONT_LABEL = /front|trước|truoc|user|selfie/i;
const WIDE_KEY = 'matran_wide_camera'; // Android: camera góc rộng đã chọn đúng trên máy này
// Android nhiều ống kính (người dùng 2026-12-02, Samsung): Chrome có khi mở NHẦM ống góc rộng làm camera chính → 1× không có đèn,
// còn nút .5 lại sang ống chính (có đèn, nhìn gần hơn) = 2 chế độ bị đảo. Camera chính = camera sau CÓ ĐÈN → dò 1 lần, nhớ trên máy.
const MAIN_KEY = 'matran_main_camera'; // cùng khóa với app giám định — dùng chung máy thì không phải dò lại
const MAIN_LABEL = /camera2? 0\b/i; // Android: ống chính thường là "camera2 0, facing back"
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Track có đèn không (torch trong capabilities, hoặc ImageCapture với một số máy) */
async function torchOf(t?: MediaStreamTrack): Promise<boolean> {
  if (!t) return false;
  if ((t.getCapabilities?.() as TrackCaps | undefined)?.torch) return true;
  const IC = (window as unknown as { ImageCapture?: new (t: MediaStreamTrack) => { getPhotoCapabilities: () => Promise<{ fillLightMode?: string[] }> } }).ImageCapture;
  if (typeof IC !== 'function') return false;
  try {
    const pc = await new IC(t).getPhotoCapabilities();
    return Boolean(pc.fillLightMode?.some((m) => m === 'flash' || m === 'torch'));
  } catch {
    return false;
  }
}

// Ảnh thu nhỏ (không giải nén ảnh gốc)
export const Thumb = React.memo(function Thumb({ src, alt, className }: { src: string; alt: string; className?: string }) {
  const [t, setT] = React.useState(() => cachedThumb(src) || '');
  React.useEffect(() => {
    let off = false;
    const hit = cachedThumb(src);
    if (hit) setT(hit);
    else void thumbOf(src).then((x) => !off && setT(x));
    return () => { off = true; };
  }, [src]);
  return t ? <img src={t} alt={alt} className={className} decoding="async" /> : <span className={`block animate-pulse bg-white/10 ${className || ''}`} aria-label={alt} />;
});

export const PhotoCamera: React.FC<{
  title: string;
  count: number; // số ảnh đã có
  max: number;
  lastPhoto?: string;
  onAdd: (dataUrls: string[]) => void; // gom nhiều ảnh / lần (đang chụp không vẽ lại cả phiếu)
  onClose: () => void;
}> = ({ title, count, max, lastPhoto, onAdd, onClose }) => {
  const capture = CAPTURE;
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const streamRef = React.useRef<MediaStream | null>(null);
  const fileRef = React.useRef<HTMLInputElement>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [ready, setReady] = React.useState(false);
  const [hwZoom, setHwZoom] = React.useState<ZoomCaps | null>(null);
  const [torch, setTorch] = React.useState<{ available: boolean; on: boolean }>({ available: false, on: false });
  const [wideId, setWideId] = React.useState<string | null>(null);
  const [wideCandidates, setWideCandidates] = React.useState<string[]>([]);
  const [usingWide, setUsingWide] = React.useState(false);
  const [zoom, setZoom] = React.useState(1);
  const [pinching, setPinching] = React.useState(false);
  const [pending, setPending] = React.useState(0);
  const [blink, setBlink] = React.useState(false);
  // GOM ẢNH (chống lag 2026-12-02): ảnh mới giữ tạm ở đây, ghi vào phiếu khi ngừng bấm ~2 giây hoặc đóng camera
  const bufRef = React.useRef<string[]>([]);
  const [buffered, setBuffered] = React.useState(0);
  const [last, setLast] = React.useState('');
  const onAddRef = React.useRef(onAdd);
  onAddRef.current = onAdd;
  const flushTimer = React.useRef(0);
  const flush = React.useCallback(() => {
    window.clearTimeout(flushTimer.current);
    if (!bufRef.current.length) return;
    onAddRef.current(bufRef.current.splice(0));
    setBuffered(0);
  }, []);
  const addPhoto = (url: string) => {
    bufRef.current.push(url);
    setBuffered(bufRef.current.length);
    setLast(url);
    void thumbOf(url); // ảnh thu nhỏ sẵn cho lưới ảnh
    window.clearTimeout(flushTimer.current);
    flushTimer.current = window.setTimeout(flush, 2000);
  };
  const close = React.useCallback(() => {
    flush();
    onClose();
  }, [flush, onClose]);
  React.useEffect(() => () => flush(), [flush]); // đóng ngang → vẫn ghi ảnh
  const total = count + pending + buffered;
  // KHUNG trên màn chụp = đúng phần ảnh được lưu (trọn khung hình camera)
  const viewRef = React.useRef<HTMLDivElement>(null);
  const [guide, setGuide] = React.useState<{ w: number; h: number; left: number; top: number; pos: number } | null>(null);
  const full = total >= max;

  const mainRef = React.useRef(''); // deviceId camera chính (có đèn)
  const stop = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  };
  const track = () => streamRef.current?.getVideoTracks()[0];

  const start = React.useCallback(async (deviceId?: string) => {
    stop();
    setReady(false);
    const size = { width: { ideal: 1920 }, height: { ideal: 1440 } };
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: deviceId ? { deviceId: { exact: deviceId }, ...size } : { facingMode: { ideal: 'environment' }, ...size },
    });
    streamRef.current = stream;
    const v = videoRef.current;
    if (v) {
      v.srcObject = stream;
      await v.play().catch(() => undefined);
    }
    const t = stream.getVideoTracks()[0];
    // NGOÀI TRỜI: để camera TỰ cân sáng / cân màu / lấy nét liên tục (Android hỗ trợ; iPhone tự làm sẵn) → ảnh tự nhiên, ít cháy sáng
    try {
      const c = (t?.getCapabilities?.() || {}) as { exposureMode?: string[]; whiteBalanceMode?: string[]; focusMode?: string[] };
      const adv: Record<string, string> = {};
      if (c.exposureMode?.includes('continuous')) adv.exposureMode = 'continuous';
      if (c.whiteBalanceMode?.includes('continuous')) adv.whiteBalanceMode = 'continuous';
      if (c.focusMode?.includes('continuous')) adv.focusMode = 'continuous';
      if (Object.keys(adv).length) void t.applyConstraints({ advanced: [adv as MediaTrackConstraintSet] }).catch(() => undefined);
    } catch {
      /* máy không hỗ trợ */
    }
    const readCaps = async () => {
      if (streamRef.current !== stream || !t) return {} as TrackCaps;
      const caps = (t.getCapabilities?.() || {}) as TrackCaps;
      setHwZoom(caps.zoom && caps.zoom.max > caps.zoom.min ? caps.zoom : null);
      let hasTorch = Boolean(caps.torch);
      // Một số máy Android chỉ báo đèn qua ImageCapture
      if (!hasTorch && typeof (window as unknown as { ImageCapture?: unknown }).ImageCapture === 'function') {
        try {
          const IC = (window as unknown as { ImageCapture: new (t: MediaStreamTrack) => { getPhotoCapabilities: () => Promise<{ fillLightMode?: string[] }> } }).ImageCapture;
          const pc = await new IC(t).getPhotoCapabilities();
          hasTorch = Boolean(pc.fillLightMode?.some((m) => m === 'flash' || m === 'torch'));
        } catch {
          /* không hỗ trợ */
        }
      }
      setTorch((x) => ({ available: hasTorch || x.available, on: x.on && hasTorch }));
      return caps;
    };
    setTorch({ available: false, on: false });
    const caps = await readCaps();
    setTimeout(() => void readCaps(), 600);
    setTimeout(() => void readCaps(), 1500);
    setReady(true);
    return caps;
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('no-camera');
      // Mở thẳng camera chính đã dò lần trước (nếu còn)
      const savedMain = localStorage.getItem(MAIN_KEY);
      let caps = savedMain ? await start(savedMain).catch(() => null) : null;
      if (!caps) caps = await start();
      if (cancelled) return;
      let mainId = streamRef.current?.getVideoTracks()[0]?.getSettings?.().deviceId || '';
      // Chưa có zoom < 1 và camera đang mở KHÔNG có đèn → dò camera sau khác có đèn (= ống chính)
      // Đã dò ở lần mở trước (mở thẳng được camera đã lưu) → không dò lại cho nhanh
      const probed = Boolean(savedMain && mainId === savedMain);
      if (!probed && !(caps.zoom && caps.zoom.min < 1) && !(await torchOf(track()))) {
        await sleep(400); // vài máy báo đèn chậm
        if (!(await torchOf(track()))) {
          const devices = await navigator.mediaDevices.enumerateDevices();
          const back = devices.filter((d) => d.kind === 'videoinput' && d.deviceId && !FRONT_LABEL.test(d.label) && d.deviceId !== mainId);
          back.sort((a, b) => Number(MAIN_LABEL.test(b.label)) - Number(MAIN_LABEL.test(a.label)));
          let found = false;
          for (const d of back.slice(0, 4)) {
            if (cancelled) return;
            const c = await start(d.deviceId).catch(() => null);
            if (!c) continue;
            await sleep(300);
            if (await torchOf(track())) {
              caps = c;
              mainId = d.deviceId;
              found = true;
              break;
            }
          }
          if (!found) caps = await start(mainId || undefined); // không camera nào có đèn → quay lại camera ban đầu
        }
      }
      if (mainId) localStorage.setItem(MAIN_KEY, mainId);
      mainRef.current = mainId;
      if (cancelled) return;
      // Không có zoom < 1 → tìm camera góc siêu rộng (iPhone tách riêng từng ống kính); tên chỉ đọc được sau khi cho phép camera
      if (!(caps.zoom && caps.zoom.min < 1)) {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const back = devices.filter((d) => d.kind === 'videoinput' && !FRONT_LABEL.test(d.label));
        const named = back.find((d) => WIDE_LABEL.test(d.label));
        const current = mainRef.current || streamRef.current?.getVideoTracks()[0]?.getSettings?.().deviceId;
        const others = back.filter((d) => d.deviceId && d.deviceId !== current).map((d) => d.deviceId);
        if (cancelled) return;
        if (named) setWideId(named.deviceId);
        else if (others.length) {
          setWideCandidates(others);
          const saved = localStorage.getItem(WIDE_KEY);
          setWideId(saved && others.includes(saved) ? saved : others[0]);
        }
      }
    })().catch(() => !cancelled && setError('Không mở được camera trong app. Kiểm tra quyền camera của trình duyệt, hoặc bấm "Dùng camera của máy".'));
    return () => {
      cancelled = true;
      stop();
    };
  }, [start]);

  React.useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [close]);

  // Zoom: < 1 → ống kính siêu rộng; ≥ 1 → zoom thật của camera, không có thì zoom số (cắt giữa khung)
  const hwWide = Boolean(hwZoom && hwZoom.min < 1); // camera tự có zoom < 1 (Android nhiều ống kính)
  const minZoom = hwWide ? hwZoom!.min : wideId ? 0.5 : 1;
  const maxZoom = hwZoom ? Math.min(hwZoom.max, 10) : DIGITAL_MAX;
  const applyZoom = async (z: number) => {
    const next = Math.min(maxZoom, Math.max(minZoom, z));
    try {
      if (next < 1 && !hwWide && wideId) {
        if (!usingWide) {
          await start(wideId);
          setUsingWide(true);
        } else if (wideCandidates.length > 1) {
          // chưa phải góc rộng → thử camera sau kế tiếp, nhớ lựa chọn
          const nextId = wideCandidates[(wideCandidates.indexOf(wideId) + 1) % wideCandidates.length];
          await start(nextId);
          setWideId(nextId);
        }
        if (wideCandidates.length) localStorage.setItem(WIDE_KEY, wideId);
        setZoom(0.5);
        return;
      }
      if (usingWide && next >= 1) {
        await start(mainRef.current || undefined); // về đúng camera chính (có đèn)
        setUsingWide(false);
      }
      const t = track();
      const caps = (t?.getCapabilities?.() || {}) as TrackCaps;
      if (t && caps.zoom) await t.applyConstraints({ advanced: [{ zoom: Math.min(caps.zoom.max, Math.max(caps.zoom.min, next)) } as Constraint] });
      setZoom(next);
    } catch {
      /* máy không nhận mức zoom này — giữ mức cũ */
    }
  };
  const digital = !hwZoom && !usingWide && zoom > 1 ? zoom : 1;

  // Chụm 2 ngón để zoom (như iPhone)
  const pinch = React.useRef<{ dist: number; zoom: number } | null>(null);
  const raf = React.useRef(0);
  const distOf = (t: React.TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  const onTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      pinch.current = { dist: distOf(e.touches), zoom };
      setPinching(true);
    }
  };
  const onTouchMove = (e: React.TouchEvent) => {
    if (!pinch.current || e.touches.length !== 2) return;
    const z = Math.round(pinch.current.zoom * (distOf(e.touches) / pinch.current.dist) * 10) / 10;
    cancelAnimationFrame(raf.current);
    // Chụm xuống dưới 1× chỉ khi camera tự zoom được (đổi sang ống kính siêu rộng thì bấm nút .5)
    raf.current = requestAnimationFrame(() => void applyZoom(hwWide ? z : Math.max(1, z)));
  };
  const onTouchEnd = () => {
    pinch.current = null;
    setPinching(false);
  };

  const toggleTorch = async () => {
    const t = track();
    if (!t || !torch.available) return;
    const want = !torch.on;
    // Mỗi hãng Android nhận 1 kiểu lệnh → thử lần lượt
    const tries: MediaTrackConstraints[] = [
      { advanced: [{ torch: want } as Constraint] },
      { torch: want } as unknown as MediaTrackConstraints,
      { advanced: [{ fillLightMode: want ? 'torch' : 'off' } as unknown as Constraint] },
    ];
    for (const c of tries) {
      try {
        await t.applyConstraints(c);
        const on = (t.getSettings?.() as { torch?: boolean }).torch;
        if (on === undefined || on === want) {
          setTorch((x) => ({ ...x, on: want }));
          return;
        }
      } catch {
        /* thử kiểu tiếp theo */
      }
    }
    setError('Máy / trình duyệt này không cho bật đèn trong app. Hãy bật đèn pin ở thanh điều khiển của máy.');
    setTimeout(() => setError(null), 3500);
  };

  React.useEffect(() => {
    const calc = () => {
      const v = videoRef.current;
      const box = viewRef.current;
      if (!v || !box || !v.videoWidth) return;
      const W = box.clientWidth;
      const H = box.clientHeight;
      // KHUNG CHỮ NHẬT = TRỌN khung hình camera (video hiện kiểu object-contain, không bị cắt 2 mép) → thấy gì lưu nấy,
      // góc nhìn rộng nhất ở 1× (người dùng 2026-12-02: khung vuông cũ bị gần)
      const k = Math.min(W / v.videoWidth, H / v.videoHeight);
      const gw = v.videoWidth * k;
      const gh = v.videoHeight * k;
      const spare = H - gh;
      const top = spare > 0 ? Math.min(spare, Math.max(56, spare * 0.3)) : 0; // nhích lên, chừa chỗ nút chụp phía dưới
      setGuide({ w: gw, h: gh, left: (W - gw) / 2, top, pos: spare > 0 ? (top / spare) * 100 : 50 });
    };
    calc();
    const v = videoRef.current;
    v?.addEventListener('loadedmetadata', calc);
    v?.addEventListener('resize', calc);
    window.addEventListener('resize', calc);
    return () => {
      v?.removeEventListener('loadedmetadata', calc);
      v?.removeEventListener('resize', calc);
      window.removeEventListener('resize', calc);
    };
  }, [ready, digital, usingWide]);

  // Vùng ảnh (toạ độ video) đúng bằng khung đang hiện trên màn — thấy gì lưu nấy
  const guideCrop = (w: number, h: number) => fullFrame(w, h, digital);

  // Chụp: lấy khung hình ngay (đồng bộ), nén ngầm → thêm ảnh
  // CHỤP CHỐNG RUNG: lấy BURST khung liên tiếp (~0,2–0,3 s), giữ khung NÉT NHẤT; vẫn mờ rõ → cảnh báo (không chặn)
  const bursting = React.useRef(false);
  const prevJob = React.useRef<Promise<unknown>>(Promise.resolve());
  const pool = React.useRef<HTMLCanvasElement[]>([]);
  const canvases = () => {
    if (!pool.current.length) pool.current = [document.createElement('canvas'), document.createElement('canvas')];
    return pool.current as [HTMLCanvasElement, HTMLCanvasElement];
  };
  // Đóng camera → trả bộ nhớ khung vẽ ngay (iPhone giữ rất lâu nếu không)
  React.useEffect(() => () => pool.current.forEach((c) => { c.width = 0; c.height = 0; }), []);
  const [blurry, setBlurry] = React.useState(false);
  const shoot = async () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth || full || bursting.current) return;
    bursting.current = true;
    navigator.vibrate?.(12);
    setBlink(true);
    window.setTimeout(() => setBlink(false), 90);
    setPending((n) => n + 1);
    const crop = guideCrop(v.videoWidth, v.videoHeight);
    // CHỐNG LAG (2026-12-02): chỉ vẽ PHẦN TRONG KHUNG, ở đúng cỡ lưu (≤ maxSide), vào 2 khung vẽ DÙNG LẠI.
    //   Trước: mỗi lần bấm tạo 2 khung 1920×1440 ≈ 22 MB → 50 ảnh = hàng GB rác bộ nhớ → giật / văng app.
    const k = Math.min(1, capture.maxSide / Math.max(crop.w, crop.h));
    const w = Math.max(1, Math.round(crop.w * k));
    const h = Math.max(1, Math.round(crop.h * k));
    await prevJob.current; // ảnh trước nén xong mới dùng lại khung vẽ
    let [best, work] = canvases();
    let bestScore = -1;
    try {
      for (let i = 0; i < BURST; i++) {
        if (i) await new Promise((r) => setTimeout(r, BURST_GAP));
        if (work.width !== w || work.height !== h) {
          work.width = w;
          work.height = h;
        }
        work.getContext('2d')!.drawImage(v, crop.x, crop.y, crop.w, crop.h, 0, 0, w, h);
        const score = sharpnessOf(work, { x: 0, y: 0, w, h });
        if (score > bestScore) {
          bestScore = score;
          [best, work] = [work, best];
        }
      }
    } finally {
      bursting.current = false;
    }
    const isBlurry = bestScore >= 0 && bestScore < BLUR_THRESHOLD;
    setBlurry(isBlurry);
    if (isBlurry) navigator.vibrate?.([30, 60, 30]);
    // Chỉ làm nét khi ảnh hơi mềm; ảnh đã nét (ngoài trời đủ sáng) giữ nguyên cho tự nhiên
    prevJob.current = compressToJpeg(best, w, h, undefined, { ...capture, sharpen: sharpenFor(bestScore, capture.sharpen) })
      .then(blobToDataUrl)
      .then(addPhoto)
      .catch(() => setError('Không lưu được ảnh vừa chụp — chụp lại.'))
      .finally(() => setPending((n) => n - 1));
  };

  // Dự phòng: mở camera của hệ điều hành (máy không cho trình duyệt dùng camera)
  const onFiles = async (files: FileList | null) => {
    for (const f of Array.from(files || []).slice(0, Math.max(0, max - total))) {
      setPending((n) => n + 1);
      try {
        addPhoto(await fileToPhoto(f, capture));
      } catch {
        setError('Không đọc được ảnh vừa chụp — chụp lại.');
      } finally {
        setPending((n) => n - 1);
      }
    }
  };

  const lenses = [...(minZoom < 1 ? [0.5] : []), 1, 2, ...(maxZoom >= 3 ? [3] : [])];
  const activeLens = lenses.reduce((a, b) => (Math.abs(b - zoom) < Math.abs(a - zoom) ? b : a), 1);
  const zoomLabel = (z: number) => String(Math.round(z * 10) / 10).replace('.', ','); // 0,5 · 1 · 2 — như camera điện thoại

  const view = (
    <div className="fixed inset-0 z-[100] h-[100dvh] w-screen select-none overflow-hidden bg-black text-white" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-x-0 top-0 z-10 flex items-center justify-between bg-gradient-to-b from-black/70 to-transparent px-4 pb-6 pt-[max(12px,env(safe-area-inset-top))]">
        <button
          type="button"
          onClick={toggleTorch}
          disabled={!torch.available}
          aria-label={torch.on ? 'Tắt đèn' : 'Bật đèn'}
          className={`flex h-9 w-9 items-center justify-center rounded-full ${torch.on ? 'bg-amber-300 text-black' : 'bg-white/15'} disabled:opacity-30`}
        >
          {torch.on ? <Zap className="h-5 w-5" /> : <ZapOff className="h-5 w-5" />}
        </button>
        <span className="text-center leading-tight">
          <span className="block text-xs font-semibold uppercase text-white/70">{title}</span>
          <span className={`font-mono text-sm font-bold ${full ? 'text-amber-300' : ''}`} data-testid="photo-count">{total}/{max}</span>
        </span>
        <button type="button" onClick={close} aria-label="Đóng camera" className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15">
          <X className="h-5 w-5" />
        </button>
      </div>

      <div ref={viewRef} className="absolute inset-0 touch-none overflow-hidden" onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd}>
        <video ref={videoRef} playsInline muted className="h-full w-full object-contain"
          style={{ objectPosition: `50% ${guide?.pos ?? 50}%`, ...(digital > 1 ? { transform: `scale(${digital})`, transformOrigin: guide ? `${guide.left + guide.w / 2}px ${guide.top + guide.h / 2}px` : undefined } : {}) }} />
        {/* Khung chữ nhật = trọn khung hình camera: phần ngoài khung tối đi — ảnh lưu và in PDF đúng phần trong khung */}
        {ready && guide && (
          <div className="pointer-events-none absolute" style={{ left: guide.left, top: guide.top, width: guide.w, height: guide.h, boxShadow: '0 0 0 100vmax rgba(0,0,0,0.55)' }} aria-hidden>
            {/* LƯỚI 3×3 như camera iPhone (người dùng 2026-12-02) — căn thẳng cont, đặt chỗ hư vào giao điểm */}
            {[1, 2].map((k) => (
              <React.Fragment key={k}>
                <span className="absolute inset-y-0 w-px bg-white/45" style={{ left: `${(k * 100) / 3}%` }} />
                <span className="absolute inset-x-0 h-px bg-white/45" style={{ top: `${(k * 100) / 3}%` }} />
              </React.Fragment>
            ))}
          </div>
        )}
        {blink && <span className="pointer-events-none absolute inset-0 bg-black/60" />}
        {pinching && (
          <span className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-black/50 px-3 py-1 font-mono text-lg font-bold text-amber-300">
            {zoom.toFixed(1)}×
          </span>
        )}
        {full && <p className="absolute inset-x-4 top-[calc(env(safe-area-inset-top,0px)+72px)] rounded-md bg-black/60 px-3 py-2 text-center text-sm font-semibold text-amber-300">Đã đủ {max} ảnh — bấm Xong.</p>}
        {error && (
          <div className="absolute inset-x-4 top-[calc(env(safe-area-inset-top,0px)+72px)] space-y-2 rounded-md bg-danger-bg px-3 py-2 text-center text-sm text-danger-fg">
            <p>{error}</p>
            {!ready && (
              <button type="button" onClick={() => fileRef.current?.click()} className="inline-flex items-center gap-1.5 rounded-md bg-navy-900 px-3 py-2 text-xs font-bold text-white">
                <Camera className="h-4 w-4" />
                Dùng camera của máy
              </button>
            )}
          </div>
        )}
        {ready && (
          <div className="absolute z-10 flex justify-center" style={guide ? { left: guide.left, width: guide.w, top: guide.top + guide.h - 56 } : { left: 0, right: 0, bottom: 'calc(env(safe-area-inset-bottom,0px) + 132px)' }}>
            <div className="flex items-center gap-1 rounded-full bg-black/35 p-1 backdrop-blur-sm" aria-label="Ống kính">
              {lenses.map((z) => (
                <button
                  key={z}
                  type="button"
                  onClick={() => void applyZoom(z)}
                  aria-label={`Zoom ${z}x`}
                  className={`flex items-center justify-center rounded-full font-semibold tabular-nums ${
                    z === activeLens ? 'h-10 w-10 bg-black/60 text-sm text-amber-300' : 'h-8 w-8 text-xs text-white'
                  }`}
                >
                  {z === activeLens ? `${zoomLabel(zoom)}×` : zoomLabel(z)}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {blurry && (
        <div className="absolute inset-x-0 z-20 flex justify-center px-4" style={{ bottom: 'calc(max(24px, env(safe-area-inset-bottom)) + 96px)' }} role="status">
          <button type="button" onClick={() => setBlurry(false)} className="rounded-full bg-danger-fg/90 px-4 py-2 text-sm font-semibold text-white shadow-lg">
            Ảnh vừa chụp bị mờ — giữ yên máy, chụp lại? (bấm ảnh nhỏ để xem / xóa)
          </button>
        </div>
      )}
      <div className="absolute inset-x-0 bottom-0 z-10 grid grid-cols-3 items-center bg-gradient-to-t from-black/75 to-transparent px-6 pb-[max(24px,env(safe-area-inset-bottom))] pt-10">
        <button type="button" onClick={close} aria-label="Xem ảnh đã chụp" className={`relative h-12 w-12 justify-self-start overflow-hidden rounded-lg bg-white/10 ${blurry ? 'border-[3px] border-danger-fg' : 'border border-white/40'}`}>
          {(last || lastPhoto) && <Thumb src={last || lastPhoto || ''} alt="Ảnh vừa chụp" className="h-full w-full object-cover" />}
          {total > 0 && <span className="absolute right-0 top-0 rounded-bl-md bg-amber-300 px-1 font-mono text-xs font-bold text-black">{total}</span>}
        </button>
        <button
          type="button"
          onClick={ready ? () => void shoot() : () => fileRef.current?.click()}
          disabled={full}
          aria-label="Chụp ảnh"
          className="flex h-[76px] w-[76px] items-center justify-center justify-self-center rounded-full border-4 border-white disabled:opacity-40"
        >
          <span className="h-[60px] w-[60px] rounded-full bg-white transition-transform active:scale-90" />
        </button>
        <button type="button" onClick={close} disabled={pending > 0} className="justify-self-end text-base font-semibold text-amber-300 disabled:opacity-60">
          {pending > 0 ? 'Đang lưu…' : 'Xong'}
        </button>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const files = e.target.files;
          void onFiles(files).finally(() => (e.target.value = ''));
        }}
      />
    </div>
  );
  // Kết xuất phía máy chủ / test không có document → hiện tại chỗ
  return typeof document === 'undefined' ? view : createPortal(view, document.body);
};
