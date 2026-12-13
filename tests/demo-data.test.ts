import { describe, expect, it } from 'vitest';
import { createDemoState } from '../src/services/demoData';
import { containerPaymentInfo } from '../src/services/payments';

describe('DEC-108: dữ liệu test đầy đủ trường hợp', () => {
  it('tạo được bằng đúng các hàm nghiệp vụ và có đủ trường hợp', () => {
    const s = createDemoState();
    const yard = s.containers.filter((c) => c.status !== 'GATED_OUT');
    expect(new Set(yard.map((c) => c.size))).toEqual(new Set(['20', '40', '45']));
    expect(yard.every((c) => c.shippingLineCode === 'MSK')).toBe(true);
    const cats = new Set(yard.map((c) => containerPaymentInfo(s, c).category).filter(Boolean));
    expect(cats).toEqual(new Set(['TTTT', 'TTT', 'TTS']));
    expect(yard.some((c) => c.isOnHold)).toBe(true);
    expect(yard.some((c) => c.needsQuotation)).toBe(true);
    expect(yard.some((c) => c.needsRepair)).toBe(true);
    expect(yard.some((c) => c.needsCleaning)).toBe(true);
    expect(s.paymentReceipts.some((r) => r.receiptNo.startsWith('PT-TT-'))).toBe(true);
    expect(s.paymentReceipts.some((r) => r.receiptNo.startsWith('PT-TTR-'))).toBe(true);
    expect(s.paymentTransactions.some((t) => t.status === 'PENDING')).toBe(true);
    expect(s.gateOutOrders.some((o) => o.status === 'GATE_OUT_OK')).toBe(true);
    expect(s.gateOutOrders.some((o) => o.status === 'PENDING_FORKLIFT')).toBe(true);
    expect(s.containers.some((c) => c.forkliftShiftTask === 'HA_KE_GIAM_DINH' && c.status === 'IN_YARD')).toBe(true);
    expect(s.containers.some((c) => c.forkliftShiftTask === 'HA_KE_GIAM_DINH' && c.status === 'WAITING_PLACEMENT')).toBe(true);
    expect(new Set(s.paymentReceipts.map((r) => r.invoiceStatus))).toEqual(new Set(['CHUA_XHD', 'YEU_CAU_XHD', 'DA_XHD']));
    expect(new Set(s.feedbacks.map((f) => f.status))).toEqual(new Set(['DA_XU_LY', 'MOI']));
    expect(new Set(s.vesselLists.map((l) => l.mode))).toEqual(new Set(['NHAP_TAU', 'XUAT_TAU']));
  });
});

describe('DEC-148: dữ liệu test — danh mục theo người dùng + danh sách lớn', () => {
  it('1 hãng tàu MSK, 10 khách hàng, công ty MATRAN, biểu giá 20DC / 40DC / 40HC / 45HC + rác LV1 / LV2', () => {
    const s = createDemoState();
    expect(s.partners.filter((p) => p.isShippingLine).map((p) => p.code)).toEqual(['MSK']);
    expect(s.partners.filter((p) => p.isCustomer)).toHaveLength(10);
    expect(s.companyProfile).toMatchObject({ name: 'CÔNG TY CỔ PHẦN MATRAN', shortName: 'MATRAN DEPOT', phone: '0912907980', email: 'Matran@gmail.com' });
    const lolo = s.feeCatalog.filter((f) => f.category === 'NANG_HA').map((f) => String(f.size) + f.type + '=' + f.defaultAmountInclVat).sort();
    expect(lolo).toEqual(['20DC=1000000', '40DC=1500000', '40HC=1500000', '45HC=1500000']);
    expect(s.feeCatalog.filter((f) => f.category === 'THU_GOM_RAC').map((f) => [f.name, f.defaultAmountInclVat])).toEqual([['THU GOM RÁC LV1', 200000], ['THU GOM RÁC LV2', 500000]]);
    expect(s.feeCatalog).toHaveLength(6);
  });

  it('nhiều lượt cho mọi tác nghiệp (đủ để thử lọc / phân trang)', () => {
    const s = createDemoState();
    expect(s.gateInOrders.length).toBeGreaterThanOrEqual(90);
    expect(s.gateOutOrders.length).toBeGreaterThanOrEqual(25);
    expect(s.containers.filter((c) => c.status === 'IN_YARD').length).toBeGreaterThanOrEqual(50);
    expect(s.paymentReceipts.length).toBeGreaterThanOrEqual(50);
    expect(s.vesselLists.length).toBeGreaterThanOrEqual(6);
    expect(new Set(s.gateInOrders.map((o) => o.customerRep).filter(Boolean)).size).toBe(10);
    expect(s.containers.some((c) => c.conditionClass === 'W-SURVEY')).toBe(true);
  });
});

