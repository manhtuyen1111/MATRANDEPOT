// ============================================================================
// PHIẾU GIÁM ĐỊNH PDF (người dùng 2026-12-06: "ảnh giám định làm thành file PDF như app giamdinhMTD — Hồ sơ ảnh bấm file PDF để xem")
//   Bố cục theo app giám định (inspectionPdfBuild.ts): đầu trang depot + giờ giám định → CONTAINER DETAILS →
//   Người giám định → DAMAGE DETAILS (3P: vị trí, loại hư, mô tả + ảnh) → WEAR AND TEAR → NO DAMAGES (mặt cửa đầu tiên).
//   Ảnh 2 / hàng, khung dọc 3:4. Tạo khi bấm xem (tải ảnh qua photoUrl — DEC-178), thư viện jsPDF chỉ tải lúc đó.
// ============================================================================
import type { GateInOrder } from '../types/depot';
import { EEIR_DAMAGE_TYPES } from '../types/depot';
import { formatDateTime } from '../services/datetime';
import { photoUrl } from '../services/remote/photoLink';

const plain = (s: string) => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
const SIDE_EN: Record<string, string> = { D: 'Door', F: 'Front', L: 'Left Side', R: 'Right Side', T: 'Top/Roof', U: 'Understructure', B: 'Floor', E: 'Exterior', I: 'Interior', N: 'Not Specified', X: 'Whole Container' };

async function toDataUrl(src: string): Promise<string | null> {
  try {
    if (src.startsWith('data:')) return src;
    const url = await photoUrl(src);
    const blob = await (await fetch(url)).blob();
    return await new Promise((res) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => res(null); r.readAsDataURL(blob); });
  } catch {
    return null;
  }
}

export interface InspectionPdfInput {
  order: Pick<GateInOrder, 'doorPhotoUrl' | 'survey' | 'masterDossierCode' | 'containerNo' | 'initialContainerHint' | 'shippingLineCode' | 'fieldStaffName' | 'fieldRecordedAt' | 'rackInspectedAt' | 'rackInspectedBy' | 'conditionClass'>;
  sizeType?: string;
  depot?: string;
}

export async function buildInspectionPdf({ order, sizeType, depot }: InspectionPdfInput): Promise<Blob> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  const PW = 210, PH = 297, M = 15, W = PW - 2 * M;
  const GREY: [number, number, number] = [210, 210, 210];
  let y = M;
  const text = (s: string, x: number, yy: number, o: { bold?: boolean; size?: number } = {}) => {
    doc.setFont('helvetica', o.bold ? 'bold' : 'normal'); doc.setFontSize(o.size ?? 9); doc.text(plain(s), x, yy);
  };
  const ensure = (need: number) => { if (y + need > PH - 18) { doc.addPage(); y = M; } };
  const table = (head: string[], values: string[]) => {
    ensure(14);
    const w = W / head.length;
    doc.setFillColor(...GREY); doc.rect(M, y, W, 7, 'F');
    head.forEach((t, i) => text(t, M + i * w + 2, y + 4.8, { bold: true }));
    y += 7; doc.setDrawColor(...GREY); doc.rect(M, y, W, 7);
    values.forEach((t, i) => text(t, M + i * w + 2, y + 4.8));
    y += 7;
  };
  const section = (t: string) => { ensure(12); y += 4; text(t, M, y, { bold: true, size: 10 }); y += 3; };
  const photos = async (list: string[]) => {
    const GAP = 6, CW = (W - GAP) / 2, CH = (CW * 4) / 3;
    for (let i = 0; i < list.length; i += 2) {
      ensure(CH + 4); y += 3;
      for (let j = 0; j < 2 && i + j < list.length; j++) {
        const bx = M + j * (CW + GAP);
        const img = await toDataUrl(list[i + j]);
        if (img) {
          try {
            const { width, height } = doc.getImageProperties(img);
            const k = Math.min(CW / width, CH / height);
            doc.addImage(img, 'JPEG', bx + (CW - width * k) / 2, y + (CH - height * k) / 2, width * k, height * k, undefined, 'FAST');
          } catch { /* ảnh lỗi → chỉ khung */ }
        }
        doc.setDrawColor(...GREY); doc.rect(bx, y, CW, CH);
      }
      y += CH;
    }
    y += 3;
  };

  const at = order.rackInspectedAt || order.fieldRecordedAt;
  const surveyor = order.rackInspectedBy || order.fieldStaffName || '';
  text(depot || 'MATRAN DEPOT', M, y + 5, { bold: true, size: 13 });
  text('Inspection Time', 150, y + 2, { bold: true });
  text(formatDateTime(at), 150, y + 8, { bold: true });
  y += 16;
  section('CONTAINER DETAILS');
  table(['Container No.', 'Operator', 'Size - Type', 'MoveType'], [order.containerNo || order.initialContainerHint || '-', order.shippingLineCode || '-', sizeType || '-', 'GATE IN']);
  table(['EIR / Dossier', "Surveyor's Name", 'Condition', ''], [order.masterDossierCode, surveyor, order.conditionClass, '']);

  const s = order.survey;
  if (s?.damages.length) {
    doc.addPage(); y = M;
    section('DAMAGE DETAILS — 3P AND HANDLING DAMAGES');
    for (const d of s.damages) {
      const type = EEIR_DAMAGE_TYPES.find((t) => t.code === d.damageType)?.label.split(' (')[0] || String(d.damageType);
      table(['Damage Location', 'Damage Type', 'Qty', 'Last Added'], [`${d.location} (${SIDE_EN[d.side] || d.side})`, `${d.damageCode ? `${d.damageCode} ` : ''}${type}`, String(d.qty ?? ''), formatDateTime(at).slice(0, 10)]);
      ensure(12); doc.setDrawColor(...GREY); doc.rect(M, y, W, 12);
      text('Description', M + 2, y + 4.5, { bold: true }); text(d.description || '', M + 2, y + 9.5); y += 12;
      await photos(d.photos);
    }
  }
  if (s?.wearTearPhotos.length) { doc.addPage(); y = M; section('DAMAGE DETAILS — WEAR AND TEAR'); await photos(s.wearTearPhotos); }
  const noDamage = [order.doorPhotoUrl, ...(s?.noDamagePhotos || [])].filter(Boolean) as string[];
  if (noDamage.length) { doc.addPage(); y = M; section('DAMAGE DETAILS — NO DAMAGES (door first)'); await photos(noDamage); }

  const total = doc.getNumberOfPages();
  for (let p = 1; p <= total; p++) { doc.setPage(p); text(`Page ${p} of ${total}`, PW - M - 18, PH - 10, { size: 7 }); }
  return doc.output('blob');
}

