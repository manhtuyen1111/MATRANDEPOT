// SEC-007 (docs/SECURITY): sau khi nâng jspdf 3 → 4, kiểm đúng các hàm app dùng (inspectionPdf.ts, printNow.ts) vẫn chạy.
import { describe, expect, it } from 'vitest';
import { jsPDF } from 'jspdf';

// Ảnh PNG 1×1 và JPEG 1×1 hợp lệ (như ảnh app tạo từ canvas / ảnh giám định)
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const JPEG =
  'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';

describe('jsPDF 4 — các hàm app dùng', () => {
  it('tạo A4 nhiều trang có chữ, khung, ảnh PNG / JPEG', () => {
    const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setDrawColor(200);
    doc.setFillColor(240, 240, 240);
    doc.rect(10, 10, 50, 20, 'FD');
    doc.text('MATRAN', 12, 20);
    const p = doc.getImageProperties(JPEG);
    expect(p.width).toBe(1);
    doc.addImage(JPEG, 'JPEG', 10, 40, 30, 30, undefined, 'FAST');
    doc.addPage();
    doc.addImage(PNG, 'PNG', 2, 2, 20, 20);
    expect(doc.getNumberOfPages()).toBe(2);
    doc.setPage(1);
    const out = doc.output('arraybuffer');
    expect(new TextDecoder().decode(new Uint8Array(out).slice(0, 5))).toBe('%PDF-');
  });

  it('khổ K80 tùy chỉnh (Xuất PDF phiếu)', () => {
    const doc = new jsPDF({ unit: 'mm', format: [80, 200], orientation: 'portrait' });
    doc.addImage(PNG, 'PNG', 2, 2, 76, 100);
    expect(doc.output('arraybuffer').byteLength).toBeGreaterThan(100);
  });
});