describe('DEC-121: phiếu thu trả trước — cột MÃ HỒ SƠ là các tác nghiệp đã dùng phiếu', () => {
  it('phiếu nạp PT-TTR- → Excel MÃ HỒ SƠ = các HV- đã trừ tiền (không phải PTT-)', async () => {
    const { collectAllPages, queryReceipts, receiptsSheet } = await import('../src/services/reports');
    const s = createDemoState();
    const topup = s.paymentReceipts.find((r) => r.receiptNo.startsWith('PT-TTR-'))!;
    const sheet = receiptsSheet(s, collectAllPages((p) => queryReceipts(s, { receiptNo: topup.receiptNo }, p)));
    const cell = String(sheet.rows[0][sheet.columns.indexOf('MÃ HỒ SƠ')]);
    expect(cell).toMatch(/^HV-/);
    expect(cell).not.toMatch(/PTT-/);
    const { masterReceiptUsage } = await import('../src/services/payments');
    const used = masterReceiptUsage(s, topup.masterReceiptCode!)!.rows.length;
    expect(used).toBe(2); // dữ liệu test: 2 lượt Hạ vỏ trả trước
    expect(cell.split(', ')).toHaveLength(used);
    // DEC-124: một mã duy nhất — phiếu thu trả trước = số phiếu PT-TTR-
    expect(sheet.rows[0][sheet.columns.indexOf('PHIẾU THU TRẢ TRƯỚC')]).toBe(topup.receiptNo);
    expect(s.masterReceipts.every((m) => m.receiptCode.startsWith('PT-TTR-'))).toBe(true);
  });
});

describe('DEC-126: Báo cáo Hạ vỏ / Cấp vỏ có cột THANH TOÁN + MÃ PHIẾU THU (như Tồn vỏ)', () => {
  it('Excel Hạ vỏ / Cấp vỏ / Tồn vỏ đủ 2 cột, đúng giá trị', async () => {
    const { gateInSheet, gateOutSheet, yardStockSheet } = await import('../src/services/reports');
    const s = createDemoState();
    const gin = gateInSheet('HẠ VỎ', s.gateInOrders, s);
    const iIn = gin.columns.indexOf('THANH TOÁN');
    expect(gin.columns[iIn + 1]).toBe('MÃ PHIẾU THU');
    const rowTT = gin.rows.find((r) => r.includes('MSKU1000011'))!;
    expect(rowTT[iIn]).toBe('TRỰC TIẾP');
    expect(String(rowTT[iIn + 1])).toMatch(/^PT-TT-/);
    const rowTTS = gin.rows.find((r) => r.includes('MSKU1000044'))!;
    expect(rowTTS[iIn]).toBe('TTS'); // DEC-245: chữ như Tồn vỏ
    expect(rowTTS[iIn + 1]).toBe('');
    const gout = gateOutSheet('CẤP VỎ', s, s.gateOutOrders);
    const iOut = gout.columns.indexOf('THANH TOÁN');
    expect(gout.columns[iOut + 1]).toBe('MÃ PHIẾU THU');
    const outTT = gout.rows.find((r) => r.includes('MSKU2000011'))!;
    expect(String(outTT[iOut + 1])).toMatch(/^PT-TT-/);
    expect(gout.columns).not.toContain('HÌNH THỨC THANH TOÁN');
    expect(yardStockSheet(s.containers, s).columns).toContain('THANH TOÁN'); // DEC-245
    expect(yardStockSheet(s.containers, s).columns).not.toContain('PHƯƠNG THỨC THANH TOÁN');
    for (const sh of [gin, gout]) for (const r of sh.rows) expect(r.length).toBe(sh.columns.length);
  });
});

describe('Dữ liệu test: hạng mục vệ sinh dùng đúng tên chuẩn (database chỉ nhận CLEANING_ITEM_OPTIONS)', () => {
  it('mọi cont / hồ sơ / danh sách tàu chỉ chứa tên chuẩn', async () => {
    const { CLEANING_ITEM_OPTIONS } = await import('../src/types/depot');
    const s = createDemoState();
    const all = [
      ...s.gateInOrders.flatMap((o) => o.cleaningItems),
      ...s.containers.flatMap((c) => c.cleaningItems),
      ...s.vesselLists.flatMap((l) => l.items.flatMap((i) => i.cleaningItems || [])),
    ];
    expect(all.length).toBeGreaterThan(0);
    expect(all.filter((x) => !(CLEANING_ITEM_OPTIONS as string[]).includes(x))).toEqual([]);
  });
});