// PDF ẢNH ĐƠN GIẢN (ảnh sửa chữa, ảnh cấp vỏ…): tiêu đề + bảng thông tin + ảnh 2 / hàng
export async function buildPhotosPdf(title: string, info: [string, string][], photoList: string[]): Promise<Blob> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  const PW = 210, PH = 297, M = 15, W = PW - 2 * M, GAP = 6, CW = (W - GAP) / 2, CH = (CW * 4) / 3;
  let y = M;
  const t = (s: string, x: number, yy: number, bold = false, size = 9) => { doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(size); doc.text(plain(s), x, yy); };
  t(title, M, y + 5, true, 13); y += 12;
  for (const [k, v] of info) { t(k, M, y, true); t(v, M + 45, y); y += 6; }
  y += 2;
  for (let i = 0; i < photoList.length; i += 2) {
    if (y + CH > PH - 18) { doc.addPage(); y = M; }
    for (let j = 0; j < 2 && i + j < photoList.length; j++) {
      const bx = M + j * (CW + GAP);
      const img = await toDataUrl(photoList[i + j]);
      if (img) { try { const p = doc.getImageProperties(img); const k = Math.min(CW / p.width, CH / p.height); doc.addImage(img, 'JPEG', bx + (CW - p.width * k) / 2, y + (CH - p.height * k) / 2, p.width * k, p.height * k, undefined, 'FAST'); } catch { /* bỏ qua */ } }
      doc.setDrawColor(210, 210, 210); doc.rect(bx, y, CW, CH);
    }
    y += CH + 4;
  }
  const total = doc.getNumberOfPages();
  for (let p = 1; p <= total; p++) { doc.setPage(p); t(`Page ${p} of ${total}`, PW - M - 18, PH - 10, false, 7); }
  return doc.output('blob');
}

// Mở blob PDF ở tab mới (gọi trong sự kiện bấm — mở tab trước để trình duyệt không chặn)
export async function openPdf(make: () => Promise<Blob>): Promise<void> {
  const win = window.open('', '_blank');
  try {
    const url = URL.createObjectURL(await make());
    if (win) win.location.href = url; else window.open(url, '_blank');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (e) {
    win?.close();
    throw e;
  }
}