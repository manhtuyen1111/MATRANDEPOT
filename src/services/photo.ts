// ============================================================================
// ẢNH CHỤP TÁC NGHIỆP (DEC-150, DEC-176) — nén ngay trên máy, mỗi ảnh < 200 KB.
// Dùng chung cho ảnh cửa Gate in và ảnh HOÀN THÀNH SỬA CHỮA (chỉ chạy trên trình duyệt).
// Đường dẫn kho ảnh (Supabase Storage không nhận chữ có dấu → thư mục viết không dấu):
//   door-photos   : ANH-GATE-IN/<năm>/<tháng>/<ngày>/<mã hồ sơ>-<ngẫu nhiên>.jpg
//   door-photos   : ANH-CAP-VO/<năm>/<tháng>/<ngày>/<mã hồ sơ CV->-<ngẫu nhiên>-<n>.jpg (DEC-198)
//   repair-photos : ANH-SUA-CHUA/<năm>/<tháng>/<ngày>/<mã tổ>/<số cont>/<số cont>-<giờ phút giây>-<n>.jpg
// ============================================================================

export const PHOTO_MAX_BYTES = 200_000; // < 200 KB / ảnh
const MAX_SIDE = 1600; // cạnh dài tối đa — đủ đọc rõ số cont, vết hàn

const pad = (n: number) => String(n).padStart(2, '0');
// Ngày theo giờ trên máy (Việt Nam) — thư mục theo ngày tác nghiệp
export const photoDateFolder = (d = new Date()) => `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())}`;
const safe = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'D').replace(/[^A-Za-z0-9-]+/g, '-').toUpperCase() || 'KHAC';

export function gateInPhotoPath(dossierCode: string, d = new Date()): string {
  return `ANH-GATE-IN/${photoDateFolder(d)}/${safe(dossierCode)}-${crypto.randomUUID().slice(0, 8)}.jpg`;
}

// DEC-198: ảnh cấp vỏ Giám định chụp (cont MSK)
export function releasePhotoPath(gateOutCode: string, index: number, d = new Date()): string {
  return `ANH-CAP-VO/${photoDateFolder(d)}/${safe(gateOutCode)}-${crypto.randomUUID().slice(0, 8)}-${pad(index + 1)}.jpg`;
}

export function repairPhotoPath(teamCode: string, containerNo: string, index: number, d = new Date()): string {
  const no = safe(containerNo);
  return `ANH-SUA-CHUA/${photoDateFolder(d)}/${safe(teamCode)}/${no}/${no}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}-${pad(index + 1)}.jpg`;
}

// Kho chứa ảnh theo đường dẫn (ảnh cửa cũ không có thư mục ANH-GATE-IN vẫn ở door-photos)
export const photoBucket = (path: string) => (path.startsWith('ANH-SUA-CHUA/') ? 'repair-photos' : 'door-photos');

const toBlob = (canvas: HTMLCanvasElement, q: number) => new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', q));

// Cấu hình chụp trong app (màn PhotoCamera): giữ chuẩn kho ảnh ERP (DEC-176) — cạnh dài ≤ 1600, < 200 KB, làm nét nhẹ khi ảnh mềm
export type CaptureOpts = { maxSide?: number; maxBytes?: number; sharpen?: number };
export const CAPTURE: Required<CaptureOpts> = { maxSide: MAX_SIDE, maxBytes: PHOTO_MAX_BYTES, sharpen: 0.3 };

// ---------------------------------------------------------------------------
// ẢNH NÉT HƠN (lấy từ app giám định giamdinhMTD 2026-11-30 → 12-02, ngưỡng chỉnh theo ảnh thật)
//   * Đo độ nét = phương sai Laplacian trên ảnh xám thu nhỏ: số càng lớn càng nét.
//   * Chụp 4 khung giữ khung nét nhất (PhotoCamera), mờ rõ → cảnh báo (không chặn).
//   * Chỉ làm nét khi ảnh mềm; ảnh đã nét (ngoài trời đủ sáng) giữ nguyên cho tự nhiên.
// ---------------------------------------------------------------------------
export const SHARP_SAMPLE = 160;
export const BLUR_THRESHOLD = 60; // ảnh điện thoại nét ~2000, cận cảnh hơi mềm ~360
export const SHARP_ENOUGH = 600;
export const SHARP_SOFT = 250;
export const sharpenFor = (score: number, max = CAPTURE.sharpen) => (score >= SHARP_ENOUGH ? 0 : score >= SHARP_SOFT ? max / 2 : max);

