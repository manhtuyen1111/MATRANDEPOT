// ============================================================================
// QUÉT SỐ CONTAINER BẰNG CAMERA (lấy từ app giám định giamdinhMTD — người dùng 2026-12-05)
//   * OCR chạy NGAY TRÊN MÁY (Tesseract, không gửi ảnh đi đâu, không tốn phí).
//   * CHỈ nhận số qua kiểm tra chữ số cuối theo ISO 6346 → đọc sai 1 ký tự là bị loại,
//     không bao giờ điền số sai vào phiếu; app quét liên tục tới khi đọc đúng.
// ============================================================================

// Giá trị chữ cái ISO 6346 (bỏ các bội số của 11)
const LETTER: Record<string, number> = {};
(() => {
  let v = 10;
  for (const c of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
    if (v % 11 === 0) v++;
    LETTER[c] = v++;
  }
})();

/** Chữ số kiểm tra của 10 ký tự đầu (VD "CSQU305438" → 3). */
export function checkDigit(first10: string): number {
  let sum = 0;
  for (let i = 0; i < 10; i++) {
    const c = first10[i];
    const n = i < 4 ? LETTER[c] : Number(c);
    sum += n * 2 ** i;
  }
  return (sum % 11) % 10;
}

export const isValidContainerNo = (no: string) =>
  /^[A-Z]{3}[UJZ]\d{7}$/.test(no) && checkDigit(no.slice(0, 10)) === Number(no[10]);

// OCR hay nhầm chữ ↔ số: sửa theo VỊ TRÍ (4 đầu là chữ, 7 sau là số)
const TO_LETTER: Record<string, string> = { '0': 'O', '1': 'I', '2': 'Z', '5': 'S', '8': 'B', '6': 'G', '4': 'A', '7': 'T' };
const TO_DIGIT: Record<string, string> = { O: '0', Q: '0', D: '0', U: '0', I: '1', L: '1', T: '1', J: '1', Z: '2', S: '5', B: '8', G: '6', A: '4' };

/**
 * Tìm số container hợp lệ trong chữ OCR đọc được (có thể nhiều dòng, có khoảng trắng / khung chữ số cuối).
 * Trả về số đúng chuẩn ISO 6346 hoặc null.
 */
export function extractContainerNo(text: string): string | null {
  return readContainerNo(text)?.no ?? null;
}

/** exact = OCR đọc đúng nguyên văn (không phải sửa ký tự nào) → tin cậy cao, nhận ngay. */
export function readContainerNo(text: string): { no: string; exact: boolean } | null {
  const flat = text.toUpperCase().replace(/[^A-Z0-9]/g, '');
  let fixed: string | null = null;
  for (let i = 0; i + 11 <= flat.length; i++) {
    const w = flat.slice(i, i + 11);
    if (isValidContainerNo(w)) return { no: w, exact: true };
    if (!fixed) {
      const head = [...w.slice(0, 4)].map((c) => TO_LETTER[c] ?? c).join('');
      const tail = [...w.slice(4)].map((c) => TO_DIGIT[c] ?? c).join('');
      if (isValidContainerNo(head + tail)) fixed = head + tail;
    }
  }
  return fixed ? { no: fixed, exact: false } : null;
}

// ---------------------------------------------------------------------------
// Bộ OCR (tải 1 lần, dùng lại) — Tesseract chỉ tải khi mở màn quét
// ---------------------------------------------------------------------------
type Worker = { recognize: (img: HTMLCanvasElement) => Promise<{ data: { text: string } }>; terminate: () => Promise<unknown> };
let workerP: Promise<Worker> | null = null;

export function ocrWorker(): Promise<Worker> {
  if (!workerP) {
    workerP = (async () => {
      const { createWorker, PSM } = await import('tesseract.js');
      // Tắt từ điển tiếng Anh: số cont không phải từ → đọc nhanh hơn, không bị "sửa" thành từ có nghĩa
      const w = await createWorker('eng', 1, {}, { load_system_dawg: '0', load_freq_dawg: '0' });
      await w.setParameters({
        tessedit_char_whitelist: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 ',
        tessedit_pageseg_mode: PSM.SPARSE_TEXT, // số cont có thể 1 dòng hoặc 2 dòng (MSKU / 123456 7)
      });
      return w as unknown as Worker;
    })().catch((e) => {
      workerP = null;
      throw e;
    });
  }
  return workerP;
}

/** Làm nét ảnh cho OCR: xám + kéo tương phản; invert=true cho chữ trắng trên nền tối (phần lớn vỏ cont). */
export function prepareForOcr(src: HTMLCanvasElement, invert: boolean): HTMLCanvasElement {
  const ctx = src.getContext('2d', { willReadFrequently: true })!;
  const img = ctx.getImageData(0, 0, src.width, src.height);
  const d = img.data;
  let min = 255, max = 0;
  const g = new Uint8ClampedArray(d.length / 4);
  for (let i = 0, j = 0; i < d.length; i += 4, j++) {
    const y = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
    g[j] = y;
    if (y < min) min = y;
    if (y > max) max = y;
  }
  const range = Math.max(1, max - min);
  for (let i = 0, j = 0; i < d.length; i += 4, j++) {
    let y = ((g[j] - min) * 255) / range;
    if (invert) y = 255 - y;
    d[i] = d[i + 1] = d[i + 2] = y;
  }
  ctx.putImageData(img, 0, 0);
  return src;
}