/** Phương sai Laplacian của ảnh xám (0–255). */
export function laplacianVariance(gray: ArrayLike<number>, w: number, h: number): number {
  let sum = 0, sum2 = 0, n = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const l = gray[i - w] + gray[i + w] + gray[i - 1] + gray[i + 1] - 4 * gray[i];
      sum += l;
      sum2 += l * l;
      n++;
    }
  }
  if (!n) return 0;
  const mean = sum / n;
  return sum2 / n - mean * mean;
}

let sampleCanvas: HTMLCanvasElement | null = null;
/** Độ nét của vùng ảnh (đo trên bản thu nhỏ SHARP_SAMPLE px). */
export function sharpnessOf(source: CanvasImageSource, area: { x: number; y: number; w: number; h: number }): number {
  if (typeof document === 'undefined') return 0;
  const c = (sampleCanvas ||= document.createElement('canvas'));
  const s = Math.min(1, SHARP_SAMPLE / Math.max(area.w, area.h));
  const w = Math.max(3, Math.round(area.w * s)), h = Math.max(3, Math.round(area.h * s));
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) return 0;
  ctx.drawImage(source, area.x, area.y, area.w, area.h, 0, 0, w, h);
  const d = ctx.getImageData(0, 0, w, h).data;
  const g = new Float32Array(w * h);
  for (let i = 0, j = 0; j < g.length; i += 4, j++) g[j] = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
  return laplacianVariance(g, w, h);
}

/** Làm nét nhẹ tại chỗ (kernel 3×3: tâm 1+4a, 4 bên −a). */
export function sharpenCanvas(canvas: HTMLCanvasElement, amount = CAPTURE.sharpen) {
  if (!(amount > 0)) return;
  const { width: w, height: h } = canvas;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const img = ctx.getImageData(0, 0, w, h);
  const src = new Uint8ClampedArray(img.data);
  const d = img.data;
  const c = 1 + 4 * amount;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = (y * w + x) * 4;
      for (let k = 0; k < 3; k++) {
        const p = i + k;
        d[p] = c * src[p] - amount * (src[p - 4] + src[p + 4] + src[p - w * 4] + src[p + w * 4]);
      }
    }
  }
  ctx.putImageData(img, 0, 0);
}

// Vẽ nguồn ảnh (khung camera / ảnh) vào canvas cạnh dài ≤ maxSide rồi hạ chất lượng, thiếu thì thu nhỏ nhẹ — đến khi < maxBytes.
// crop: vùng cắt trên nguồn (zoom số khi camera không hỗ trợ zoom thật).
// 1 khung vẽ DÙNG CHUNG, các lần nén xếp hàng lần lượt (chống rò bộ nhớ khi chụp liên tục nhiều ảnh trên điện thoại).
export async function compressToJpeg(
  source: CanvasImageSource,
  width: number,
  height: number,
  crop?: { x: number; y: number; w: number; h: number },
  opts: CaptureOpts = {},
): Promise<Blob> {
  const area = crop || { x: 0, y: 0, w: width, h: height };
  const run = compressLock.then(() => compressOnce(source, area, opts));
  compressLock = run.catch(() => undefined);
  return run;
}
let compressLock: Promise<unknown> = Promise.resolve();
let sharedCanvas: HTMLCanvasElement | null = null;
async function compressOnce(source: CanvasImageSource, area: { x: number; y: number; w: number; h: number }, opts: CaptureOpts): Promise<Blob> {
  const maxBytes = opts.maxBytes ?? PHOTO_MAX_BYTES;
  let scale = Math.min(1, (opts.maxSide ?? MAX_SIDE) / Math.max(area.w, area.h));
  const canvas = (sharedCanvas ||= document.createElement('canvas'));
  for (let round = 0; round < 10; round++) {
    canvas.width = Math.max(1, Math.round(area.w * scale));
    canvas.height = Math.max(1, Math.round(area.h * scale));
    canvas.getContext('2d')!.drawImage(source, area.x, area.y, area.w, area.h, 0, 0, canvas.width, canvas.height);
    if (opts.sharpen) sharpenCanvas(canvas, opts.sharpen);
    // Giữ chất lượng JPEG ≥ 0,62 (thấp hơn ảnh bệt, mất tự nhiên) → thiếu chỗ thì thu nhỏ nhẹ thay vì nén nát
    for (const q of [0.85, 0.76, 0.68, 0.62]) {
      const blob = await toBlob(canvas, q);
      if (blob && blob.size < maxBytes) return blob;
    }
    scale *= 0.9;
  }
  throw new Error(`Không nén được ảnh xuống dưới ${Math.round(maxBytes / 1000)} KB.`);
}

// Vùng ảnh = TRỌN khung hình camera (máy dọc → 3:4); zoom số chỉ cắt giữa theo tỉ lệ zoom → góc nhìn rộng nhất ở 1×.
export const fullFrame = (w: number, h: number, digital = 1) => {
  const cw = w / Math.max(1, digital);
  const ch = h / Math.max(1, digital);
  return { x: (w - cw) / 2, y: (h - ch) / 2, w: cw, h: ch };
};

export const blobToDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error('Không đọc được ảnh.'));
    r.readAsDataURL(blob);
  });

const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = () => reject(new Error('Không đọc được ảnh chụp.'));
    i.src = src;
  });

// Ảnh data: → Blob JPEG < 200 KB. Ảnh đã nén sẵn (chụp trong app) thì giữ nguyên, không nén lại.
export async function photoBlob(dataUrl: string): Promise<Blob> {
  const raw = await (await fetch(dataUrl)).blob();
  if (raw.type === 'image/jpeg' && raw.size < PHOTO_MAX_BYTES) return raw;
  const img = await loadImage(dataUrl);
  return compressToJpeg(img, img.naturalWidth, img.naturalHeight);
}

// Ảnh chọn từ máy / camera hệ điều hành (File) → data: JPEG < 200 KB
export async function fileToPhoto(file: File, opts: CaptureOpts = CAPTURE): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    return blobToDataUrl(await compressToJpeg(img, img.naturalWidth, img.naturalHeight, undefined, opts));
  } finally {
    URL.revokeObjectURL(url);
  }
}

// ẢNH THU NHỎ cho lưới ảnh trên màn hình (30–60 ảnh gốc giải nén chiếm hàng trăm MB RAM → lag / văng app trên điện thoại).
// Thu về 160 px (~6 KB) một lần, giữ trong bộ nhớ đệm theo ảnh gốc. Chỉ dùng cho ảnh data: / blob: đang chụp — ảnh trong kho vẫn qua PhotoGallery (DEC-178).
const THUMB_SIDE = 160;
const thumbCache = new Map<string, string>();
const thumbWaiting = new Map<string, Promise<string>>();
const keyOf = (src: string) => `${src.length}:${src.slice(-64)}`; // khóa ngắn — không băm cả chuỗi 200 KB

export const cachedThumb = (src: string) => thumbCache.get(keyOf(src));

export function thumbOf(src: string): Promise<string> {
  const k = keyOf(src);
  const hit = thumbCache.get(k);
  if (hit) return Promise.resolve(hit);
  let job = thumbWaiting.get(k);
  if (!job) {
    job = loadImage(src)
      .then((img) => {
        const s = Math.min(1, THUMB_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.naturalWidth * s));
        c.height = Math.max(1, Math.round(img.naturalHeight * s));
        c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
        const t = c.toDataURL('image/jpeg', 0.7);
        thumbCache.set(k, t);
        if (thumbCache.size > 400) thumbCache.delete(thumbCache.keys().next().value as string);
        return t;
      })
      .catch(() => src)
      .finally(() => thumbWaiting.delete(k));
    thumbWaiting.set(k, job);
  }
  return job;
}
