import { describe, expect, it } from 'vitest';
import { createInitialState, DepotState, normalizeDepotState } from '../src/services/depotStore';
import {
  addRepairTeam,
  addStaffUser,
  updateStaffUser,
  addRepairTeamMember,
  approveDamageQuotation,
  setRepairTeamMemberActive,
  completeCleaningTask,
  completeRackInspection,
  pendingRackInspections,
  completeRepairTask,
  confirmGateInPaymentAndComplete,
  confirmPrepaidCash,
  confirmReleasePayment,
  correctContainerLocation,
  createMasterPrepaidReceipt,
  createReleaseOrder,
  deleteGateInFieldRecord,
  executeGateOut,
  getBookingSummary,
  processBankTransferCallback,
  recordGateInFieldStep,
  releaseAllocatedContainer,
  shiftContainer,
  simulateDemoBankTransfer,
  toggleContainerHold,
  updateContainerLocation,
  verifyGateInOfficeAndCreatePayment,
} from '../src/services/depotOperations';
import { gateInSheet as gateInSheetOf } from '../src/services/reports';
import { buildSummaryReport, queryGateInReport, queryGateOutReport, queryReceipts, queryRepairReport, toSpreadsheetXml, toXlsxBuffer } from '../src/services/reports';
import { allocateCode } from '../src/services/codes';
import { addDepotFeeCatalogItem, deleteDepotFeeCatalogItem, nextFeeCode, feeStatus, isFeeUsed, requireUsableFee, setFeeCatalogActive, updateFeeCatalogItem, usableFees } from '../src/services/feeCatalog';
import { canOpenMenu } from '../src/services/permissions';

const as = (state: DepotState, userId: string): DepotState => ({
  ...state,
  currentUser: state.staffUsers.find((u) => u.id === userId)!,
});

const FEE_LOLO_40HC_MSK = 'fee-lolo-40-hc-maersk';
const FEE_RAC_40 = 'fee-rac-40';
const VIETLOG = 'Công ty Tiếp Vận Việt (VietLog)';

function fieldStep(state: DepotState, overrides: Partial<Parameters<typeof recordGateInFieldStep>[1]> = {}) {
  return recordGateInFieldStep(as(state, 'usr-inspector'), {
    gateInType: 'CUSTOMER_RETURN',
    shippingLineCode: 'MAERSK',
    doorPhotoUrl: 'data:image/jpeg;base64,AAA',
    conditionClass: 'AV',
    stuffingClass: 'E',
    cleaningItems: ['KHÔNG VỆ SINH'],
    manufactureYear: 2019,
    ...overrides,
  });
}

function officeStep(state: DepotState, gateInId: string, containerNo: string) {
  return verifyGateInOfficeAndCreatePayment(as(state, 'usr-office'), {
    gateInId,
    containerNo,
    size: '40',
    type: 'HC',
    truckNo: '15C-123.45',
    driverPhone: '0912 345 678',
    customerName: VIETLOG,
    shippingLineCode: 'MAERSK',
    orderDocNo: 'EIR-001',
    feeCatalogIds: [FEE_LOLO_40HC_MSK, FEE_RAC_40],
  });
}

// Hạ vỏ trọn gói tới GATE IN OK bằng TTS (không cần tiền)
function gateInTts(state: DepotState, containerNo: string, overrides = {}) {
  let s = fieldStep(state, overrides);
  const order = s.gateInOrders[0];
  s = officeStep(s, order.id, containerNo);
  s = confirmGateInPaymentAndComplete(as(s, 'usr-office'), {
    gateInId: order.id,
    paymentCategory: 'TTS',
    ttsNote: 'Hãng tàu duyệt công nợ',
  });
  return { state: s, order: s.gateInOrders.find((o) => o.id === order.id)! };
}

function placeInYard(state: DepotState, containerNo: string, slot: { blockCode: string; bay?: string; row?: string; tier?: string } = { blockCode: 'BLOCK-B' }) {
  return updateContainerLocation(as(state, 'usr-forklift'), { containerNo, ...slot, reason: 'Hạ vỏ' });
}

describe('HẠ VỎ — Giám định → Văn phòng → Thanh toán → GATE IN OK', () => {
  it('GIN-001/CR-07: mã hồ sơ HV-YYMMDD-NNN do hệ thống cấp, tăng dần, không nhận mã từ giao diện', () => {
    let s = fieldStep(createInitialState(), { initialContainerHint: 'HS-999999-999' });
    s = fieldStep(s);
    const [second, first] = s.gateInOrders;
    expect(first.masterDossierCode).toMatch(/^HV-\d{6}-001$/);
    expect(second.masterDossierCode).toMatch(/^HV-\d{6}-002$/);
    expect(first.initialContainerHint).toBeUndefined();
  });

  it('GIN-003/CR-04: Văn phòng nhập SĐT LÁI XE, chi phí chỉ lấy từ biểu giá (đơn giá theo danh mục)', () => {
    let s = fieldStep(createInitialState());
    const order = s.gateInOrders[0];
    s = officeStep(s, order.id, 'MSKU1234567');
    const updated = s.gateInOrders.find((o) => o.id === order.id)!;
    const voucher = s.vouchers.find((v) => v.id === updated.voucherId)!;
    expect(updated.driverPhone).toBe('0912345678');
    expect(updated.status).toBe('PAYMENT_PENDING');
    expect(voucher.amount).toBe(650000 + 150000);
    expect(voucher.status).toBe('PENDING');

    expect(() =>
      verifyGateInOfficeAndCreatePayment(as(s, 'usr-office'), {
        gateInId: order.id, containerNo: 'MSKU1234567', size: '40', type: 'HC', truckNo: '15C', driverPhone: '0912345678',
        customerName: VIETLOG, shippingLineCode: 'MAERSK', orderDocNo: '', feeCatalogIds: [],
      })
    ).toThrow(/CHI PHÍ/);
    expect(() =>
      verifyGateInOfficeAndCreatePayment(as(s, 'usr-office'), {
        gateInId: order.id, containerNo: 'MSKU1234567', size: '40', type: 'HC', truckNo: '15C', driverPhone: 'abc',
        customerName: VIETLOG, shippingLineCode: 'MAERSK', orderDocNo: '', feeCatalogIds: [FEE_RAC_40],
      })
    ).toThrow(/SĐT LÁI XE/);
  });

  it('GIN-004: không GATE IN OK khi chưa lập chứng từ', () => {
    const s = fieldStep(createInitialState());
    expect(() =>
      confirmGateInPaymentAndComplete(as(s, 'usr-office'), { gateInId: s.gateInOrders[0].id, paymentCategory: 'TTS', ttsNote: 'x' })
    ).toThrow(/GIN-004/);
  });

  it('GIN-006: chặn hai hồ sơ Hạ vỏ đang mở cho cùng số container', () => {
    let s = fieldStep(createInitialState());
    const a = s.gateInOrders[0];
    s = officeStep(s, a.id, 'MSKU1234567');
    s = fieldStep(s);
    const b = s.gateInOrders[0];
    expect(() => officeStep(s, b.id, 'MSKU1234567')).toThrow(/GIN-006/);
  });

  it('TTT: trừ dần Phiếu thu trả trước, GATE IN OK, không phát hành phiếu thu mới', () => {
    let s = fieldStep(createInitialState());
    const order = s.gateInOrders[0];
    s = officeStep(s, order.id, 'MSKU1234567');
    s = confirmGateInPaymentAndComplete(as(s, 'usr-office'), {
      gateInId: order.id, paymentCategory: 'TTT', scannedQrCode: 'QR-TTT-VIETLOG-001',
    });
    expect(s.gateInOrders.find((o) => o.id === order.id)!.status).toBe('GATE_IN_OK');
    expect(s.masterReceipts.find((r) => r.id === 'mpr-1')!.remainingAmount).toBe(13800000 - 800000);
    expect(s.paymentReceipts).toHaveLength(0);
    expect(s.k80Tickets[0].isPaid).toBe(true);
  });

  it('TTS: chứng từ DEFERRED (công nợ, chưa thu tiền) nhưng được GATE IN OK; K80 ghi chưa thanh toán', () => {
    const { state, order } = gateInTts(createInitialState(), 'MSKU1234567');
    expect(order.status).toBe('GATE_IN_OK');
    expect(state.vouchers.find((v) => v.id === order.voucherId)!.status).toBe('DEFERRED');
    expect(state.paymentReceipts).toHaveLength(0);
    expect(state.k80Tickets[0].isPaid).toBe(false);
  });

  it('TTTT tiền mặt: người có quyền xác nhận → giao dịch thành công → phát hành 1 PHIẾU THU PT-TT-YYMMDD-NNNN (DEC-098)', () => {
    let s = fieldStep(createInitialState());
    const order = s.gateInOrders[0];
    s = officeStep(s, order.id, 'MSKU1234567');
    s = confirmGateInPaymentAndComplete(as(s, 'usr-office'), { gateInId: order.id, paymentCategory: 'TTTT', directMethod: 'CASH' });
    expect(s.gateInOrders.find((o) => o.id === order.id)!.status).toBe('GATE_IN_OK');
    expect(s.paymentReceipts).toHaveLength(1);
    expect(s.paymentReceipts[0].receiptNo).toMatch(/^PT-TT-\d{6}-0001$/);
    expect(s.paymentReceipts[0].dossierCode).toBe(order.masterDossierCode);
  });

  it('TTTT chuyển khoản: tạo QR KHÔNG phải đã thu; chỉ callback hợp lệ mới GATE IN OK; callback lặp không tạo phiếu thu trùng', () => {
    let s = fieldStep(createInitialState());
    const order = s.gateInOrders[0];
    s = officeStep(s, order.id, 'MSKU1234567');
    s = confirmGateInPaymentAndComplete(as(s, 'usr-office'), {
      gateInId: order.id, paymentCategory: 'TTTT', directMethod: 'BANK_TRANSFER_API',
    });
    const tx = s.paymentTransactions[0];
    expect(tx.status).toBe('PENDING');
    expect(s.gateInOrders.find((o) => o.id === order.id)!.status).toBe('PAYMENT_PENDING');
    expect(s.paymentReceipts).toHaveLength(0);

    // Không được đổi sang hình thức khác khi đang chờ chuyển khoản
    expect(() =>
      confirmGateInPaymentAndComplete(as(s, 'usr-office'), { gateInId: order.id, paymentCategory: 'TTS', ttsNote: 'x' })
    ).toThrow(/chuyển khoản/);

    // Sai số tiền: từ chối
    expect(() =>
      processBankTransferCallback(s, { paymentRef: tx.paymentRef, providerTxRef: 'VCB-1', amount: 1, success: true })
    ).toThrow(/không khớp/);

    s = processBankTransferCallback(s, { paymentRef: tx.paymentRef, providerTxRef: 'VCB-1', amount: tx.amount, success: true });
    expect(s.gateInOrders.find((o) => o.id === order.id)!.status).toBe('GATE_IN_OK');
    expect(s.paymentReceipts).toHaveLength(1);

    const again = processBankTransferCallback(s, { paymentRef: tx.paymentRef, providerTxRef: 'VCB-1', amount: tx.amount, success: true });
    expect(again.paymentReceipts).toHaveLength(1);
    expect(again.containers.filter((c) => c.containerNo === 'MSKU1234567')).toHaveLength(1);
  });

  it('PAY-003: ngân hàng báo thất bại → không ghi nhận thu tiền, không GATE IN OK', () => {
    let s = fieldStep(createInitialState());
    const order = s.gateInOrders[0];
    s = officeStep(s, order.id, 'MSKU1234567');
    s = confirmGateInPaymentAndComplete(as(s, 'usr-office'), { gateInId: order.id, paymentCategory: 'TTTT', directMethod: 'BANK_TRANSFER_API' });
    const tx = s.paymentTransactions[0];
    s = processBankTransferCallback(s, { paymentRef: tx.paymentRef, providerTxRef: 'VCB-FAIL', amount: tx.amount, success: false });
    expect(s.paymentTransactions[0].status).toBe('FAILED');
    expect(s.paymentReceipts).toHaveLength(0);
    expect(s.gateInOrders.find((o) => o.id === order.id)!.status).toBe('PAYMENT_PENDING');
  });

  it('Giả lập ngân hàng (Demo) đi qua cùng cơ chế chống trùng', () => {
    let s = fieldStep(createInitialState());
    const order = s.gateInOrders[0];
    s = officeStep(s, order.id, 'MSKU1234567');
    s = confirmGateInPaymentAndComplete(as(s, 'usr-office'), { gateInId: order.id, paymentCategory: 'TTTT', directMethod: 'BANK_TRANSFER_API' });
    const txId = s.paymentTransactions[0].id;
    s = simulateDemoBankTransfer(s, { transactionId: txId });
    s = simulateDemoBankTransfer(s, { transactionId: txId });
    expect(s.paymentReceipts).toHaveLength(1);
    expect(s.gateInOrders.find((o) => o.id === order.id)!.status).toBe('GATE_IN_OK');
  });
});

describe('CR-03 & DEC-035: Vệ sinh trước Xe nâng hạ vỏ; quyền hoàn tất từng bộ phận', () => {
  it('Container có yêu cầu vệ sinh chỉ được hạ vỏ sau khi Vệ sinh xác nhận', () => {
    let { state: s } = gateInTts(createInitialState(), 'MSKU1234567', { cleaningItems: ['WW - RỬA NƯỚC'] });
    expect(() => placeInYard(s, 'MSKU1234567')).toThrow(/CR-03/);
    expect(() => completeCleaningTask(as(s, 'usr-forklift'), { containerNo: 'MSKU1234567' })).toThrow(/Không đủ quyền/);
    s = completeCleaningTask(as(s, 'usr-office'), { containerNo: 'MSKU1234567' });
    s = placeInYard(s, 'MSKU1234567');
    const c = s.containers.find((x) => x.containerNo === 'MSKU1234567' && x.status !== 'GATED_OUT')!;
    expect(c.status).toBe('IN_YARD');
    expect(s.workOrders.find((w) => w.masterDossierCode === c.masterDossierCode && w.category === 'CLEANING')!.workStatus).toBe('COMPLETED');
  });

  it('DAMAGE (DEC-040): chỉ BÁO GIÁ nhập remark → Chờ sửa chữa (không cần số tiền); chỉ SỬA CHỮA hoàn tất → AV', () => {
    let { state: s } = gateInTts(createInitialState(), 'MSKU1234567', { conditionClass: 'DAMAGE', damageRemarks: ['Móp vách'] });
    s = placeInYard(s, 'MSKU1234567');
    const quote = { containerNo: 'MSKU1234567', quotationItems: ['Móp vách'], laborHours: 2.5 };
    expect(() => approveDamageQuotation(as(s, 'usr-quotation'), { ...quote, quotationItems: [' '] })).toThrow(/REMARK/);
    expect(() => approveDamageQuotation(as(s, 'usr-quotation'), { ...quote, laborHours: 0 })).toThrow(/GIỜ CÔNG/);
    expect(() => approveDamageQuotation(as(s, 'usr-inspector'), quote)).toThrow(/Không đủ quyền/);
    expect(() => approveDamageQuotation(as(s, 'usr-office'), quote)).toThrow(/Không đủ quyền/);
    s = approveDamageQuotation(as(s, 'usr-quotation'), quote);
    const repair = { containerNo: 'MSKU1234567', teamId: 'rt-1', memberIds: ['rtm-1'], photos: ['data:image/jpeg;base64,A1', 'data:image/jpeg;base64,A2'] };
    expect(() => completeRepairTask(as(s, 'usr-office'), repair)).toThrow(/Không đủ quyền/);
    expect(() => completeRepairTask(as(s, 'usr-repair'), { ...repair, teamId: '' })).toThrow(/TỔ SỬA CHỮA/);
    expect(() => completeRepairTask(as(s, 'usr-repair'), { ...repair, memberIds: [] })).toThrow(/ít nhất 1 nhân viên/);
    expect(() => completeRepairTask(as(s, 'usr-repair'), { ...repair, memberIds: ['rtm-x'] })).toThrow();
    // DEC-176: bắt buộc 1–30 ảnh HOÀN THÀNH SỬA CHỮA
    expect(() => completeRepairTask(as(s, 'usr-repair'), { ...repair, photos: [] })).toThrow(/CHỤP ẢNH HOÀN THÀNH SỬA CHỮA/);
    expect(() => completeRepairTask(as(s, 'usr-repair'), { ...repair, photos: Array(31).fill('data:image/jpeg;base64,A') })).toThrow(/Tối đa 30/);
    s = completeRepairTask(as(s, 'usr-repair'), repair);
    expect(s.workOrders.find((w) => w.containerNo === 'MSKU1234567' && w.category === 'REPAIR')!.repairPhotos).toEqual(repair.photos);
    const c = s.containers.find((x) => x.containerNo === 'MSKU1234567')!;
    expect(c.conditionClass).toBe('AV');
    expect(c.needsRepair).toBe(false);
    const wo = s.workOrders.find((w) => w.masterDossierCode === c.masterDossierCode && w.category === 'REPAIR')!;
    expect(wo.laborHours).toBe(2.5);
    expect(wo.repairTeamCode).toBe('TO-SC-01');
    expect(wo.repairMembers).toEqual(['Đặng Kỹ Thuật Sửa Chữa']);

    // DEC-044: báo cáo sửa chữa chi tiết bắt buộc lọc, lọc được theo tổ
    expect(() => queryRepairReport(s, {})).toThrow(/khoảng thời gian/);
    expect(queryRepairReport(s, { containerNo: 'MSKU1234567', teamCode: 'TO-SC-01' }).total).toBe(1);
    expect(queryRepairReport(s, { containerNo: 'MSKU1234567', teamCode: 'TO-KHAC' }).total).toBe(0);
  });

  it('DEC-042: Danh mục tổ sửa chữa — chỉ ADMIN; thêm tổ, thêm / ngưng nhân viên', () => {
    const s0 = createInitialState();
    expect(() => addRepairTeam(as(s0, 'usr-office'), { code: 'TO-2', name: 'Tổ 2' })).toThrow(/ADMIN/);
    let s = addRepairTeam(as(s0, 'usr-admin'), { code: 'to-2', name: 'Tổ 2' });
    expect(() => addRepairTeam(s, { code: 'TO-2', name: 'Trùng' })).toThrow(/đã tồn tại/);
    const team = s.repairTeams.find((t) => t.code === 'TO-2')!;
    s = addRepairTeamMember(s, { teamId: team.id, fullName: 'Trần Văn A' });
    expect(() => addRepairTeamMember(s, { teamId: team.id, fullName: 'trần văn a' })).toThrow(/đã có/);
    const member = s.repairTeams.find((t) => t.id === team.id)!.members[0];
    s = setRepairTeamMemberActive(s, { teamId: team.id, memberId: member.id, isActive: false });
    expect(s.repairTeams.find((t) => t.id === team.id)!.members[0].isActive).toBe(false);
  });
});

describe('CR-01/CR-02: ĐẢO CHUYỂN, SỬA VỊ TRÍ, KHÓA CONTAINER', () => {
  it('YARD-002: ĐẢO CHUYỂN lưu lịch sử tác nghiệp (tên, thời gian, nhân sự, trước/sau)', () => {
    const s0 = createInitialState();
    const c = s0.containers.find((x) => x.containerNo === 'MSKU4089123')!;
    const s = shiftContainer(as(s0, 'usr-forklift'), { containerId: c.id, blockCode: 'BLOCK-DAMAGE', bay: '01', row: '01', tier: '01' });
    const h = s.locationHistory[0];
    expect(h.actionType).toBe('YARD_SHIFT');
    expect(h.fromLocation).toBe('BLOCK-A / 04-02-01');
    expect(h.toLocation).toBe('BLOCK-DAMAGE-1'); // DEC-238: Khu - Dãy
    expect(h.performedBy).toBe('Phạm Hoàng Xe Nâng');
    expect(h.performedAt).toBeTruthy();
  });

  it('YARD-003/004: từ chối ô ngoài cấu hình và ô đã có container', () => {
    const s0 = as(createInitialState(), 'usr-forklift');
    const one = s0.containers.find((x) => x.containerNo === 'ONEU2291045')!;
    // DEC-238: vị trí 2 cấp Khu → Dãy — chung dãy là bình thường; dãy ngoài cấu hình / thiếu dãy bị từ chối
    expect(() => shiftContainer(s0, { containerId: one.id, blockCode: 'BLOCK-A', bay: '99' })).toThrow(/ngoài cấu hình/);
    expect(() => shiftContainer(s0, { containerId: one.id, blockCode: 'BLOCK-A' })).toThrow(/nhập đủ: Dãy/);
    expect(shiftContainer(s0, { containerId: one.id, blockCode: 'BLOCK-A', bay: '04' }).containers.find((x) => x.id === one.id)).toMatchObject({ currentBay: '04', currentRow: null, currentTier: null });
    const a = s0.containers.find((x) => x.containerNo === 'MSKU4089123')!;
    const moved = shiftContainer(s0, { containerId: a.id, blockCode: 'BLOCK-B', bay: '05', row: '01', tier: '01' });
    expect(moved.containers.find((x) => x.id === a.id)).toMatchObject({ currentBlock: 'BLOCK-B', currentBay: null, currentRow: null, currentTier: null });
  });

  it('Không đảo chuyển / sửa vị trí container chưa có vị trí chính thức', () => {
    const s0 = createInitialState();
    const waiting = s0.containers.find((x) => x.containerNo === 'MSKU9102388')!;
    expect(() => shiftContainer(as(s0, 'usr-forklift'), { containerId: waiting.id, blockCode: 'BLOCK-A' })).toThrow(/vị trí chính thức/);
    expect(() => correctContainerLocation(as(s0, 'usr-office'), { containerId: waiting.id, blockCode: 'BLOCK-A' })).toThrow(/vị trí chính thức/);
  });

  it('SỬA VỊ TRÍ hành chính: chỉ Văn phòng/Quản lý, không tạo lịch sử ĐẢO CHUYỂN, có nhật ký kiểm toán', () => {
    const s0 = createInitialState();
    const c = s0.containers.find((x) => x.containerNo === 'MSKU4089123')!;
    expect(() => correctContainerLocation(as(s0, 'usr-forklift'), { containerId: c.id, blockCode: 'BLOCK-B' })).toThrow(/Không đủ quyền/);
    const s = correctContainerLocation(as(s0, 'usr-office'), { containerId: c.id, blockCode: 'BLOCK-B' });
    expect(s.locationHistory).toHaveLength(s0.locationHistory.length);
    expect(s.containers.find((x) => x.id === c.id)!.currentBlock).toBe('BLOCK-B');
    expect(s.auditLogs[0].actionCode).toBe('YARD_LOCATION_CORRECTION');
  });

  it('KHÓA: bắt buộc ghi chú; bị khóa thì không CẤP VỎ, vẫn ĐẢO CHUYỂN & SỬA VỊ TRÍ được', () => {
    let s = as(createInitialState(), 'usr-office');
    expect(() => toggleContainerHold(s, { containerNo: 'MSKU4089123', hold: true, reason: '  ' })).toThrow(/REMARK VĂN PHÒNG/);
    s = toggleContainerHold(s, { containerNo: 'MSKU4089123', hold: true, reason: 'Hãng tàu yêu cầu giữ' });
    const c = s.containers.find((x) => x.containerNo === 'MSKU4089123')!;
    expect(c.isOnHold).toBe(true);
    expect(() =>
      createReleaseOrder(s, {
        bookingNo: 'BK-NEW-1', customerName: VIETLOG, containerNo: 'MSKU4089123', truckNo: '15H-1', driverPhone: '0912345678',
        feeCatalogIds: [FEE_LOLO_40HC_MSK],
      })
    ).toThrow(/KHÓA/);
    s = shiftContainer(as(s, 'usr-forklift'), { containerId: c.id, blockCode: 'BLOCK-B' });
    s = correctContainerLocation(as(s, 'usr-office'), { containerId: c.id, blockCode: 'BLOCK-A', bay: '05', row: '01', tier: '01' });
    expect(s.containers.find((x) => x.id === c.id)!.currentBlock).toBe('BLOCK-A');
  });
});

describe('CR-05 CẤP VỎ — booking tự đếm, thu phí tại Văn phòng như Hạ vỏ, Xe nâng xuất bãi', () => {
  const order = (s: DepotState, containerNo: string, bookingNo = 'BK-MSK-2026-109') =>
    createReleaseOrder(as(s, 'usr-office'), {
      bookingNo, customerName: VIETLOG, containerNo, truckNo: '15H-999.99', driverPhone: '0987654321',
      feeCatalogIds: [FEE_LOLO_40HC_MSK],
    });

  it('REL-001/GOUT-001: lập lệnh → TTS → K80 cấp vỏ → Xe nâng OUT; booking đếm số đã cấp', () => {
    let s = order(createInitialState(), 'MSKU4089123');
    const go = s.gateOutOrders[0];
    expect(go.gateOutCode).toMatch(/^CV-\d{6}-001$/);
    expect(go.status).toBe('PAYMENT_PENDING');
    // Chưa thanh toán: Xe nâng không được xuất
    expect(() => executeGateOut(as(s, 'usr-forklift'), { containerNo: 'MSKU4089123' })).toThrow(/Điều kiện 4/);

    s = confirmReleasePayment(as(s, 'usr-office'), { gateOutOrderId: go.id, paymentCategory: 'TTS', ttsNote: 'Công nợ hãng tàu' });
    expect(s.gateOutOrders[0].status).toBe('PENDING_FORKLIFT');
    expect(s.k80Tickets[0].operationMode).toBe('CAP_VO');
    expect(s.k80Tickets[0].outDossierCode).toBe(go.gateOutCode);

    s = executeGateOut(as(s, 'usr-forklift'), { containerNo: 'MSKU4089123' });
    expect(s.containers.find((c) => c.containerNo === 'MSKU4089123')!.status).toBe('GATED_OUT');
    // Booking mẫu đã có sẵn 1 hồ sơ OUT (gout-1) — hệ thống đếm theo hồ sơ thực tế
    const summary = getBookingSummary(s, 'bk-msk-2026-109');
    expect(summary.gatedOut.map((o) => o.containerNo)).toEqual(['MSKU4089123', 'MSKU3190024']);
    expect(summary.issued).toHaveLength(2);
    expect(s.bookings.find((b) => b.bookingNo === 'BK-MSK-2026-109')!.allocatedContainers).toEqual([]);

    // GOUT-003 & lỗi cũ: container đã OUT không thể bị giải phóng về IN_YARD hay xuất lần nữa
    expect(() => releaseAllocatedContainer(as(s, 'usr-office'), { containerNo: 'MSKU4089123', reason: 'x' })).toThrow();
    expect(() => executeGateOut(as(s, 'usr-forklift'), { containerNo: 'MSKU4089123' })).toThrow(/GOUT-003/);
  });

  it('REL-002: không lập 2 lệnh cho cùng container', () => {
    const s = order(createInitialState(), 'MSKU4089123');
    expect(() => order(s, 'MSKU4089123', 'BK-OTHER')).toThrow(/Đã lập lệnh cấp/);
  });

  it('Booking mới chỉ cần số booking, không gán cứng số lượng', () => {
    const s = order(createInitialState(), 'MSKU4089123', 'bk-new-777');
    const b = s.bookings.find((x) => x.bookingNo === 'BK-NEW-777')!;
    expect(b.requestedQty).toBeUndefined();
    expect(getBookingSummary(s, 'BK-NEW-777').issued).toHaveLength(1);
  });

  it('DEC-027: chờ vệ sinh thì không được cấp; DAMAGE được cấp theo chỉ định (không cần ghi chú)', () => {
    const s0 = createInitialState();
    expect(() =>
      createReleaseOrder(as(s0, 'usr-office'), {
        bookingNo: 'BK-ONE', customerName: VIETLOG, containerNo: 'ONEU2291045', truckNo: '15H', driverPhone: '0912345678',
        feeCatalogIds: ['fee-lolo-20-dc-one'],
      })
    ).toThrow(/vệ sinh/);

    let { state: s } = gateInTts(s0, 'MSKU7654321', { conditionClass: 'DAMAGE', damageRemarks: ['Thủng nóc'] });
    s = placeInYard(s, 'MSKU7654321');
    s = order(s, 'MSKU7654321', 'BK-DAMAGE-1');
    const go = s.gateOutOrders[0];
    s = confirmReleasePayment(as(s, 'usr-office'), { gateOutOrderId: go.id, paymentCategory: 'TTTT', directMethod: 'CASH' });
    s = executeGateOut(as(s, 'usr-forklift'), { containerNo: 'MSKU7654321' });
    const out = s.containers.find((c) => c.containerNo === 'MSKU7654321')!;
    expect(out.status).toBe('GATED_OUT');
    expect(out.needsQuotation).toBe(false);
    expect(s.workOrders.find((w) => w.masterDossierCode === out.masterDossierCode && w.category === 'INSPECTION')!.workStatus).toBe('CANCELLED');
    expect(s.paymentReceipts[0].dossierCode).toBe(go.gateOutCode);
  });

  it('REL-004: hủy lệnh chưa thanh toán được; đã thanh toán thì chặn (chưa có quy trình hoàn tiền)', () => {
    let s = order(createInitialState(), 'MSKU4089123');
    s = releaseAllocatedContainer(as(s, 'usr-office'), { containerNo: 'MSKU4089123', reason: 'Khách đổi lịch' });
    expect(s.containers.find((c) => c.containerNo === 'MSKU4089123')!.status).toBe('IN_YARD');
    expect(getBookingSummary(s, 'BK-MSK-2026-109').cancelled).toHaveLength(1);

    s = order(s, 'MSKU4089123');
    s = confirmReleasePayment(as(s, 'usr-office'), { gateOutOrderId: s.gateOutOrders[0].id, paymentCategory: 'TTS', ttsNote: 'x' });
    expect(() => releaseAllocatedContainer(as(s, 'usr-office'), { containerNo: 'MSKU4089123', reason: 'x' })).toThrow(/hoàn tiền/);
  });

  it('Container quay lại bãi lần 2 vẫn giữ lượt lưu bãi cũ đã OUT', () => {
    let s = order(createInitialState(), 'MSKU4089123');
    s = confirmReleasePayment(as(s, 'usr-office'), { gateOutOrderId: s.gateOutOrders[0].id, paymentCategory: 'TTS', ttsNote: 'x' });
    s = executeGateOut(as(s, 'usr-forklift'), { containerNo: 'MSKU4089123' });
    s = gateInTts(s, 'MSKU4089123').state;
    const visits = s.containers.filter((c) => c.containerNo === 'MSKU4089123');
    expect(visits.map((v) => v.status).sort()).toEqual(['GATED_OUT', 'WAITING_PLACEMENT']);
  });
});

describe('CR-04 PHIẾU THU — Văn phòng tạo phiếu thu TTT', () => {
  it('DEC-047: Văn phòng tạo phiếu thu TTT (bỏ Kế toán); tạo xong là CHỜ THANH TOÁN, QR chưa dùng được; xác nhận tiền mặt → phiếu thu + Phiếu thu trả trước ACTIVE', () => {
    const s0 = createInitialState();
    const input = { customerCode: 'VIETLOG', lotDescription: 'Lô 10 cont', totalAmount: 5000000, method: 'CASH' as const };
    expect(() => createMasterPrepaidReceipt(as(s0, 'usr-forklift'), input)).toThrow(/Không đủ quyền/);
    let s = createMasterPrepaidReceipt(as(s0, 'usr-office'), input);
    const master = s.masterReceipts[0];
    expect(master.status).toBe('PENDING_PAYMENT');
    // DEC-124: cấp ngay mã PT-TTR- (chờ thanh toán), QR = QR-<mã>
    expect(master.receiptCode).toMatch(/^PT-TTR-\d{6}-0001$/);
    expect(master.qrCode).toBe(`QR-${master.receiptCode}`);
    expect(s.paymentReceipts).toHaveLength(0);

    // Dùng QR khi chưa thu tiền nạp → từ chối
    let g = fieldStep(s);
    const gi = g.gateInOrders[0];
    g = officeStep(g, gi.id, 'MSKU1234567');
    expect(() =>
      confirmGateInPaymentAndComplete(as(g, 'usr-office'), { gateInId: gi.id, paymentCategory: 'TTT', scannedQrCode: master.qrCode })
    ).toThrow(/chưa được thu tiền/);

    expect(() => confirmPrepaidCash(as(s, 'usr-forklift'), { transactionId: s.paymentTransactions[0].id })).toThrow(/Không đủ quyền/);
    s = confirmPrepaidCash(as(s, 'usr-office'), { transactionId: s.paymentTransactions[0].id });
    expect(s.masterReceipts[0].status).toBe('ACTIVE');
    expect(s.masterReceipts[0].remainingAmount).toBe(5000000);
    expect(s.paymentReceipts).toHaveLength(1);
    expect(s.paymentReceipts[0].masterReceiptCode).toBe(master.receiptCode);
    expect(() => confirmPrepaidCash(as(s, 'usr-office'), { transactionId: s.paymentTransactions[0].id })).toThrow();
  });

  it('PT-YYYY-NNNNNN tăng dần và không trùng', () => {
    let s = createInitialState();
    const a = allocateCode(s, 'PT');
    s = a.state;
    const b = allocateCode(s, 'PT');
    expect(a.code).not.toBe(b.code);
    expect(b.code).toMatch(/^PT-\d{4}-000002$/);
  });

  it('Tra cứu phiếu thu bắt buộc có bộ lọc', () => {
    const s = createInitialState();
    expect(() => queryReceipts(s, {})).toThrow(/khoảng thời gian/);
    expect(queryReceipts(s, { keyword: 'PT-' }).total).toBe(0);
  });
});

describe('CR-08 BÁO CÁO & phân quyền menu', () => {
  it('Báo cáo cấp vỏ không tự tải: phải có số container hoặc khoảng thời gian; có phân trang', () => {
    const s = createInitialState();
    expect(() => queryGateOutReport(s, ['EMPTY_RELEASE'], {})).toThrow(/số container hoặc chọn khoảng thời gian/);
    const r = queryGateOutReport(s, ['EMPTY_RELEASE'], { containerNo: 'MSKU3190024' });
    expect(r.total).toBe(1);
    expect(r.pageCount).toBe(1);
  });

  it('Báo cáo TỔNG HỢP gồm đúng 5 sheet, bắt buộc khoảng thời gian, TỒN VỎ theo thời điểm hiện tại', () => {
    const s = createInitialState();
    expect(() => buildSummaryReport(s, {})).toThrow(/khoảng thời gian/);
    const sheets = buildSummaryReport(s, { dateFrom: '2026-10-01', dateTo: '2026-10-31' });
    expect(sheets.map((x) => x.name)).toEqual(['HẠ VỎ', 'CẤP VỎ', 'XUẤT VỎ', 'NHẬP VỎ', 'TỒN VỎ']);
    expect(sheets[4].rows).toHaveLength(s.containers.filter((c) => c.status !== 'GATED_OUT').length);
    expect(toSpreadsheetXml(sheets)).toContain('ss:Name="TỒN VỎ"');
  });

  it('Menu chỉ hiển thị theo quyền', () => {
    const s = createInitialState();
    const user = (id: string) => s.staffUsers.find((u) => u.id === id)!;
    expect(canOpenMenu(user('usr-forklift'), 'XN_DAO_CHUYEN')).toBe(true);
    expect(canOpenMenu(user('usr-forklift'), 'VP_PHIEU_THU')).toBe(false);
    expect(canOpenMenu(user('usr-quotation'), 'BG_CHO_BAO_GIA')).toBe(true);
    expect(canOpenMenu(user('usr-inspector'), 'BG_CHO_BAO_GIA')).toBe(false);
    expect(canOpenMenu(user('usr-admin'), 'BC_TONG_HOP')).toBe(true);
  });
});

describe('Dữ liệu demo cũ trong localStorage', () => {
  it('Chuẩn hóa không làm mất dữ liệu; TTS cũ CONFIRMED → DEFERRED; bổ sung nhân sự Báo giá', () => {
    const legacy = createInitialState() as Partial<DepotState>;
    delete legacy.paymentTransactions;
    delete legacy.paymentReceipts;
    delete legacy.codeCounters;
    legacy.staffUsers = legacy.staffUsers!.filter((u) => u.id !== 'usr-quotation');
    legacy.vouchers = [{ ...legacy.vouchers![0], paymentCategory: 'TTS', status: 'CONFIRMED' }];
    const s = normalizeDepotState(legacy);
    expect(s.containers).toHaveLength(legacy.containers!.length);
    expect(s.vouchers[0].status).toBe('DEFERRED');
    expect(s.staffUsers.some((u) => u.id === 'usr-quotation')).toBe(true);
    expect(s.paymentReceipts).toEqual([]);
  });
});

describe('DEC-045 USER - PHÂN QUYỀN & Báo cáo Hạ vỏ', () => {
  it('Mỗi vai trò chỉ thấy màn làm việc của mình', () => {
    const s = createInitialState();
    const u = (id: string) => s.staffUsers.find((x) => x.id === id)!;
    expect(canOpenMenu(u('usr-forklift'), 'XN_CHO_HA_VO')).toBe(true);
    expect(canOpenMenu(u('usr-forklift'), 'TON_VO')).toBe(false);
    expect(canOpenMenu(u('usr-forklift'), 'BC_CAP_VO')).toBe(false);
    expect(canOpenMenu(u('usr-cleaning'), 'DM_BIEU_GIA')).toBe(false);
    expect(canOpenMenu(u('usr-repair'), 'SC_CHO_SUA_CHUA')).toBe(true);
    expect(canOpenMenu(u('usr-repair'), 'BG_CHO_BAO_GIA')).toBe(false);
    expect(canOpenMenu(u('usr-repair'), 'BC_SUA_CHUA')).toBe(true); // DEC-179: bộ phận xem báo cáo của mình
    expect(canOpenMenu(u('usr-repair'), 'BC_HA_VO')).toBe(false);
    expect(canOpenMenu(u('usr-office'), 'DM_USER')).toBe(false);
    expect(canOpenMenu(u('usr-admin'), 'DM_USER')).toBe(true);
  });

  it('Chỉ ADMIN thêm / sửa user; giữ ít nhất 1 ADMIN; không tự khóa', () => {
    const s0 = createInitialState();
    const input = { fullName: 'Nguyễn QC', email: 'qc2@matrandepot.vn', roles: ['REPAIR_STAFF' as const] };
    expect(() => addStaffUser(as(s0, 'usr-office'), input)).toThrow(/ADMIN/);
    let s = addStaffUser(as(s0, 'usr-admin'), input);
    expect(() => addStaffUser(s, input)).toThrow(/đã tồn tại/);
    expect(() => addStaffUser(s, { ...input, email: 'x@y.vn', roles: [] })).toThrow(/ít nhất 1 vai trò/);
    const added = s.staffUsers.find((x) => x.email === 'qc2@matrandepot.vn')!;
    s = updateStaffUser(s, { userId: added.id, roles: ['CLEANING'] });
    expect(s.staffUsers.find((x) => x.id === added.id)!.roles).toEqual(['CLEANING']);
    expect(() => updateStaffUser(s, { userId: 'usr-admin', isActive: false })).toThrow(/tự khóa/);
    expect(() => updateStaffUser(s, { userId: 'usr-admin', roles: ['MANAGER'] })).toThrow(/ít nhất 1 tài khoản ADMIN/);
  });

  it('Báo cáo Hạ vỏ lấy dữ liệu HẠ VỎ, bắt buộc lọc', () => {
    const { state: s } = gateInTts(createInitialState(), 'MSKU1234567');
    expect(() => queryGateInReport(s, 'CUSTOMER_RETURN', {})).toThrow(/khoảng thời gian/);
    const r = queryGateInReport(s, 'CUSTOMER_RETURN', { containerNo: 'MSKU1234567' });
    expect(r.total).toBe(1);
    expect(r.rows[0].driverPhone).toBe('0912345678');
  });
});

describe('DEC-047 / DEC-048', () => {
  it('Vai trò cũ trong dữ liệu đã lưu: cổng / hiện trường → Giám định, Kế toán giữ nguyên (DEC-111 thêm lại)', () => {
    const legacy = createInitialState() as Partial<DepotState>;
    legacy.staffUsers = [{ id: 'u1', staffCode: 'X', fullName: 'A', email: 'a@b.vn', isActive: true, roles: ['GATE_STAFF', 'YARD_STAFF', 'ACCOUNTANT'] as never }];
    expect(normalizeDepotState(legacy).staffUsers.find((u) => u.id === 'u1')!.roles).toEqual(['INSPECTOR', 'ACCOUNTANT']);
  });

  it('Thêm user Sửa chữa có sẵn vào tổ; không thêm trùng; user bị khóa không thêm được', () => {
    let s = addStaffUser(as(createInitialState(), 'usr-admin'), { fullName: 'Thợ Test', email: 'tho@test.vn', roles: ['REPAIR_STAFF'] });
    const u = s.staffUsers.find((x) => x.email === 'tho@test.vn')!;
    s = addRepairTeamMember(s, { teamId: 'rt-1', staffUserId: u.id });
    const m = s.repairTeams[0].members.find((x) => x.staffUserId === u.id)!;
    expect(m.fullName).toBe('Thợ Test');
    expect(() => addRepairTeamMember(s, { teamId: 'rt-1', staffUserId: u.id })).toThrow(/đã có/);
    s = updateStaffUser(s, { userId: u.id, isActive: false });
    expect(() => addRepairTeamMember(s, { teamId: 'rt-1', staffUserId: u.id })).toThrow();
  });

});

describe('DEC-049: bỏ QC Sửa chữa', () => {
  it('Sửa chữa hoàn tất là AV; vai trò QC cũ trong dữ liệu lưu → Sửa chữa; container "chờ nghiệm thu" cũ → AV', () => {
    const legacy = createInitialState() as Partial<DepotState>;
    legacy.staffUsers = [{ id: 'u-qc', staffCode: 'Q', fullName: 'QC', email: 'qc@x.vn', isActive: true, roles: ['REPAIR_QC'] as never }];
    legacy.containers = [{ ...legacy.containers![2], needsQcInspection: true } as never];
    const s = normalizeDepotState(legacy);
    expect(s.staffUsers[0].roles).toEqual(['REPAIR_STAFF']);
    expect(s.containers[0].conditionClass).toBe('AV');
    expect('needsQcInspection' in s.containers[0]).toBe(false);
  });
});

describe('Q-034: xuất Excel .xlsx chuẩn', () => {
  it('Báo cáo Tổng hợp → file .xlsx đọc lại được, đủ 5 sheet, có dòng tiêu đề', { timeout: 20000 }, async () => {
    const sheets = buildSummaryReport(createInitialState(), { dateFrom: '2026-10-01', dateTo: '2026-10-31' });
    const buf = await toXlsxBuffer(sheets);
    const { default: ExcelJS } = await import('exceljs');
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf);
    expect(wb.worksheets.map((w) => w.name)).toEqual(['HẠ VỎ', 'CẤP VỎ', 'XUẤT VỎ', 'NHẬP VỎ', 'TỒN VỎ']);
    const ton = wb.getWorksheet('TỒN VỎ')!;
    expect(ton.getRow(1).getCell(2).value).toBe('SỐ CONTAINER');
    expect(ton.rowCount).toBe(sheets[4].rows.length + 1);
  });
});

describe('DEC-051: phiếu thu ghi rõ tác nghiệp', () => {
  it('Hạ vỏ tiền mặt → HA_VO; Cấp vỏ tiền mặt → CAP_VO; nạp TTT → THU_TRUOC; lọc theo tác nghiệp / mở theo mã phiếu', () => {
    let s = fieldStep(createInitialState());
    const gi = s.gateInOrders[0];
    s = officeStep(s, gi.id, 'MSKU1234567');
    s = confirmGateInPaymentAndComplete(as(s, 'usr-office'), { gateInId: gi.id, paymentCategory: 'TTTT', directMethod: 'CASH' });
    s = createReleaseOrder(as(s, 'usr-office'), {
      bookingNo: 'BK-X', customerName: VIETLOG, containerNo: 'MSKU4089123', truckNo: '15H', driverPhone: '0912345678',
      feeCatalogIds: [FEE_LOLO_40HC_MSK],
    });
    s = confirmReleasePayment(as(s, 'usr-office'), { gateOutOrderId: s.gateOutOrders[0].id, paymentCategory: 'TTTT', directMethod: 'CASH' });
    s = createMasterPrepaidReceipt(as(s, 'usr-office'), { customerCode: 'VIETLOG', lotDescription: '', totalAmount: 1000000, method: 'CASH' });
    s = confirmPrepaidCash(as(s, 'usr-office'), { transactionId: s.paymentTransactions[0].id });

    const ops = s.paymentReceipts.map((r) => r.operation).sort();
    expect(ops).toEqual(['CAP_VO', 'HA_VO', 'THU_TRUOC']);
    const today = new Date().toISOString().slice(0, 10);
    expect(queryReceipts(s, { dateFrom: today, dateTo: today, operation: 'CAP_VO' }).total).toBe(1);
    const ha = s.paymentReceipts.find((r) => r.operation === 'HA_VO')!;
    const found = queryReceipts(s, { receiptNo: ha.receiptNo });
    expect(found.total).toBe(1);
    expect(found.rows[0].receipt!.receiptNo).toBe(ha.receiptNo);
  });
});

describe('DEC-052: lộ trình phiếu K80 & Văn phòng trả chứng từ', () => {
  it('Hạ vỏ có vệ sinh: 4 bước; chưa qua Vệ sinh / Xe nâng thì không trả được; xong thì trả 1 lần, kèm phiếu thu', async () => {
    const { confirmDocumentsReturn, getDriverRoute, ticketsAwaitingReturn } = await import('../src/services/driverRoute');
    let s = fieldStep(createInitialState(), { cleaningItems: ['WW - RỬA NƯỚC'] });
    const gi = s.gateInOrders[0];
    s = officeStep(s, gi.id, 'MSKU1234567');
    s = confirmGateInPaymentAndComplete(as(s, 'usr-office'), { gateInId: gi.id, paymentCategory: 'TTTT', directMethod: 'CASH' });
    const ticket = s.k80Tickets[0];
    expect(getDriverRoute(s, ticket).map((x) => x.dept)).toEqual(['VĂN PHÒNG', 'VỆ SINH', 'XE NÂNG', 'VĂN PHÒNG']);

    expect(() => confirmDocumentsReturn(as(s, 'usr-office'), { scannedQrCode: ticket.qrCode })).toThrow(/VỆ SINH/);
    s = completeCleaningTask(as(s, 'usr-cleaning'), { containerNo: 'MSKU1234567' });
    expect(() => confirmDocumentsReturn(as(s, 'usr-office'), { scannedQrCode: ticket.qrCode })).toThrow(/XE NÂNG/);
    s = placeInYard(s, 'MSKU1234567');
    expect(ticketsAwaitingReturn(s).map((t) => t.containerNo)).toContain('MSKU1234567');
    expect(() => confirmDocumentsReturn(as(s, 'usr-forklift'), { scannedQrCode: ticket.qrCode })).toThrow(/Không đủ quyền/);

    const res = confirmDocumentsReturn(as(s, 'usr-office'), { scannedQrCode: ticket.qrCode });
    expect(res.pack.receipts).toHaveLength(1);
    expect(getDriverRoute(res.state, ticket).every((x) => x.done)).toBe(true);
    expect(() => confirmDocumentsReturn(res.state, { scannedQrCode: ticket.qrCode })).toThrow(/Đã trả chứng từ/);
  });

  it('Cấp vỏ: Văn phòng → Xe nâng → Văn phòng; TTS không có phiếu thu', async () => {
    const { confirmDocumentsReturn, getDriverRoute } = await import('../src/services/driverRoute');
    let s = createReleaseOrder(as(createInitialState(), 'usr-office'), {
      bookingNo: 'BK-R', customerName: VIETLOG, containerNo: 'MSKU4089123', truckNo: '15H', driverPhone: '0912345678', feeCatalogIds: [FEE_LOLO_40HC_MSK],
    });
    s = confirmReleasePayment(as(s, 'usr-office'), { gateOutOrderId: s.gateOutOrders[0].id, paymentCategory: 'TTS', ttsNote: 'x' });
    const ticket = s.k80Tickets[0];
    expect(getDriverRoute(s, ticket).map((x) => x.dept)).toEqual(['VĂN PHÒNG', 'XE NÂNG', 'VĂN PHÒNG']);
    expect(() => confirmDocumentsReturn(as(s, 'usr-office'), { scannedQrCode: ticket.qrCode })).toThrow(/XE NÂNG/);
    s = executeGateOut(as(s, 'usr-forklift'), { containerNo: 'MSKU4089123' });
    const res = confirmDocumentsReturn(as(s, 'usr-office'), { scannedQrCode: ticket.qrCode });
    expect(res.pack.dossierCode).toMatch(/^CV-/);
    expect(res.pack.receipts).toHaveLength(0);
  });
});

describe('DEC-054: định dạng thời gian dd/MM/yyyy HH:mm:ss', () => {
  it('Hiển thị & đọc chuẩn; từ chối ngày sai; lọc theo giờ phút giây', async () => {
    const { formatDateTime, parseDateTime, maskDateTimeInput } = await import('../src/services/datetime');
    expect(formatDateTime(new Date(2026, 9, 23, 7, 5, 9))).toBe('23/10/2026 07:05:09');
    expect(parseDateTime('23/10/2026 07:05:09')!.getSeconds()).toBe(9);
    expect(parseDateTime('23/10/2026', 'end')!.getHours()).toBe(23);
    expect(parseDateTime('31/02/2026 00:00:00')).toBeNull();
    expect(parseDateTime('23/10/2026 25:00:00')).toBeNull();
    expect(maskDateTimeInput('23102026070509')).toBe('23/10/2026 07:05:09');

    // Phiếu thu tạo "bây giờ": khoảng kết thúc 1 giây trước → không thấy; khoảng bao quanh → thấy
    let s = fieldStep(createInitialState());
    const gi = s.gateInOrders[0];
    s = officeStep(s, gi.id, 'MSKU1234567');
    s = confirmGateInPaymentAndComplete(as(s, 'usr-office'), { gateInId: gi.id, paymentCategory: 'TTTT', directMethod: 'CASH' });
    const t = new Date(s.paymentTransactions[0].confirmedAt!);
    const before = formatDateTime(new Date(t.getTime() - 60_000));
    const justBefore = formatDateTime(new Date(t.getTime() - 1_000));
    const after = formatDateTime(new Date(t.getTime() + 60_000));
    expect(queryReceipts(s, { dateFrom: before, dateTo: after }).total).toBe(1);
    expect(queryReceipts(s, { dateFrom: before, dateTo: justBefore }).total).toBe(0);
    expect(() => queryReceipts(s, { dateFrom: '99/99/2026', dateTo: after })).toThrow(/dd\/mm\/yyyy/);
  });
});

describe('DEC-055: xuất Excel theo bộ lọc — Phiếu thu & mọi báo cáo', () => {
  it('Sheet PHIẾU THU đủ cột; file .xlsx có tiêu đề nền + bộ lọc cột; collectAllPages lấy hết các trang', async () => {
    const { receiptsSheet, collectAllPages, gateInSheet } = await import('../src/services/reports');
    let s = fieldStep(createInitialState());
    const gi = s.gateInOrders[0];
    s = officeStep(s, gi.id, 'MSKU1234567');
    s = confirmGateInPaymentAndComplete(as(s, 'usr-office'), { gateInId: gi.id, paymentCategory: 'TTTT', directMethod: 'CASH' });
    const sheet = receiptsSheet(s, collectAllPages((p) => queryReceipts(s, { keyword: 'MSKU1234567' }, p)));
    expect(sheet.columns).toContain('TÁC NGHIỆP');
    expect(sheet.rows[0][1]).toBe('HẠ VỎ');
    // DEC-107: số cont ngay sau tác nghiệp; không còn cột chứng từ; hình thức TT ghi chữ
    expect(sheet.columns.slice(0, 3)).toEqual(['MÃ PHIẾU THU', 'TÁC NGHIỆP', 'SỐ CONTAINER']);
    expect(sheet.rows[0][2]).toBe('MSKU1234567');
    expect(sheet.columns).not.toContain('CHỨNG TỪ');
    expect(sheet.rows[0][sheet.columns.indexOf('HÌNH THỨC TT')]).toBe('TT — TRỰC TIẾP');
    for (const row of sheet.rows) expect(row.length).toBe(sheet.columns.length);
    const inSheet = gateInSheet('HẠ VỎ', collectAllPages((p) => queryGateInReport(s, 'CUSTOMER_RETURN', { containerNo: 'MSKU1234567' }, p)));
    expect(inSheet.columns).toContain('SĐT LÁI XE');

    const { default: ExcelJS } = await import('exceljs');
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await toXlsxBuffer([sheet]));
    const ws = wb.getWorksheet('PHIẾU THU')!;
    expect(ws.getRow(1).getCell(1).font?.bold).toBe(true);
    expect(ws.autoFilter).toBeTruthy();
  });
});

describe('DEC-056: mặc định bộ lọc = 1 ngày trước → hiện tại', () => {
  it('defaultLastDayRange trả đúng 24 giờ theo định dạng chuẩn', async () => {
    const { defaultLastDayRange } = await import('../src/services/datetime');
    const r = defaultLastDayRange(new Date(2026, 9, 23, 10, 10, 10));
    expect(r).toEqual({ dateFrom: '22/10/2026 10:10:10', dateTo: '23/10/2026 10:10:10' });
  });
});

describe('DEC-057: mã QR phiếu K80 duy nhất & đóng sau khi trả chứng từ', () => {
  it('QR theo mã hồ sơ: cùng container 2 lượt / lập lệnh lại sau khi hủy đều có QR khác; phiếu đã trả chứng từ bị đóng', async () => {
    const { confirmDocumentsReturn, isTicketClosed } = await import('../src/services/driverRoute');
    // Lượt 1: hạ vỏ → hạ bãi → trả chứng từ → cấp vỏ → OUT
    let { state: s } = gateInTts(createInitialState(), 'MSKU1234567');
    const t1 = s.k80Tickets[0];
    expect(t1.qrCode).toBe(`QR-${t1.masterDossierCode}`);
    s = placeInYard(s, 'MSKU1234567');
    s = confirmDocumentsReturn(as(s, 'usr-office'), { scannedQrCode: t1.qrCode }).state;
    expect(isTicketClosed(s, t1)).toBe(true);
    expect(() => confirmDocumentsReturn(as(s, 'usr-office'), { scannedQrCode: t1.qrCode })).toThrow(/Đã trả chứng từ/);

    const order = (st: DepotState, b: string) =>
      createReleaseOrder(as(st, 'usr-office'), { bookingNo: b, customerName: VIETLOG, containerNo: 'MSKU1234567', truckNo: '15H', driverPhone: '0912345678', feeCatalogIds: [FEE_LOLO_40HC_MSK] });
    s = order(s, 'BK-A');
    s = releaseAllocatedContainer(as(s, 'usr-office'), { containerNo: 'MSKU1234567', reason: 'đổi lịch' });
    s = order(s, 'BK-B');
    s = confirmReleasePayment(as(s, 'usr-office'), { gateOutOrderId: s.gateOutOrders[0].id, paymentCategory: 'TTS', ttsNote: 'x' });
    const outTicket = s.k80Tickets[0];
    expect(outTicket.qrCode).toBe(`QR-${s.gateOutOrders[0].gateOutCode}`);
    s = executeGateOut(as(s, 'usr-forklift'), { scannedQrCode: outTicket.qrCode });

    // Lượt 2: cùng container quay lại bãi → QR mới
    s = gateInTts(s, 'MSKU1234567').state;
    const t2 = s.k80Tickets[0];
    const all = s.k80Tickets.map((t) => t.qrCode);
    expect(new Set(all).size).toBe(all.length);
    expect(t2.qrCode).not.toBe(t1.qrCode);
  });
});

describe('DEC-059: Giám định xóa hồ sơ hạ vỏ khi Văn phòng chưa thao tác', () => {
  it('Xóa được khi chưa thao tác, không ghi nhật ký; đã thao tác thì chặn; vai trò khác bị chặn; mã không cấp lại', () => {
    let s = fieldStep(createInitialState());
    const a = s.gateInOrders[0];
    const logs = s.auditLogs.length;
    expect(() => deleteGateInFieldRecord(as(s, 'usr-office'), { gateInId: a.id })).toThrow(/Không đủ quyền/);
    s = deleteGateInFieldRecord(as(s, 'usr-inspector'), { gateInId: a.id });
    expect(s.gateInOrders.find((o) => o.id === a.id)).toBeUndefined();
    expect(s.auditLogs.length).toBe(logs);
    s = fieldStep(s);
    expect(s.gateInOrders[0].masterDossierCode).not.toBe(a.masterDossierCode);

    const b = s.gateInOrders[0];
    s = officeStep(s, b.id, 'MSKU1234567');
    expect(() => deleteGateInFieldRecord(as(s, 'usr-inspector'), { gateInId: b.id })).toThrow(/Văn phòng xử lý/);
  });
});

describe('DEC-060: Văn phòng Hạ vỏ kiểm tra Tồn vỏ ngay khi nhập số container', () => {
  it('Cont đang tồn vỏ → báo ngay & chặn; cont đã OUT hoặc mới → cho phép', async () => {
    const { gateInContainerConflict } = await import('../src/services/depotOperations');
    const s = fieldStep(createInitialState());
    const gi = s.gateInOrders[0];
    expect(gateInContainerConflict(s, 'MSKU4089123', gi.id)).toMatch(/TỒN VỎ/);
    expect(gateInContainerConflict(s, 'MSKU3190024', gi.id)).toBeNull(); // đã OUT trước đó
    expect(gateInContainerConflict(s, 'MSKU1234567', gi.id)).toBeNull();
    expect(gateInContainerConflict(s, 'MSKU40', gi.id)).toBeNull(); // chưa nhập đủ → chưa báo
    expect(() => officeStep(s, gi.id, 'MSKU4089123')).toThrow(/TỒN VỎ/);
  });
});

describe('DEC-062 / DEC-063: thông tin công ty; theo dõi số lần in phiếu thu', () => {
  it('Chỉ Admin sửa thông tin công ty; mỗi lần in phiếu thu được ghi nhận (lần 2 = in lại, có nhật ký)', async () => {
    const { updateCompanyProfile, recordReceiptPrint } = await import('../src/services/depotOperations');
    const s0 = createInitialState();
    const profile = { ...s0.companyProfile, name: 'CÔNG TY CP MATRAN', address: 'Hải Phòng', phone: '0225 123 4567' };
    expect(() => updateCompanyProfile(as(s0, 'usr-office'), profile)).toThrow(/ADMIN/);
    expect(() => updateCompanyProfile(as(s0, 'usr-admin'), { ...profile, name: ' ' })).toThrow(/TÊN CÔNG TY/);
    let s = updateCompanyProfile(as(s0, 'usr-admin'), profile);
    expect(s.companyProfile.address).toBe('Hải Phòng');

    s = fieldStep(s);
    const gi = s.gateInOrders[0];
    s = officeStep(s, gi.id, 'MSKU1234567');
    s = confirmGateInPaymentAndComplete(as(s, 'usr-office'), { gateInId: gi.id, paymentCategory: 'TTTT', directMethod: 'CASH' });
    const no = s.paymentReceipts[0].receiptNo;
    expect(() => recordReceiptPrint(as(s, 'usr-forklift'), { receiptNo: no })).toThrow(/Không đủ quyền/);
    s = recordReceiptPrint(as(s, 'usr-office'), { receiptNo: no });
    s = recordReceiptPrint(as(s, 'usr-office'), { receiptNo: no });
    expect(s.paymentReceipts[0].printLog).toHaveLength(2);
    expect(s.auditLogs[0].actionCode).toBe('RECEIPT_REPRINT');
  });

  it('Trả chứng từ tự in → tính 1 lần in cho phiếu thu kèm theo', async () => {
    const { confirmDocumentsReturn } = await import('../src/services/driverRoute');
    const { recordReceiptPrint } = await import('../src/services/depotOperations');
    let s = fieldStep(createInitialState());
    const gi = s.gateInOrders[0];
    s = officeStep(s, gi.id, 'MSKU1234567');
    s = confirmGateInPaymentAndComplete(as(s, 'usr-office'), { gateInId: gi.id, paymentCategory: 'TTTT', directMethod: 'CASH' });
    s = placeInYard(s, 'MSKU1234567');
    const res = confirmDocumentsReturn(as(s, 'usr-office'), { scannedQrCode: s.k80Tickets[0].qrCode });
    let n = res.state;
    for (const r of res.pack.receipts) n = recordReceiptPrint(n, { receiptNo: r.receiptNo });
    expect(n.paymentReceipts[0].printLog).toHaveLength(1);
  });
});

describe('DEC-065: khóa = Remark Văn phòng; cont khóa vẫn hiện ở Cấp vỏ; Excel Tồn vỏ', () => {
  it('Khóa ghi vào Remark Văn phòng; cont chỉ vướng khóa vẫn hiện nhưng phải mở khóa mới cấp được', async () => {
    const { blockedOnlyByHold, releaseBlocker } = await import('../src/services/depotOperations');
    const { yardStockSheet } = await import('../src/services/reports');
    let s = toggleContainerHold(as(createInitialState(), 'usr-office'), { containerNo: 'MSKU4089123', hold: true, reason: 'Giữ theo yêu cầu hãng tàu' });
    let c = s.containers.find((x) => x.containerNo === 'MSKU4089123')!;
    expect(c.officeNote).toBe('Giữ theo yêu cầu hãng tàu');
    expect(blockedOnlyByHold(c)).toBe(true);
    expect(releaseBlocker(c)).toMatch(/KHÓA/);
    const sheet = yardStockSheet([c]);
    expect(sheet.rows[0]).toContain('ĐANG KHÓA');
    expect(sheet.rows[0]).toContain('Giữ theo yêu cầu hãng tàu');
    s = toggleContainerHold(s, { containerNo: 'MSKU4089123', hold: false, reason: 'Hãng tàu cho cấp' });
    c = s.containers.find((x) => x.containerNo === 'MSKU4089123')!;
    expect(blockedOnlyByHold(c)).toBe(false);
    expect(releaseBlocker(c)).toBeNull();
    s = createReleaseOrder(s, {
      bookingNo: 'BK-NEW-2', customerName: VIETLOG, containerNo: 'MSKU4089123', truckNo: '15H-2', driverPhone: '0912345678',
      feeCatalogIds: [FEE_LOLO_40HC_MSK],
    });
    expect(s.gateOutOrders[0].containerNo).toBe('MSKU4089123');
  });
});

describe('DEC-067: Tồn vỏ — lưu bãi, khóa / ghi chú hàng loạt', () => {
  it('LƯU BÃI = số ngày lịch từ gate in (ngày hạ = 0)', async () => {
    const { storageDays, parseContainerList } = await import('../src/services/core');
    expect(storageDays('2026-10-23T23:50:00', new Date('2026-10-23T23:59:00'))).toBe(0);
    expect(storageDays('2026-10-23T23:50:00', new Date('2026-10-24T00:10:00'))).toBe(1);
    expect(storageDays('2026-10-01T08:00:00', new Date('2026-10-31T07:00:00'))).toBe(30);
    expect(parseContainerList('msku4089123, TGHU2211457\nmsku4089123 ;')).toEqual(['MSKU4089123', 'TGHU2211457']);
  });

  it('Khóa / ghi chú hàng loạt: đúng quyền, bắt buộc ghi chú khi khóa, bỏ qua cont đã khóa', async () => {
    const { bulkToggleContainerHold, bulkUpdateOfficeNote } = await import('../src/services/depotOperations');
    const { yardStockSheet } = await import('../src/services/reports');
    const s0 = createInitialState();
    const ids = s0.containers.filter((c) => c.status === 'IN_YARD').slice(0, 2).map((c) => c.id);
    expect(ids.length).toBe(2);
    expect(() => bulkToggleContainerHold(as(s0, 'usr-forklift'), { containerIds: ids, hold: true, reason: 'x' })).toThrow(/Không đủ quyền/);
    expect(() => bulkToggleContainerHold(as(s0, 'usr-office'), { containerIds: ids, hold: true, reason: ' ' })).toThrow(/REMARK/);
    expect(() => bulkToggleContainerHold(as(s0, 'usr-office'), { containerIds: [], hold: true, reason: 'x' })).toThrow(/Chưa chọn/);
    const first = s0.containers.find((c) => c.id === ids[0])!;
    const pre = toggleContainerHold(as(s0, 'usr-office'), { containerNo: first.containerNo, hold: true, reason: 'Giữ trước' });
    const res = bulkToggleContainerHold(pre, { containerIds: ids, hold: true, reason: 'Hãng tàu giữ' });
    expect(res.done).toHaveLength(1);
    expect(res.skipped[0].reason).toBe('Đã khóa');
    expect(res.state.containers.filter((c) => ids.includes(c.id)).every((c) => c.isOnHold)).toBe(true);
    const noted = bulkUpdateOfficeNote(res.state, { containerIds: ids, officeNote: 'Kiểm tra lại' });
    expect(noted.state.containers.filter((c) => ids.includes(c.id)).every((c) => c.officeNote === 'Kiểm tra lại')).toBe(true);
    expect(() => bulkUpdateOfficeNote(as(s0, 'usr-forklift'), { containerIds: ids, officeNote: 'x' })).toThrow(/Không đủ quyền/);
    const sheet = yardStockSheet(noted.state.containers.filter((c) => ids.includes(c.id)));
    // DEC-128, DEC-202: TRẠNG THÁI → TIẾN ĐỘ → PHÂN LOẠI (đóng hàng) → LƯU BÃI
    expect(sheet.columns.indexOf('TIẾN ĐỘ')).toBe(sheet.columns.indexOf('TRẠNG THÁI') + 1);
    expect(sheet.columns.indexOf('PHÂN LOẠI')).toBe(sheet.columns.indexOf('TIẾN ĐỘ') + 1);
    expect(sheet.columns.indexOf('LƯU BÃI (NGÀY)')).toBe(sheet.columns.indexOf('TIẾN ĐỘ') + 2);
    expect(sheet.columns).toContain('VỊ TRÍ');
    for (const r of sheet.rows) expect(r.length).toBe(sheet.columns.length);
    expect(sheet.columns.slice(4, 8)).toEqual(['HÃNG TÀU', 'AGE', 'THỜI GIAN HẠ VỎ / NHẬP TÀU', 'VÀO BÃI BẰNG']); // DEC-129 + 2026-12-12
    expect(sheet.rows[0][sheet.columns.indexOf('VÀO BÃI BẰNG')]).toBe('HẠ VỎ');
    expect(sheet.columns).toContain('GHI CHÚ');
  });
});

describe('DEC-068: tiền tố mã theo tác nghiệp; đổi mã cũ khi nạp dữ liệu', () => {
  it('Đổi IN-/HS- → HV-, OUT-/GO- → CV-, PTM- → PTT- (cả QR, nhật ký, bộ đếm); không đụng GIN-/CT-', async () => {
    const { renameLegacyCodes } = await import('../src/services/codes');
    const old = {
      a: 'IN-261023-001', b: 'QR-OUT-261023-002', c: 'PTM-2026-004', d: 'HS-261019-001', e: 'GO-261018-001',
      f: 'CT-GIN-261019-01', g: '[Hồ sơ IN-261023-001] ...', counters: { 'IN-261023': 1, 'OUT-261023': 2, 'PTM-2026': 4, 'PT-2026': 9 },
    };
    const n = renameLegacyCodes(old);
    expect(n).toEqual({
      a: 'HV-261023-001', b: 'QR-CV-261023-002', c: 'PTT-2026-004', d: 'HV-261019-001', e: 'CV-261018-001',
      f: 'CT-GIN-261019-01', g: '[Hồ sơ HV-261023-001] ...', counters: { 'HV-261023': 1, 'CV-261023': 2, 'PTT-2026': 4, 'PT-2026': 9 },
    });
    const s = normalizeDepotState({ ...createInitialState(), containers: [{ ...createInitialState().containers[0], masterDossierCode: 'IN-261023-009' }] });
    expect(s.containers[0].masterDossierCode).toBe('HV-261023-009');
  });
});

describe('DEC-077: phiếu thu trước chọn biểu giá kèm số lượng', () => {
  it('Tổng = đơn giá × số lượng do hệ thống tính; lưu dòng chi phí; chặn số lượng sai / biểu giá không có', () => {
    const s0 = as(createInitialState(), 'usr-office');
    const fee = s0.feeCatalog[0];
    const customer = s0.partners.find((p) => p.isCustomer)!.code;
    const s = createMasterPrepaidReceipt(s0, { customerCode: customer, lotDescription: 'Lô 20 cont', method: 'CASH', feeItems: [{ catalogId: fee.id, quantity: 20 }] });
    const m = s.masterReceipts[0];
    expect(m.receiptCode).toMatch(/^PT-TTR-\d{6}-\d{4}$/);
    expect(m.totalAmount).toBe(fee.defaultAmountInclVat * 20);
    expect(m.feeLines![0]).toMatchObject({ quantity: 20, unitAmountInclVat: fee.defaultAmountInclVat, amountInclVat: fee.defaultAmountInclVat * 20 });
    expect(s.paymentTransactions[0]).toMatchObject({ amount: fee.defaultAmountInclVat * 20, status: 'PENDING', purpose: 'PREPAID_TOPUP' });
    expect(() => createMasterPrepaidReceipt(s0, { customerCode: customer, lotDescription: '', method: 'CASH', feeItems: [{ catalogId: fee.id, quantity: 0 }] })).toThrow(/Số lượng/);
    expect(() => createMasterPrepaidReceipt(s0, { customerCode: customer, lotDescription: '', method: 'CASH', feeItems: [{ catalogId: fee.id, quantity: 1.5 }] })).toThrow(/Số lượng/);
    expect(() => createMasterPrepaidReceipt(s0, { customerCode: customer, lotDescription: '', method: 'CASH', feeItems: [{ catalogId: 'x', quantity: 1 }] })).toThrow(/Biểu giá/);
    expect(() => createMasterPrepaidReceipt(as(s0, 'usr-inspector'), { customerCode: customer, lotDescription: '', method: 'CASH', feeItems: [{ catalogId: fee.id, quantity: 1 }] })).toThrow(/Không đủ quyền/);
  });
});

describe('DEC-079: phiếu thu trả trước liên kết từng lần trừ tiền — chứng từ, hồ sơ, số lượt, số tiền', () => {
  it('Tổng hợp sử dụng: số lượt, đã trừ, còn lại; mỗi lượt gắn chứng từ + hồ sơ + tác nghiệp', async () => {
    const { masterReceiptUsage } = await import('../src/services/payments');
    let s = createInitialState();
    const before = masterReceiptUsage(s, 'PTT-2026-001')!;
    expect(before.usedCount).toBe(1);
    expect(before.rows[0]).toMatchObject({ voucherNo: 'HV-261019-001', dossierCode: 'HV-261019-001', operation: 'HẠ VỎ', amount: 1200000 });
    s = fieldStep(s);
    const gi = s.gateInOrders[0];
    s = officeStep(s, gi.id, 'MSKU1234567');
    s = confirmGateInPaymentAndComplete(as(s, 'usr-office'), { gateInId: gi.id, paymentCategory: 'TTT', scannedQrCode: 'QR-TTT-VIETLOG-001' });
    const after = masterReceiptUsage(s, 'PTT-2026-001')!;
    expect(after.usedCount).toBe(2);
    expect(after.rows[0]).toMatchObject({ dossierCode: gi.masterDossierCode, containerNo: 'MSKU1234567', operation: 'HẠ VỎ' });
    expect(after.usedAmount).toBe(before.usedAmount + after.rows[0].amount);
    expect(after.remainingAmount).toBe(before.remainingAmount - after.rows[0].amount);
    expect(masterReceiptUsage(s, 'PTT-9999-999')).toBeUndefined();
  });
});

describe('DEC-079: Excel phiếu thu', () => {
  it('Cột PHƯƠNG THỨC TT, số lượt / còn lại TTT; số cột tiêu đề = số ô mỗi dòng', async () => {
    const { receiptsSheet, queryReceipts, collectAllPages } = await import('../src/services/reports');
    const { createMasterPrepaidReceipt: create, confirmPrepaidCash } = await import('../src/services/payments');
    const office = as(createInitialState(), 'usr-office');
    let s = create(office, { customerCode: office.partners.find((p) => p.isCustomer)!.code, lotDescription: '', method: 'CASH', feeItems: [{ catalogId: office.feeCatalog[0].id, quantity: 2 }] });
    s = confirmPrepaidCash(s, { transactionId: s.paymentTransactions[0].id });
    const receiptNo = s.paymentReceipts[0].receiptNo;
    const rows = collectAllPages((p) => queryReceipts(s, { receiptNo }, p));
    const sheet = receiptsSheet(s, rows);
    expect(sheet.columns).toContain('PHƯƠNG THỨC TT');
    expect(sheet.columns.slice(-2)).toEqual(['SỐ LƯỢT ĐÃ DÙNG (TTR)', 'CÒN LẠI (TTR)']);
    expect(sheet.rows.length).toBeGreaterThan(0);
    for (const row of sheet.rows) expect(row.length).toBe(sheet.columns.length);
    expect(sheet.rows[0].slice(-2)).toEqual([0, office.feeCatalog[0].defaultAmountInclVat * 2]);
    expect(sheet.rows[0][sheet.columns.indexOf('PHƯƠNG THỨC TT')]).toBe('Tiền mặt');
  });
});

describe('DEC-080: số dòng / trang do người dùng chọn', () => {
  it('Nhận 20 / 50 / 100; giá trị khác về mặc định 50', async () => {
    const { queryGateInReport } = await import('../src/services/reports');
    let s = createInitialState();
    for (let i = 0; i < 3; i++) s = fieldStep(s);
    const f = { containerNo: '', dateFrom: '', dateTo: '' };
    const all = { ...f, ...{ dateFrom: '01/01/2026 00:00:00', dateTo: '31/12/2026 23:59:59' } };
    expect(queryGateInReport(s, 'CUSTOMER_RETURN', all, 1, 20).rows.length).toBeLessThanOrEqual(20);
    const total = queryGateInReport(s, 'CUSTOMER_RETURN', all, 1, 100).total;
    expect(queryGateInReport(s, 'CUSTOMER_RETURN', all, 1, 100).pageCount).toBe(Math.max(1, Math.ceil(total / 100)));
    expect(queryGateInReport(s, 'CUSTOMER_RETURN', all, 1, 7).pageCount).toBe(Math.max(1, Math.ceil(total / 50)));
  });
});

describe('DEC-082: vị trí theo cấu hình thực tế của Block', () => {
  it('Mã tự thêm BLOCK-; chiều để trống = không dùng; chỉ bắt buộc chiều đã cấu hình', async () => {
    const { addYardBlockCatalogItem, shiftContainer: shift } = await import('../src/services/depotOperations');
    const { formatLocation, blockDimensions } = await import('../src/services/core');
    let s = as(createInitialState(), 'usr-admin');
    expect(() => addYardBlockCatalogItem(as(s, 'usr-office'), { blockCode: 'C' })).toThrow(/ADMIN/);
    expect(() => addYardBlockCatalogItem(s, { blockCode: ' ' })).toThrow(/BLOCK-/);
    expect(() => addYardBlockCatalogItem(s, { blockCode: 'C', maxBay: 2.5 })).toThrow(/số nguyên/);
    expect(() => addYardBlockCatalogItem(s, { blockCode: 'block-a' })).toThrow(/đã tồn tại/);
    s = addYardBlockCatalogItem(s, { blockCode: 'c', description: 'Khu C' });
    const c = s.yardBlocks.find((b) => b.blockCode === 'BLOCK-C')!;
    expect(c).toMatchObject({ blockName: 'Khu C', maxBay: 0, maxRow: 0, maxTier: 0, capacity: 0 });
    expect(blockDimensions(c)).toEqual([]);
    s = addYardBlockCatalogItem(s, { blockCode: 'BLOCK-D', maxBay: 5 });
    const d = s.yardBlocks.find((b) => b.blockCode === 'BLOCK-D')!;
    expect(d).toMatchObject({ maxBay: 5, maxRow: 0, maxTier: 0, capacity: 5 });

    const cont = s.containers.find((x) => x.containerNo === 'MSKU4089123')!;
    const fk = as(s, 'usr-forklift');
    expect(() => shift(fk, { containerId: cont.id, blockCode: 'BLOCK-D' })).toThrow(/nhập đủ: Dãy/);
    expect(() => shift(fk, { containerId: cont.id, blockCode: 'BLOCK-D', bay: '06' })).toThrow(/ngoài cấu hình/);
    const moved = shift(fk, { containerId: cont.id, blockCode: 'BLOCK-D', bay: '03', row: '09', tier: '09' });
    const m = moved.containers.find((x) => x.id === cont.id)!;
    expect(m).toMatchObject({ currentBlock: 'BLOCK-D', currentBay: '03', currentRow: null, currentTier: null });
    expect(formatLocation(m)).toBe('BLOCK-D-3'); // DEC-238
    // DEC-087: vị trí chưa đủ 4 phần (chỉ Bay) → nhiều cont đặt chung 1 Bay được
    const other = moved.containers.find((x) => x.containerNo === 'ONEU2291045')!;
    const both = shift(as(moved, 'usr-forklift'), { containerId: other.id, blockCode: 'BLOCK-D', bay: '03' });
    expect(both.containers.filter((x) => x.currentBlock === 'BLOCK-D' && x.currentBay === '03' && x.status !== 'GATED_OUT')).toHaveLength(2);
  });
});

describe('DEC-086: Báo giá 2 bước — cập nhật tình trạng sửa chữa + giờ công, rồi xác nhận chờ sửa chữa', () => {
  it('Lưu nháp vẫn ở Chờ báo giá; xác nhận cần đã cập nhật; chuyển Sửa chữa đúng nội dung đã lưu', async () => {
    const { saveQuotationDraft, confirmQuotationToRepair } = await import('../src/services/depotOperations');
    const s0 = createInitialState();
    const c = s0.containers.find((x) => x.needsQuotation && x.status !== 'GATED_OUT')!;
    expect(c).toBeTruthy();
    const q = as(s0, 'usr-quotation');
    expect(() => saveQuotationDraft(as(s0, 'usr-office'), { containerNo: c.containerNo, quotationItems: ['x'], laborHours: 1 })).toThrow(/Không đủ quyền/);
    expect(() => saveQuotationDraft(q, { containerNo: c.containerNo, quotationItems: [' '], laborHours: 1 })).toThrow(/TÌNH TRẠNG SỬA CHỮA/);
    expect(() => saveQuotationDraft(q, { containerNo: c.containerNo, quotationItems: ['Hàn sàn'], laborHours: 0 })).toThrow(/GIỜ CÔNG/);
    expect(() => confirmQuotationToRepair(q, { containerNo: c.containerNo })).toThrow(/Chưa cập nhật/);

    let s = saveQuotationDraft(q, { containerNo: c.containerNo, quotationItems: ['Thay tôn vách', 'Hàn sàn'], laborHours: 3.5 });
    const draft = s.containers.find((x) => x.id === c.id)!;
    expect(draft).toMatchObject({ needsQuotation: true, needsRepair: false, quotationItems: ['Thay tôn vách', 'Hàn sàn'], quotationLaborHours: 3.5, quotationUpdatedBy: expect.any(String) });
    expect(s.auditLogs[0].actionCode).toBe('SAVE_QUOTATION');

    s = confirmQuotationToRepair(s, { containerNo: c.containerNo });
    const done = s.containers.find((x) => x.id === c.id)!;
    expect(done).toMatchObject({ needsQuotation: false, needsRepair: true });
    const wo = s.workOrders.find((w) => w.masterDossierCode === c.masterDossierCode && w.category === 'REPAIR')!;
    expect(wo).toMatchObject({ items: ['Thay tôn vách', 'Hàn sàn'], laborHours: 3.5, workStatus: 'OPEN' });
    expect(() => confirmQuotationToRepair(s, { containerNo: c.containerNo })).toThrow(/không nằm trong hàng chờ/);
  });
});

describe('DEC-088: Báo giá xác nhận chờ sửa chữa hàng loạt', () => {
  it('Đúng quyền; bỏ qua cont chưa cập nhật; xác nhận cont đã cập nhật', async () => {
    const { saveQuotationDraft, bulkConfirmQuotationToRepair } = await import('../src/services/depotOperations');
    let s = fieldStep(createInitialState(), { conditionClass: 'DAMAGE', damageRemarks: ['Móp vách'] });
    const gi = s.gateInOrders[0];
    s = officeStep(s, gi.id, 'MSKU1234567');
    s = confirmGateInPaymentAndComplete(as(s, 'usr-office'), { gateInId: gi.id, paymentCategory: 'TTTT', directMethod: 'CASH' });
    const q = as(s, 'usr-quotation');
    const waiting = q.containers.filter((c) => c.needsQuotation && c.status !== 'GATED_OUT');
    expect(waiting.length).toBeGreaterThanOrEqual(2);
    const [a, b] = waiting;
    expect(() => bulkConfirmQuotationToRepair(as(s, 'usr-office'), { containerIds: [a.id] })).toThrow(/Không đủ quyền/);
    expect(() => bulkConfirmQuotationToRepair(q, { containerIds: [] })).toThrow(/Chưa chọn/);
    let next = saveQuotationDraft(q, { containerNo: a.containerNo, quotationItems: ['Hàn vách'], laborHours: 2 });
    const res = bulkConfirmQuotationToRepair(next, { containerIds: [a.id, b.id] });
    expect(res.done).toEqual([a.containerNo]);
    expect(res.skipped).toEqual([{ containerNo: b.containerNo, reason: 'Chưa cập nhật tình trạng sửa chữa / giờ công' }]);
    next = res.state;
    expect(next.containers.find((c) => c.id === a.id)).toMatchObject({ needsQuotation: false, needsRepair: true });
    expect(next.containers.find((c) => c.id === b.id)).toMatchObject({ needsQuotation: true });
  });
});

describe('DEC-093: khách hàng gõ tay hoặc chọn; khách ngoài Danh mục chỉ thanh toán trực tiếp', () => {
  it('Chuẩn hóa tên Danh mục; lưu tên tự do; chặn TTS / TTT với khách ngoài Danh mục, cho Tiền mặt', async () => {
    const { normalizeCustomer, isCatalogCustomer } = await import('../src/services/depotOperations');
    const s0 = createInitialState();
    expect(normalizeCustomer(s0, '  công ty tiếp vận việt (vietlog) ')).toBe(VIETLOG);
    expect(normalizeCustomer(s0, 'Anh  Ba   Vận Tải')).toBe('Anh Ba Vận Tải');
    expect(() => normalizeCustomer(s0, '  ')).toThrow(/KHÁCH HÀNG/);
    expect(isCatalogCustomer(s0, VIETLOG)).toBe(true);
    expect(isCatalogCustomer(s0, 'Anh Ba Vận Tải')).toBe(false);

    // Hạ vỏ với khách tự do: lưu được; TTS / TTT bị chặn; Tiền mặt OK
    let s = fieldStep(s0);
    const gi = s.gateInOrders[0];
    s = verifyGateInOfficeAndCreatePayment(as(s, 'usr-office'), {
      gateInId: gi.id, containerNo: 'MSKU1234567', size: '40', type: 'HC', shippingLineCode: 'MAERSK',
      customerName: 'Anh Ba Vận Tải', truckNo: '15C-1', driverPhone: '0912345678', orderDocNo: 'EIR-9', feeCatalogIds: [FEE_LOLO_40HC_MSK],
    } as never);
    expect(s.gateInOrders.find((o) => o.id === gi.id)!.customerRep).toBe('Anh Ba Vận Tải');
    expect(() => confirmGateInPaymentAndComplete(as(s, 'usr-office'), { gateInId: gi.id, paymentCategory: 'TTS', ttsNote: 'x' })).toThrow(/chưa có trong Danh mục/);
    expect(() => confirmGateInPaymentAndComplete(as(s, 'usr-office'), { gateInId: gi.id, paymentCategory: 'TTT', scannedQrCode: 'QR-TTT-VIETLOG-001' })).toThrow(/chưa có trong Danh mục/);
    s = confirmGateInPaymentAndComplete(as(s, 'usr-office'), { gateInId: gi.id, paymentCategory: 'TTTT', directMethod: 'CASH' });
    expect(s.gateInOrders.find((o) => o.id === gi.id)!.status).toBe('GATE_IN_OK');
  });
});

describe('DEC-098: mã phiếu thu theo hình thức + ngày, duy nhất', () => {
  it('Trực tiếp PT-TT-YYMMDD-NNNN tăng dần trong ngày; nạp quỹ thu trước PT-TTR-YYMMDD-NNNN; không trùng', async () => {
    const { createMasterPrepaidReceipt, confirmPrepaidCash } = await import('../src/services/payments');
    let s = fieldStep(fieldStep(createInitialState()));
    const [g2, g1] = s.gateInOrders;
    s = officeStep(s, g1.id, 'MSKU1234567');
    s = officeStep(s, g2.id, 'MSKU7654321');
    s = confirmGateInPaymentAndComplete(as(s, 'usr-office'), { gateInId: g1.id, paymentCategory: 'TTTT', directMethod: 'CASH' });
    s = confirmGateInPaymentAndComplete(as(s, 'usr-office'), { gateInId: g2.id, paymentCategory: 'TTTT', directMethod: 'CASH' });
    const day = s.paymentReceipts[0].receiptNo.slice(6, 12);
    expect(s.paymentReceipts.map((r) => r.receiptNo).sort()).toEqual([`PT-TT-${day}-0001`, `PT-TT-${day}-0002`]);

    const office = as(s, 'usr-office');
    s = createMasterPrepaidReceipt(office, { customerCode: office.partners.find((p) => p.isCustomer)!.code, lotDescription: '', method: 'CASH', feeItems: [{ catalogId: office.feeCatalog[0].id, quantity: 1 }] });
    s = confirmPrepaidCash(s, { transactionId: s.paymentTransactions[0].id });
    const topup = s.paymentReceipts.find((r) => r.purpose === 'PREPAID_TOPUP')!;
    expect(topup.receiptNo).toMatch(/^PT-TTR-\d{6}-0001$/);
    const all = s.paymentReceipts.map((r) => r.receiptNo);
    expect(new Set(all).size).toBe(all.length);
  });
});

describe('DEC-099: Tồn vỏ — hình thức thanh toán + phiếu thu của lượt vào bãi', () => {
  it('TT (mã PT-TT), TTS (công nợ CT-), TTR (phiếu thu trả trước PTT-), chưa thanh toán; Excel đủ cột', async () => {
    const { containerPaymentInfo } = await import('../src/services/payments');
    const { yardStockSheet } = await import('../src/services/reports');
    // TTT — dữ liệu mẫu HV-261019-001 trừ phiếu thu trả trước PTT-2026-001
    const s0 = createInitialState();
    expect(containerPaymentInfo(s0, { masterDossierCode: 'HV-261019-001' })).toMatchObject({ category: 'TTT', label: 'TRẢ TRƯỚC', receipt: 'PTT-2026-001' });
    // TTTT tiền mặt
    let s = fieldStep(s0);
    const g = s.gateInOrders[0];
    s = officeStep(s, g.id, 'MSKU1234567');
    expect(containerPaymentInfo(s, { masterDossierCode: g.masterDossierCode }).label).toBe('Chưa thanh toán');
    s = confirmGateInPaymentAndComplete(as(s, 'usr-office'), { gateInId: g.id, paymentCategory: 'TTTT', directMethod: 'CASH' });
    const tttt = containerPaymentInfo(s, { masterDossierCode: g.masterDossierCode });
    expect(tttt).toMatchObject({ category: 'TTTT', label: 'TRỰC TIẾP' });
    expect(tttt.receipt).toMatch(/^PT-TT-\d{6}-\d{4}$/);
    expect(tttt.receiptTarget).toBe(tttt.receipt); // DEC-105: link mở đúng phiếu thu
    // TTS
    const t = gateInTts(createInitialState(), 'MSKU7654321');
    const tts = containerPaymentInfo(t.state, { masterDossierCode: t.order.masterDossierCode });
    expect(tts).toMatchObject({ category: 'TTS', label: 'THANH TOÁN SAU' });
    expect(tts.receipt).toBe(''); // DEC-104: TTS không có phiếu thu → để trống, không hiện chứng từ
    // Nhập tàu
    expect(containerPaymentInfo(s, { masterDossierCode: 'NT-261025-001' })).toEqual({ label: '-', receipt: '' });
    // Excel
    const c = s.containers.find((x) => x.masterDossierCode === g.masterDossierCode)!;
    const sheet = yardStockSheet([c], s);
    const i = sheet.columns.indexOf('THANH TOÁN'); // DEC-245 // 2026-12-06: Tồn vỏ bỏ cột MÃ PHIẾU THU
    expect(sheet.columns).not.toContain('MÃ PHIẾU THU');
    expect(sheet.rows[0][i]).toBe('TRỰC TIẾP');
    for (const row of sheet.rows) expect(row.length).toBe(sheet.columns.length);
  });
});

describe('DEC-102: lọc nhanh thời gian', () => {
  it('Hôm nay / Hôm qua / Tuần (từ Thứ Hai) / Tháng / Năm tính đúng mốc', async () => {
    const { quickRange } = await import('../src/services/datetime');
    const now = new Date(2026, 9, 25, 10, 20, 30); // Chủ nhật 25/10/2026
    expect(quickRange('TODAY', now)).toEqual({ dateFrom: '25/10/2026 00:00:00', dateTo: '25/10/2026 10:20:30' });
    expect(quickRange('YESTERDAY', now)).toEqual({ dateFrom: '24/10/2026 00:00:00', dateTo: '24/10/2026 23:59:59' });
    expect(quickRange('THIS_WEEK', now).dateFrom).toBe('19/10/2026 00:00:00');
    expect(quickRange('LAST_WEEK', now)).toEqual({ dateFrom: '12/10/2026 00:00:00', dateTo: '18/10/2026 23:59:59' });
    expect(quickRange('THIS_MONTH', now).dateFrom).toBe('01/10/2026 00:00:00');
    expect(quickRange('LAST_MONTH', now)).toEqual({ dateFrom: '01/09/2026 00:00:00', dateTo: '30/09/2026 23:59:59' });
    expect(quickRange('THIS_YEAR', now).dateFrom).toBe('01/01/2026 00:00:00');
    // Thứ Hai là ngày đầu tuần; tháng 1 → tháng trước là tháng 12 năm trước
    expect(quickRange('THIS_WEEK', new Date(2026, 9, 19, 8)).dateFrom).toBe('19/10/2026 00:00:00');
    expect(quickRange('LAST_MONTH', new Date(2026, 0, 5)).dateFrom).toBe('01/12/2025 00:00:00');
  });
});


describe('DEC-106: dữ liệu sạch để test lại từ đầu', () => {
  it('giữ danh mục, xóa toàn bộ dữ liệu tác nghiệp và bộ đếm mã', async () => {
    const { createCleanState } = await import('../src/services/depotStore');
    const seed = createInitialState();
    const s = createCleanState();
    expect(s.staffUsers.length).toBe(seed.staffUsers.length);
    expect(s.partners.length).toBe(seed.partners.length);
    expect(s.yardBlocks.length).toBe(seed.yardBlocks.length);
    expect(s.feeCatalog.length).toBe(seed.feeCatalog.length);
    for (const k of ['containers', 'gateInOrders', 'gateOutOrders', 'bookings', 'vouchers', 'paymentTransactions', 'paymentReceipts', 'masterReceipts', 'receiptDeductions', 'workOrders', 'k80Tickets', 'vesselLists', 'auditLogs', 'locationHistory'] as const) {
      expect(s[k]).toEqual([]);
    }
    expect(s.codeCounters).toEqual({});
    // Bắt đầu lại: mã hồ sơ / phiếu thu đầu tiên là 001 / 0001
    let x = fieldStep(s);
    const g = x.gateInOrders[0];
    expect(g.masterDossierCode).toMatch(/^HV-[0-9]{6}-001$/);
    x = officeStep(x, g.id, 'MSKU1234567');
    x = confirmGateInPaymentAndComplete(as(x, 'usr-office'), { gateInId: g.id, paymentCategory: 'TTTT', directMethod: 'CASH' });
    expect(x.paymentReceipts[0].receiptNo).toMatch(/^PT-TT-[0-9]{6}-0001$/);
  });
});

describe('DEC-109 / DEC-147: HẠ KỆ GIÁM ĐỊNH', () => {
  it('W-SURVEY → Xe nâng chỉ hạ vào Kệ giám định → Đảo chuyển về bay thì xóa cờ', async () => {
    const { getDriverRoute } = await import('../src/services/driverRoute');
    let { state: s } = gateInTts(createInitialState(), 'MSKU1234567', { conditionClass: 'W-SURVEY', stuffingClass: undefined, manufactureYear: undefined });
    expect(s.gateInOrders[0].toInspectionRack).toBe(true);
    const c = s.containers.find((x) => x.containerNo === 'MSKU1234567' && x.status === 'WAITING_PLACEMENT')!;
    expect(c.forkliftShiftTask).toBe('HA_KE_GIAM_DINH');
    const ticket = s.k80Tickets.find((t) => t.masterDossierCode === c.masterDossierCode)!;
    expect(getDriverRoute(s, ticket).find((x) => x.key === 'FORKLIFT_PLACE')!.action).toMatch(/HẠ KỆ GIÁM ĐỊNH/);
    // Không hạ về bay / block thường
    expect(() => placeInYard(s, 'MSKU1234567', { blockCode: 'BLOCK-A', bay: '01', row: '01', tier: '01' })).toThrow(/HẠ KỆ GIÁM ĐỊNH/);
    // Chưa có kệ trong danh mục → báo Admin cấu hình
    const noRack = { ...s, yardBlocks: s.yardBlocks.map((b) => ({ ...b, isInspectionRack: false })) };
    expect(() => placeInYard(noRack, 'MSKU1234567', { blockCode: 'BLOCK-DAMAGE', bay: '01', row: '01', tier: '01' })).toThrow(/Chưa có KỆ GIÁM ĐỊNH/);
    s = placeInYard(s, 'MSKU1234567', { blockCode: 'BLOCK-DAMAGE', bay: '01', row: '01', tier: '01' });
    expect(s.containers.find((x) => x.id === c.id)!).toMatchObject({ status: 'IN_YARD', currentBlock: 'BLOCK-DAMAGE', forkliftShiftTask: 'HA_KE_GIAM_DINH' });
    // Giám định xong (thông báo ngoài) → Xe nâng ĐẢO CHUYỂN về vị trí phù hợp
    s = shiftContainer(as(s, 'usr-forklift'), { containerId: c.id, blockCode: 'BLOCK-A', bay: '05', row: '01', tier: '01' });
    expect(s.containers.find((x) => x.id === c.id)!).toMatchObject({ currentBlock: 'BLOCK-A', forkliftShiftTask: 'NONE' });
  });

  it('Cont không đánh dấu vẫn hạ bình thường; chỉ Admin đánh dấu Kệ giám định', async () => {
    const { setYardBlockInspectionRack } = await import('../src/services/depotOperations');
    let { state: s } = gateInTts(createInitialState(), 'MSKU1234567');
    expect(s.containers.find((x) => x.containerNo === 'MSKU1234567' && x.status === 'WAITING_PLACEMENT')!.forkliftShiftTask).toBe('NONE');
    s = placeInYard(s, 'MSKU1234567', { blockCode: 'BLOCK-B' });
    expect(() => setYardBlockInspectionRack(as(s, 'usr-office'), 'BLOCK-B', true)).toThrow();
    s = setYardBlockInspectionRack(as(s, 'usr-admin'), 'BLOCK-B', true);
    expect(s.yardBlocks.find((b) => b.blockCode === 'BLOCK-B')!.isInspectionRack).toBe(true);
    expect(s.auditLogs[0].actionCode).toBe('ADMIN_SET_INSPECTION_RACK');
  });
});

describe('DEC-110: Trả chứng từ — Xem trước', () => {
  it('xem được EEIR + phiếu thu mà không ghi trả chứng từ, không tăng lần in; sai quyền / sai mã bị từ chối', async () => {
    const { previewDocumentPack, getDriverRoute } = await import('../src/services/driverRoute');
    let s = fieldStep(createInitialState());
    const gi = s.gateInOrders[0];
    s = officeStep(s, gi.id, 'MSKU1234567');
    s = confirmGateInPaymentAndComplete(as(s, 'usr-office'), { gateInId: gi.id, paymentCategory: 'TTTT', directMethod: 'CASH' });
    const ticket = s.k80Tickets[0];
    const before = JSON.stringify(s);
    // Xem trước được cả khi lái xe chưa đi hết lộ trình
    const pack = previewDocumentPack(as(s, 'usr-office'), { scannedQrCode: ticket.qrCode });
    expect(pack.dossierCode).toBe(gi.masterDossierCode);
    expect(pack.receipts).toHaveLength(1);
    expect(JSON.stringify(s)).toBe(before);
    expect(s.paymentReceipts[0].printLog?.length || 0).toBe(0);
    expect(getDriverRoute(s, ticket).at(-1)!.done).toBe(false);
    expect(() => previewDocumentPack(as(s, 'usr-forklift'), { scannedQrCode: ticket.qrCode })).toThrow(/Không đủ quyền/);
    expect(() => previewDocumentPack(as(s, 'usr-office'), { scannedQrCode: 'QR-KHONG-CO' })).toThrow(/Không tìm thấy/);
  });
});

describe('DEC-119: số chứng từ = mã hồ sơ tác nghiệp (không còn mã CT-)', () => {
  it('Hạ vỏ: chứng từ + mã tham chiếu chuyển khoản = HV-; Cấp vỏ: chứng từ = CV-; Excel không còn cột SỐ CHỨNG TỪ', async () => {
    const { gateInSheet, gateOutSheet } = await import('../src/services/reports');
    let s = fieldStep(createInitialState());
    const gi = s.gateInOrders[0];
    s = officeStep(s, gi.id, 'MSKU1234567');
    const v = s.vouchers.find((x) => x.masterDossierCode === gi.masterDossierCode && x.serviceType === 'GATE_IN')!;
    expect(v.voucherNo).toBe(gi.masterDossierCode);
    expect(v.voucherNo.startsWith('CT-')).toBe(false);
    s = confirmGateInPaymentAndComplete(as(s, 'usr-office'), { gateInId: gi.id, paymentCategory: 'TTTT', directMethod: 'BANK_TRANSFER_API' });
    expect(s.paymentTransactions[0].paymentRef).toBe(gi.masterDossierCode);
    s = simulateDemoBankTransfer(as(s, 'usr-office'), { transactionId: s.paymentTransactions[0].id });
    expect(s.paymentReceipts[0].voucherNo).toBe(gi.masterDossierCode);

    s = createReleaseOrder(as(createInitialState(), 'usr-office'), {
      bookingNo: 'BK-119', customerName: VIETLOG, containerNo: 'MSKU4089123', truckNo: '15H-1', driverPhone: '0912345678', feeCatalogIds: [FEE_LOLO_40HC_MSK],
    });
    const go = s.gateOutOrders[0];
    expect(s.vouchers.find((x) => x.id === go.voucherId)!.voucherNo).toBe(go.gateOutCode);
    expect(s.vouchers.every((x) => !x.voucherNo.startsWith('CT-'))).toBe(true);
    expect(gateInSheet('HẠ VỎ', s.gateInOrders).columns).not.toContain('SỐ CHỨNG TỪ');
    expect(gateOutSheet('CẤP VỎ', s, s.gateOutOrders).columns).not.toContain('SỐ CHỨNG TỪ');
  });
});

describe('DEC-147: W-SURVEY (LÊN KỆ) + giám định bổ sung trên kệ', () => {
  const DEFER = { conditionClass: 'W-SURVEY', stuffingClass: undefined, manufactureYear: undefined } as const;

  it('Giám định chọn W-SURVEY: chỉ cần ảnh + Vệ sinh, không cần Đóng hàng / AGE; tự HẠ KỆ', () => {
    const s = fieldStep(createInitialState(), { ...DEFER, cleaningItems: ['WP'] });
    expect(s.gateInOrders[0]).toMatchObject({ conditionClass: 'W-SURVEY', toInspectionRack: true, cleaningItems: ['WP'] });
    expect(s.gateInOrders[0].stuffingClass).toBeUndefined();
    expect(s.gateInOrders[0].manufactureYear).toBeUndefined();
    expect(s.auditLogs[0].summary).toMatch(/GIÁM ĐỊNH SAU/);
    // AV / DAMAGE vẫn bắt buộc Đóng hàng + AGE
    expect(() => fieldStep(createInitialState(), { stuffingClass: undefined })).toThrow(/PHÂN LOẠI ĐÓNG HÀNG/);
    expect(() => fieldStep(createInitialState(), { manufactureYear: undefined })).toThrow(/AGE/);
  });

  it('Văn phòng làm như thường; EEIR / K80 ghi W-SURVEY; Vệ sinh → Xe nâng chỉ hạ kệ; chưa cho Cấp vỏ', async () => {
    const { releaseBlocker } = await import('../src/services/depotOperations');
    let { state: s } = gateInTts(createInitialState(), 'MSKU1234567', { ...DEFER, cleaningItems: ['WP'] });
    const c = s.containers.find((x) => x.containerNo === 'MSKU1234567')!;
    expect(c).toMatchObject({ conditionClass: 'W-SURVEY', forkliftShiftTask: 'HA_KE_GIAM_DINH', needsCleaning: true, needsQuotation: false });
    expect(s.k80Tickets[0].conditionClass).toBe('W-SURVEY');
    expect(pendingRackInspections(s).map((x) => x.id)).toEqual([c.id]);
    // 2026-12-09: chưa hạ lên kệ vẫn giám định được → bỏ yêu cầu HẠ KỆ (Xe nâng hạ vị trí thường)
    const early = completeRackInspection(as(s, 'usr-inspector'), { containerId: c.id, conditionClass: 'AV', stuffingClass: 'E', manufactureYear: 2019 }).containers.find((x) => x.id === c.id)!;
    expect(early).toMatchObject({ conditionClass: 'AV', status: 'WAITING_PLACEMENT', forkliftShiftTask: 'NONE' });
    s = completeCleaningTask(as(s, 'usr-cleaning'), { containerNo: 'MSKU1234567' });
    s = placeInYard(s, 'MSKU1234567', { blockCode: 'BLOCK-DAMAGE', bay: '01', row: '01', tier: '01' });
    expect(releaseBlocker(s.containers.find((x) => x.id === c.id)!)).toMatch(/GIÁM ĐỊNH SAU/);
  });

  it('Giám định bổ sung DAMAGE → cập nhật phiếu + hàng chờ Báo giá; AV → hết chờ; bị từ chối khi sai quyền / thiếu dữ liệu', () => {
    const setup = () => {
      let { state: s } = gateInTts(createInitialState(), 'MSKU1234567', DEFER);
      s = placeInYard(s, 'MSKU1234567', { blockCode: 'BLOCK-DAMAGE', bay: '01', row: '01', tier: '01' });
      return { s, id: s.containers.find((x) => x.containerNo === 'MSKU1234567')!.id };
    };
    const { s, id } = setup();
    const insp = as(s, 'usr-inspector');
    expect(() => completeRackInspection(as(s, 'usr-office'), { containerId: id, conditionClass: 'AV', stuffingClass: 'E', manufactureYear: 2019 })).toThrow(/Không đủ quyền|chỉ Bộ phận Giám định/);
    expect(() => completeRackInspection(insp, { containerId: id, conditionClass: 'W-SURVEY', stuffingClass: 'E', manufactureYear: 2019 })).toThrow(/AV hoặc DAMAGE/);
    expect(() => completeRackInspection(insp, { containerId: id, conditionClass: 'DAMAGE', stuffingClass: 'E', manufactureYear: 2019 })).toThrow(/lỗi hư hỏng/);
    expect(() => completeRackInspection(insp, { containerId: id, conditionClass: 'AV', stuffingClass: 'E', manufactureYear: 19 })).toThrow(/AGE/);

    const d = completeRackInspection(insp, { containerId: id, conditionClass: 'DAMAGE', damageRemarks: ['Móp vách'], stuffingClass: 'M', manufactureYear: 2018 });
    const dc = d.containers.find((x) => x.id === id)!;
    expect(dc).toMatchObject({ conditionClass: 'DAMAGE', stuffingClass: 'M', manufactureYear: 2018, needsQuotation: true, damageRemarks: ['Móp vách'] });
    expect(d.gateInOrders[0]).toMatchObject({ conditionClass: 'DAMAGE', stuffingClass: 'M', manufactureYear: 2018, rackInspectedBy: insp.currentUser.fullName });
    expect(d.k80Tickets[0]).toMatchObject({ conditionClass: 'DAMAGE', stuffingClass: 'M' });
    expect(d.workOrders.some((w) => w.category === 'INSPECTION' && w.masterDossierCode === dc.masterDossierCode)).toBe(true);
    expect(pendingRackInspections(d)).toEqual([]);
    expect(d.auditLogs[0].actionCode).toBe('GIAM_DINH_TREN_KE');
    // Không giám định bổ sung lần 2
    expect(() => completeRackInspection(as(d, 'usr-inspector'), { containerId: id, conditionClass: 'AV', stuffingClass: 'E', manufactureYear: 2019 })).toThrow(/không ở trạng thái GIÁM ĐỊNH SAU/);

    const a = completeRackInspection(insp, { containerId: id, conditionClass: 'AV', stuffingClass: 'E', manufactureYear: 2019 });
    expect(a.containers.find((x) => x.id === id)!).toMatchObject({ conditionClass: 'AV', needsQuotation: false, forkliftShiftTask: 'HA_KE_GIAM_DINH' });
    expect(a.workOrders.some((w) => w.category === 'INSPECTION' && w.masterDossierCode === dc.masterDossierCode)).toBe(false);
  });
});

// N7 (DEC-157, DEC-178): báo cáo chế độ database lọc ngoài cửa sổ làm việc (từ 00:00 hôm nay) → tải riêng theo khoảng lọc, tối đa 3 tháng
import { assertRemoteRange, needsRangeLoad, setReportLoader, stateForRange } from '../src/services/remote/reportSource';
import { formatDateTime as fmtDt } from '../src/services/datetime';

describe('N7: nguồn dữ liệu báo cáo theo khoảng lọc', () => {
  const daysAgo = (n: number) => fmtDt(new Date(Date.now() - n * 86_400_000));

  it('Demo hoặc lọc trong hôm nay → không tải riêng, dùng state hiện tại (DEC-178: cửa sổ làm việc = từ 00:00 hôm nay)', async () => {
    const state = createInitialState();
    const midnight = new Date();
    midnight.setHours(0, 0, 0, 0);
    expect(needsRangeLoad({ dateFrom: daysAgo(200), dateTo: daysAgo(150) }, new Date(), false)).toBe(false);
    expect(needsRangeLoad({ dateFrom: fmtDt(midnight), dateTo: daysAgo(0) }, new Date(), true)).toBe(false);
    expect(needsRangeLoad({ dateFrom: fmtDt(new Date(midnight.getTime() - 1000)), dateTo: daysAgo(0) }, new Date(), true)).toBe(true);
    expect(needsRangeLoad({ dateFrom: daysAgo(3), dateTo: daysAgo(0) }, new Date(), true)).toBe(true);
    expect(needsRangeLoad({ dateFrom: daysAgo(30), dateTo: daysAgo(0) }, new Date(), true)).toBe(true);
    expect(await stateForRange(state, { dateFrom: daysAgo(200), dateTo: daysAgo(150) })).toBe(state);
  });

  it('Database lọc trước hôm nay → tải đúng khoảng, giữ người dùng hiện tại', async () => {
    const state = createInitialState();
    const loaded = { ...createInitialState(), currentUser: { ...state.currentUser, id: 'khac' } };
    let asked: { from: string; to: string } | null = null;
    setReportLoader(async (r) => { asked = r; return loaded; });
    try {
      const range = { dateFrom: daysAgo(150), dateTo: daysAgo(100) };
      expect(needsRangeLoad(range)).toBe(true);
      const out = await stateForRange(state, range);
      expect(out.currentUser).toBe(state.currentUser);
      expect(out.containers).toBe(loaded.containers);
      expect(asked).not.toBeNull();
      expect(new Date(asked!.from).getTime()).toBeLessThan(new Date(asked!.to).getTime());
    } finally {
      setReportLoader(null);
    }
  });

  it('Từ chối: khoảng quá 3 tháng, TỪ sau ĐẾN, thiếu ngày; lỗi tải được báo lại', async () => {
    expect(() => assertRemoteRange({ dateFrom: daysAgo(200), dateTo: daysAgo(100) })).toThrow('tối đa 3 tháng');
    expect(() => assertRemoteRange({ dateFrom: daysAgo(100), dateTo: daysAgo(120) })).toThrow('TỪ phải trước');
    expect(() => assertRemoteRange({ dateFrom: '', dateTo: daysAgo(1) })).toThrow('Chọn đủ thời gian');
    setReportLoader(async () => { throw new Error('Không tải được dữ liệu: mất mạng'); });
    try {
      await expect(stateForRange(createInitialState(), { dateFrom: daysAgo(150), dateTo: daysAgo(100) })).rejects.toThrow('mất mạng');
      await expect(stateForRange(createInitialState(), { dateFrom: daysAgo(300), dateTo: daysAgo(100) })).rejects.toThrow('tối đa 3 tháng');
    } finally {
      setReportLoader(null);
    }
  });
});

// N8 (DEC-151): mất mạng → báo lỗi ngay, không xếp hàng; lỗi mạng trình duyệt → câu tiếng Việt
import { enqueue, friendlyError, OFFLINE_MESSAGE, setRemoteSink as setSink } from '../src/services/remote/sync';

describe('N8: mất mạng ở chế độ database', () => {
  const setOnline = (v: boolean) => Object.defineProperty(globalThis.navigator, 'onLine', { value: v, configurable: true });

  it('Có mạng → thao tác vào hàng chờ', () => {
    const got: unknown[] = [];
    setSink((op) => got.push(op));
    try {
      setOnline(true);
      enqueue(async () => {});
      expect(got).toHaveLength(1);
    } finally {
      setSink(null);
    }
  });

  it('Từ chối: mất mạng → ném lỗi tiếng Việt, không xếp hàng; Demo (không hàng chờ) không bị ảnh hưởng', () => {
    const got: unknown[] = [];
    setSink((op) => got.push(op));
    try {
      setOnline(false);
      expect(() => enqueue(async () => {})).toThrow('CHƯA được lưu');
      expect(got).toHaveLength(0);
      setSink(null);
      expect(() => enqueue(async () => {})).not.toThrow();
    } finally {
      setOnline(true);
      setSink(null);
    }
  });

  it('Lỗi mạng của trình duyệt → câu tiếng Việt; lỗi nghiệp vụ giữ nguyên', () => {
    expect(friendlyError('TypeError: Failed to fetch')).toBe(OFFLINE_MESSAGE);
    expect(friendlyError('Container đang bị khóa.')).toBe('Container đang bị khóa.');
  });
});

describe('DEC-166: Danh mục PHÂN LOẠI ĐÓNG HÀNG theo hãng tàu', () => {
  it('Admin thêm / ngừng dùng / mở lại; vai trò khác bị từ chối; chặn trùng, mã sai, hãng ngoài danh mục', async () => {
    const { addStuffingClassCatalogItem, setStuffingClassActive } = await import('../src/services/depotOperations');
    const { stuffingOptions } = await import('../src/services/stuffing');
    const s0 = createInitialState();
    expect(stuffingOptions(s0, 'MAERSK')).toEqual(['M', 'K', 'E']); // mặc định giữ hành vi cũ
    expect(() => addStuffingClassCatalogItem(as(s0, 'usr-office'), { shippingLineCode: 'MAERSK', code: 'X' })).toThrow(/ADMIN/);
    const admin = as(s0, 'usr-admin');
    expect(() => addStuffingClassCatalogItem(admin, { shippingLineCode: 'MAERSK', code: 'M' })).toThrow(/đã có/);
    expect(() => addStuffingClassCatalogItem(admin, { shippingLineCode: 'MAERSK', code: 'A B' })).toThrow(/1–5 chữ/);
    expect(() => addStuffingClassCatalogItem(admin, { shippingLineCode: 'KHONGCO', code: 'X' })).toThrow(/HÃNG TÀU/);
    let s = addStuffingClassCatalogItem(admin, { shippingLineCode: 'MAERSK', code: 'x', description: 'Đặc biệt' });
    expect(stuffingOptions(s, 'MAERSK')).toEqual(['M', 'K', 'E', 'X']);
    s = setStuffingClassActive(s, { shippingLineCode: 'MAERSK', code: 'K', isActive: false });
    expect(stuffingOptions(s, 'MAERSK')).toEqual(['M', 'E', 'X']);
    expect(() => setStuffingClassActive(as(s, 'usr-office'), { shippingLineCode: 'MAERSK', code: 'K', isActive: true })).toThrow(/ADMIN/);
    s = addStuffingClassCatalogItem(s, { shippingLineCode: 'MAERSK', code: 'K' }); // mở lại
    expect(stuffingOptions(s, 'MAERSK')).toContain('K');
    expect(s.auditLogs[0].summary).toMatch(/Mở lại PHÂN LOẠI ĐÓNG HÀNG K/);
  });

  it('Giám định: bắt buộc hãng tàu; hãng dùng phân loại → bắt buộc + đúng bộ của hãng; hãng không dùng → lưu trống', async () => {
    const { setStuffingClassActive } = await import('../src/services/depotOperations');
    const s0 = createInitialState();
    expect(() => fieldStep(s0, { shippingLineCode: '' })).toThrow(/HÃNG TÀU/);
    expect(() => fieldStep(s0, { stuffingClass: undefined })).toThrow(/PHÂN LOẠI ĐÓNG HÀNG \(M \/ K \/ E\)/);
    expect(() => fieldStep(s0, { stuffingClass: 'Z' })).toThrow(/không có trong Danh mục/);
    expect(fieldStep(s0, { stuffingClass: 'k' }).gateInOrders[0]).toMatchObject({ shippingLineCode: 'MAERSK', stuffingClass: 'K' });
    // ONE ngừng dùng cả 3 mã → không hỏi đóng hàng
    let s = as(s0, 'usr-admin');
    for (const code of ['M', 'K', 'E']) s = setStuffingClassActive(s, { shippingLineCode: 'ONE', code, isActive: false });
    const one = fieldStep(s, { shippingLineCode: 'ONE', stuffingClass: 'E' }).gateInOrders[0];
    expect(one.stuffingClass).toBeUndefined();
    // W-SURVEY: không cần đóng hàng dù hãng có dùng
    expect(fieldStep(s0, { conditionClass: 'W-SURVEY', stuffingClass: undefined, manufactureYear: undefined }).gateInOrders[0].stuffingClass).toBeUndefined();
  });

  it('Văn phòng đổi hãng: hãng mới không có mã cũ → bắt buộc chọn lại; hãng không dùng → xóa phân loại', async () => {
    const { addStuffingClassCatalogItem, setStuffingClassActive } = await import('../src/services/depotOperations');
    let s = as(createInitialState(), 'usr-admin');
    for (const code of ['M', 'K', 'E']) s = setStuffingClassActive(s, { shippingLineCode: 'ONE', code, isActive: false });
    s = addStuffingClassCatalogItem(s, { shippingLineCode: 'ONE', code: 'F' });
    s = fieldStep(s, { stuffingClass: 'E' });
    const id = s.gateInOrders[0].id;
    const office = (line: string, stuffingClass?: string) =>
      verifyGateInOfficeAndCreatePayment(as(s, 'usr-office'), {
        gateInId: id, containerNo: 'MSCU1234565', size: '40', type: 'HC', truckNo: '15C-123.45', driverPhone: '0912 345 678',
        customerName: VIETLOG, shippingLineCode: line, orderDocNo: 'EIR-001', feeCatalogIds: [FEE_RAC_40], stuffingClass,
      });
    expect(() => office('ONE')).toThrow(/không có trong Danh mục của hãng tàu ONE/);
    expect(office('ONE', 'F').gateInOrders[0].stuffingClass).toBe('F');
    expect(office('MAERSK').gateInOrders[0].stuffingClass).toBe('E');
    s = setStuffingClassActive(as(s, 'usr-admin'), { shippingLineCode: 'ONE', code: 'F', isActive: false });
    expect(office('ONE').gateInOrders[0].stuffingClass).toBeUndefined();
  });
});

describe('DEC-166: hãng tàu ƯU TIÊN (Giám định Hạ vỏ chọn sẵn)', () => {
  it('Chỉ Admin; chỉ 1 hãng ưu tiên — tích hãng khác thì hãng cũ tự bỏ; bỏ tích → không còn hãng ưu tiên', async () => {
    const { setShippingLinePriority } = await import('../src/services/depotOperations');
    const { priorityShippingLine } = await import('../src/services/stuffing');
    const s0 = createInitialState();
    expect(priorityShippingLine(s0)).toBe('');
    expect(() => setShippingLinePriority(as(s0, 'usr-office'), { code: 'MAERSK', isPriority: true })).toThrow(/ADMIN/);
    expect(() => setShippingLinePriority(as(s0, 'usr-admin'), { code: 'KHONGCO', isPriority: true })).toThrow(/HÃNG TÀU/);
    let s = setShippingLinePriority(as(s0, 'usr-admin'), { code: 'MAERSK', isPriority: true });
    expect(priorityShippingLine(s)).toBe('MAERSK');
    s = setShippingLinePriority(s, { code: 'ONE', isPriority: true });
    expect(priorityShippingLine(s)).toBe('ONE');
    expect(s.partners.filter((p) => p.isPriority).map((p) => p.code)).toEqual(['ONE']);
    s = setShippingLinePriority(s, { code: 'ONE', isPriority: false });
    expect(priorityShippingLine(s)).toBe('');
  });
});

// DEC-170: SẢN LƯỢNG SỬA CHỮA — giờ công cont chia đều cho số nhân viên tác nghiệp
import { queryRepairOutput } from '../src/services/reports';
describe('DEC-170 sản lượng sửa chữa', () => {
  const wo = (id: string, hours: number, members: string[], status: 'COMPLETED' | 'OPEN' = 'COMPLETED') => ({
    id, masterDossierCode: `HV-${id}`, containerNo: `TEST${id}`, category: 'REPAIR' as const, items: [], estimateCost: 0,
    approvalStatus: 'APPROVED' as const, workStatus: status, assignedTo: '', createdAt: '2026-10-28T01:00:00.000Z',
    completedAt: '2026-10-28T02:00:00.000Z', laborHours: hours, repairTeamCode: 'TO-1', repairTeamName: 'Tổ 1', repairMembers: members,
  });
  const s = { ...createInitialState(), workOrders: [wo('1', 6, ['An']), wo('2', 6, ['An', 'Bình']), wo('3', 9, ['An', 'Bình', 'Cường']), wo('4', 5, ['An'], 'OPEN')] } as unknown as DepotState;
  const range = { dateFrom: '28/10/2026 00:00:00', dateTo: '28/10/2026 23:59:59' };
  it('1 người nhận cả, 2 người chia 2, 3 người chia 3; chưa sửa xong không tính', () => {
    const rows = queryRepairOutput(s, range);
    const by = Object.fromEntries(rows.map((r) => [r.memberName, r]));
    expect(by['An'].hours).toBe(6 + 3 + 3);
    expect(by['An'].containers).toBe(3);
    expect(by['Bình'].hours).toBe(3 + 3);
    expect(by['Cường'].hours).toBe(3);
  });
  it('lọc nhân viên / tổ; bắt buộc thời gian', () => {
    expect(queryRepairOutput(s, { ...range, memberName: 'Bình' }).map((r) => r.memberName)).toEqual(['Bình']);
    expect(queryRepairOutput(s, { ...range, teamCode: 'TO-KHAC' })).toEqual([]);
    expect(() => queryRepairOutput(s, {})).toThrow(/thời gian/);
  });
});

// DEC-173: tổ theo số lượng, bậc thợ, gán tổ + bậc thợ cho nhân viên Sửa chữa; báo cáo sản lượng có thành tiền
import { addRepairTeamsByCount, assignRepairStaff, repairStaffAssignment, upsertRepairGrade } from '../src/services/depotOperations';
describe('DEC-173 bậc thợ sửa chữa', () => {
  const admin = as(createInitialState(), 'usr-admin');
  it('tạo tổ theo số lượng, đánh số tiếp, bỏ mã đã có', () => {
    const s = addRepairTeamsByCount(admin, { count: 3 });
    const added = s.repairTeams.slice(admin.repairTeams.length);
    expect(added).toHaveLength(3);
    expect(added.every((t) => /^TỔ SỬA CHỮA \d+$/.test(t.name))).toBe(true);
    expect(new Set(s.repairTeams.map((t) => t.code)).size).toBe(s.repairTeams.length);
    expect(() => addRepairTeamsByCount(admin, { count: 0 })).toThrow(/1 đến 50/);
  });
  it('bậc thợ bắt buộc tên + đơn giá > 0, không trùng tên', () => {
    expect(() => upsertRepairGrade(admin, { name: 'Bậc 1', hourlyRate: 0 })).toThrow(/lớn hơn 0/);
    const s = upsertRepairGrade(admin, { name: 'Bậc 1', hourlyRate: 30000 });
    expect(() => upsertRepairGrade(s, { name: 'bậc 1', hourlyRate: 40000 })).toThrow(/đã tồn tại/);
    expect(() => upsertRepairGrade(as(s, 'usr-office'), { name: 'Bậc 2', hourlyRate: 1 })).toThrow(/ADMIN/);
  });
  it('gán tổ + bậc thợ: chỉ user Sửa chữa, đổi tổ thì rời tổ cũ, báo cáo tính thành tiền', () => {
    let s = upsertRepairGrade(addRepairTeamsByCount(admin, { count: 2 }), { name: 'Bậc 3', hourlyRate: 50000 });
    const [t1, t2] = s.repairTeams.slice(-2);
    const g = s.repairGrades[0];
    expect(() => assignRepairStaff(s, { staffUserId: 'usr-office', teamId: t1.id, gradeId: g.id })).toThrow(/SỬA CHỮA/);
    expect(() => assignRepairStaff(s, { staffUserId: 'usr-repair', teamId: t1.id, gradeId: '' })).toThrow(/BẬC THỢ/);
    s = assignRepairStaff(s, { staffUserId: 'usr-repair', teamId: t1.id, gradeId: g.id });
    s = assignRepairStaff(s, { staffUserId: 'usr-repair', teamId: t2.id, gradeId: g.id });
    const a = repairStaffAssignment(s, 'usr-repair');
    expect(a.team?.id).toBe(t2.id);
    expect(a.grade?.hourlyRate).toBe(50000);
    expect(s.repairTeams.flatMap((t) => t.members).filter((m) => m.isActive && m.staffUserId === 'usr-repair')).toHaveLength(1);
    const name = a.member!.fullName;
    const wo = { id: 'w9', workOrderCode: 'SC-9', masterDossierCode: 'HV-9', containerNo: 'TEST9', category: 'REPAIR' as const, items: [], estimateCost: 0, approvalStatus: 'APPROVED' as const,
      workStatus: 'COMPLETED' as const, assignedTo: '', createdAt: '2026-10-28T01:00:00.000Z', completedAt: '2026-10-28T02:00:00.000Z', laborHours: 3, repairMembers: [name, 'Người khác'] };
    const rows = queryRepairOutput({ ...s, workOrders: [wo] }, { dateFrom: '28/10/2026 00:00:00', dateTo: '28/10/2026 23:59:59' });
    const r = rows.find((x) => x.memberName === name)!;
    expect(r.hours).toBe(1.5);
    expect(r.amount).toBe(75000);
    expect(rows.find((x) => x.memberName === 'Người khác')!.amount).toBeUndefined();
  });
});

// DEC-174: đơn giá bậc thợ CHỐT lúc sửa xong — đổi đơn giá sau, kỳ cũ giữ giá cũ
describe('DEC-174 đơn giá cũ tính theo giá cũ', () => {
  it('cont đã chốt giá giữ giá cũ; cont chưa có giá chốt lấy giá hiện tại; nhiều mức thì cộng đúng', () => {
    const admin = as(createInitialState(), 'usr-admin');
    let s = upsertRepairGrade(addRepairTeamsByCount(admin, { count: 1 }), { name: 'Bậc 2', hourlyRate: 80000 });
    const team = s.repairTeams[s.repairTeams.length - 1];
    s = assignRepairStaff(s, { staffUserId: 'usr-repair', teamId: team.id, gradeId: s.repairGrades[0].id });
    const name = repairStaffAssignment(s, 'usr-repair').member!.fullName;
    const base = { workOrderCode: 'SC', containerNo: 'TEST', category: 'REPAIR' as const, items: [], estimateCost: 0, approvalStatus: 'APPROVED' as const,
      workStatus: 'COMPLETED' as const, assignedTo: '', createdAt: '2026-10-28T01:00:00.000Z', completedAt: '2026-10-28T02:00:00.000Z', laborHours: 2, repairMembers: [name] };
    const old = { ...base, id: 'w1', masterDossierCode: 'HV-1', repairMemberRates: [{ name, gradeName: 'Bậc 1', hourlyRate: 50000 }] };
    const legacy = { ...base, id: 'w2', masterDossierCode: 'HV-2' };
    const rows = queryRepairOutput({ ...s, workOrders: [old, legacy] }, { dateFrom: '28/10/2026 00:00:00', dateTo: '28/10/2026 23:59:59' });
    const r = rows.find((x) => x.memberName === name)!;
    expect(r.jobs.find((j) => j.workOrder.id === 'w1')!.amount).toBe(100000); // 2 giờ × 50.000 (giá cũ)
    expect(r.jobs.find((j) => j.workOrder.id === 'w2')!.amount).toBe(160000); // 2 giờ × 80.000 (chưa chốt → giá hiện tại)
    expect(r.amount).toBe(260000);
    expect(r.hourlyRate).toBeUndefined(); // nhiều mức
    expect(r.gradeName).toBe('Nhiều bậc');
  });
});

// DEC-176: thư mục ảnh theo ngày — ANH-GATE-IN/năm/tháng/ngày, ANH-SUA-CHUA/năm/tháng/ngày/tổ/số cont
import { gateInPhotoPath, repairPhotoPath, laplacianVariance, sharpenFor, fullFrame, CAPTURE, PHOTO_MAX_BYTES, SHARP_ENOUGH, SHARP_SOFT } from '../src/services/photo';

describe('Ảnh chụp trong app (màn camera lấy từ app giám định — vẫn chuẩn kho DEC-176)', () => {
  it('đo độ nét: ảnh phẳng = 0, ảnh có cạnh sắc > 0', () => {
    expect(laplacianVariance(new Array(25).fill(128), 5, 5)).toBe(0);
    const edge = Array.from({ length: 25 }, (_, i) => (i % 5 < 2 ? 0 : 255));
    expect(laplacianVariance(edge, 5, 5)).toBeGreaterThan(0);
  });
  it('chỉ làm nét ảnh mềm: đủ nét giữ nguyên, hơi mềm làm nửa mức, mềm làm đủ mức', () => {
    expect(sharpenFor(SHARP_ENOUGH)).toBe(0);
    expect(sharpenFor(SHARP_SOFT)).toBe(CAPTURE.sharpen / 2);
    expect(sharpenFor(10)).toBe(CAPTURE.sharpen);
  });
  it('ảnh lưu = trọn khung hình camera; zoom số cắt giữa; chuẩn kho < 200 KB, cạnh ≤ 1600', () => {
    expect(fullFrame(1440, 1920)).toEqual({ x: 0, y: 0, w: 1440, h: 1920 });
    expect(fullFrame(1440, 1920, 2)).toEqual({ x: 360, y: 480, w: 720, h: 960 });
    expect(CAPTURE.maxBytes).toBe(PHOTO_MAX_BYTES);
    expect(CAPTURE.maxSide).toBe(1600);
  });
});
describe('DEC-176 đường dẫn ảnh', () => {
  const d = new Date(2026, 9, 29, 8, 5, 9);
  it('ảnh sửa chữa theo ngày / tổ / số cont; ảnh Gate in theo ngày; không có chữ có dấu', () => {
    expect(repairPhotoPath('TO-SC-01', 'MSKU1234567', 0, d)).toBe('ANH-SUA-CHUA/2026/10/29/TO-SC-01/MSKU1234567/MSKU1234567-080509-01.jpg');
    expect(repairPhotoPath('Tổ sửa chữa 1', 'MSKU1234567', 11, d)).toBe('ANH-SUA-CHUA/2026/10/29/TO-SUA-CHUA-1/MSKU1234567/MSKU1234567-080509-12.jpg');
    expect(gateInPhotoPath('HV-261029-0001', d)).toMatch(/^ANH-GATE-IN\/2026\/10\/29\/HV-261029-0001-[0-9a-f]{8}\.jpg$/);
  });
});

// DEC-175: VƯỢT GIỜ — giờ công trong khoảng lọc trên mốc (mặc định 200) tính thêm đơn giá vượt giờ (mặc định 3.000 đ / giờ)
import { updateRepairOvertime } from '../src/services/depotOperations';
import { repairOutputSheets } from '../src/services/reports';
describe('DEC-175 vượt giờ sửa chữa', () => {
  const admin = as(createInitialState(), 'usr-admin');
  const range = { dateFrom: '28/10/2026 00:00:00', dateTo: '28/10/2026 23:59:59' };
  const job = (id: string, hours: number, members: string[], rate?: number) => ({
    id, workOrderCode: `SC-${id}`, masterDossierCode: `HV-${id}`, containerNo: `TEST${id}`, category: 'REPAIR' as const, items: [], estimateCost: 0,
    approvalStatus: 'APPROVED' as const, workStatus: 'COMPLETED' as const, assignedTo: '', createdAt: '2026-10-28T01:00:00.000Z',
    completedAt: '2026-10-28T02:00:00.000Z', laborHours: hours, repairMembers: members,
    repairMemberRates: rate === undefined ? undefined : members.map((name) => ({ name, gradeName: 'Bậc 1', hourlyRate: rate })),
  });
  it('mặc định 200 giờ / 3.000 đ; tổng tiền = lương sản phẩm + sản phẩm vượt giờ', () => {
    expect(admin.repairOvertime).toEqual({ thresholdHours: 200, hourlyRate: 3000 });
    const rows = queryRepairOutput({ ...admin, workOrders: [job('1', 150, ['An'], 10000), job('2', 100, ['An'], 10000), job('3', 120, ['Bình'], 10000)] }, range);
    const an = rows.find((r) => r.memberName === 'An')!;
    expect(an.hours).toBe(250);
    expect(an.productWage).toBe(2500000);
    expect(an.overtimeHours).toBe(50);
    expect(an.overtimeAmount).toBe(150000);
    expect(an.amount).toBe(2650000);
    const binh = rows.find((r) => r.memberName === 'Bình')!;
    expect([binh.overtimeHours, binh.overtimeAmount, binh.amount]).toEqual([0, 0, 1200000]);
  });
  it('đúng 200 giờ chưa vượt; chưa có bậc thợ vẫn tính sản phẩm vượt giờ', () => {
    const rows = queryRepairOutput({ ...admin, workOrders: [job('1', 200, ['An'], 10000), job('2', 210, ['Cường'])] }, range);
    expect(rows.find((r) => r.memberName === 'An')!.overtimeHours).toBe(0);
    const c = rows.find((r) => r.memberName === 'Cường')!;
    expect([c.productWage, c.overtimeHours, c.overtimeAmount, c.amount]).toEqual([undefined, 10, 30000, 30000]);
  });
  it('Admin đổi mốc / đơn giá → báo cáo tính theo cấu hình mới; người khác hoặc số sai bị từ chối', () => {
    const s = updateRepairOvertime(admin, { thresholdHours: 100, hourlyRate: 5000 });
    expect(s.auditLogs[0].actionCode).toBe('ADMIN_UPDATE_REPAIR_OVERTIME');
    const an = queryRepairOutput({ ...s, workOrders: [job('1', 150, ['An'], 10000)] }, range)[0];
    expect([an.overtimeHours, an.overtimeAmount, an.amount]).toEqual([50, 250000, 1750000]);
    expect(() => updateRepairOvertime(as(admin, 'usr-office'), { thresholdHours: 100, hourlyRate: 5000 })).toThrow(/ADMIN/);
    expect(() => updateRepairOvertime(admin, { thresholdHours: 0, hourlyRate: 5000 })).toThrow(/MỐC GIỜ CÔNG/);
    expect(() => updateRepairOvertime(admin, { thresholdHours: 200, hourlyRate: -1 })).toThrow(/VƯỢT GIỜ/);
  });
  it('Excel tổng hợp có 3 cột mới trước TỔNG TIỀN SẢN PHẨM, dòng tổng cộng đúng', () => {
    const [sum] = repairOutputSheets(queryRepairOutput({ ...admin, workOrders: [job('1', 250, ['An'], 10000)] }, range));
    expect(sum.columns.slice(-4)).toEqual(['LƯƠNG SẢN PHẨM', 'GIỜ VƯỢT GIỜ', 'SẢN PHẨM VƯỢT GIỜ', 'TỔNG TIỀN SẢN PHẨM (VND)']);
    expect(sum.rows[0].slice(-4)).toEqual([2500000, 50, 150000, 2650000]);
    expect(sum.rows[1].slice(-4)).toEqual([2500000, 50, 150000, 2650000]);
  });
});

// DEC-178: mở app tải theo vai trò; hồ sơ container tải khi bấm mở rồi ghép vào dữ liệu đang có
import { dossierLoaderActive, loadDossier, mergeDossier, setDossierLoader } from '../src/services/remote/dossierSource';
import { seesPayments, workingWindowStart } from '../src/services/remote/loadWorking';
import { createDemoState } from '../src/services/demoData';

describe('DEC-178: tải theo vai trò + hồ sơ tải khi bấm mở', () => {
  it('Chỉ vai trò thu tiền / xem phiếu thu mới tải phiếu thu, giao dịch; hiện trường thì không', () => {
    const s = createDemoState();
    const role = (r: string) => s.staffUsers.find((u) => u.roles.includes(r as never))!;
    expect(seesPayments(role('OFFICE'))).toBe(true);
    expect(seesPayments(role('ACCOUNTANT'))).toBe(true);
    expect(seesPayments(role('ADMIN'))).toBe(true);
    for (const r of ['INSPECTOR', 'FORKLIFT', 'CLEANING', 'REPAIR_STAFF', 'QUOTATION']) expect(seesPayments(role(r))).toBe(false);
  });

  it('Cửa sổ làm việc bắt đầu 00:00 hôm nay', () => {
    const d = workingWindowStart(new Date(2026, 9, 29, 15, 30));
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()]).toEqual([2026, 9, 29, 0, 0]);
  });

  it('Ghép hồ sơ: thêm dòng chưa có, dòng vừa tải ghi đè dòng cũ cùng id, không mất dữ liệu khác', () => {
    const s = createDemoState();
    const [a, b] = s.containers;
    const extra = { ...s, containers: [{ ...a, officeNote: 'MỚI TẢI' }, { ...b, id: 'cont-chi-co-trong-ho-so' }], workOrders: [] };
    const merged = mergeDossier(s, extra);
    expect(merged.containers).toHaveLength(s.containers.length + 1);
    expect(merged.containers.find((c) => c.id === a.id)!.officeNote).toBe('MỚI TẢI');
    expect(merged.workOrders).toBe(s.workOrders);
    expect(merged.currentUser).toBe(s.currentUser);
    expect(mergeDossier(s, null)).toBe(s);
  });

  it('Demo không tải hồ sơ riêng; database gọi đúng mã hồ sơ, lỗi được báo lại', async () => {
    const s = createInitialState();
    expect(dossierLoaderActive()).toBe(false);
    expect(await loadDossier(s, 'HV-1')).toBeNull();
    let asked = '';
    setDossierLoader(async (_st, code) => { asked = code; return s; });
    try {
      expect(await loadDossier(s, 'CV-2')).toBe(s);
      expect(asked).toBe('CV-2');
      setDossierLoader(async () => { throw new Error('Không tải được dữ liệu: mất mạng'); });
      await expect(loadDossier(s, 'HV-1')).rejects.toThrow('mất mạng');
    } finally {
      setDossierLoader(null);
    }
  });
});

// DEC-178: tìm số container theo 7 số seri — chính xác khi đủ, gợi ý theo đầu seri khi đang gõ
import { containerSerial, isExactContainerQuery, matchContainerNo } from '../src/services/containerSearch';

describe('DEC-178: tìm số container', () => {
  it('Đủ 7 số seri / 11 ký tự → chính xác; đang gõ → gợi ý theo đầu seri', () => {
    expect(containerSerial('MSKU1234567')).toBe('1234567');
    expect(matchContainerNo('MSKU1234567', '1234567')).toBe(true);
    expect(matchContainerNo('MSKU1234568', '1234567')).toBe(false);
    expect(matchContainerNo('MSKU1234567', '12345')).toBe(true);
    expect(matchContainerNo('TCLU1234501', '12345')).toBe(true);
    expect(matchContainerNo('MSKU1234567', 'msku 1234-567')).toBe(true);
    expect(matchContainerNo('MSKU1234567', 'MSKU12')).toBe(true);
    expect(isExactContainerQuery('1234567')).toBe(true);
    expect(isExactContainerQuery('MSKU1234567')).toBe(true);
    expect(isExactContainerQuery('12345')).toBe(false);
    expect(matchContainerNo('MSKU1234567', '')).toBe(true);
  });

  it('Từ chối: số nằm giữa seri, đuôi seri, sai hãng không còn khớp (trước đây "chứa chuỗi")', () => {
    expect(matchContainerNo('MSKU1234567', '34567')).toBe(false);
    expect(matchContainerNo('MSKU1234567', '567')).toBe(false);
    expect(matchContainerNo('MSKU1234567', 'TCLU1234567')).toBe(false);
    expect(matchContainerNo('MSKU1234567', 'SKU')).toBe(false);
    expect(matchContainerNo(undefined, '123')).toBe(false);
  });

  it('Báo cáo dùng cùng quy tắc', () => {
    const s = createDemoState();
    const order = s.gateInOrders.find((o) => o.containerNo && o.gateInOkAt)!;
    const day = order.gateInOkAt!;
    const filter = { dateFrom: fmtDt(new Date(new Date(day).getTime() - 86_400_000)), dateTo: fmtDt(new Date(new Date(day).getTime() + 86_400_000)) };
    const serial = containerSerial(order.containerNo);
    const hit = queryGateInReport(s, order.gateInType, { ...filter, containerNo: serial }, 1, 100).rows;
    expect(hit.some((o) => o.id === order.id)).toBe(true);
    const miss = queryGateInReport(s, order.gateInType, { ...filter, containerNo: serial.slice(2) }, 1, 100).rows;
    expect(miss.some((o) => o.id === order.id)).toBe(false);
  });
});

// DEC-178 bước 4b: báo cáo phân trang ở database — bộ lọc trên màn → bộ lọc gửi database (cùng điều kiện với reports.ts)
import { reportPagerActive, setReportPager, toServerFilter, fetchReportPage } from '../src/services/remote/reportPaging';

describe('DEC-178 bước 4b: báo cáo phân trang ở database', () => {
  it('Đổi bộ lọc màn hình sang ISO; bỏ giới hạn 3 tháng (tối đa 1 năm như Demo); chỉ số cont cũng tra được', () => {
    const f = toServerFilter({ dateFrom: '01/01/2026 00:00:00', dateTo: '31/10/2026 23:59:59', containerNo: ' 12345 ', shippingLineCode: '', size: '40' });
    expect(new Date(f.from!).getTime()).toBe(new Date(2026, 0, 1, 0, 0, 0).getTime());
    expect(new Date(f.to!).getTime()).toBe(new Date(2026, 9, 31, 23, 59, 59, 999).getTime()); // hết giây cuối, như reports.ts
    expect(f).toMatchObject({ containerNo: '12345', shippingLineCode: undefined, size: '40' });
    expect(toServerFilter({ containerNo: 'MSKU1234567' })).toMatchObject({ from: undefined, containerNo: 'MSKU1234567' });
  });

  it('Từ chối: thiếu TỪ / ĐẾN, TỪ sau ĐẾN, quá 1 năm, không ngày + không số cont, ngày sai', () => {
    expect(() => toServerFilter({ dateFrom: '01/01/2026 00:00:00' })).toThrow('đủ TỪ và ĐẾN');
    expect(() => toServerFilter({ dateFrom: '02/01/2026 00:00:00', dateTo: '01/01/2026 00:00:00' })).toThrow('TỪ phải trước');
    expect(() => toServerFilter({ dateFrom: '01/01/2025 00:00:00', dateTo: '31/12/2026 00:00:00' })).toThrow('tối đa');
    expect(() => toServerFilter({})).toThrow('Nhập số container hoặc chọn khoảng thời gian');
    expect(() => toServerFilter({ dateFrom: 'abc', dateTo: 'xyz' })).toThrow('không hợp lệ');
  });

  it('Database: gọi đúng loại báo cáo / trang, giữ người dùng hiện tại; Demo không có pager', async () => {
    const s = createInitialState();
    expect(reportPagerActive()).toBe(false);
    await expect(fetchReportPage(s, 'HA_VO', { containerNo: '1234567' }, 1, 50)).rejects.toThrow('Chưa kết nối');
    let asked: unknown[] = [];
    const other = { ...createInitialState(), currentUser: { ...s.currentUser, id: 'khac' } };
    setReportPager({ page: async (_st, kind, f, page, size) => { asked = [kind, f.containerNo, page, size]; return { state: other, total: 123 }; }, all: async () => other });
    try {
      const r = await fetchReportPage(s, 'CAP_VO', { containerNo: '1234567' }, 3, 50);
      expect(asked).toEqual(['CAP_VO', '1234567', 3, 50]);
      expect(r.total).toBe(123);
      expect(r.state.currentUser).toBe(s.currentUser);
    } finally {
      setReportPager(null);
    }
  });
});

// DEC-179: báo cáo theo bộ phận — bộ phận nào xem báo cáo của bộ phận đó; Văn phòng / Quản lý / Admin xem tất cả
import { queryCleaningReport, queryForkliftReport, queryInspectionReport, cleaningSheet, forkliftSheet, inspectionSheet } from '../src/services/reports';

describe('DEC-179: báo cáo theo bộ phận', () => {
  const s = createDemoState();
  const role = (r: string) => ({ ...s.currentUser, id: `thu-${r}`, roles: [r as never], isActive: true }); // người dùng thử chỉ 1 vai trò
  const OWN: Record<string, string[]> = {
    INSPECTOR: ['BC_GD_CHI_TIET'],
    CLEANING: ['BC_VS_CHI_TIET'],
    FORKLIFT: ['BC_XN_CHI_TIET'],
    REPAIR_STAFF: ['BC_SUA_CHUA', 'BC_SC_SAN_LUONG'],
  };
  const ALL = ['BC_GD_CHI_TIET', 'BC_HA_VO', 'BC_CAP_VO', 'BC_XUAT_TAU', 'BC_NHAP_TAU', 'BC_VS_CHI_TIET', 'BC_XN_CHI_TIET', 'BC_SUA_CHUA', 'BC_SC_SAN_LUONG'] as const;

  it('Mỗi bộ phận hiện trường chỉ xem báo cáo của mình; Văn phòng / Quản lý / Admin xem tất cả', () => {
    for (const [r, own] of Object.entries(OWN)) {
      const u = role(r);
      expect(u, r).toBeTruthy();
      for (const m of ALL) expect(canOpenMenu(u, m), `${r} ${m}`).toBe(own.includes(m));
    }
    for (const r of ['OFFICE', 'MANAGER', 'ADMIN']) for (const m of ALL) expect(canOpenMenu(role(r), m), `${r} ${m}`).toBe(true);
    expect(canOpenMenu(role('INSPECTOR'), 'BC_TONG_HOP')).toBe(false);
    // DEC-180: mục bộ phận trong menu
    const DEPT: Record<string, string> = { INSPECTOR: 'BC_BP_GIAM_DINH', CLEANING: 'BC_BP_VE_SINH', FORKLIFT: 'BC_BP_XE_NANG', REPAIR_STAFF: 'BC_BP_SUA_CHUA' };
    const DEPTS = ['BC_BP_GIAM_DINH', 'BC_BP_VAN_PHONG', 'BC_BP_VE_SINH', 'BC_BP_XE_NANG', 'BC_BP_SUA_CHUA'] as const;
    for (const [r, d] of Object.entries(DEPT)) for (const m of DEPTS) expect(canOpenMenu(role(r), m), `${r} ${m}`).toBe(m === d);
    for (const r of ['OFFICE', 'MANAGER', 'ADMIN']) for (const m of DEPTS) expect(canOpenMenu(role(r), m)).toBe(true);
    expect(canOpenMenu(role('ACCOUNTANT'), 'BC_BP_VAN_PHONG')).toBe(false);
  });

  const all = { dateFrom: '01/01/2000 00:00:00', dateTo: '31/12/2000 23:59:59' };
  const wide = (iso: string) => ({ dateFrom: fmtDt(new Date(new Date(iso).getTime() - 86_400_000)), dateTo: fmtDt(new Date(new Date(iso).getTime() + 86_400_000)) });

  it('Giám định — Chi tiết: lọc tác nghiệp / trạng thái / số cont; Excel đủ cột', () => {
    const o = s.gateInOrders.find((g) => g.containerNo)!;
    const f = { ...wide(o.fieldRecordedAt), containerNo: containerSerial(o.containerNo) };
    expect(queryInspectionReport(s, f).rows.map((x) => x.id)).toContain(o.id);
    expect(queryInspectionReport(s, { ...f, operation: o.gateInType === 'CUSTOMER_RETURN' ? 'VESSEL_IMPORT' : 'CUSTOMER_RETURN' }).rows.map((x) => x.id)).not.toContain(o.id);
    expect(queryInspectionReport(s, { ...f, condition: o.conditionClass === 'AV' ? 'DAMAGE' : 'AV' }).rows.map((x) => x.id)).not.toContain(o.id);
    const sheet = inspectionSheet([o]);
    expect(sheet.columns.slice(0, 5)).toEqual(['MÃ HỒ SƠ', 'SỐ CONTAINER', 'SIZE', 'TYPE', 'HÃNG TÀU']);
    expect(sheet.rows[0]).toHaveLength(sheet.columns.length);
  });

  it('Vệ sinh / Xe nâng — Chi tiết: có dữ liệu Demo, Excel đủ cột, lọc trạng thái / loại', () => {
    const w = s.workOrders.find((x) => x.category === 'CLEANING')!;
    const cl = queryCleaningReport(s, wide(w.completedAt || w.createdAt), 1, 100);
    expect(cl.rows.some((r) => r.workOrder.id === w.id)).toBe(true);
    expect(queryCleaningReport(s, { ...wide(w.completedAt || w.createdAt), status: w.workStatus === 'OPEN' ? 'COMPLETED' : 'OPEN' }, 1, 100).rows.some((r) => r.workOrder.id === w.id)).toBe(false);
    expect(cleaningSheet(cl.rows).rows[0]).toHaveLength(cleaningSheet(cl.rows).columns.length);
    const h = s.locationHistory[0];
    const fk = queryForkliftReport(s, wide(h.performedAt), 1, 100);
    expect(fk.rows.some((r) => r.item.id === h.id)).toBe(true);
    expect(queryForkliftReport(s, { ...wide(h.performedAt), action: h.actionType === 'YARD_SHIFT' ? 'INITIAL_BLOCK' : 'YARD_SHIFT' }, 1, 100).rows.some((r) => r.item.id === h.id)).toBe(false);
    expect(forkliftSheet(fk.rows).rows[0]).toHaveLength(forkliftSheet(fk.rows).columns.length);
  });

  it('Từ chối: không chọn thời gian lẫn số cont; khoảng ngoài dữ liệu thì rỗng', () => {
    expect(() => queryInspectionReport(s, {})).toThrow('Nhập số container hoặc chọn khoảng thời gian');
    expect(() => queryCleaningReport(s, {})).toThrow('Nhập số container hoặc chọn khoảng thời gian');
    expect(() => queryForkliftReport(s, {})).toThrow('Nhập số container hoặc chọn khoảng thời gian');
    expect(queryInspectionReport(s, all).total).toBe(0);
  });
});

// DEC-181: HỒ SƠ CONTAINER — LỊCH SỬ HỒ SƠ dựng từ dữ liệu tác nghiệp, cũ trên – mới dưới, việc chưa làm ở dòng ĐANG CHỜ
import { dossierHistory, resolveDossier } from '../src/services/dossierHistory';

describe('DEC-181: lịch sử hồ sơ container', () => {
  const demo = createDemoState();
  const historyOf = (s: DepotState, code: string) => dossierHistory(s, resolveDossier(s, code)!);

  it('cont sửa chữa: đủ bước theo thứ tự thời gian (cũ trên, mới dưới), ảnh sửa chữa giữ đường dẫn', () => {
    const wo = demo.workOrders.find((w) => w.category === 'REPAIR' && w.workStatus === 'COMPLETED' && w.repairPhotos?.length)!;
    const { rows } = historyOf(demo, wo.masterDossierCode);
    const ats = rows.map((r) => r.at);
    expect([...ats].sort()).toEqual(ats);
    const ops = rows.map((r) => r.operation);
    for (const op of ['Giám định — Hạ vỏ', 'Văn phòng — Hạ vỏ', 'Báo giá — Xác nhận chờ sửa chữa', 'Sửa chữa']) expect(ops).toContain(op);
    expect(ops.indexOf('Giám định — Hạ vỏ')).toBeLessThan(ops.indexOf('Sửa chữa'));
    const repair = rows.find((r) => r.operation === 'Sửa chữa')!;
    expect(repair.action).toBe('TẠO MỚI');
    // DEC-184: cột BỘ PHẬN — Thanh toán thuộc Văn phòng
    expect(rows.find((r) => r.operation === 'Thanh toán — Hạ vỏ')?.dept).toBe('Văn phòng');
    expect(rows.find((r) => r.operation === 'Báo giá — Xác nhận chờ sửa chữa')?.dept).toBe('Báo giá');
    expect(repair.staff).toBe(wo.completedBy);
    expect(repair.photos).toEqual(wo.repairPhotos);
  });

  it('đảo chuyển = SỬA (vị trí cũ → mới); hạ vỏ = TẠO MỚI', () => {
    const shift = demo.locationHistory.find((l) => l.actionType === 'YARD_SHIFT')!;
    const { rows } = historyOf(demo, shift.masterDossierCode);
    const row = rows.find((r) => r.operation === 'Xe nâng — Đảo chuyển')!;
    expect(row.action).toBe('SỬA');
    expect(row.location).toEqual({ from: shift.fromLocation, to: shift.toLocation });
    expect(rows.find((r) => r.operation === 'Xe nâng — Hạ vỏ')?.action).toBe('TẠO MỚI');
  });

  it('hủy lệnh cấp = XÓA, nằm sau dòng lập lệnh; mở bằng mã CV- vẫn ra hồ sơ lượt lưu bãi', () => {
    const c = demo.containers.find((x) => x.status === 'ALLOCATED')!;
    const order = demo.gateOutOrders.find((o) => o.masterDossierCode === c.masterDossierCode && o.status !== 'CANCELLED')!;
    const s = releaseAllocatedContainer(as(demo, 'usr-office'), { containerNo: c.containerNo, reason: 'Khách đổi lịch' });
    const d = resolveDossier(s, order.gateOutCode)!;
    expect(d.visitCode).toBe(c.masterDossierCode);
    const { rows, pending } = dossierHistory(s, d);
    const ops = rows.map((r) => r.operation);
    const cancel = rows.find((r) => r.operation === 'Văn phòng — Hủy lệnh cấp')!;
    expect(cancel.action).toBe('XÓA');
    expect(cancel.detail).toContain('Khách đổi lịch');
    expect(ops.indexOf('Văn phòng — Cấp vỏ')).toBeLessThan(ops.indexOf('Văn phòng — Hủy lệnh cấp'));
    expect(pending.some((p) => p.label.includes(order.gateOutCode))).toBe(false);
  });

  it('bước chưa làm vào ĐANG CHỜ, không thành dòng lịch sử; mã không tồn tại → không có hồ sơ', () => {
    let s = recordGateInFieldStep(as(createInitialState(), 'usr-inspector'), {
      gateInType: 'CUSTOMER_RETURN', shippingLineCode: 'MAERSK', doorPhotoUrl: 'data:x', conditionClass: 'AV', stuffingClass: 'E',
      cleaningItems: ['WW'], manufactureYear: 2019,
    });
    const code = s.gateInOrders[0].masterDossierCode;
    const h = historyOf(s, code);
    expect(h.rows.map((r) => r.operation)).toEqual(['Giám định — Hạ vỏ']);
    expect(h.rows[0].photos).toEqual(['data:x']);
    expect(h.pending).toEqual([{ dept: 'Văn phòng', task: 'Hạ vỏ', label: 'Chờ Văn phòng bổ sung thông tin hạ vỏ' }]);
    expect(h.rows[0].task).toBe('Hạ vỏ');
    expect(h.rows[0].dept).toBe('Giám định');
    expect(resolveDossier(s, 'HV-000000-999')).toBeNull();
  });
});

// DEC-185: ĐỔI CONTAINER khi chờ trả chứng từ cấp vỏ — giữ lệnh CV-, chứng từ, phiếu thu, QR; cont cũ Xe nâng hạ lại
import { canSwapGateOut, isGateOutLifted, releaseBlocker, swapCandidates, swapGateOutContainer } from '../src/services/depotOperations';
import { containerOperation } from '../src/services/vessel';

describe('DEC-185: đổi container khi chờ trả chứng từ cấp vỏ', () => {
  const demo = createDemoState();
  const order = demo.gateOutOrders.find((o) => o.status === 'GATE_OUT_OK' && !o.documentsReturnedAt)!;
  const old = demo.containers.find((c) => c.masterDossierCode === order.masterDossierCode && c.containerNo === order.containerNo)!;
  const fresh = demo.containers.find(
    (c) => c.status === 'IN_YARD' && !releaseBlocker(c) && c.size === old.size && c.type === old.type && c.shippingLineCode === old.shippingLineCode
  )!;
  // DEC-238: vị trí 2 cấp Khu → Dãy (nhiều cont chung 1 dãy) — dãy cuối của block thường
  const yard = demo.yardBlocks.find((b) => !b.isInspectionRack)!;
  const pad = (n: number) => String(n).padStart(2, '0');
  const freeSlot = { blockCode: yard.blockCode, bay: pad(yard.maxBay) };
  const office = as(demo, 'usr-office');
  const swap = (reason: 'KEN_VO' | 'DAMAGE', note?: string) =>
    swapGateOutContainer(office, { gateOutOrderId: order.id, reason, newContainerNo: fresh.containerNo, note });

  it('Khách kén vỏ: lệnh CV- chuyển sang cont mới, giữ chứng từ / phiếu thu / QR; cont cũ chờ hạ lại, hạ xong cấp được khách khác', () => {
    let s = swap('KEN_VO');
    const o = s.gateOutOrders.find((x) => x.id === order.id)!;
    expect(o.gateOutCode).toBe(order.gateOutCode);
    expect(o.containerNo).toBe(fresh.containerNo);
    expect(o.status).toBe('PENDING_FORKLIFT');
    expect(o.swaps).toHaveLength(1);
    const v = s.vouchers.find((x) => x.id === order.voucherId)!;
    expect(v.containerNo).toBe(fresh.containerNo);
    expect(v.status).toBe(demo.vouchers.find((x) => x.id === order.voucherId)!.status);
    expect(s.paymentReceipts.filter((r) => r.voucherId === order.voucherId).every((r) => r.containerNo === fresh.containerNo)).toBe(true);
    expect(s.k80Tickets.find((t) => t.outDossierCode === order.gateOutCode)!.containerNo).toBe(fresh.containerNo);

    const back = s.containers.find((c) => c.id === old.id)!;
    expect(back.status).toBe('WAITING_PLACEMENT');
    expect(back.conditionClass).toBe(old.conditionClass);
    expect(back.gateInAt).toBe(old.gateInAt); // giữ ngày hạ gốc
    expect(back.swapReturn?.reason).toBe('KEN_VO');
    expect(s.containers.find((c) => c.id === fresh.id)!.status).toBe('ALLOCATED');

    // DEC-186: Chờ cấp vỏ hiện nhãn ĐỔI CONT; chưa hạ cont cũ thì KHÔNG cấp được cont mới
    expect(containerOperation(s, s.containers.find((c) => c.id === fresh.id)!).code).toBe('DOI_CONT');
    expect(() => executeGateOut(as(s, 'usr-forklift'), { scannedQrCode: `QR-${order.gateOutCode}` })).toThrow(
      `Phải HẠ container ${old.containerNo} (đổi cont) ở Xe nâng — Chờ hạ vỏ trước khi cấp ${fresh.containerNo}.`
    );
    expect(dossierHistory(s, resolveDossier(s, order.gateOutCode)!).pending.some((p) => p.label.includes(`hạ ${old.containerNo}`))).toBe(true);
    // Xe nâng hạ lại cont cũ → tồn bãi, đủ điều kiện cấp khách khác
    s = updateContainerLocation(as(s, 'usr-forklift'), { containerNo: old.containerNo, ...freeSlot, reason: '' });
    // Hạ xong → cấp cont mới bằng QR phiếu K80 đang cầm (QR-CV- giữ nguyên)
    s = executeGateOut(as(s, 'usr-forklift'), { scannedQrCode: `QR-${order.gateOutCode}` });
    expect(s.containers.find((c) => c.id === fresh.id)!.status).toBe('GATED_OUT');
    const placed = s.containers.find((c) => c.id === old.id)!;
    expect(placed.status).toBe('IN_YARD');
    expect(placed.swapReturn).toBeUndefined();
    expect(releaseBlocker(placed)).toBeNull();
    expect(s.locationHistory.some((l) => l.containerNo === old.containerNo && l.actionType === 'SWAP_RETURN')).toBe(true);

    // Hồ sơ: cont cũ có dòng Đổi container (SỬA) + Xe nâng hạ lại; cont mới có dòng cấp thay
    const oldRows = dossierHistory(s, resolveDossier(s, old.masterDossierCode)!).rows;
    expect(oldRows.find((r) => r.operation === 'Văn phòng — Đổi container')?.action).toBe('SỬA');
    // DEC-187: tác nghiệp ĐỔI CONT ghi rõ (không lẫn Trả chứng từ / Cấp vỏ)
    expect(oldRows.filter((r) => r.task.startsWith('ĐỔI CONT')).map((r) => `${r.dept}|${r.task}`)).toEqual(['Văn phòng|ĐỔI CONT', 'Xe nâng|ĐỔI CONT — Hạ lại']);
    expect(oldRows.some((r) => r.operation === 'Xe nâng — Hạ lại (đổi container)')).toBe(true);
    const newRows = dossierHistory(s, resolveDossier(s, order.gateOutCode)!).rows;
    expect(newRows.find((r) => r.operation === 'Văn phòng — Đổi container')?.detail).toContain(old.containerNo);
    expect(newRows.find((r) => r.operation === 'Xe nâng — Cấp vỏ')?.task).toBe('ĐỔI CONT — Cấp vỏ');
  });

  it('Phát sinh hư hỏng: cont cũ chuyển DAMAGE + PHÁT SINH CẤP VỎ; Xe nâng hạ xong → Chờ báo giá', () => {
    let s = swap('DAMAGE', 'Thủng sàn');
    const back = s.containers.find((c) => c.id === old.id)!;
    expect(back.conditionClass).toBe('DAMAGE');
    expect(back.releaseDamage).toBe(true);
    expect(back.needsQuotation).toBe(false); // chưa hạ → chưa vào Báo giá
    s = updateContainerLocation(as(s, 'usr-forklift'), { containerNo: old.containerNo, ...freeSlot, reason: '' });
    const placed = s.containers.find((c) => c.id === old.id)!;
    expect(placed.needsQuotation).toBe(true);
    expect(placed.releaseDamage).toBe(true);
    expect(s.workOrders.find((w) => w.masterDossierCode === old.masterDossierCode && w.category === 'INSPECTION' && w.workStatus === 'OPEN')?.items).toEqual(['Thủng sàn']);
    expect(dossierHistory(s, resolveDossier(s, old.masterDossierCode)!).pending.some((p) => p.dept === 'Báo giá')).toBe(true);
  });

  it('Từ chối: sai quyền, chưa cấp ra / đã trả chứng từ, cont thay thế khác size-type hoặc đang khóa, trùng cont', () => {
    expect(() => swapGateOutContainer(as(demo, 'usr-forklift'), { gateOutOrderId: order.id, reason: 'KEN_VO', newContainerNo: fresh.containerNo })).toThrow(/Không đủ quyền/);
    // DEC-192: lệnh chưa thu tiền thì không đổi (hủy lệnh như cũ)
    const unpaid = demo.gateOutOrders.find((o) => o.status === 'PAYMENT_PENDING');
    if (unpaid) {
      expect(() => swapGateOutContainer(office, { gateOutOrderId: unpaid.id, reason: 'KEN_VO', newContainerNo: fresh.containerNo })).toThrow(/chờ trả chứng từ/);
    }
    const returned = { ...office, gateOutOrders: office.gateOutOrders.map((o) => (o.id === order.id ? { ...o, documentsReturnedAt: '2026-10-29T00:00:00.000Z' } : o)) };
    expect(() => swapGateOutContainer(returned, { gateOutOrderId: order.id, reason: 'KEN_VO', newContainerNo: fresh.containerNo })).toThrow(/chờ trả chứng từ/);
    const other = demo.containers.find((c) => c.status === 'IN_YARD' && !releaseBlocker(c) && (c.size !== old.size || c.type !== old.type));
    if (other) {
      expect(() => swapGateOutContainer(office, { gateOutOrderId: order.id, reason: 'KEN_VO', newContainerNo: other.containerNo })).toThrow(/cùng hãng tàu \/ size \/ type/);
    }
    const held = toggleContainerHold(office, { containerNo: fresh.containerNo, hold: true, reason: 'Giữ cont' });
    expect(() => swapGateOutContainer(held, { gateOutOrderId: order.id, reason: 'KEN_VO', newContainerNo: fresh.containerNo })).toThrow(/chưa đủ điều kiện CẤP VỎ/);
    expect(() => swapGateOutContainer(office, { gateOutOrderId: order.id, reason: 'KEN_VO', newContainerNo: old.containerNo })).toThrow(/Không tìm thấy container thay thế/);
    expect(() => swapGateOutContainer(office, { gateOutOrderId: order.id, reason: 'X' as never, newContainerNo: fresh.containerNo })).toThrow(/lý do/);
  });
});

// DEC-189: Danh mục chung → Database — sức khỏe database (chỉ Admin); ngưỡng vàng 70% / đỏ 85%
import { evaluateDbHealth, healthAlertCount, validateDbLimits, type DbHealthSnapshot } from '../src/services/dbHealth';

describe('DEC-189: sức khỏe database', () => {
  const MB = 1024 * 1024;
  // Số liệu mẫu CHỈ dùng trong test (không đưa vào dữ liệu Demo)
  const snap = (over: Partial<DbHealthSnapshot> = {}): DbHealthSnapshot => ({
    checkedAt: '2026-10-29T03:00:00.000Z',
    database: { sizeBytes: 100 * MB, version: '15.8', startedAt: '2026-10-01T00:00:00.000Z', cacheHitPct: 99.9, deadlocks: 0, xidAge: 1000, lastActivityAt: null },
    connections: { total: 10, active: 2, idleInTx: 0, waitingLock: 0, slowQueries: 0, longestQuerySec: 0, max: 60 },
    storage: [{ bucket: 'door-photos', files: 100, bytes: 20 * MB }],
    tables: [{ name: 'containers', bytes: 5 * MB, rows: 50_000, deadRows: 100, vacuumedAt: null }],
    cron: [{ name: 'matran-purge-request-log', schedule: '30 18 * * *', active: true, lastStatus: 'succeeded', lastStartAt: null, failed7d: 0 }],
    partitions: [{ table: 'audit_logs', nextMonthReady: true, defaultRows: 0 }],
    limits: { dbMb: 1000, storageMb: 1000, updatedBy: null, updatedAt: null },
    ...over,
  });
  const level = (s: DbHealthSnapshot, key: string, latency?: number) => evaluateDbHealth(s, latency).find((c) => c.key === key)!.level;

  it('bình thường → không cảnh báo', () => {
    expect(healthAlertCount(evaluateDbHealth(snap(), 200))).toBe(0);
  });

  it('dung lượng / kết nối: vàng từ 70%, đỏ từ 85%', () => {
    const db = (mb: number) => snap({ database: { ...snap().database, sizeBytes: mb * MB } });
    expect(level(db(690), 'db-size')).toBe('ok');
    expect(level(db(700), 'db-size')).toBe('warn');
    expect(level(db(850), 'db-size')).toBe('danger');
    expect(level(snap({ storage: [{ bucket: 'door-photos', files: 1, bytes: 900 * MB }] }), 'storage-size')).toBe('danger');
    expect(level(snap({ connections: { ...snap().connections, total: 45 } }), 'connections')).toBe('warn');
  });

  it('tác vụ lỗi → đỏ; truy vấn chậm, partition chưa tạo, phản hồi chậm → cảnh báo', () => {
    expect(level(snap({ cron: [{ ...snap().cron[0], lastStatus: 'failed', failed7d: 1 }] }), 'cron')).toBe('danger');
    expect(level(snap({ connections: { ...snap().connections, slowQueries: 1, longestQuerySec: 90 } }), 'slow-queries')).toBe('warn');
    expect(level(snap({ connections: { ...snap().connections, slowQueries: 1, longestQuerySec: 400 } }), 'slow-queries')).toBe('danger');
    expect(level(snap({ partitions: [{ table: 'audit_logs', nextMonthReady: false, defaultRows: 0 }] }), 'partitions')).toBe('warn');
    expect(level(snap(), 'latency', 1500)).toBe('warn');
    expect(level(snap(), 'latency', 3500)).toBe('danger');
    expect(level(snap({ tables: [{ name: 'containers', bytes: 1, rows: 40_000, deadRows: 20_000, vacuumedAt: null }] }), 'dead-rows')).toBe('warn');
  });

  it('chỉ Admin mở được menu Database; giới hạn dung lượng phải > 0', () => {
    expect(canOpenMenu(as(createInitialState(), 'usr-admin').currentUser, 'DM_DATABASE')).toBe(true);
    for (const id of ['usr-office', 'usr-inspector', 'usr-forklift', 'usr-acc']) {
      expect(canOpenMenu(as(createInitialState(), id).currentUser, 'DM_DATABASE')).toBe(false);
    }
    expect(() => validateDbLimits(0, 100)).toThrow(/lớn hơn 0/);
    expect(() => validateDbLimits(8192, 102400)).not.toThrow();
  });

  it('số liệu không chứa thông tin đăng nhập / khóa', () => {
    const text = evaluateDbHealth(snap(), 100).map((c) => `${c.label} ${c.value} ${c.threshold} ${c.advice || ''}`).join(' ').toLowerCase();
    for (const bad of ['password', 'mật khẩu', 'secret', 'api key', 'khóa bí mật', 'token']) expect(text).not.toContain(bad);
  });
});

// DEC-191: thông tin chi tiết nhân viên — chỉ Admin sửa; phòng ban độc lập với vai trò; CCCD 12 số, không trùng
import { staffProfileMissing, updateStaffProfile } from '../src/services/depotOperations';
import { addStaffUser as addStaff } from '../src/services/depotOperations';

describe('DEC-191: thông tin chi tiết nhân viên', () => {
  const admin = as(createInitialState(), 'usr-admin');
  const target = admin.staffUsers.find((u) => u.id === 'usr-forklift')!;

  it('tạo nhân viên chỉ cần họ tên + vai trò (phòng ban tùy chọn); thông tin chi tiết để trống = chưa cập nhật', () => {
    const s = addStaff(admin, { fullName: 'Nguyễn Văn Mới', email: 'moi@matran.vn', roles: ['FORKLIFT'], department: 'CLEANING' });
    const u = s.staffUsers[s.staffUsers.length - 1];
    expect(u.department).toBe('CLEANING'); // phòng ban độc lập với vai trò (Xe nâng)
    expect(u.roles).toEqual(['FORKLIFT']);
    expect(staffProfileMissing(u)).toEqual(['Giới tính', 'CCCD', 'Năm sinh', 'Quê quán']);
  });

  it('Admin cập nhật đủ thông tin; nhật ký không ghi số CCCD', () => {
    const s = updateStaffProfile(admin, { userId: target.id, department: 'FORKLIFT', gender: 'NAM', idNumber: '031 095 012 345', birthYear: 1995, hometown: 'Hải Phòng' });
    const u = s.staffUsers.find((x) => x.id === target.id)!;
    expect(u).toMatchObject({ department: 'FORKLIFT', gender: 'NAM', idNumber: '031095012345', birthYear: 1995, hometown: 'Hải Phòng' });
    expect(staffProfileMissing(u)).toEqual([]);
    expect(s.auditLogs[0].summary).not.toContain('031095012345');
    // để trống lại = chưa cập nhật
    const cleared = updateStaffProfile(s, { userId: target.id, idNumber: '', hometown: ' ' });
    expect(staffProfileMissing(cleared.staffUsers.find((x) => x.id === target.id)!)).toContain('CCCD');
  });

  it('từ chối: không phải Admin, CCCD sai / trùng, năm sinh sai, phòng ban sai', () => {
    expect(() => updateStaffProfile(as(admin, 'usr-office'), { userId: target.id, gender: 'NU' })).toThrow(/ADMIN/);
    expect(() => updateStaffProfile(admin, { userId: target.id, idNumber: '12345' })).toThrow(/12 chữ số/);
    const withId = updateStaffProfile(admin, { userId: 'usr-office', idNumber: '031095012345' });
    expect(() => updateStaffProfile(withId, { userId: target.id, idNumber: '031095012345' })).toThrow(/đã có ở nhân viên khác/);
    expect(() => updateStaffProfile(admin, { userId: target.id, birthYear: 1900 })).toThrow(/Năm sinh không hợp lệ/);
    expect(() => updateStaffProfile(admin, { userId: target.id, birthYear: new Date().getFullYear() })).toThrow(/Năm sinh không hợp lệ/);
    expect(() => updateStaffProfile(admin, { userId: target.id, department: 'X' as never })).toThrow(/Phòng ban/);
  });
});

// DEC-192: ĐỔI CONTAINER khi CHƯA NÂNG HẠ (lái xe kiểm tra trước) — cont cũ giữ chỗ; Xe nâng Chờ cấp vỏ đổi sang cont mới (nhãn ĐỔI CONT)
describe('DEC-192: đổi container trước khi nâng hạ', () => {
  const demo = createDemoState();
  const order = demo.gateOutOrders.find((o) => o.status === 'PENDING_FORKLIFT')!;
  const old = demo.containers.find((c) => c.masterDossierCode === order.masterDossierCode && c.containerNo === order.containerNo)!;
  const office = as(demo, 'usr-office');
  const fresh = swapCandidates(office, order.id)[0];

  it('Kén vỏ: cont cũ giữ nguyên vị trí, tồn bãi cấp được ngay; lệnh vẫn chờ Xe nâng, sang cont mới (ĐỔI CONT)', () => {
    expect(canSwapGateOut(order)).toBe(true);
    expect(isGateOutLifted(order)).toBe(false);
    const s = swapGateOutContainer(office, { gateOutOrderId: order.id, reason: 'KEN_VO', newContainerNo: fresh.containerNo });
    const back = s.containers.find((c) => c.id === old.id)!;
    expect(back.status).toBe('IN_YARD');
    expect(back.currentBlock).toBe(old.currentBlock); // không có việc Xe nâng hạ lại
    expect(back.swapReturn).toBeUndefined();
    expect(back.outDossierCode).toBeUndefined();
    expect(releaseBlocker(back)).toBeNull();
    const o = s.gateOutOrders.find((x) => x.id === order.id)!;
    expect(o.status).toBe('PENDING_FORKLIFT');
    expect(o.containerNo).toBe(fresh.containerNo);
    expect(o.swaps![0].lifted).toBe(false);
    const nf = s.containers.find((c) => c.id === fresh.id)!;
    expect(nf.status).toBe('ALLOCATED');
    expect(containerOperation(s, nf).code).toBe('DOI_CONT');
    expect(s.bookings.find((b) => b.bookingNo === order.bookingNo)!.allocatedContainers).toContain(fresh.containerNo);
    expect(s.bookings.find((b) => b.bookingNo === order.bookingNo)!.allocatedContainers).not.toContain(old.containerNo);
    // Không phải hạ cont cũ → cấp cont mới được ngay bằng QR phiếu đang cầm
    const out = executeGateOut(as(s, 'usr-forklift'), { scannedQrCode: `QR-${order.gateOutCode}` });
    expect(out.containers.find((c) => c.id === fresh.id)!.status).toBe('GATED_OUT');
    const rows = dossierHistory(s, resolveDossier(s, old.masterDossierCode)!).rows;
    expect(rows.some((r) => r.operation === 'Xe nâng — Cấp vỏ')).toBe(false); // cont cũ chưa từng lên xe
    expect(rows.find((r) => r.task === 'ĐỔI CONT')?.detail).toContain('Chưa nâng hạ');
  });

  it('Hư hỏng: cont cũ giữ chỗ, chuyển DAMAGE + PHÁT SINH CẤP VỎ, vào Chờ báo giá ngay', () => {
    const s = swapGateOutContainer(office, { gateOutOrderId: order.id, reason: 'DAMAGE', newContainerNo: fresh.containerNo, note: 'Móp vách' });
    const back = s.containers.find((c) => c.id === old.id)!;
    expect(back).toMatchObject({ status: 'IN_YARD', conditionClass: 'DAMAGE', releaseDamage: true, needsQuotation: true });
    expect(s.workOrders.find((w) => w.masterDossierCode === old.masterDossierCode && w.category === 'INSPECTION' && w.workStatus === 'OPEN')?.items).toEqual(['Móp vách']);
  });
});

// DEC-194: Văn phòng → Cấp vỏ: Tác nghiệp Release for customer (mặc định) / Release for sale (bắt buộc Sale code); các bước sau giống nhau
describe('DEC-194: cấp vỏ Release for sale', () => {
  const office = as(createInitialState(), 'usr-office');
  const base = { bookingNo: 'BK-SALE-1', customerName: VIETLOG, containerNo: 'MSKU4089123', truckNo: '15H-1', driverPhone: '0912345678', feeCatalogIds: [FEE_LOLO_40HC_MSK] };

  it('mặc định Release for customer (không lưu sale code)', () => {
    const s = createReleaseOrder(office, { ...base, saleCode: 'BỎ QUA' });
    expect(s.gateOutOrders[0].releasePurpose).toBeUndefined();
    expect(s.gateOutOrders[0].saleCode).toBeUndefined();
  });

  it('Release for sale: bắt buộc Sale code; lưu viết hoa; thanh toán → Xe nâng như thường; hồ sơ ghi rõ', () => {
    expect(() => createReleaseOrder(office, { ...base, releasePurpose: 'SALE', saleCode: '  ' })).toThrow(/SALE CODE/);
    expect(() => createReleaseOrder(office, { ...base, releasePurpose: 'SALE', saleCode: 'X'.repeat(41) })).toThrow(/40 ký tự/);
    let s = createReleaseOrder(office, { ...base, releasePurpose: 'SALE', saleCode: 'sl-2026-001' });
    const o = s.gateOutOrders[0];
    expect(o).toMatchObject({ releasePurpose: 'SALE', saleCode: 'SL-2026-001', gateOutType: 'EMPTY_RELEASE' });
    s = confirmReleasePayment(s, { gateOutOrderId: o.id, paymentCategory: 'TTTT', directMethod: 'CASH' });
    expect(s.gateOutOrders.find((x) => x.id === o.id)!.status).toBe('PENDING_FORKLIFT');
    s = executeGateOut(as(s, 'usr-forklift'), { containerNo: 'MSKU4089123' });
    expect(s.gateOutOrders.find((x) => x.id === o.id)!.status).toBe('GATE_OUT_OK');
    const row = dossierHistory(s, resolveDossier(s, o.gateOutCode)!).rows.find((r) => r.operation === 'Văn phòng — Cấp vỏ')!;
    expect(row.detail).toContain('Release for sale');
    expect(row.detail).toContain('Sale code SL-2026-001');
  });
});

// DEC-195: mã ISO 6346 theo Size + Type (Danh mục Container) — màn hình vẫn 20DC / 40HC…
import { containerIsoCode, setContainerIsoCode } from '../src/services/depotOperations';

describe('DEC-195: mã ISO 6346', () => {
  const admin = as(createInitialState(), 'usr-admin');
  it('mặc định có mã thường dùng; cont có mã riêng thì ưu tiên mã riêng', () => {
    expect(containerIsoCode(admin, { size: '20', type: 'DC' })).toBe('22G1');
    expect(containerIsoCode(admin, { size: '40', type: 'HC' })).toBe('45G1');
    expect(containerIsoCode(admin, { size: '45', type: 'HC' })).toBe('L5G1');
    expect(containerIsoCode(admin, { size: '40', type: 'HC', isoCode: '4510' })).toBe('4510');
    expect(containerIsoCode(admin, { size: '45', type: 'DC' })).toBe('');
  });
  it('Admin đặt / sửa / bỏ mã; từ chối sai quyền, sai mã, size / type ngoài Danh mục', () => {
    let s = setContainerIsoCode(admin, { size: '40', type: 'hc', isoCode: '45g1 ' });
    s = setContainerIsoCode(s, { size: '45', type: 'DC', isoCode: 'L2G1' });
    expect(containerIsoCode(s, { size: '45', type: 'DC' })).toBe('L2G1');
    s = setContainerIsoCode(s, { size: '45', type: 'DC', isoCode: '' });
    expect(containerIsoCode(s, { size: '45', type: 'DC' })).toBe('');
    expect(() => setContainerIsoCode(as(admin, 'usr-office'), { size: '40', type: 'HC', isoCode: '45G1' })).toThrow(/ADMIN/);
    expect(() => setContainerIsoCode(admin, { size: '40', type: 'HC', isoCode: '45G' })).toThrow(/4 ký tự/);
    expect(() => setContainerIsoCode(admin, { size: '53', type: 'HC', isoCode: '45G1' })).toThrow(/Danh mục Container/);
  });
});

// DEC-198: GIÁM ĐỊNH CHỤP ẢNH CẤP VỎ (cont MSK) — sau khi Xe nâng cấp, trước khi Văn phòng trả chứng từ
import { hasReleasePhoto, needsReleasePhoto, pendingReleasePhotos, recordReleasePhotos, RELEASE_PHOTO_MAX } from '../src/services/releasePhoto';
import { confirmDocumentsReturn as returnDocs, getDriverRoute as routeOf, releaseTicketsInProgress } from '../src/services/driverRoute';

describe('DEC-198: Giám định chụp ảnh cấp vỏ cont MSK', () => {
  const demo = createDemoState();
  const order = pendingReleasePhotos(demo)[0];
  const ticket = demo.k80Tickets.find((t) => t.outDossierCode === order.gateOutCode)!;
  const inspector = as(demo, 'usr-inspector');

  it('cont MSK đã cấp lên xe vào hàng chờ; lộ trình K80 có bước GIÁM ĐỊNH; chưa chụp thì không trả chứng từ', () => {
    expect(needsReleasePhoto(demo, order)).toBe(true);
    expect(routeOf(demo, ticket).map((x) => x.dept)).toEqual(['VĂN PHÒNG', 'XE NÂNG', 'GIÁM ĐỊNH', 'VĂN PHÒNG']);
    expect(() => returnDocs(as(demo, 'usr-office'), { scannedQrCode: ticket.qrCode })).toThrow(/GIÁM ĐỊNH — Chụp ảnh cấp vỏ/);
    expect(releaseTicketsInProgress(demo).find((r) => r.order.id === order.id)?.photoWait).toBe(true);
    expect(dossierHistory(demo, resolveDossier(demo, order.gateOutCode)!).pending.some((p) => p.dept === 'Giám định' && p.task === 'Chụp ảnh cấp vỏ')).toBe(true);
  });

  it('chụp 1 ảnh → rời hàng chờ, có dòng hồ sơ kèm ảnh, Văn phòng trả chứng từ được', () => {
    const s = recordReleasePhotos(inspector, { gateOutOrderId: order.id, photos: ['data:a'] });
    const o = s.gateOutOrders.find((x) => x.id === order.id)!;
    expect(hasReleasePhoto(o)).toBe(true);
    expect(o.releasePhotosBy).toBe(inspector.currentUser.fullName);
    expect(pendingReleasePhotos(s).some((x) => x.id === order.id)).toBe(false);
    const row = dossierHistory(s, resolveDossier(s, order.gateOutCode)!).rows.find((r) => r.operation === 'Giám định — Chụp ảnh cấp vỏ')!;
    expect(row.photos).toEqual(['data:a']);
    expect(row.dept).toBe('Giám định');
    expect(s.auditLogs.some((a) => a.actionCode === 'RELEASE_PHOTOS' && a.entityCode === order.gateOutCode)).toBe(true);
    expect(returnDocs(as(s, 'usr-office'), { scannedQrCode: ticket.qrCode }).pack.dossierCode).toBe(order.gateOutCode);
    expect(() => recordReleasePhotos(as(s, 'usr-inspector'), { gateOutOrderId: order.id, photos: ['data:b'] })).toThrow(/Đã chụp ảnh cấp vỏ/);
  });

  it('từ chối: sai quyền, không có ảnh, quá 30 ảnh, Xe nâng chưa cấp, đã trả chứng từ', () => {
    expect(() => recordReleasePhotos(as(demo, 'usr-forklift'), { gateOutOrderId: order.id, photos: ['data:a'] })).toThrow(/Không đủ quyền/);
    expect(() => recordReleasePhotos(inspector, { gateOutOrderId: order.id, photos: [] })).toThrow(/ít nhất 1 ảnh/);
    expect(() => recordReleasePhotos(inspector, { gateOutOrderId: order.id, photos: Array(RELEASE_PHOTO_MAX + 1).fill('data:a') })).toThrow(/Tối đa 30/);
    const waiting = demo.gateOutOrders.find((o) => o.status === 'PENDING_FORKLIFT')!;
    expect(() => recordReleasePhotos(inspector, { gateOutOrderId: waiting.id, photos: ['data:a'] })).toThrow(/chưa cấp/);
    const returned = demo.gateOutOrders.find((o) => o.documentsReturnedAt);
    if (returned) expect(() => recordReleasePhotos(inspector, { gateOutOrderId: returned.id, photos: ['data:a'] })).toThrow(/đã trả chứng từ/);
  });

  it('cont hãng khác không phải chụp — lộ trình giữ 3 bước, Giám định không chụp được', () => {
    let s = createReleaseOrder(as(createInitialState(), 'usr-office'), {
      bookingNo: 'BK-R', customerName: VIETLOG, containerNo: 'MSKU4089123', truckNo: '15H', driverPhone: '0912345678', feeCatalogIds: [FEE_LOLO_40HC_MSK],
    });
    s = confirmReleasePayment(as(s, 'usr-office'), { gateOutOrderId: s.gateOutOrders[0].id, paymentCategory: 'TTS', ttsNote: 'x' });
    s = executeGateOut(as(s, 'usr-forklift'), { containerNo: 'MSKU4089123' });
    expect(needsReleasePhoto(s, s.gateOutOrders[0])).toBe(false);
    expect(routeOf(s, s.k80Tickets[0]).map((x) => x.dept)).toEqual(['VĂN PHÒNG', 'XE NÂNG', 'VĂN PHÒNG']);
    expect(() => recordReleasePhotos(as(s, 'usr-inspector'), { gateOutOrderId: s.gateOutOrders[0].id, photos: ['data:a'] })).toThrow(/không thuộc hãng/);
  });

  it('đổi container sau khi chụp: ảnh cũ không tính, cont mới phải chụp lại', () => {
    let s = recordReleasePhotos(inspector, { gateOutOrderId: order.id, photos: ['data:a'] });
    const old = s.containers.find((c) => c.masterDossierCode === order.masterDossierCode && c.containerNo === order.containerNo)!;
    const fresh = swapCandidates(s, order.id)[0];
    s = swapGateOutContainer(as(s, 'usr-office'), { gateOutOrderId: order.id, reason: 'KEN_VO', newContainerNo: fresh.containerNo });
    expect(hasReleasePhoto(s.gateOutOrders.find((x) => x.id === order.id))).toBe(false);
    expect(old.containerNo).not.toBe(fresh.containerNo);
  });
});


// Đồng bộ 30 giây (DEC-158): lệnh cấp mới dùng lại booking tạo ngày trước → phải tải bù booking / cont còn thiếu (lỗi GOUT-002 ở Xe nâng)
import { missingReleaseRefs } from '../src/services/remote/loadWorking';

describe('Đồng bộ: tải bù booking / cont lệnh cấp trỏ tới', () => {
  it('lệnh mới về máy nhưng booking cũ (không đổi) chưa có → cần tải bù; đã có thì không tải lại', () => {
    const gateOuts = [
      { id: 'o1', booking_id: 'bk-old', container_id: 'c1' },
      { id: 'o2', booking_id: 'bk-old', container_id: 'c2' },
      { id: 'o3', booking_id: 'bk-today', container_id: 'c1' },
    ];
    expect(missingReleaseRefs({ gateOuts, bookings: [{ id: 'bk-today' }], containers: [{ id: 'c1' }] })).toEqual({ bookings: ['bk-old'], containers: ['c2'] });
    expect(missingReleaseRefs({ gateOuts, bookings: [{ id: 'bk-old' }, { id: 'bk-today' }], containers: [{ id: 'c1' }, { id: 'c2' }] })).toEqual({ bookings: [], containers: [] });
    expect(missingReleaseRefs({ gateOuts: [{ id: 'o4', booking_id: null, container_id: null }], bookings: [], containers: [] })).toEqual({ bookings: [], containers: [] });
  });
});

// DEC-199: cấp vỏ cont Maersk cho khách — booking 9–11 chữ số (eEIR gate-out); cấp sale / hãng khác không kiểm
describe('DEC-199: booking cont MSK 9–11 ký tự chữ / số', () => {
  const demo = createDemoState();
  const cont = demo.containers.find((c) => c.status === 'IN_YARD' && c.shippingLineCode === 'MSK' && !releaseBlocker(c))!;
  const office = as(demo, 'usr-office');
  const order = (bookingNo: string, extra: object = {}) =>
    createReleaseOrder(office, { bookingNo, customerName: 'KH01', containerNo: cont.containerNo, truckNo: '15H-1', driverPhone: '0912345678', feeCatalogIds: [demo.feeCatalog[0].id], ...extra });

  it('chặn booking sai dạng; nhận 9 và 11 chữ số', () => {
    for (const bad of ['56366366', '563663666123', '563-663-666', 'BK 5636636']) expect(() => order(bad)).toThrow('Booking Maersk phải gồm 9–11 ký tự chữ / số');
    expect(order('bkn234189').gateOutOrders[0].bookingNo).toBe('BKN234189'); // tài liệu v4.3: chữ + số
    expect(order(' 563663666 ').gateOutOrders[0].bookingNo).toBe('563663666');
    expect(order('56366366612').gateOutOrders[0].bookingNo).toBe('56366366612');
  });

  it('Release for sale không kiểm booking (dùng Sale code)', () => {
    expect(order('BK-SALE-1', { releasePurpose: 'SALE', saleCode: 'SALEO26VN51' }).gateOutOrders[0].saleCode).toBe('SALEO26VN51');
  });

  it('hãng khác không kiểm', () => {
    let s = createReleaseOrder(as(createInitialState(), 'usr-office'), {
      bookingNo: 'BK-R', customerName: VIETLOG, containerNo: 'MSKU4089123', truckNo: '15H', driverPhone: '0912345678', feeCatalogIds: [FEE_LOLO_40HC_MSK],
    });
    expect(s.gateOutOrders[0].bookingNo).toBe('BK-R');
  });
});

// eEIR chạy thử — theo tài liệu eEIR External API v4.3; chỉ cont MSK loại DRY
import { eeirInspectionDetails, eeirInspections, eeirMoveLabel, eeirTypeSize, isEeirContainer } from '../src/services/carriers/maersk/eeir';

describe('eEIR chạy thử: phiếu Hạ vỏ / Cấp vỏ cont MSK DRY', () => {
  const demo = createDemoState();
  const all = eeirInspections(demo, { from: new Date('2000-01-01'), to: new Date('2100-01-01') });

  it('chỉ cont MSK DRY; Current Move đúng tên app eEIR cho 5 loại lượt; sắp theo giờ', () => {
    expect(all.length).toBeGreaterThan(0);
    for (const i of all) expect(isEeirContainer({ shippingLineCode: 'MSK', type: i.type })).toBe(true);
    expect(isEeirContainer({ shippingLineCode: 'MSK', type: 'RF' })).toBe(false);
    expect(isEeirContainer({ shippingLineCode: 'ONE', type: 'DC' })).toBe(false);
    expect(all.some((i) => eeirMoveLabel(i) === 'IN-EMPTY-IMPORT_RETURN')).toBe(true);
    expect(all.some((i) => eeirMoveLabel(i) === 'OUT-EMPTY-EXPORT')).toBe(true);
    // Current Move theo app eEIR (người dùng chốt): Nhập tàu IN-EMPTY-POSITION, Xuất tàu / Cấp sale OUT-EMPTY-POSITION
    const nt = all.find((i) => i.source === 'NHAP_TAU')!;
    expect(eeirMoveLabel(nt)).toBe('IN-EMPTY-POSITION');
    expect(eeirInspectionDetails(nt).container).toMatchObject({ moveStatus: 1, moveType: 1 });
    expect(all.some((i) => i.source === 'XUAT_TAU')).toBe(false); // người dùng 2026-11-01: tạm chưa gửi eEIR cho Xuất tàu
    expect(all.map((i) => i.at)).toEqual([...all.map((i) => i.at)].sort());
  });

  it('cấp vỏ có ảnh + booking đúng → không thiếu gì; JSON đúng trường tài liệu', () => {
    const ok = all.find((i) => i.source === 'CAP_VO' && i.photos.length)!;
    expect(ok.problems).toEqual([]);
    const j = eeirInspectionDetails(ok);
    expect(j.submittedLocalDate).toBe(j.createdLocalDate);
    expect(j.createdLocalDate).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
    expect(j.createdUtcDate).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
    expect(j.container).toMatchObject({ containerStatus: 1, operator: 1, moveType: 3, moveStatus: 2, fgStatus: 1, grade: 'N', bookingNo: ok.bookingNo });
    expect(j.damages).toEqual([{ damageLocation: '0000', tpIndicator: 0, isDamage: false, images: [{ imageName: `${ok.containerNo}_1` }] }]);
    expect(j.truckers.truckerRegno.length).toBeLessThanOrEqual(11);
  });

  it('cấp vỏ chưa có ảnh Giám định → báo thiếu; mã size/type theo tài liệu', () => {
    const noPhoto = all.find((i) => i.source === 'CAP_VO' && !i.photos.length)!;
    expect(noPhoto.problems).toContain('Chưa có ảnh cấp vỏ của Giám định (DEC-198)');
    expect(eeirTypeSize({ size: '40', type: 'HC', isoCode: '45G1' })).toBe('40DRY 45G1');
    expect(eeirTypeSize({ size: '20', type: 'DC', isoCode: '' })).toBe('99XXX 99X9');
  });
});

// DEC-202: Tồn vỏ 2 cột TRẠNG THÁI (DAMAGE / AV) + TIẾN ĐỘ (1 tiến độ chờ thực tế, ngay bên cạnh Trạng thái)
import { YARD_CONDITIONS, YARD_PROGRESS_LABELS, yardCondition, yardProgress } from '../src/services/yardStatus';
import type { ContainerRecord } from '../src/types/depot';

describe('DEC-202: Tồn vỏ 2 cột Trạng thái + Tiến độ', () => {
  const demo = createDemoState();
  const base = demo.containers.find((c) => c.status === 'IN_YARD' && !c.needsCleaning && !c.needsQuotation && !c.needsRepair && c.conditionClass === 'AV')!;
  const prog = (patch: Partial<ContainerRecord>, s: DepotState = demo) => yardProgress(s, { ...base, ...patch });

  it('Trạng thái chỉ gồm DAMAGE / AV; Tiến độ gồm đúng 7 tiến độ chờ thực tế', () => {
    expect(YARD_CONDITIONS).toEqual(['DAMAGE', 'AV']);
    expect(Object.values(YARD_PROGRESS_LABELS)).toEqual([
      'CHỜ GIÁM ĐỊNH',
      'CHỜ VĂN PHÒNG',
      'CHỜ VỆ SINH',
      'CHỜ XE NÂNG',
      'CHỜ BÁO GIÁ',
      'CHỜ DUYỆT SỬA CHỮA',
      'CHỜ SỬA CHỮA',
    ]);
    expect(yardCondition({ ...base, conditionClass: 'AV' })).toBe('AV');
    expect(yardCondition({ ...base, conditionClass: 'DAMAGE' })).toBe('DAMAGE');
    expect(yardCondition({ ...base, conditionClass: 'W-SURVEY' })).toBeNull();
  });

  it('không chờ việc gì → Tiến độ = null (để trống)', () => {
    expect(prog({})).toBeNull();
    expect(prog({ conditionClass: 'DAMAGE' })).toBeNull();
  });

  it('thứ tự ưu tiên Tiến độ: Giám định > Vệ sinh > Xe nâng > Văn phòng > Báo giá > Duyệt sửa chữa > Sửa chữa', () => {
    expect(prog({ conditionClass: 'W-SURVEY', needsCleaning: true })).toBe('CHO_GIAM_DINH');
    expect(prog({ conditionClass: 'W-SURVEY', status: 'WAITING_PLACEMENT' })).toBe('CHO_XE_NANG'); // chưa lên kệ → chờ Xe nâng hạ kệ
    expect(prog({ needsCleaning: true, status: 'WAITING_PLACEMENT', needsQuotation: true })).toBe('CHO_VE_SINH');
    expect(prog({ status: 'WAITING_PLACEMENT', needsQuotation: true })).toBe('CHO_XE_NANG');
    expect(prog({ needsQuotation: true })).toBe('CHO_BAO_GIA');
    expect(prog({ needsQuotation: true, quotationItems: ['Hàn vách'], quotationLaborHours: 2 })).toBe('CHO_DUYET_SUA_CHUA');
    expect(prog({ needsRepair: true })).toBe('CHO_SUA_CHUA');
  });

  it('đã lập lệnh cấp: chưa thu tiền → CHỜ VĂN PHÒNG; đã thu tiền → CHỜ XE NÂNG', () => {
    const waitPay = demo.gateOutOrders.find((o) => o.status === 'PAYMENT_PENDING')!;
    const waitLift = demo.gateOutOrders.find((o) => o.status === 'PENDING_FORKLIFT')!;
    const contOf = (o: typeof waitPay) => demo.containers.find((c) => c.containerNo === o.containerNo && c.masterDossierCode === o.masterDossierCode)!;
    expect(yardProgress(demo, contOf(waitPay))).toBe('CHO_VAN_PHONG');
    expect(yardProgress(demo, contOf(waitLift))).toBe('CHO_XE_NANG');
  });
});

// DEC-203: Giám định Hạ vỏ cont MSK — tình trạng / hư hỏng theo eEIR (Không hư / Hao mòn / Hư bên thứ 3), AV / DAMAGE tự suy
import { surveyCondition, surveyRemarks, damageItemProblem, NO_DAMAGE_PHOTO_MAX } from '../src/services/inspectionSurvey';
import type { InspectionSurvey } from '../src/types/depot';
import { addPartnerCatalogItem } from '../src/services/depotOperations';

describe('DEC-203: tình trạng eEIR khi Giám định Hạ vỏ cont MSK', () => {
  const demo = createDemoState();
  const dmg = { id: 'd1', side: 'L' as const, location: 'lt89', damageType: 5, source: 2, description: 'Móp vách', photos: ['data:a'] };
  const BASE3 = ['data:in', 'data:left', 'data:right'];
  const field = (survey0: InspectionSurvey | undefined, conditionClass: 'AV' | 'DAMAGE' = 'AV', line = 'MSK') =>
    recordGateInFieldStep(as(demo, 'usr-inspector'), {
      gateInType: 'CUSTOMER_RETURN', shippingLineCode: line, doorPhotoUrl: 'data:door', conditionClass, stuffingClass: 'E',
      cleaningItems: ['KHÔNG VỆ SINH'], manufactureYear: 2019, survey: survey0 && { size: '40', ...survey0, noDamagePhotos: [...BASE3, ...survey0.noDamagePhotos] }, // DEC-214: + trong cont + 2 vách
    });

  it('DEC-214 đã bỏ: Hạ vỏ trực tiếp không bắt buộc 4 ảnh không hư', () => {
    expect(() => recordGateInFieldStep(as(demo, 'usr-inspector'), {
      gateInType: 'CUSTOMER_RETURN', shippingLineCode: 'MSK', doorPhotoUrl: 'data:door', conditionClass: 'AV', stuffingClass: 'E',
      cleaningItems: ['KHÔNG VỆ SINH'], manufactureYear: 2019, survey: { size: '40', noDamagePhotos: ['data:in', 'data:left'], wearTearPhotos: [], damages: [] },
    })).not.toThrow(); // 2026-12-06: đã bỏ 4 ảnh không hư bắt buộc
  });

  it('không hư / hao mòn → AV; có hư bên thứ 3 → DAMAGE, remark = vị trí + loại hư', () => {
    const av = field({ noDamagePhotos: ['data:1'], wearTearPhotos: ['data:2'], damages: [] });
    expect(av.gateInOrders[0].survey?.wearTearPhotos).toEqual(['data:2']);
    const s = field({ noDamagePhotos: [], wearTearPhotos: [], damages: [dmg] }, 'DAMAGE');
    const o = s.gateInOrders[0];
    expect(o.conditionClass).toBe('DAMAGE');
    expect(o.survey?.damages[0].location).toBe('LT89');
    expect(o.damageRemarks).toEqual(['LT89 Móp']);
    expect(surveyCondition(o.survey!)).toBe('DAMAGE');
    expect(surveyRemarks(o.survey!)).toEqual(['LT89 Móp']);
  });

  it('từ chối: thiếu phần eEIR, trạng thái sai so với hư hỏng, CEDEX sai, thiếu ảnh chỗ hư, quá ảnh', () => {
    expect(() => field(undefined)).toThrow(/TÌNH TRẠNG theo eEIR/);
    expect(() => field({ noDamagePhotos: [], wearTearPhotos: [], damages: [dmg] }, 'AV')).toThrow(/phải là DAMAGE/);
    expect(() => field({ noDamagePhotos: [], wearTearPhotos: [], damages: [] }, 'DAMAGE')).toThrow(/phải là AV/);
    expect(() => field({ noDamagePhotos: [], wearTearPhotos: [], damages: [{ ...dmg, location: 'DX2N' }] }, 'DAMAGE')).toThrow(/bắt đầu bằng L/);
    expect(() => field({ noDamagePhotos: [], wearTearPhotos: [], damages: [{ ...dmg, photos: [] }] }, 'DAMAGE')).toThrow(/ít nhất 1 ảnh/);
    expect(() => field({ noDamagePhotos: [], wearTearPhotos: [], damages: [{ ...dmg, photos: ['a', 'b', 'c', 'd', 'e', 'f'] }] }, 'DAMAGE')).toThrow(/Tối đa 5 ảnh/); // DEC-208
    expect(() => field({ noDamagePhotos: Array(NO_DAMAGE_PHOTO_MAX).fill('x'), wearTearPhotos: [], damages: [] })).toThrow(/tối đa 60 ảnh/);
    // 4 mặt không có lưới (app eEIR): vị trí cố định <mặt>XXX
    expect(field({ noDamagePhotos: [], wearTearPhotos: [], damages: [{ ...dmg, side: 'X', location: 'XXXX' }] }, 'DAMAGE').gateInOrders[0].survey?.damages[0].location).toBe('XXXX');
    expect(() => field({ noDamagePhotos: [], wearTearPhotos: [], damages: [{ ...dmg, side: 'E', location: 'E123' }] }, 'DAMAGE')).toThrow(/vị trí cố định EXXX/);
    expect(damageItemProblem({ ...dmg, damageType: 15 })).toBe('Chọn loại hư.');
    expect(damageItemProblem({ ...dmg, source: 9 })).toBe('Chọn bên gây hư.');
  });

  it('hãng khác và W-SURVEY giữ luồng cũ (không cần phần eEIR)', () => {
    let s = as(demo, 'usr-admin');
    s = addPartnerCatalogItem(s, { code: 'ONE', name: 'ONE', partnerType: 'SHIPPING_LINE', allowTts: true });
    const one = recordGateInFieldStep(as(s, 'usr-inspector'), {
      gateInType: 'CUSTOMER_RETURN', shippingLineCode: 'ONE', doorPhotoUrl: 'data:door', conditionClass: 'DAMAGE', damageRemarks: ['Thủng'], stuffingClass: 'E',
      cleaningItems: ['KHÔNG VỆ SINH'], manufactureYear: 2019,
    });
    expect(one.gateInOrders[0].survey).toBeUndefined();
    expect(one.gateInOrders[0].damageRemarks).toEqual(['Thủng']);
    const rack = recordGateInFieldStep(as(demo, 'usr-inspector'), { gateInType: 'CUSTOMER_RETURN', shippingLineCode: 'MSK', doorPhotoUrl: 'data:door', conditionClass: 'W-SURVEY', cleaningItems: ['KHÔNG VỆ SINH'] });
    expect(rack.gateInOrders[0].survey).toBeUndefined();
  });

  it('phiếu eEIR: nhóm ảnh chung (cửa + không hư + hao mòn → tpIndicator 3) + mỗi chỗ hư bên thứ 3 đủ trường tài liệu', () => {
    const insp = eeirInspections(demo, { from: new Date('2000-01-01'), to: new Date('2100-01-01') }).find((i) => i.source === 'HA_VO' && i.damages.some((d) => d.tpIndicator === 2))!;
    expect(insp).toBeTruthy();
    expect(insp.problems).not.toContain('Cont hư chưa ghi tình trạng theo eEIR (Hao mòn / Bên thứ 3 + CEDEX — DEC-203)');
    const j = eeirInspectionDetails(insp);
    const third = j.damages.find((d) => d.tpIndicator === 2)!;
    expect(third).toMatchObject({ damageLocation: 'LB34', isDamage: true, damageType: 5, damageCarrierCode: 2, panelIndicatorCode: 'L', panelImageFilename: 'D_sketch_DX24_1' });
    expect(j.damages[0]).toMatchObject({ damageLocation: '0000', tpIndicator: 0, isDamage: false });
    const names = j.damages.flatMap((d) => d.images.map((x) => x.imageName));
    expect(new Set(names).size).toBe(names.length); // tên ảnh không trùng
  });
});

describe('DEC-203: hồ sơ container có dòng Tình trạng eEIR', () => {
  it('dòng riêng, đủ chi tiết hư bên thứ 3 + ảnh (không tự hiện — bấm XEM ẢNH)', () => {
    const demo = createDemoState();
    const gi = demo.gateInOrders.find((g) => g.survey?.damages.length)!;
    const row = dossierHistory(demo, resolveDossier(demo, gi.masterDossierCode)!).rows.find((r) => r.operation === 'Giám định — Tình trạng eEIR')!;
    expect(row.dept).toBe('Giám định');
    expect(row.detail).toContain('LB34 Móp (Khách hàng — ');
    expect(row.photos).toEqual(expect.arrayContaining(gi.survey!.damages.flatMap((d) => d.photos)));
    expect(row.showPhotos).toBeFalsy();
  });
});

// DEC-203: lưới vị trí CEDEX theo mô tả người dùng (app eEIR) — mặt + hàng + cột đầu + (cột cuối | N)
import { cedexGrid, cedexLocation } from '../src/services/inspectionSurvey';

describe('DEC-203: mã vị trí CEDEX từ lưới', () => {
  it('ví dụ người dùng: nóc TL1N / TR1N / TX1N / TX14; cửa DB2N / DX3N; vách 40 = 10 ô, 20 = 5 ô', () => {
    expect(cedexLocation('T', ['L'], [1])).toBe('TL1N');
    expect(cedexLocation('T', ['R'], [1])).toBe('TR1N');
    expect(cedexLocation('T', ['L', 'R'], [1, 1])).toBe('TX1N');
    expect(cedexLocation('T', ['L', 'R', 'L', 'R'], [1, 4, 4, 1])).toBe('TX14');
    expect(cedexLocation('T', ['L'], [10])).toBe('TL0N');
    expect(cedexLocation('D', ['B'], [2])).toBe('DB2N');
    expect(cedexLocation('D', ['T', 'B'], [3, 3])).toBe('DX3N');
    expect(cedexLocation('L', ['T'], [8, 9])).toBe('LT89');
    expect(cedexLocation('L', [], [])).toBeNull();
    expect(cedexGrid('L', '40')).toMatchObject({ cols: 10, rows: [{ code: 'H' }, { code: 'T' }, { code: 'B' }, { code: 'G' }] });
    expect(cedexGrid('R', '20')!.cols).toBe(5);
    expect(cedexGrid('B', '40')!.rows.map((r) => r.code)).toEqual(['L', 'R']);
    expect(cedexGrid('D')!.cols).toBe(4);
    expect(cedexGrid('X')).toBeNull();
  });

  it('chặn mã không đúng lưới của mặt', () => {
    const base = { side: 'T' as const, damageType: 1, source: 2, photos: ['data:a'] };
    expect(damageItemProblem({ ...base, location: 'TX14' })).toBeNull();
    expect(damageItemProblem({ ...base, location: 'TH1N' })).toMatch(/không đúng lưới/); // nóc không có hàng H
    expect(damageItemProblem({ ...base, side: 'D', location: 'DB5N' })).toMatch(/không đúng lưới/); // cửa chỉ 4 cột
  });
});

// Người dùng 2026-11-01: Giám định chọn SIZE CONT trước khi giám định (số ô sơ đồ: 20' 5 ô, 40' / 45' 10 ô)
import { validateSurvey } from '../src/services/inspectionSurvey';

describe('DEC-203: SIZE CONT trước khi giám định', () => {
  const d = (location: string, side: 'L' | 'T' | 'D' = 'L') => ({ id: 'x', side, location, damageType: 1, source: 2, photos: ['data:a'] });
  it('bắt buộc chọn size; cont 20 chỉ có cột 1–5 ở vách / nóc / đáy / sàn; cửa không bị ảnh hưởng', () => {
    expect(() => validateSurvey({ noDamagePhotos: [], wearTearPhotos: [], damages: [] })).toThrow(/chọn SIZE CONT/);
    expect(() => validateSurvey({ size: '30', noDamagePhotos: [], wearTearPhotos: [], damages: [] })).toThrow(/chọn SIZE CONT/);
    expect(validateSurvey({ size: '20', noDamagePhotos: [], wearTearPhotos: [], damages: [d('LT45')] }).size).toBe('20');
    expect(() => validateSurvey({ size: '20', noDamagePhotos: [], wearTearPhotos: [], damages: [d('LT56')] })).toThrow(/cont 20' chỉ có 5 ô/);
    expect(() => validateSurvey({ size: '20', noDamagePhotos: [], wearTearPhotos: [], damages: [d('TL0N', 'T')] })).toThrow(/cont 20' chỉ có 5 ô/);
    expect(validateSurvey({ size: '20', noDamagePhotos: [], wearTearPhotos: [], damages: [d('DB4N', 'D')] }).damages).toHaveLength(1);
    expect(validateSurvey({ size: '45', noDamagePhotos: [], wearTearPhotos: [], damages: [d('LT90')] }).size).toBe('45');
  });
});

// DEC-203: Giám định NHẬP TÀU cont MSK — tình trạng eEIR như Hạ vỏ; size theo danh sách tàu; ảnh cửa bắt buộc (DEC-224)
import { inspectVesselImportItem as inspectNT } from '../src/services/vessel';

describe('DEC-203: Nhập tàu ghi tình trạng eEIR', () => {
  const demo = createDemoState();
  const list = demo.vesselLists.find((l) => l.mode === 'NHAP_TAU' && l.items.some((i) => i.status === 'PENDING'))!;
  const item = list.items.find((i) => i.status === 'PENDING')!;
  const inspect = (survey: InspectionSurvey | undefined, conditionClass: 'AV' | 'DAMAGE' = 'AV') =>
    inspectNT(as(demo, 'usr-inspector'), {
      listId: list.id, itemId: item.id, actualContainerNo: item.containerNo, truckNo: list.truckNos[0], conditionClass,
      stuffingClass: 'E', cleaningItems: ['KHÔNG VỆ SINH'], manufactureYear: 2018, survey,
      doorPhotoUrl: 'data:image/jpeg;base64,AAA', // DEC-224: ảnh cửa bắt buộc
    });

  it('lưu tình trạng eEIR, size lấy theo danh sách (bỏ qua size gửi lên); có hư bên thứ 3 → DAMAGE', () => {
    const s = inspect({ size: '20', noDamagePhotos: Array(20).fill('data:a'), wearTearPhotos: [], damages: [] });
    const it = s.vesselLists.find((l) => l.id === list.id)!.items.find((i) => i.id === item.id)!;
    expect(it.survey?.size).toBe(item.size);
    expect(it.survey?.noDamagePhotos).toHaveLength(20);
    const dmg = inspect({ noDamagePhotos: [], wearTearPhotos: [], damages: [{ id: 'd', side: 'D', location: 'DB2N', damageType: 5, source: 3, photos: ['data:b'] }] }, 'DAMAGE');
    const it2 = dmg.vesselLists.find((l) => l.id === list.id)!.items.find((i) => i.id === item.id)!;
    expect(it2.damageRemarks).toEqual(['DB2N Móp']);
    expect(dossierHistory(dmg, resolveDossier(dmg, it2.dossierCode!)!).rows.some((r) => r.operation === 'Giám định — Tình trạng eEIR')).toBe(true);
  });

  it('từ chối: thiếu phần eEIR, trạng thái sai so với hư hỏng, quá 60 ảnh không hư (DEC-208)', () => {
    expect(() => inspect(undefined)).toThrow(/TÌNH TRẠNG theo eEIR/);
    expect(() => inspect({ noDamagePhotos: [], wearTearPhotos: [], damages: [] }, 'DAMAGE')).toThrow(/phải là AV/);
    expect(() => inspect({ noDamagePhotos: Array(61).fill('x'), wearTearPhotos: [], damages: [] })).toThrow(/tối đa 60 ảnh/);
  });
});

describe('eEIR: cấp sale = OUT-EMPTY-POSITION, không cần booking', () => {
  it('phiếu cấp sale có moveType 1 POS, không báo thiếu booking', () => {
    let s = createDemoState();
    const cont = s.containers.find((c) => c.status === 'IN_YARD' && c.shippingLineCode === 'MSK' && !releaseBlocker(c))!;
    s = createReleaseOrder(as(s, 'usr-office'), { bookingNo: 'BK-SALE-1', customerName: 'Khách hàng 01', containerNo: cont.containerNo, truckNo: '15H-1', driverPhone: '0912345678', feeCatalogIds: [s.feeCatalog[0].id], releasePurpose: 'SALE', saleCode: 'SALEO26VN51' });
    const o = s.gateOutOrders[0];
    s = confirmReleasePayment(as(s, 'usr-office'), { gateOutOrderId: o.id, paymentCategory: 'TTS', ttsNote: 'x' });
    s = executeGateOut(as(s, 'usr-forklift'), { containerNo: cont.containerNo });
    const sale = eeirInspections(s, { from: new Date('2000-01-01'), to: new Date('2100-01-01') }).find((i) => i.dossierCode === o.gateOutCode)!;
    expect(eeirMoveLabel(sale)).toBe('OUT-EMPTY-POSITION');
    expect(sale.bookingNo).toBe('');
    expect(sale.problems.some((p) => p.includes('Booking'))).toBe(false);
    expect(eeirInspectionDetails(sale).container).toMatchObject({ moveStatus: 2, moveType: 1 });
  });
});

// Người dùng 2026-11-01: SIZE cont do Giám định chọn (cont MSK, giám định eEIR) — Văn phòng không đổi
describe('DEC-203: Văn phòng dùng size Giám định chọn', () => {
  it('nhập size khác Giám định → chặn; đúng size → qua', () => {
    const demo = createDemoState();
    const s0 = recordGateInFieldStep(as(demo, 'usr-inspector'), {
      gateInType: 'CUSTOMER_RETURN', shippingLineCode: 'MSK', doorPhotoUrl: 'data:door', conditionClass: 'AV', stuffingClass: 'E',
      cleaningItems: ['KHÔNG VỆ SINH'], manufactureYear: 2019, survey: { size: '20', noDamagePhotos: ['data:in', 'data:left', 'data:right'], wearTearPhotos: [], damages: [] },
    });
    const gi = s0.gateInOrders[0];
    const verify = (size: string) =>
      verifyGateInOfficeAndCreatePayment(as(s0, 'usr-office'), {
        gateInId: gi.id, containerNo: 'MSKU7700123', size, type: 'DC', truckNo: '15C-111.11', driverPhone: '0912345678',
        customerName: 'Khách hàng 01', shippingLineCode: 'MSK', orderDocNo: '', feeCatalogIds: [s0.feeCatalog[0].id], stuffingClass: 'E',
      });
    expect(() => verify('40')).toThrow("SIZE cont do Giám định chọn (20') — Văn phòng không đổi được.");
    expect(verify('20').gateInOrders.find((g) => g.id === gi.id)!.size).toBe('20');
  });
});

// DEC-204: Giám định Hạ vỏ nhập số cont trước + API hãng tàu; GIÁM ĐỊNH SAU (trên kệ) cont MSK theo eEIR
import { equipmentPrefill, lookupEquipment } from '../src/services/carriers/equipment';
import { stuffingOptions as lineStuffing } from '../src/services/stuffing';
describe('DEC-204: số cont Giám định + thông tin API hãng tàu', () => {
  it('số cont Giám định nhập lưu vào hồ sơ (chữ hoa); sai định dạng → chặn; bỏ trống được', () => {
    expect(fieldStep(createInitialState(), { initialContainerHint: ' mscu1234565 ' }).gateInOrders[0].initialContainerHint).toBe('MSCU1234565');
    expect(() => fieldStep(createInitialState(), { initialContainerHint: 'MSCU12' })).toThrow(/SỐ CONTAINER không hợp lệ/);
    expect(fieldStep(createInitialState()).gateInOrders[0].initialContainerHint).toBeUndefined();
  });

  it('API chưa kết nối → không có dữ liệu (Giám định tự nhập); số cont sai → báo lỗi', async () => {
    expect(await lookupEquipment('MSK', 'MSKU1234567')).toMatchObject({ status: 'NOT_CONNECTED' });
    expect(await lookupEquipment('ONE', 'ONEU1234567')).toMatchObject({ status: 'NOT_CONNECTED' });
    expect(await lookupEquipment('MSK', 'MSKU12')).toMatchObject({ status: 'ERROR' });
  });

  it('tự điền: hạng vỏ có trong Danh mục Phân loại của hãng → Phân loại; giá trị không hợp lệ bỏ qua', () => {
    const demo = createDemoState();
    expect(lineStuffing(demo, 'MSK')).toEqual(['S', 'M', 'K', 'E', 'Q']) // 2026-12-06: bỏ N, thứ tự S M K E Q;
    expect(equipmentPrefill(demo, 'MSK', { size: '40', type: 'hc', isoCode: '45G1', manufactureYear: 2018, grade: 's' }))
      .toEqual({ size: '40', type: 'HC', isoCode: '45G1', manufactureYear: 2018, stuffingClass: 'S' });
    expect(equipmentPrefill(demo, 'MSK', { size: '50', isoCode: '45G', manufactureYear: 1900, grade: 'Z' }))
      .toEqual({ size: undefined, type: undefined, isoCode: undefined, manufactureYear: undefined, stuffingClass: undefined });
    expect(equipmentPrefill(demo, 'MSK', undefined)).toEqual({});
  });
});

describe('DEC-204: Giám định trên kệ cont MSK theo eEIR', () => {
  const demo = createDemoState();
  const c = pendingRackInspections(demo).find((x) => x.status === 'IN_YARD' && x.shippingLineCode === 'MSK')!;
  const insp = as(demo, 'usr-inspector');
  const dmg = { id: 'k1', side: 'L' as const, location: 'LT34', damageType: 5, source: 2, photos: ['data:a'] };
  const rack = (conditionClass: 'AV' | 'DAMAGE', survey?: InspectionSurvey) =>
    completeRackInspection(insp, { containerId: c.id, conditionClass, stuffingClass: 'E', manufactureYear: 2018, damageRemarks: ['x'], survey });

  it('lưu tình trạng eEIR vào hồ sơ Hạ vỏ, đổi được size (2026-12-09); DAMAGE → remark theo chỗ hư + chờ Báo giá', () => {
    expect(c).toBeTruthy();
    const s = rack('DAMAGE', { size: '20', noDamagePhotos: [], wearTearPhotos: [], damages: [dmg] });
    const gi = s.gateInOrders.find((o) => o.masterDossierCode === c.masterDossierCode)!;
    expect(gi.survey?.size).toBe('20');
    expect(gi.size).toBe('20');
    expect(s.containers.find((x) => x.id === c.id)!.size).toBe('20');
    expect(() => rack('DAMAGE', { size: '99', noDamagePhotos: [], wearTearPhotos: [], damages: [dmg] })).toThrow(/Size 99/);
    expect(gi.damageRemarks).toEqual(['LT34 Móp']);
    expect(s.containers.find((x) => x.id === c.id)).toMatchObject({ conditionClass: 'DAMAGE', needsQuotation: true });
    const av = rack('AV', { noDamagePhotos: ['data:1'], wearTearPhotos: [], damages: [] });
    expect(av.gateInOrders.find((o) => o.masterDossierCode === c.masterDossierCode)!.survey?.noDamagePhotos).toEqual(['data:1']);
  });

  it('từ chối: thiếu tình trạng eEIR, trạng thái khác hư hỏng', () => {
    expect(() => rack('AV')).toThrow(/TÌNH TRẠNG theo eEIR/);
    expect(() => rack('AV', { noDamagePhotos: [], wearTearPhotos: [], damages: [dmg] })).toThrow(/phải là DAMAGE/);
    expect(() => rack('DAMAGE', { noDamagePhotos: [], wearTearPhotos: [], damages: [] })).toThrow(/phải là AV/);
  });
});

// Người dùng duyệt 2026-11-02: CURRENT MOVE tự gán theo tác nghiệp (1 nguồn cho phiếu eEIR + màn Giám định)
import { eeirCurrentMove, eeirLocationLabel } from '../src/services/carriers/maersk/eeir';
describe('eEIR: CURRENT MOVE • LOCATION theo tác nghiệp', () => {
  it('đúng danh sách app eEIR cho 5 tác nghiệp; LOCATION = mã shop + tên depot', () => {
    expect(eeirCurrentMove('HA_VO')).toBe('IN-EMPTY-IMPORT_RETURN');
    expect(eeirCurrentMove('NHAP_TAU')).toBe('IN-EMPTY-POSITION');
    expect(eeirCurrentMove('CAP_VO')).toBe('OUT-EMPTY-EXPORT');
    expect(eeirCurrentMove('CAP_SALE')).toBe('OUT-EMPTY-POSITION');
    expect(eeirCurrentMove('XUAT_TAU')).toBe('OUT-EMPTY-POSITION');
    expect(eeirLocationLabel(createDemoState())).toBe('3HY - MATRAN DEPOT');
    expect(eeirLocationLabel({ companyProfile: { shortName: '' } } as never)).toBe('3HY');
  });
});

// DEC-206: CODE CEDEX + MÃ SỬA CHỮA theo hãng tàu (Danh mục chung → Sửa chữa)
import { parseRepairGrid, parseCedexGrid, readRepairExcel, REPAIR_COLUMNS, repairSheetRows, upsertCedexCodes, upsertRepairCodes } from '../src/services/cedexCatalog';
describe('DEC-206: danh mục CODE CEDEX theo hãng tàu', () => {
  const demo = { ...createDemoState(), cedexCodes: [], repairCodes: [] }; // danh mục trống để kiểm tra thêm / cập nhật
  const admin = as(demo, 'usr-admin');
  const DR001 = { itemName: 'dr001', repairMode: '-', repairName: 'Man hour rate for dry repair', manHour: 1, repairCode: '-', materialRate: 28000 };
  const DR008 = { itemName: 'DR008', repairMode: '03', repairName: 'General - Replace missing rivets', maxQty: 7, manHour: 0.1, repairCode: '0804', materialRate: 9215.85 };

  it('Admin lưu mã vị trí / hư hỏng; lưu lại cùng mã → cập nhật, ngừng dùng được', () => {
    let s = upsertCedexCodes(admin, { shippingLineCode: 'MSK', kind: 'DAMAGE', rows: [{ code: 'br', name: 'Broken' }, { code: 'CU', name: 'Cut' }] });
    expect(s.cedexCodes.filter((c) => c.kind === 'DAMAGE').map((c) => c.code)).toEqual(['BR', 'CU']);
    s = upsertCedexCodes(s, { shippingLineCode: 'MSK', kind: 'DAMAGE', rows: [{ code: 'BR', name: 'Bent', note: 'Cong', isActive: false }] });
    expect(s.cedexCodes.filter((c) => c.kind === 'DAMAGE')).toHaveLength(2);
    expect(s.cedexCodes.find((c) => c.code === 'BR')).toMatchObject({ name: 'Bent', note: 'Cong', isActive: false });
    s = upsertCedexCodes(s, { shippingLineCode: 'MSK', kind: 'LOCATION', rows: [{ code: 'BR5N', name: 'Sàn phải ô 5' }] });
    expect(s.cedexCodes.filter((c) => c.kind === 'LOCATION').map((c) => c.code)).toEqual(['BR5N']);
    expect(s.auditLogs[0].actionCode).toBe('ADMIN_UPSERT_CEDEX');
  });

  it('Admin lưu MÃ SỬA CHỮA đúng mẫu (DR001 / DR008); lưu lại cùng Item Name → cập nhật', () => {
    let s = upsertRepairCodes(admin, { shippingLineCode: 'MSK', rows: [DR001, DR008] });
    expect(s.repairCodes.find((c) => c.itemName === 'DR001')).toMatchObject({ repairMode: '-', repairCode: '-', materialRate: 28000, manHour: 1 });
    expect(s.repairCodes.find((c) => c.itemName === 'DR008')).toMatchObject({ repairMode: '03', repairCode: '0804', maxQty: 7, materialRate: 9215.85 });
    s = upsertRepairCodes(s, { shippingLineCode: 'MSK', rows: [{ ...DR008, materialRate: 9300 }] });
    expect(s.repairCodes).toHaveLength(2);
    expect(s.repairCodes.find((c) => c.itemName === 'DR008')!.materialRate).toBe(9300);
  });

  it('từ chối: không phải Admin, hãng không có, mã sai, số sai, trùng trong lô', () => {
    expect(() => upsertCedexCodes(as(demo, 'usr-office'), { shippingLineCode: 'MSK', kind: 'DAMAGE', rows: [{ code: 'BR', name: 'Broken' }] })).toThrow(/ADMIN/);
    expect(() => upsertCedexCodes(admin, { shippingLineCode: 'XXX', kind: 'DAMAGE', rows: [{ code: 'BR', name: 'Broken' }] })).toThrow(/HÃNG TÀU/);
    expect(() => upsertCedexCodes(admin, { shippingLineCode: 'MSK', kind: 'DAMAGE', rows: [{ code: 'B R', name: 'x' }] })).toThrow(/1–10 chữ/);
    expect(() => upsertCedexCodes(admin, { shippingLineCode: 'MSK', kind: 'DAMAGE', rows: [{ code: 'BR', name: '' }] })).toThrow(/Thiếu tên/);
    expect(() => upsertCedexCodes(admin, { shippingLineCode: 'MSK', kind: 'DAMAGE', rows: [{ code: 'BR', name: 'a' }, { code: 'br', name: 'b' }] })).toThrow(/trùng/);
    expect(() => upsertRepairCodes(admin, { shippingLineCode: 'MSK', rows: [{ ...DR008, manHour: 0.123 }] })).toThrow(/2 số lẻ/);
    expect(() => upsertRepairCodes(admin, { shippingLineCode: 'MSK', rows: [{ ...DR008, maxQty: 0 }] })).toThrow(/Max Qty/);
    expect(() => upsertRepairCodes(admin, { shippingLineCode: 'MSK', rows: [{ ...DR008, repairCode: '' }] })).toThrow(/Repair Code/);
    expect(() => upsertRepairCodes(admin, { shippingLineCode: 'MSK', rows: [] })).toThrow(/Không có dòng/);
  });

  it('đọc bảng Excel theo mẫu: dòng tiêu đề không ở dòng 1, giữ số 0 đầu, số có dấu phẩy nghìn; dòng lỗi báo riêng', () => {
    const grid = [
      ['BẢNG GIÁ SỬA CHỮA MSK'],
      ['Item\nName', 'Repair\nMode', 'Repair Name', 'Max Qty\nper work order', 'Fixed man hour\napplicable per\nwork order', 'Repair\nCode', 'Material Rate\n(Excluding VAT)'],
      ['DR001', '-', 'Man hour rate for dry repair', '', '1.0', '-', '28,000.00'],
      ['DR002', '03', 'PREPARATION - FOR TOTAL REPAIR TIME', '1', '0.1', '0003', '0.00'],
      ['DR008', '03', 'General - Replace missing rivets', '7', '0.1', '0804', '9,215.85'],
      ['DR009', '03', '', '1', '0.1', '0806', '0.00'],
      ['DR002', '03', 'trùng', '1', '0.1', '0003', '0'],
      [],
    ];
    const p = parseRepairGrid(grid);
    expect(p.rows.map((r) => [r.itemName, r.repairCode, r.materialRate, r.maxQty])).toEqual([
      ['DR001', '-', 28000, null], ['DR002', '0003', 0, 1], ['DR008', '0804', 9215.85, 7],
    ]);
    expect(p.errors.map((e) => e.row)).toEqual([6, 7]);
    expect(() => parseRepairGrid([['abc']])).toThrow(/dòng tiêu đề/);
    const c = parseCedexGrid([['Mã', 'Tên', 'Ghi chú', 'Trạng thái'], ['BR', 'Broken', 'Gãy', 'Đang dùng'], ['CU', 'Cut', '', 'Ngừng dùng']]);
    expect(c.rows).toEqual([{ code: 'BR', name: 'Broken', note: 'Gãy', isActive: true }, { code: 'CU', name: 'Cut', note: undefined, isActive: false }]);
  });

  it('Xuất Excel → nhập lại được nguyên (cùng cột với màn hình — DEC-129)', async () => {
    const s = upsertRepairCodes(admin, { shippingLineCode: 'MSK', rows: [DR001, { ...DR008, repairCode: '0003' }] });
    const buf = await toXlsxBuffer([{ name: 'MA SUA CHUA', columns: REPAIR_COLUMNS, rows: repairSheetRows(s.repairCodes) }]);
    const back = await readRepairExcel(buf);
    expect(back.errors).toEqual([]);
    expect(back.rows.map((r) => [r.itemName, r.repairCode, r.manHour, r.materialRate])).toEqual([['DR001', '-', 1, 28000], ['DR008', '0003', 0.1, 9215.85]]);
  });

  it('Material Rate lưu nhiều số lẻ (ô chỉ hiển thị 0.00, có cả ô công thức) → làm tròn 2 số lẻ như Excel hiển thị + báo dòng', async () => {
    const { default: ExcelJS } = await import('exceljs');
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('S');
    ws.addRow(REPAIR_COLUMNS.slice(0, 7));
    ws.addRow(['DR372', '03', 'Plain', 1, 0.1, '0901', 9215.85]);
    ws.addRow(['DR373', '03', 'Many decimals', 1, 0.1, '0902', 1234.5678]);
    ws.addRow(['DR374', '03', 'Formula', 1, 0.1, '0903', { formula: '1000/3', result: 333.3333333 }]);
    for (const r of [2, 3, 4]) ws.getCell(`G${r}`).numFmt = '#,##0.00';
    const back = await readRepairExcel((await wb.xlsx.writeBuffer()) as ArrayBuffer);
    expect(back.errors).toEqual([]);
    expect(back.rows.map((r) => r.materialRate)).toEqual([9215.85, 1234.57, 333.33]);
    expect(back.rounded).toEqual([3, 4]);
    expect(() => upsertRepairCodes(admin, { shippingLineCode: 'MSK', rows: back.rows })).not.toThrow();
  });

  it('Repair Code lưu dạng số + định dạng 0000 trong Excel → vẫn đọc 0003', async () => {
    const { default: ExcelJS } = await import('exceljs');
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('S');
    ws.addRow(REPAIR_COLUMNS.slice(0, 7));
    ws.addRow(['DR002', '03', 'PREPARATION', 1, 0.1, 3, 0]);
    ws.getCell('F2').numFmt = '0000';
    const back = await readRepairExcel((await wb.xlsx.writeBuffer()) as ArrayBuffer);
    expect(back.rows[0]).toMatchObject({ itemName: 'DR002', repairCode: '0003', manHour: 0.1 });
  });
});

// Kiến trúc nhiều hãng tàu (docs/CODE_STRUCTURE.md): nghiệp vụ chung chỉ hỏi carriers/registry
import { CARRIERS, carrierBookingProblem, carrierOf, carrierUses, linesWith } from '../src/services/carriers/registry';
describe('Hồ sơ hãng tàu (carriers/registry)', () => {
  it('MSK bật form eEIR + ảnh cấp vỏ + quy tắc booking; hãng khác dùng quy trình chung', () => {
    expect(carrierOf('MSK')?.key).toBe('maersk');
    expect(carrierUses('MSK', 'inspectionSurvey') && carrierUses('MSK', 'releasePhoto')).toBe(true);
    expect(carrierUses('ONE', 'inspectionSurvey') || carrierUses(undefined, 'releasePhoto')).toBe(false);
    expect(linesWith('releasePhoto')).toEqual(['MSK']);
    expect(carrierBookingProblem('MSK', 'BK-1')).toMatch(/9–11/);
    expect(carrierBookingProblem('MSK', '123456789')).toBeNull();
    expect(carrierBookingProblem('ONE', 'BK-1')).toBeNull();
  });
  it('mỗi mã hãng chỉ thuộc 1 hồ sơ, key = tên thư mục duy nhất', () => {
    const codes = CARRIERS.flatMap((c) => c.lineCodes);
    expect(new Set(codes).size).toBe(codes.length);
    expect(new Set(CARRIERS.map((c) => c.key)).size).toBe(CARRIERS.length);
  });
});

// DEC-207: Báo giá theo AEMS Maersk (dòng Damage / Repair / Loc / TPI…), chờ Maersk Approved mới sửa
import { aemsPreparation, computeAemsQuote, preparationRange, type AemsCatalog } from '../src/services/carriers/maersk/aems';
import { aemsDraftLines, aemsRepairBlocker, saveAemsQuotation, setAemsApproval } from '../src/services/aemsQuotation';
import { bulkConfirmQuotationToRepair, confirmQuotationToRepair, saveQuotationDraft } from '../src/services/depotOperations';
describe('DEC-207: Báo giá AEMS', () => {
  const demo = createDemoState();
  const cat: AemsCatalog = {
    repairCodes: [
      ...demo.repairCodes,
      { id: 'x1', shippingLineCode: 'MSK', itemName: 'DR100', repairMode: '03', repairName: 'Inside - remove', manHour: 0, repairCode: '0912', materialRate: 0, isActive: true },
      { id: 'x2', shippingLineCode: 'MSK', itemName: 'DR101', repairMode: '03', repairName: 'Floor - cut & insert', manHour: 0.8, repairCode: '6620', materialRate: 6000, isActive: true },
    ],
    damageCodes: demo.cedexCodes.filter((c) => c.kind === 'DAMAGE'),
  };
  let n = 0;
  const id = () => `t${n++}`;

  it('dựng lại đúng phiếu AEMS mẫu: 0.8 giờ sửa + 0.1 chuẩn bị = 0.9 giờ → 25,200 + 6,000 = 31,200 (T 6,000)', () => {
    const q = computeAemsQuote(cat, { lines: [
      { damageCode: 'br', repairCode: '0912', locCode: 'ixxx', tpi: 'W', pcs: 1 },
      { damageCode: 'CU', repairCode: '6620', locCode: 'BR5N', tpi: 'T', pcs: 1 },
    ] }, id);
    expect(q).toMatchObject({ mode: '03', repairHours: 0.8, preparationHours: 0.1, totalHours: 0.9, laborRate: 28000, laborCost: 25200, materialCost: 6000,
      wearTearTotal: 0, thirdPartyTotal: 6000, totalExclVat: 31200, totalInclVat: 31200, cause: 'Third Party' });
    expect(q.lines[0]).toMatchObject({ damageCode: 'BR', locCode: 'IXXX', manHours: 0, itemTotal: 0 });
  });

  it('Preparation theo khoảng giờ đọc từ tên mã DR002–DR006 (≤2 / 2–8 / 8–24 / 24–40 / >40)', () => {
    expect(preparationRange('PREPARATION - FOR TOTAL REPAIR TIME BETWEEN 2 & 8 HRS.')).toEqual({ min: 2, max: 8 });
    expect(preparationRange('Preparation - For total repair time exceeding 40 hrs.')).toEqual({ min: 40, max: Infinity });
    expect([0, 0.5, 2, 2.1, 8, 8.5, 24, 30, 40, 40.5].map((h) => aemsPreparation(cat, h))).toEqual([0, 0.1, 0.1, 0.2, 0.2, 0.3, 0.3, 0.5, 0.5, 0.8]);
  });

  it('từ chối dòng sai: mã hư / mã sửa không có trong danh mục, Loc sai, vượt Max Qty, không có dòng', () => {
    const L = { damageCode: 'CU', repairCode: '0804', locCode: 'LB34', tpi: 'T' as const, pcs: 1 };
    expect(() => computeAemsQuote(cat, { lines: [{ ...L, damageCode: 'ZZ' }] }, id)).toThrow(/Damage Code ZZ/);
    expect(() => computeAemsQuote(cat, { lines: [{ ...L, repairCode: '9999' }] }, id)).toThrow(/Repair Code 9999/);
    expect(() => computeAemsQuote(cat, { lines: [{ ...L, repairCode: '0003' }] }, id)).toThrow(/Repair Code 0003/); // mã PREPARATION tự tính, không chọn tay
    expect(() => computeAemsQuote(cat, { lines: [{ ...L, locCode: 'LB3' }] }, id)).toThrow(/4 ký tự/);
    expect(() => computeAemsQuote(cat, { lines: [{ ...L, pcs: 8 }] }, id)).toThrow(/tối đa 7/);
    expect(() => computeAemsQuote(cat, { lines: [] }, id)).toThrow(/ít nhất 1 dòng/);
    expect(() => computeAemsQuote({ ...cat, repairCodes: cat.repairCodes.filter((c) => c.itemName !== 'DR001') }, { lines: [L] }, id)).toThrow(/Man hour rate/);
  });

  it('luồng: dòng tạo sẵn từ Giám định → lưu (Draft) → chỉ Approved mới sang Sửa chữa; cách cũ bị chặn với MSK', () => {
    const c = pendingQuotation(demo);
    const q = as(demo, 'usr-quotation');
    const draft = aemsDraftLines(q, c);
    expect(draft[0]).toMatchObject({ tpi: 'T', locCode: expect.stringMatching(/^[A-Z0-9]{4}$/) });
    expect(() => saveQuotationDraft(q, { containerNo: c.containerNo, quotationItems: ['x'], laborHours: 1 })).toThrow(/AEMS/);
    let s = saveAemsQuotation(q, { containerNo: c.containerNo, lines: draft.map((l) => ({ ...l, damageCode: 'CU', repairCode: '0804', pcs: 2 })) });
    const saved = s.containers.find((x) => x.id === c.id)!;
    expect(saved.aemsQuote).toMatchObject({ approval: 'DRAFT', repairHours: 0.2, preparationHours: 0.1, totalHours: 0.3 });
    expect(saved).toMatchObject({ quotationLaborHours: 0.3, quotationAmount: saved.aemsQuote!.totalExclVat });
    expect(() => confirmQuotationToRepair(s, { containerNo: c.containerNo })).toThrow(/Maersk chưa duyệt \(Draft\)/);
    expect(bulkConfirmQuotationToRepair(s, { containerIds: [c.id] }).skipped[0].reason).toMatch(/chưa duyệt/);
    s = setAemsApproval(s, { containerNo: c.containerNo, approval: 'REJECTED', workOrderNo: '513325391' });
    expect(aemsRepairBlocker(s.containers.find((x) => x.id === c.id)!)).toMatch(/Rejected/);
    s = saveAemsQuotation(s, { containerNo: c.containerNo, lines: draft.map((l) => ({ ...l, damageCode: 'CU', repairCode: '0804', pcs: 1 })) }); // sửa lại → Draft, giữ số WO
    expect(s.containers.find((x) => x.id === c.id)!.aemsQuote).toMatchObject({ approval: 'DRAFT', workOrderNo: '513325391' });
    s = setAemsApproval(s, { containerNo: c.containerNo, approval: 'APPROVED' });
    expect(() => saveAemsQuotation(s, { containerNo: c.containerNo, lines: draft })).toThrow(/đã duyệt/);
    s = confirmQuotationToRepair(s, { containerNo: c.containerNo });
    expect(s.containers.find((x) => x.id === c.id)).toMatchObject({ needsQuotation: false, needsRepair: true });
  });

  it('từ chối: sai quyền, trạng thái duyệt khi chưa lưu phiếu, đặt Draft bằng tay', () => {
    const c = pendingQuotation(demo);
    expect(() => saveAemsQuotation(as(demo, 'usr-office'), { containerNo: c.containerNo, lines: [] })).toThrow(/Báo giá/);
    expect(() => setAemsApproval(as(demo, 'usr-quotation'), { containerNo: c.containerNo, approval: 'APPROVED' })).toThrow(/chưa LƯU/);
    const s = saveAemsQuotation(as(demo, 'usr-quotation'), { containerNo: c.containerNo, lines: [{ damageCode: 'CU', repairCode: '0804', locCode: 'LB34', tpi: 'T', pcs: 1 }] });
    expect(() => setAemsApproval(s, { containerNo: c.containerNo, approval: 'DRAFT' })).toThrow(/không hợp lệ/);
  });
});
function pendingQuotation(s: DepotState) {
  return s.containers.find((x) => x.needsQuotation && x.status !== 'GATED_OUT' && x.shippingLineCode === 'MSK' && !x.aemsQuote)!;
}

describe('DEC-208: ERP lưu 60 / 60 / 5 ảnh giám định — gửi eEIR Maersk lấy ảnh đầu theo giới hạn Maersk', () => {
  it('ảnh chung (cửa + không hư + hao mòn) tối đa 20, mỗi chỗ hư 3 ảnh đầu, có ghi chú; đủ giới hạn thì không ghi chú', async () => {
    const { eeirPhotoCut, EEIR_PHOTO_MAX, EEIR_DAMAGE_PHOTO_MAX } = await import('../src/services/carriers/maersk/eeir');
    const ps = (p: string, n: number) => Array.from({ length: n }, (_, i) => `${p}${i}`);
    const big = { size: '40', noDamagePhotos: ps('n', 30), wearTearPhotos: ps('w', 30), damages: [
      { id: 'a', side: 'L' as const, location: 'LT89', damageType: 5, source: 2, photos: ps('d', 5) },
      { id: 'b', side: 'R' as const, location: 'RT11', damageType: 5, source: 2, photos: ps('e', 2) },
    ] };
    const cut = eeirPhotoCut(big, 'door');
    expect(cut.general).toHaveLength(EEIR_PHOTO_MAX);
    expect(cut.general[0]).toBe('door'); // ảnh cửa + không hư đi trước
    expect(cut.perDamage.map((x) => x.length)).toEqual([EEIR_DAMAGE_PHOTO_MAX, 2]);
    expect(cut.note).toContain('ảnh chung gửi 20/61');
    expect(cut.note).toContain('bỏ 2 ảnh chỗ hư');
    expect(eeirPhotoCut({ size: '40', noDamagePhotos: ps('n', 5), wearTearPhotos: [], damages: [] }, 'door').note).toBeUndefined();
  });
});

describe('DEC-209: Giám định nhập chỗ hư 5 bước từ CODE CEDEX (MÃ BỘ PHẬN / MÃ HƯ HỎNG / MÃ PP SỬA CHỮA)', () => {
  const demo = { ...createDemoState(), cedexCodes: [], repairCodes: [] };
  const admin = as(demo, 'usr-admin');
  const seeded = () => {
    let s = upsertCedexCodes(admin, { shippingLineCode: 'MSK', kind: 'COMPONENT', rows: [
      { code: 'paa', name: 'Tole ngoài', sides: ['l', 'R', 'D', 'F'], rows: ['T', 'B'], damageCodes: ['DT', 'CU'], methods: ['GS'] },
      { code: 'LBR', name: 'Thanh bar', sides: ['D'], rows: ['T', 'B'], cols: ['2', '3'] },
      { code: 'FPP', name: 'Ván sàn', sides: ['B'], rows: ['L', 'R'] },
    ] });
    s = upsertCedexCodes(s, { shippingLineCode: 'MSK', kind: 'DAMAGE', rows: [{ code: 'DT', name: 'Móp', eeirType: 5 }, { code: 'CU', name: 'Rách', eeirType: 3 }, { code: 'GD', name: 'Xước' }] });
    s = upsertCedexCodes(s, { shippingLineCode: 'MSK', kind: 'METHOD', rows: [{ code: 'GS', name: 'Nắn' }, { code: 'RP', name: 'Thay mới' }] });
    return s;
  };

  it('Admin lưu MÃ BỘ PHẬN (mặt / hàng / cột + mã hư / PP được dùng), MÃ HƯ HỎNG kèm loại eEIR, MÃ PP SỬA CHỮA', () => {
    const s = seeded();
    const paa = s.cedexCodes.find((c) => c.kind === 'COMPONENT' && c.code === 'PAA')!;
    expect(paa.sides).toEqual(['D', 'F', 'L', 'R']);
    expect(paa.damageCodes).toEqual(['CU', 'DT']);
    expect(s.cedexCodes.find((c) => c.kind === 'DAMAGE' && c.code === 'DT')?.eeirType).toBe(5);
    expect(s.cedexCodes.filter((c) => c.kind === 'METHOD')).toHaveLength(2);
  });

  it('từ chối: bộ phận thiếu mặt / mặt sai / cột sai; loại hư eEIR không có (15)', () => {
    expect(() => upsertCedexCodes(admin, { shippingLineCode: 'MSK', kind: 'COMPONENT', rows: [{ code: 'PAA', name: 'x' }] })).toThrow(/Mặt xuất hiện/);
    expect(() => upsertCedexCodes(admin, { shippingLineCode: 'MSK', kind: 'COMPONENT', rows: [{ code: 'PAA', name: 'x', sides: ['Z'] }] })).toThrow(/Mặt xuất hiện/);
    expect(() => upsertCedexCodes(admin, { shippingLineCode: 'MSK', kind: 'COMPONENT', rows: [{ code: 'PAA', name: 'x', sides: ['L'], cols: ['11'] }] })).toThrow(/Cột gồm/);
    expect(() => upsertCedexCodes(admin, { shippingLineCode: 'MSK', kind: 'DAMAGE', rows: [{ code: 'DT', name: 'x', eeirType: 15 }] })).toThrow(/eEIR không hợp lệ/);
  });

  it('lọc bộ phận theo vị trí, mã hư / PP theo bộ phận, tự suy loại eEIR, ghép mô tả', async () => {
    const { surveyCatalogOf, componentsFor, damagesFor, methodsFor, eeirTypeOf, composeDescription } = await import('../src/services/damageSteps');
    const cat = surveyCatalogOf(seeded(), 'MSK');
    expect(componentsFor(cat.components, 'LT89').map((c) => c.code)).toEqual(['PAA']);
    expect(componentsFor(cat.components, 'DT2N').map((c) => c.code).sort()).toEqual(['LBR', 'PAA']);
    expect(componentsFor(cat.components, 'DT1N').map((c) => c.code)).toEqual(['PAA']); // LBR chỉ cột 2–3
    expect(componentsFor(cat.components, 'DX2N', ['H']).map((c) => c.code)).toEqual([]); // hàng H không có
    expect(componentsFor(cat.components, 'BR5N').map((c) => c.code)).toEqual(['FPP']);
    expect(damagesFor(cat, 'PAA').map((d) => d.code).sort()).toEqual(['CU', 'DT']);
    expect(damagesFor(cat, 'FPP')).toHaveLength(3); // không gán → tất cả
    expect(methodsFor(cat, 'PAA').map((d) => d.code)).toEqual(['GS']);
    expect(eeirTypeOf(cat, 'DT')).toBe(5);
    expect(eeirTypeOf(cat, 'GD')).toBe(16); // không gán → Khác
    expect(composeDescription({ component: 'PAA', damageCode: 'DT', method: 'GS', dimension: '30X20', qty: 1 })).toBe('PAA/GS/30X20/1');
    expect(composeDescription({ component: 'LBR', damageCode: 'DT', method: 'RP' })).toBe('LBR/RP');
  });

  it('Báo giá AEMS nhận sẵn Damage Code + Pcs từ chỗ hư Giám định', async () => {
    const { aemsDraftLines } = await import('../src/services/aemsQuotation');
    const s = seeded();
    const c = { ...s.containers[0], aemsQuote: undefined };
    const sv = { size: '40', noDamagePhotos: [], wearTearPhotos: [], damages: [{ id: 'd', side: 'L' as const, location: 'LT89', damageType: 5, source: 2, photos: ['x'], damageCode: 'DT', qty: 2 }] };
    const st = { ...s, gateInOrders: [{ ...(s.gateInOrders[0] || {}), masterDossierCode: c.masterDossierCode, survey: sv } as never] };
    expect(aemsDraftLines(st, c)[0]).toMatchObject({ damageCode: 'DT', locCode: 'LT89', tpi: 'T', pcs: 2, repairCode: '' });
  });
});

describe('Quét số container (lấy từ app giám định) — chỉ nhận số đúng chữ số kiểm tra ISO 6346', () => {
  it('chữ số kiểm tra + số hợp lệ', async () => {
    const { checkDigit, isValidContainerNo } = await import('../src/services/containerOcr');
    expect(checkDigit('CSQU305438')).toBe(3);
    expect(isValidContainerNo('CSQU3054383')).toBe(true);
    expect(isValidContainerNo('CSQU3054384')).toBe(false); // sai chữ số cuối
    expect(isValidContainerNo('CSQX3054383')).toBe(false); // chữ thứ 4 phải U / J / Z
  });
  it('đọc số từ chữ OCR: nhiều dòng / khoảng trắng; sửa nhầm chữ ↔ số theo vị trí; không có số hợp lệ → null', async () => {
    const { readContainerNo } = await import('../src/services/containerOcr');
    expect(readContainerNo('CSQU 305438 3')).toEqual({ no: 'CSQU3054383', exact: true });
    expect(readContainerNo('CSQU\n3O5438 3')).toEqual({ no: 'CSQU3054383', exact: false }); // O → 0
    expect(readContainerNo('MSKU 123')).toBeNull();
  });
  it('gợi ý tiếp đầu ngữ: hay gặp ở depot lên trước, gõ dở thì lọc', async () => {
    const { rankPrefixes, suggestPrefixes } = await import('../src/components/ContainerNoInput');
    expect(rankPrefixes(['TGHU1', 'MSKU1', 'TGHU2', 'x'])).toEqual(['TGHU', 'MSKU']);
    expect(suggestPrefixes('', [], ['TGHU'])[0]).toBe('TGHU');
    expect(suggestPrefixes('MR')).toEqual(['MRKU', 'MRSU']);
    expect(suggestPrefixes('MSKU')).toEqual([]);
  });
});

describe('DEC-210: QR chuyển khoản chuẩn VietQR (NAPAS) — đúng số tiền + nội dung', () => {
  it('CRC-16/CCITT-FALSE chuẩn; chuỗi QR có BIN, số TK, số tiền, nội dung, CRC đúng', async () => {
    const { crc16, buildVietQr } = await import('../src/services/vietQr');
    expect(crc16('123456789')).toBe('29B1');
    const qr = buildVietQr({ bankBin: '970436', accountNo: '0123456789', amount: 250000, content: 'HV-261205-001' });
    expect(qr).toContain('0010A000000727');
    expect(qr).toContain('0006970436011001234567890208QRIBFTTA');
    expect(qr).toContain('5303704540625000058' + '02VN');
    expect(qr).toContain('0813HV-261205-001');
    expect(qr.slice(-4)).toBe(crc16(qr.slice(0, -4)));
  });
  it('nội dung không dấu, chữ hoa, bỏ ký tự lạ; thiếu cấu hình / số tiền sai → không tạo QR', async () => {
    const { transferContent, vietQrProblem, buildVietQr } = await import('../src/services/vietQr');
    expect(transferContent('pt-ttr-261205 thu tiền#1')).toBe('PT-TTR-261205 THU TIEN 1');
    expect(vietQrProblem({ bankBin: '', accountNo: '0123', amount: 1, content: 'x' })).toMatch(/NGÂN HÀNG/);
    expect(vietQrProblem({ bankBin: '970436', accountNo: '0123456789', amount: 0, content: 'x' })).toMatch(/số nguyên dương/);
    expect(() => buildVietQr({ bankBin: '970436', accountNo: '', amount: 1000, content: 'x' })).toThrow(/SỐ TÀI KHOẢN/);
  });
  it('Admin lưu tài khoản nhận: BIN 6 số, cần đủ ngân hàng + số TK; tên chủ TK chữ hoa không dấu', async () => {
    const { updateCompanyProfile } = await import('../src/services/depotOperations');
    const admin = as(createDemoState(), 'usr-admin');
    const base = admin.companyProfile;
    const s = updateCompanyProfile(admin, { ...base, bankBin: '970436', bankAccountNo: '0123 456 789', bankAccountName: 'Công ty Matran' });
    expect(s.companyProfile).toMatchObject({ bankBin: '970436', bankAccountNo: '0123456789', bankAccountName: 'CONG TY MATRAN' });
    expect(() => updateCompanyProfile(admin, { ...base, bankBin: '9704', bankAccountNo: '0123456789' })).toThrow(/6 chữ số/);
    expect(() => updateCompanyProfile(admin, { ...base, bankBin: '970436', bankAccountNo: '' })).toThrow(/cả NGÂN HÀNG và SỐ TÀI KHOẢN/);
  });
});

describe('DEC-215: Xe nâng MNR LIST / CHỜ HẠ SC', () => {
  it('cont có lệnh sửa chữa mở → chờ hạ SC; hạ sửa chữa (đảo chuyển ghi chú HẠ SỬA CHỮA) → rời danh sách', async () => {
    const { pendingRepairPlacement, REPAIR_PLACE_NOTE } = await import('../src/services/repairPlacement');
    const { shiftContainer } = await import('../src/services/depotOperations');
    const demo = createDemoState();
    const list = pendingRepairPlacement(demo);
    expect(list.length).toBeGreaterThan(0);
    const c = list[0];
    expect(c.needsRepair).toBe(true);
    // đổi sang ô cuối (trống) của 1 block không phải kệ, khác block đang đứng
    const p2 = (n: number) => String(n).padStart(2, '0');
    const lastSlot = (from?: string | null) => { const b = demo.yardBlocks.find((x) => !x.isInspectionRack && x.maxBay > 0 && x.blockCode !== from)!; return { blockCode: b.blockCode, bay: p2(b.maxBay), row: p2(b.maxRow), tier: p2(b.maxTier) }; };
    // đảo chuyển thường KHÔNG làm rời danh sách
    const s1 = shiftContainer(as(demo, 'usr-forklift'), { containerId: c.id, ...lastSlot(c.currentBlock) });
    expect(pendingRepairPlacement(s1).some((x) => x.id === c.id)).toBe(true);
    const now = s1.containers.find((x) => x.id === c.id)!;
    const s2 = shiftContainer(as(s1, 'usr-forklift'), { containerId: c.id, ...lastSlot(now.currentBlock), note: REPAIR_PLACE_NOTE });
    expect(pendingRepairPlacement(s2).some((x) => x.id === c.id)).toBe(false);
  });
});

describe('DEC-216: bắt buộc ảnh cấp vỏ cấu hình theo hãng tàu', () => {
  it('mặc định MSK bắt buộc; Admin tắt → không vào hàng chờ, trả chứng từ được; bật lại → bắt buộc; không phải Admin → từ chối', async () => {
    const { setShippingLineReleasePhoto } = await import('../src/services/depotOperations');
    const { lineRequiresReleasePhoto, pendingReleasePhotos: pending } = await import('../src/services/releasePhoto');
    const demo = createDemoState();
    expect(lineRequiresReleasePhoto(demo, 'MSK')).toBe(true);
    const order = pending(demo)[0];
    const off = setShippingLineReleasePhoto(as(demo, 'usr-admin'), { code: 'MSK', required: false });
    expect(lineRequiresReleasePhoto(off, 'MSK')).toBe(false);
    expect(pending(off).some((o) => o.id === order.id)).toBe(false);
    const on = setShippingLineReleasePhoto(as(off, 'usr-admin'), { code: 'MSK', required: true });
    expect(pending(on).some((o) => o.id === order.id)).toBe(true);
    expect(() => setShippingLineReleasePhoto(as(demo, 'usr-office'), { code: 'MSK', required: false })).toThrow();
  });
});

// DEC-219: mã danh mục tự sinh (không sửa) + ký hiệu sửa được, cập nhật dữ liệu liên quan
import { renameCatalogSymbol as renameSymbol219, withCatalogCodes as withCodes219 } from '../src/services/catalogCodes';
import { addPartnerCatalogItem as addPartner219, addContainerSizeCatalogItem as addSize219 } from '../src/services/depotOperations';
describe('DEC-219 — Mã danh mục tự sinh + đổi ký hiệu', () => {
  it('tự cấp HT / KH / SZ / TY / PL, không trùng; thêm mới nhận mã kế tiếp', () => {
    const s = withCodes219(as(createInitialState(), 'usr-admin'));
    const lines = s.partners.filter((p) => p.isShippingLine).map((p) => p.catalogCode);
    expect(lines.every((c) => /^HT\d{2,}$/.test(c || ''))).toBe(true);
    expect(new Set(s.partners.map((p) => p.catalogCode)).size).toBe(s.partners.length);
    expect(Object.values(s.sizeCatalogCodes || {}).every((c) => /^SZ\d{2,}$/.test(c))).toBe(true);
    const n = addPartner219(s, { code: 'ZZL', name: 'Hang moi', partnerType: 'SHIPPING_LINE', allowTts: false });
    const added = n.partners.find((p) => p.code === 'ZZL')!;
    expect(added.catalogCode).toBe(`HT${String(lines.length + 1).padStart(2, '0')}`);
    const z = addSize219(s, '53');
    expect(z.sizeCatalogCodes?.['53']).toMatch(/^SZ\d{2,}$/);
  });
  it('Admin đổi ký hiệu hãng → giữ mã, đổi trên container / phân loại; trùng hoặc không phải Admin bị chặn', () => {
    const s = withCodes219(as(createInitialState(), 'usr-admin'));
    const line = s.partners.find((p) => p.isShippingLine)!;
    const r = renameSymbol219(s, { kind: 'LINE', oldSymbol: line.code, newSymbol: 'ZZN' });
    const after = r.partners.find((p) => p.id === line.id)!;
    expect(after.code).toBe('ZZN');
    expect(after.catalogCode).toBe(line.catalogCode);
    expect(r.containers.some((c) => c.shippingLineCode === line.code)).toBe(false);
    expect((r.stuffingClasses || []).some((x) => x.shippingLineCode === line.code)).toBe(false);
    const other = s.partners.find((p) => p.id !== line.id)!;
    expect(() => renameSymbol219(s, { kind: 'LINE', oldSymbol: line.code, newSymbol: other.code })).toThrow(/đã tồn tại/);
    expect(() => renameSymbol219(as(s, 'usr-office'), { kind: 'LINE', oldSymbol: line.code, newSymbol: 'ZZQ' })).toThrow();
  });
  it('đổi ký hiệu size giữ mã SZ, đổi size trên container', () => {
    const s = withCodes219(as(createInitialState(), 'usr-admin'));
    const code = s.sizeCatalogCodes?.['45'];
    const r = renameSymbol219(s, { kind: 'SIZE', oldSymbol: '45', newSymbol: 'L5' });
    expect(r.containerSizes).toContain('L5');
    expect(r.sizeCatalogCodes?.['L5']).toBe(code);
    expect(r.containers.some((c) => c.size === '45')).toBe(false);
  });
});
describe('DEC-219 — Chuẩn Mã | Tên viết tắt | Tên đầy đủ | Mô tả', () => {
  it('Admin sửa Tên đầy đủ / Mô tả size; đổi tên viết tắt giữ thông tin; hãng tàu thiếu tên bị chặn', async () => {
    const m = await import('../src/services/catalogCodes');
    const s = m.withCatalogCodes(as(createInitialState(), 'usr-admin'));
    const a = m.updateCatalogInfo(s, { kind: 'SIZE', symbol: '40', name: 'Container 40 feet', description: 'Tiêu chuẩn' });
    expect(m.sizeTypeInfo(a, 'SIZE', '40')).toMatchObject({ name: 'Container 40 feet', description: 'Tiêu chuẩn' });
    const b = m.renameCatalogSymbol(a, { kind: 'SIZE', oldSymbol: '40', newSymbol: '4X' });
    expect(m.sizeTypeInfo(b, 'SIZE', '4X').name).toBe('Container 40 feet');
    const line = s.partners.find((p) => p.isShippingLine)!;
    expect(() => m.updateCatalogInfo(s, { kind: 'LINE', symbol: line.code, name: ' ', description: '' })).toThrow(/Tên đầy đủ/);
    expect(() => m.updateCatalogInfo(as(s, 'usr-office'), { kind: 'SIZE', symbol: '20', name: 'x', description: '' })).toThrow();
  });
});

// DEC-220: giám định Hạ vỏ cont đang tồn bãi → gộp vào hồ sơ đang tồn
describe('DEC-220 — Giám định cont đang tồn bãi gộp vào hồ sơ đang tồn', () => {
  it('cont AV tồn bãi: gộp ảnh + kết quả DAMAGE → hàng chờ Báo giá, không tạo HV- mới', async () => {
    const m = await import('../src/services/stockReinspection');
    let { state: s } = gateInTts(createInitialState(), 'MSKU7654321');
    s = placeInYard(s, 'MSKU7654321');
    const c = m.stockContainerFor(s, 'MSKU7654321')!;
    expect(c).toBeTruthy();
    expect(m.stockContainerFor(s, 'TCLU0000001')).toBeUndefined();
    const before = s.gateInOrders.length;
    const n = m.reinspectStockContainer(as(s, 'usr-inspector'), { containerId: c.id, doorPhotoUrl: 'data:image/jpeg;base64,BBB', conditionClass: 'DAMAGE', damageRemarks: ['Móp vách'], stuffingClass: 'E', manufactureYear: 2019 });
    expect(n.gateInOrders.length).toBe(before);
    const after = n.containers.find((x) => x.id === c.id)!;
    expect(after).toMatchObject({ conditionClass: 'DAMAGE', needsQuotation: true, masterDossierCode: c.masterDossierCode });
    expect(n.workOrders.some((w) => w.category === 'INSPECTION' && w.masterDossierCode === c.masterDossierCode)).toBe(true);
    expect(n.gateInOrders.find((o) => o.masterDossierCode === c.masterDossierCode)!.survey!.noDamagePhotos).toContain('data:image/jpeg;base64,BBB');
  });
  it('bị chặn: DAMAGE → AV, không phải Giám định, AGE sai', async () => {
    const m = await import('../src/services/stockReinspection');
    let { state: s } = gateInTts(createInitialState(), 'MSKU7654321');
    s = placeInYard(s, 'MSKU7654321');
    const c = m.stockContainerFor(s, 'MSKU7654321')!;
    const d = m.reinspectStockContainer(as(s, 'usr-inspector'), { containerId: c.id, conditionClass: 'DAMAGE', damageRemarks: ['Móp vách'], stuffingClass: 'E', manufactureYear: 2019 });
    expect(() => m.reinspectStockContainer(as(d, 'usr-inspector'), { containerId: c.id, conditionClass: 'AV', stuffingClass: 'E', manufactureYear: 2019 })).toThrow(/đang DAMAGE/);
    expect(() => m.reinspectStockContainer(as(s, 'usr-office'), { containerId: c.id, conditionClass: 'AV', stuffingClass: 'E', manufactureYear: 2019 })).toThrow();
    expect(() => m.reinspectStockContainer(as(s, 'usr-inspector'), { containerId: c.id, conditionClass: 'AV', stuffingClass: 'E', manufactureYear: 1900 })).toThrow(/AGE/);
  });
  it('cont W-SURVEY tồn bãi → tính là Giám định sau', async () => {
    const m = await import('../src/services/stockReinspection');
    let { state: s } = gateInTts(createInitialState(), 'MSKU1234567', { conditionClass: 'W-SURVEY', stuffingClass: undefined, manufactureYear: undefined });
    s = placeInYard(s, 'MSKU1234567', { blockCode: 'BLOCK-DAMAGE', bay: '01', row: '01', tier: '01' });
    const c = m.stockContainerFor(s, 'MSKU1234567')!;
    const n = m.reinspectStockContainer(as(s, 'usr-inspector'), { containerId: c.id, conditionClass: 'AV', stuffingClass: 'E', manufactureYear: 2019 });
    expect(n.containers.find((x) => x.id === c.id)!.conditionClass).toBe('AV');
    expect(n.gateInOrders.find((o) => o.masterDossierCode === c.masterDossierCode)!.rackInspectedAt).toBeTruthy();
  });
});

// DEC-221: Tồn vỏ DAMAGE → AV bắt buộc lý do; mọi cập nhật cont trong bãi ghi vào hồ sơ theo thời gian
describe('DEC-221 — Nhật ký cont trong bãi + Tồn vỏ chuyển AV', () => {
  it('DAMAGE → AV cần lý do + quyền Văn phòng; đóng Báo giá; ghi chú / khóa / chuyển AV đều vào hồ sơ', async () => {
    const ye = await import('../src/services/yardEvents');
    const m = await import('../src/services/stockReinspection');
    const dh = await import('../src/services/dossierHistory');
    const ops = await import('../src/services/depotOperations');
    let { state: s } = gateInTts(createInitialState(), 'MSKU7654321');
    s = placeInYard(s, 'MSKU7654321');
    const c = m.stockContainerFor(s, 'MSKU7654321')!;
    s = m.reinspectStockContainer(as(s, 'usr-inspector'), { containerId: c.id, conditionClass: 'DAMAGE', damageRemarks: ['Móp vách'], stuffingClass: 'E', manufactureYear: 2019 });
    expect(() => ye.setContainerConditionAv(as(s, 'usr-office'), { containerId: c.id, reason: ' ' })).toThrow(/LÝ DO/);
    expect(() => ye.setContainerConditionAv(as(s, 'usr-inspector'), { containerId: c.id, reason: 'Sửa xong ngoài' })).toThrow();
    s = ops.updateContainerOfficeNote(as(s, 'usr-office'), { containerId: c.id, officeNote: 'GIỮ CHO KHÁCH A' });
    s = ops.toggleContainerHold(as(s, 'usr-office'), { containerNo: 'MSKU7654321', hold: true, reason: 'CHỜ HÃNG' });
    s = ops.toggleContainerHold(as(s, 'usr-office'), { containerNo: 'MSKU7654321', hold: false, reason: 'HÃNG ĐỒNG Ý' });
    s = ye.setContainerConditionAv(as(s, 'usr-office'), { containerId: c.id, reason: 'Hãng xác nhận hư nhẹ, không sửa' });
    const after = s.containers.find((x) => x.id === c.id)!;
    expect(after).toMatchObject({ conditionClass: 'AV', needsQuotation: false });
    expect(s.workOrders.filter((w) => w.masterDossierCode === c.masterDossierCode && w.category === 'INSPECTION').every((w) => w.workStatus === 'CANCELLED')).toBe(true);
    expect(() => ye.setContainerConditionAv(as(s, 'usr-office'), { containerId: c.id, reason: 'x' })).toThrow(/không ở trạng thái DAMAGE/);
    const tasks = (after.yardEvents || []).map((e) => e.task);
    expect(tasks).toEqual(['Giám định cont tồn bãi', 'Ghi chú', 'Khóa container', 'Mở khóa container', 'Cập nhật trạng thái']);
    const ctx = dh.resolveDossier(s, c.masterDossierCode)!;
    const rows = dh.dossierHistory(s, ctx).rows.map((r) => `${r.dept} — ${r.task}`);
    for (const t of ['Văn phòng — Ghi chú', 'Văn phòng — Khóa container', 'Văn phòng — Mở khóa container', 'Văn phòng — Cập nhật trạng thái', 'Giám định — Giám định cont tồn bãi']) expect(rows).toContain(t);
  });
});

// ============================================================================
// VÒNG ĐỜI CONT (rà soát 2026-12-06): vào bãi → các bộ phận → ra bãi → vào lại; tình huống chéo giữa tính năng
// ============================================================================
describe('Vòng đời cont — từ lúc vào đến lúc ra, tình huống chéo', () => {
  const release = (s: DepotState, no: string, bk = 'BK-VD-01') =>
    createReleaseOrder(as(s, 'usr-office'), { bookingNo: bk, customerName: VIETLOG, containerNo: no, truckNo: '15H-1', driverPhone: '0987654321', feeCatalogIds: [FEE_LOLO_40HC_MSK] });
  const REPAIR = (no: string) => ({ containerNo: no, teamId: 'rt-1', memberIds: ['rtm-1'], photos: ['data:image/jpeg;base64,A1'] });

  it('AV có vệ sinh: Giám định → VP → TTS → Vệ sinh → Xe nâng → Cấp → OUT → vào lại tạo HV- mới (không gộp)', async () => {
    const m = await import('../src/services/stockReinspection');
    let { state: s, order } = gateInTts(createInitialState(), 'MSKU7654321', { cleaningItems: ['WP'] });
    s = completeCleaningTask(as(s, 'usr-cleaning'), { containerNo: 'MSKU7654321' });
    s = placeInYard(s, 'MSKU7654321');
    s = release(s, 'MSKU7654321');
    s = confirmReleasePayment(as(s, 'usr-office'), { gateOutOrderId: s.gateOutOrders[0].id, paymentCategory: 'TTS', ttsNote: 'x' });
    s = executeGateOut(as(s, 'usr-forklift'), { containerNo: 'MSKU7654321' });
    // chưa trả chứng từ: Giám định chụp lại vẫn gộp hồ sơ cũ (người dùng 2026-12-06)
    expect(m.stockContainerFor(s, 'MSKU7654321')?.status).toBe('GATED_OUT');
    s = { ...s, gateOutOrders: s.gateOutOrders.map((o) => ({ ...o, documentsReturnedAt: new Date().toISOString() })) }; // đã trả chứng từ
    expect(m.stockContainerFor(s, 'MSKU7654321')).toBeUndefined();
    const { state: s2, order: o2 } = gateInTts(s, 'MSKU7654321');
    expect(o2.masterDossierCode).not.toBe(order.masterDossierCode);
    expect(s2.containers.filter((c) => c.containerNo === 'MSKU7654321' && c.status !== 'GATED_OUT')).toHaveLength(1);
  });

  it('DAMAGE → Báo giá → Sửa chữa → AV → Giám định lại ra DAMAGE → Báo giá + Sửa chữa lần 2 → AV', async () => {
    const m = await import('../src/services/stockReinspection');
    let { state: s } = gateInTts(createInitialState(), 'MSKU1234567', { conditionClass: 'DAMAGE', damageRemarks: ['Móp vách'] });
    s = placeInYard(s, 'MSKU1234567');
    s = approveDamageQuotation(as(s, 'usr-quotation'), { containerNo: 'MSKU1234567', quotationItems: ['Móp vách'], laborHours: 2 });
    s = completeRepairTask(as(s, 'usr-repair'), REPAIR('MSKU1234567'));
    const c = m.stockContainerFor(s, 'MSKU1234567')!;
    expect(c.conditionClass).toBe('AV');
    s = m.reinspectStockContainer(as(s, 'usr-inspector'), { containerId: c.id, conditionClass: 'DAMAGE', damageRemarks: ['Thủng nóc'], stuffingClass: 'E', manufactureYear: 2019 });
    expect(s.containers.find((x) => x.id === c.id)!.needsQuotation).toBe(true);
    s = approveDamageQuotation(as(s, 'usr-quotation'), { containerNo: 'MSKU1234567', quotationItems: ['Thủng nóc'], laborHours: 1 });
    expect(s.containers.find((x) => x.id === c.id)!.needsRepair).toBe(true);
    s = completeRepairTask(as(s, 'usr-repair'), REPAIR('MSKU1234567'));
    const after = s.containers.find((x) => x.id === c.id)!;
    expect(after).toMatchObject({ conditionClass: 'AV', needsRepair: false, needsQuotation: false });
    expect(s.workOrders.filter((w) => w.masterDossierCode === c.masterDossierCode && w.category === 'REPAIR' && w.workStatus === 'COMPLETED')).toHaveLength(2);
  });

  it('Cont đã lập lệnh cấp: giám định ra DAMAGE → PHÁT SINH CẤP VỎ, Xe nâng không xuất, Văn phòng đổi container', async () => {
    const m = await import('../src/services/stockReinspection');
    const ops = await import('../src/services/depotOperations');
    let { state: s } = gateInTts(createInitialState(), 'MSKU7654321');
    s = placeInYard(s, 'MSKU7654321');
    s = release(s, 'MSKU7654321');
    s = confirmReleasePayment(as(s, 'usr-office'), { gateOutOrderId: s.gateOutOrders[0].id, paymentCategory: 'TTS', ttsNote: 'x' });
    const c = m.stockContainerFor(s, 'MSKU7654321')!;
    s = m.reinspectStockContainer(as(s, 'usr-inspector'), { containerId: c.id, conditionClass: 'DAMAGE', damageRemarks: ['Móp'], stuffingClass: 'E', manufactureYear: 2019 });
    expect(s.containers.find((x) => x.id === c.id)).toMatchObject({ conditionClass: 'DAMAGE', releaseDamage: true });
    expect(() => executeGateOut(as(s, 'usr-forklift'), { containerNo: 'MSKU7654321' })).toThrow(/HƯ HỎNG/);
    expect(ops.canSwapGateOut(s.gateOutOrders[0])).toBe(true);
  });

  it('Tồn vỏ chuyển AV khi đang chờ sửa chữa: đóng phiếu sửa chữa, cont cấp được', async () => {
    const ye = await import('../src/services/yardEvents');
    let { state: s } = gateInTts(createInitialState(), 'MSKU1234567', { conditionClass: 'DAMAGE', damageRemarks: ['Móp vách'] });
    s = placeInYard(s, 'MSKU1234567');
    s = approveDamageQuotation(as(s, 'usr-quotation'), { containerNo: 'MSKU1234567', quotationItems: ['Móp vách'], laborHours: 2 });
    const c = s.containers.find((x) => x.containerNo === 'MSKU1234567' && x.status !== 'GATED_OUT')!;
    s = ye.setContainerConditionAv(as(s, 'usr-office'), { containerId: c.id, reason: 'Hãng cho cấp nguyên trạng' });
    const after = s.containers.find((x) => x.id === c.id)!;
    expect(after.needsRepair).toBe(false);
    expect(s.workOrders.filter((w) => w.masterDossierCode === c.masterDossierCode && w.category === 'REPAIR').every((w) => w.workStatus === 'CANCELLED')).toBe(true);
    s = release(s, 'MSKU1234567');
    expect(s.gateOutOrders[0].containerNo).toBe('MSKU1234567');
  });

  it('Cont bị khóa: không cấp được; mở khóa xong cấp được; hồ sơ ghi đủ khóa / mở khóa', async () => {
    const dh = await import('../src/services/dossierHistory');
    let { state: s } = gateInTts(createInitialState(), 'MSKU7654321');
    s = placeInYard(s, 'MSKU7654321');
    s = toggleContainerHold(as(s, 'usr-office'), { containerNo: 'MSKU7654321', hold: true, reason: 'CHỜ HÃNG' });
    expect(() => release(s, 'MSKU7654321')).toThrow();
    s = toggleContainerHold(as(s, 'usr-office'), { containerNo: 'MSKU7654321', hold: false, reason: 'HÃNG OK' });
    s = release(s, 'MSKU7654321');
    const c = s.containers.find((x) => x.containerNo === 'MSKU7654321' && x.status !== 'GATED_OUT')!;
    const tasks = dh.dossierHistory(s, dh.resolveDossier(s, c.masterDossierCode)!).rows.map((r) => r.task);
    expect(tasks).toEqual(expect.arrayContaining(['Khóa container', 'Mở khóa container']));
  });

  it('Đảo chuyển + sửa vị trí đều có dòng trong hồ sơ (vị trí cũ → mới, người làm)', async () => {
    const dh = await import('../src/services/dossierHistory');
    let { state: s } = gateInTts(createInitialState(), 'MSKU7654321');
    s = placeInYard(s, 'MSKU7654321', { blockCode: 'BLOCK-B' });
    const c0 = s.containers.find((x) => x.containerNo === 'MSKU7654321' && x.status !== 'GATED_OUT')!;
    s = shiftContainer(as(s, 'usr-forklift'), { containerId: c0.id, blockCode: 'BLOCK-A', bay: '01', row: '01', tier: '01', note: 'Dồn bãi' });
    const c = c0;
    const rows = dh.dossierHistory(s, dh.resolveDossier(s, c.masterDossierCode)!).rows.filter((r) => r.dept === 'Xe nâng');
    expect(rows.length).toBeGreaterThanOrEqual(2);
    const shift = rows[rows.length - 1];
    expect(shift.location?.to).toBeTruthy();
    expect(shift.staff).not.toBe('-');
  });
});

describe('Người dùng 2026-12-06: cont vừa cấp ra phát hiện hư khi Giám định chụp Hạ vỏ lại; đổi cont chỉ chọn AV', () => {
  it('Gộp vào hồ sơ cũ → DAMAGE + PHÁT SINH CẤP VỎ → chặn trả chứng từ → đổi cont (lý do hư) → cont cũ về hạ lại', async () => {
    const m = await import('../src/services/stockReinspection');
    const ops = await import('../src/services/depotOperations');
    const route = await import('../src/services/driverRoute');
    let { state: s } = gateInTts(createInitialState(), 'MSKU7654321');
    s = placeInYard(s, 'MSKU7654321');
    s = createReleaseOrder(as(s, 'usr-office'), { bookingNo: 'BK-VD-02', customerName: VIETLOG, containerNo: 'MSKU7654321', truckNo: '15H-1', driverPhone: '0987654321', feeCatalogIds: [FEE_LOLO_40HC_MSK] });
    s = confirmReleasePayment(as(s, 'usr-office'), { gateOutOrderId: s.gateOutOrders[0].id, paymentCategory: 'TTS', ttsNote: 'x' });
    s = executeGateOut(as(s, 'usr-forklift'), { containerNo: 'MSKU7654321' });
    const c = m.stockContainerFor(s, 'MSKU7654321')!;
    expect(c.status).toBe('GATED_OUT');
    const before = s.gateInOrders.length;
    s = m.reinspectStockContainer(as(s, 'usr-inspector'), { containerId: c.id, doorPhotoUrl: 'data:image/jpeg;base64,Z', conditionClass: 'DAMAGE', damageRemarks: ['Thủng sàn'], stuffingClass: 'E', manufactureYear: 2019 });
    expect(s.gateInOrders.length).toBe(before);
    expect(s.containers.find((x) => x.id === c.id)).toMatchObject({ conditionClass: 'DAMAGE', releaseDamage: true });
    const go = s.gateOutOrders[0];
    const ticket = s.k80Tickets.find((t) => t.operationMode === 'CAP_VO' && t.outDossierCode === go.gateOutCode)!;
    expect(() => route.confirmDocumentsReturn(as(s, 'usr-office'), { scannedQrCode: ticket.qrCode })).toThrow(/HƯ HỎNG/);
    const cands = ops.swapCandidates(s, go.id);
    expect(cands.every((x) => x.conditionClass === 'AV')).toBe(true);
    if (cands.length) {
      s = ops.swapGateOutContainer(as(s, 'usr-office'), { gateOutOrderId: go.id, reason: 'DAMAGE', newContainerNo: cands[0].containerNo, note: '' });
      expect(s.gateOutOrders[0].containerNo).toBe(cands[0].containerNo);
    }
    // cont không vừa cấp ra (đã trả chứng từ / không có lệnh) → không gộp
    expect(m.stockContainerFor(s, 'TCLU0000001')).toBeUndefined();
  });
});

// DEC-223: Giám định Hạ vỏ gõ số cont thuộc danh sách NHẬP TÀU chưa giám định → chuyển sang Nhập tàu, không tạo HV-
import { createVesselList as createVesselList223, pendingVesselImportFor } from '../src/services/vessel';
describe('DEC-223: Hạ vỏ nhận cont Nhập tàu', () => {
  const setup = () => createVesselList223(as(createInitialState(), 'usr-office'), {
    mode: 'NHAP_TAU', vesselName: 'Ever Gentle', plannedAt: new Date().toISOString(), truckNos: ['15C-111.11'], shippingLineCode: 'MAERSK',
    importItems: [{ containerNo: 'TCLU1234567', size: '40', type: 'HC' }],
  }).state;

  it('Tìm thấy cont trong danh sách Nhập tàu đang mở', () => {
    const s = setup();
    const hit = pendingVesselImportFor(s, 'tclu1234567');
    expect(hit?.list.vesselName.toUpperCase()).toBe('EVER GENTLE');
    expect(hit?.item.containerNo).toBe('TCLU1234567');
    expect(pendingVesselImportFor(s, 'MSKU7654321')).toBeUndefined();
    expect(pendingVesselImportFor(s, 'TCLU12')).toBeUndefined();
  });

  it('Không tạo hồ sơ Hạ vỏ cho cont Nhập tàu; cont khác vẫn Hạ vỏ bình thường', () => {
    const s = setup();
    expect(() => fieldStep(s, { initialContainerHint: 'TCLU1234567' })).toThrow(/NHẬP TÀU/);
    expect(fieldStep(s, { initialContainerHint: 'MSKU7654321' }).gateInOrders.length).toBe(s.gateInOrders.length + 1);
  });
});

// DEC-224: Giám định NHẬP TÀU y hệt Hạ vỏ — hãng tàu đổi được, ảnh cửa bắt buộc, GIÁM ĐỊNH SAU → kệ → giám định bổ sung ghi vào danh sách tàu
import { inspectVesselImportItem as inspectNT224 } from '../src/services/vessel';
describe('DEC-224: Giám định Nhập tàu như Hạ vỏ', () => {
  const setup = () => createVesselList223(as(createInitialState(), 'usr-office'), {
    mode: 'NHAP_TAU', vesselName: 'Ever Gentle', plannedAt: new Date().toISOString(), truckNos: ['15C-111.11'], shippingLineCode: 'MAERSK',
    importItems: [{ containerNo: 'TCLU1234567', size: '40', type: 'HC' }],
  }).state;
  const base = (s: DepotState) => {
    const l = s.vesselLists[0];
    return { listId: l.id, itemId: l.items[0].id, actualContainerNo: 'TCLU1234567', truckNo: '15C-111.11', cleaningItems: ['KHÔNG VỆ SINH'] };
  };

  it('Bắt buộc ảnh cửa; hãng tàu phải có trong Danh mục', () => {
    const s = setup();
    expect(() => inspectNT224(as(s, 'usr-inspector'), { ...base(s), conditionClass: 'AV', stuffingClass: 'E', manufactureYear: 2019 })).toThrow(/ảnh cửa/);
    expect(() => inspectNT224(as(s, 'usr-inspector'), { ...base(s), conditionClass: 'AV', stuffingClass: 'E', manufactureYear: 2019, doorPhotoUrl: 'data:x', shippingLineCode: 'KHONG-CO' })).toThrow(/HÃNG TÀU/);
  });

  it('GIÁM ĐỊNH SAU: không cần Đóng hàng / AGE, cont đi hạ kệ; giám định trên kệ ghi vào dòng Nhập tàu', () => {
    const s0 = setup();
    let s = inspectNT224(as(s0, 'usr-inspector'), { ...base(s0), conditionClass: 'W-SURVEY', doorPhotoUrl: 'data:x' });
    const it = s.vesselLists[0].items[0];
    expect(it.status).toBe('INSPECTED');
    expect(it.doorPhotoUrl).toBe('data:x');
    const c = s.containers.find((x) => x.id === it.containerId)!;
    expect(c.conditionClass).toBe('W-SURVEY');
    expect(c.forkliftShiftTask).toBe('HA_KE_GIAM_DINH');
    expect(pendingRackInspections(s).some((x) => x.id === c.id)).toBe(true);
    s = { ...s, containers: s.containers.map((x) => (x.id === c.id ? { ...x, status: 'IN_YARD' as const, currentBlock: 'BLOCK-A' } : x)) }; // giả lập Xe nâng đã hạ kệ
    s = completeRackInspection(as(s, 'usr-inspector'), { containerId: c.id, conditionClass: 'AV', stuffingClass: 'E', manufactureYear: 2020 });
    const after = s.vesselLists[0].items[0];
    expect(after.conditionClass).toBe('AV');
    expect(after.manufactureYear).toBe(2020);
  });
});

// DEC-225: Giám định Nhập tàu — SIZE mặc định theo danh sách tàu, sửa được theo thực tế
describe('DEC-225: Nhập tàu sửa SIZE thực tế', () => {
  it('Size thực tế ghi vào cont + dòng danh sách; size ngoài Danh mục bị chặn', () => {
    const s0 = createVesselList223(as(createInitialState(), 'usr-office'), {
      mode: 'NHAP_TAU', vesselName: 'Ever Gentle', plannedAt: new Date().toISOString(), truckNos: ['15C-111.11'], shippingLineCode: 'MAERSK',
      importItems: [{ containerNo: 'TCLU1234567', size: '20', type: 'DC' }],
    }).state;
    const l = s0.vesselLists[0];
    const input = { listId: l.id, itemId: l.items[0].id, actualContainerNo: 'TCLU1234567', truckNo: '15C-111.11', conditionClass: 'W-SURVEY' as const, cleaningItems: ['KHÔNG VỆ SINH'], doorPhotoUrl: 'data:x' };
    expect(() => inspectNT224(as(s0, 'usr-inspector'), { ...input, size: '99' })).toThrow(/SIZE CONT/);
    const s = inspectNT224(as(s0, 'usr-inspector'), { ...input, size: '40' });
    const it = s.vesselLists[0].items[0];
    expect(it.size).toBe('40');
    expect(s.containers.find((c) => c.id === it.containerId)!.size).toBe('40');
  });
});

describe('2026-12-08: Danh mục Vị trí — sửa cấu hình; Demo dùng vị trí + tài khoản thật', () => {
  it('Admin sửa tên / số dãy / kệ giám định; Row / Tier luôn 0 (DEC-238); mã không đổi; nhân viên khác bị chặn', async () => {
    const { updateYardBlockCatalogItem } = await import('../src/services/depotOperations');
    let s = as(createInitialState(), 'usr-admin');
    expect(() => updateYardBlockCatalogItem(as(s, 'usr-office'), { blockCode: 'BLOCK-B', maxBay: 5 })).toThrow(/ADMIN/);
    expect(() => updateYardBlockCatalogItem(s, { blockCode: 'BLOCK-ZZ' })).toThrow(/Không tìm thấy/);
    expect(() => updateYardBlockCatalogItem(s, { blockCode: 'BLOCK-B', maxBay: 1.5 })).toThrow(/số nguyên/);
    s = updateYardBlockCatalogItem(s, { blockCode: 'BLOCK-B', blockName: 'Khu B mới', maxBay: 5, maxRow: 2, maxTier: 3, isInspectionRack: true });
    expect(s.yardBlocks.find((b) => b.blockCode === 'BLOCK-B')).toMatchObject({ blockName: 'Khu B mới', maxBay: 5, maxRow: 0, maxTier: 0, isInspectionRack: true });
    expect(s.auditLogs.some((l) => l.actionCode === 'ADMIN_UPDATE_YARD_BLOCK')).toBe(true);
  });

  it('Không thu nhỏ / bỏ chiều đang có cont tồn bãi dùng tới', async () => {
    const { updateYardBlockCatalogItem } = await import('../src/services/depotOperations');
    const d = as(createDemoState(), 'usr-admin');
    const c = d.containers.find((x) => x.status === 'IN_YARD' && x.currentBlock === 'BLOCK-A' && Number(x.currentBay) >= 2)!;
    expect(() => updateYardBlockCatalogItem(d, { blockCode: 'BLOCK-A', maxBay: 1 })).toThrow(/đang có container/);
    expect(c).toBeTruthy();
    expect(updateYardBlockCatalogItem(d, { blockCode: 'BLOCK-A', maxBay: 25 }).yardBlocks.find((b) => b.blockCode === 'BLOCK-A')!.maxBay).toBe(25);
  });

  it('Demo (DEC-238): khu A → K + V × 10 dãy, GD-SAU (1) / KE-GD (5 kệ) / SUA-CHUA (4); tài khoản TCB 29356868', () => {
    const d = createDemoState();
    const ABC = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'K', 'V'].map((x) => `BLOCK-${x}`);
    expect(d.yardBlocks.map((b) => b.blockCode)).toEqual([...ABC, 'BLOCK-GD-SAU', 'BLOCK-KE-GD', 'BLOCK-SUA-CHUA']);
    for (const b of d.yardBlocks.filter((x) => ABC.includes(x.blockCode))) expect(b).toMatchObject({ maxBay: 10, maxRow: 0, maxTier: 0 });
    expect(d.yardBlocks.filter((b) => b.isInspectionRack).map((b) => [b.blockCode, b.maxBay])).toEqual([['BLOCK-GD-SAU', 1], ['BLOCK-KE-GD', 5]]);
    expect(d.yardBlocks.find((b) => b.blockCode === 'BLOCK-SUA-CHUA')!.maxBay).toBe(4);
    // tồn vỏ Demo: vị trí mới Khu - Dãy (không còn Row / Tier)
    expect(d.containers.filter((c) => c.status !== 'GATED_OUT' && c.currentBlock).every((c) => !c.currentRow && !c.currentTier)).toBe(true);
    expect(d.companyProfile).toMatchObject({ bankBin: '970407', bankAccountNo: '29356868', bankAccountName: 'VND-TGTT-CTCP MATRAN' });
    const used = new Set(d.containers.filter((c) => c.status !== 'GATED_OUT' && c.currentBlock).map((c) => c.currentBlock));
    for (const b of used) expect(d.yardBlocks.map((x) => x.blockCode)).toContain(b);
  });
});

describe('DEC-226 (bổ sung): Vị trí có mã tự sinh V1001…; Mã Vị trí sửa được', () => {
  it('Cấp mã V1001… không trùng; đổi Mã Vị trí → cont đang đứng + K80 theo mã mới; trùng mã bị chặn', async () => {
    const { addYardBlockCatalogItem, updateYardBlockCatalogItem } = await import('../src/services/depotOperations');
    let d = as(createDemoState(), 'usr-admin');
    expect(d.yardBlocks.map((b) => b.catalogCode)).toEqual(Array.from({ length: 14 }, (_, i) => `V${1001 + i}`));
    d = addYardBlockCatalogItem(d, { blockCode: 'X' });
    expect(d.yardBlocks.find((b) => b.blockCode === 'BLOCK-X')!.catalogCode).toBe('V1015');
    expect(() => updateYardBlockCatalogItem(d, { blockCode: 'BLOCK-A', newBlockCode: 'X', maxBay: 20, maxRow: 6, maxTier: 5 })).toThrow(/đã tồn tại/);
    expect(() => updateYardBlockCatalogItem(d, { blockCode: 'BLOCK-A', newBlockCode: 'A V!', maxBay: 20, maxRow: 6, maxTier: 5 })).toThrow(/chữ, số/);
    const inAv = d.containers.filter((c) => c.status !== 'GATED_OUT' && c.currentBlock === 'BLOCK-A').length;
    expect(inAv).toBeGreaterThan(0);
    const s = updateYardBlockCatalogItem(d, { blockCode: 'BLOCK-A', newBlockCode: 'AV1', maxBay: 20, maxRow: 6, maxTier: 5 });
    const b = s.yardBlocks.find((x) => x.catalogCode === 'V1001')!;
    expect(b.blockCode).toBe('BLOCK-AV1');
    expect(s.containers.filter((c) => c.status !== 'GATED_OUT' && c.currentBlock === 'BLOCK-AV1').length).toBe(inAv);
    expect(s.containers.some((c) => c.currentBlock === 'BLOCK-A')).toBe(false);
    expect(s.k80Tickets.some((t) => t.targetBlock === 'BLOCK-A')).toBe(false);
    expect(() => updateYardBlockCatalogItem(as(s, 'usr-office'), { blockCode: 'BLOCK-AV1', newBlockCode: 'AV' })).toThrow(/ADMIN/);
  });
});

describe('DEC-227: Import TỒN VỎ ĐẦU KỲ', () => {
  const grid = (rows: string[][]) => [['Số container', 'Size', 'Type', 'Hãng tàu', 'Ngày vào bãi', 'Trạng thái', 'AGE', 'Phân loại', 'Booking / số lệnh hạ', 'Ghi chú giám định'], ...rows];
  const cno = async (owner: string, serial: string) => {
    const { checkDigit } = await import('../src/services/containerOcr');
    return `${owner}${serial}${checkDigit(owner + serial)}`;
  };
  it('Xem trước báo lỗi từng dòng; Admin ghi tất cả hoặc không → TRONG BÃI, vị trí trống, mã HV- theo ngày vào bãi, không K80 / việc chờ', async () => {
    const { parseOpeningStockGrid, importOpeningStock } = await import('../src/services/openingStock');
    const d = as(createDemoState(), 'usr-admin');
    const a = await cno('ZZZU', '100001');
    const b = await cno('ZZZU', '100002');
    const p = parseOpeningStockGrid(d, grid([
      [a, '40', 'HC', 'MSK', '15/11/2026 08:30:00', 'AV', '2015', '', 'BK123', 'Móp cửa'],
      [b, '20', 'DC', 'MSK', '01/10/2026 07:00:00', 'damage', '', '', '', ''],
      [a, '40', 'HC', 'MSK', '15/11/2026 08:30:00', 'AV', '', '', '', ''],
      ['ZZZU1000010', '40', 'HC', 'MSK', '15/11/2026 08:30:00', 'AV', '', '', '', ''],
      [await cno('ZZZU', '100003'), '40', 'XX', 'MSK', '15/11/2026 08:30:00', 'AV', '', '', '', ''],
      [await cno('ZZZU', '100004'), '40', 'HC', 'ABC', '15/11/2026', 'AV', '', '', '', ''],
      [await cno('ZZZU', '100005'), '40', 'HC', 'MSK', '15/11/2099 08:00:00', 'AV', '', '', '', ''],
      [await cno('ZZZU', '100006'), '40', 'HC', 'MSK', '15/11/2026 08:00:00', 'OK', '', '', '', ''],
      [await cno('ZZZU', '100007'), '40', 'HC', 'MSK', '15/11/2026 08:00:00', 'AV', '1900', '', '', ''],
      [await cno('ZZZU', '100008'), '40', 'HC', 'MSK', '15/11/2026 08:00:00', 'AV', '', 'ZZ', '', ''],
    ]), new Date(2026, 11, 8));
    expect(p.rows.map((r) => r.containerNo)).toEqual([a, b]);
    expect(p.errors.map((e) => e.row)).toEqual([4, 5, 6, 7, 8, 9, 10, 11]);
    expect(p.errors.map((e) => e.message).join('|')).toMatch(/trùng.*chữ số kiểm tra.*Type.*Hãng tàu.*sau thời điểm.*AV hoặc DAMAGE.*AGE.*Phân loại/);

    expect(() => importOpeningStock(as(d, 'usr-office'), p.rows)).toThrow(/ADMIN/);
    const bad = { ...p.rows[1], size: 'XX' };
    expect(() => importOpeningStock(d, [p.rows[0], bad])).toThrow(/Dòng 2/);
    const s = importOpeningStock(d, p.rows, new Date(2026, 11, 8));
    const ca = s.containers.find((c) => c.containerNo === a)!;
    const cb = s.containers.find((c) => c.containerNo === b)!;
    expect(ca).toMatchObject({ status: 'IN_YARD', currentBlock: null, openingStock: true, manufactureYear: 2015, inspectionNote: 'Móp cửa', needsCleaning: false, needsQuotation: false, isPaid: false });
    expect(cb).toMatchObject({ conditionClass: 'DAMAGE', manufactureYear: undefined, needsQuotation: false });
    expect(ca.masterDossierCode).toMatch(/^HV-261115-\d{3}$/);
    expect(cb.masterDossierCode).toMatch(/^HV-261001-\d{3}$/);
    expect(s.gateInOrders.find((o) => o.masterDossierCode === ca.masterDossierCode)).toMatchObject({ openingStock: true, status: 'GATE_IN_OK', orderDocNo: 'BK123' });
    expect(s.k80Tickets.length).toBe(d.k80Tickets.length);
    expect(s.workOrders.length).toBe(d.workOrders.length);
    expect(s.vouchers.length).toBe(d.vouchers.length);
    expect(() => importOpeningStock(s, p.rows)).toThrow(/đang có trong bãi/);
    // 2026-12-14: hồ sơ cont tồn đầu chỉ 1 dòng "Tồn đầu kỳ" — không giám định / văn phòng hạ vỏ, không chờ trả chứng từ hạ vỏ
    const { dossierHistory, resolveDossier } = await import('../src/services/dossierHistory');
    const h = dossierHistory(s, resolveDossier(s, ca.masterDossierCode)!);
    const ops = h.rows.map((r) => r.operation);
    expect(ops).toContain('Văn phòng — Tồn đầu kỳ');
    expect(ops.some((o) => /Giám định — Hạ vỏ|Văn phòng — Hạ vỏ|GATE IN OK/.test(o))).toBe(false);
    expect(h.pending).toEqual([]);
  });
  it('Sửa AGE ở Tồn vỏ: chỉ cont tồn đầu kỳ, Văn phòng / Quản lý, năm hợp lệ', async () => {
    const { parseOpeningStockGrid, importOpeningStock, updateOpeningStockAge } = await import('../src/services/openingStock');
    const d = as(createDemoState(), 'usr-admin');
    const a = await cno('ZZZU', '100001');
    const s = as(importOpeningStock(d, parseOpeningStockGrid(d, grid([[a, '40', 'HC', 'MSK', '15/11/2026 08:30:00', 'AV', '', '', '', '']])).rows), 'usr-office');
    const c = s.containers.find((x) => x.containerNo === a)!;
    expect(updateOpeningStockAge(s, { containerId: c.id, manufactureYear: 2018 }).containers.find((x) => x.id === c.id)!.manufactureYear).toBe(2018);
    expect(() => updateOpeningStockAge(s, { containerId: c.id, manufactureYear: 1970 })).toThrow(/AGE/);
    const other = s.containers.find((x) => x.status !== 'GATED_OUT' && !x.openingStock)!;
    expect(() => updateOpeningStockAge(s, { containerId: other.id, manufactureYear: 2018 })).toThrow(/TỒN ĐẦU KỲ/);
    expect(() => updateOpeningStockAge(as(s, 'usr-forklift'), { containerId: c.id, manufactureYear: 2018 })).toThrow();
  });
});

describe('DEC-227: cont tồn đầu kỳ chưa có vị trí được xếp ô bằng Sửa vị trí', () => {
  it('Văn phòng Sửa vị trí cont tồn đầu kỳ (chưa có block) → có vị trí; cont thường chưa có vị trí vẫn bị chặn', async () => {
    const { parseOpeningStockGrid, importOpeningStock } = await import('../src/services/openingStock');
    const { correctContainerLocation } = await import('../src/services/depotOperations');
    const { checkDigit } = await import('../src/services/containerOcr');
    const no = `ZZZU100009${checkDigit('ZZZU100009')}`;
    const d = as(createDemoState(), 'usr-admin');
    const s = as(importOpeningStock(d, parseOpeningStockGrid(d, [['Số container', 'Size', 'Type', 'Hãng tàu', 'Ngày vào bãi', 'Trạng thái'], [no, '40', 'HC', 'MSK', '15/11/2026 08:30:00', 'AV']]).rows), 'usr-office');
    const c = s.containers.find((x) => x.containerNo === no)!;
    const free = ['05', '', '']; // DEC-238: Khu - Dãy, chung dãy được
    const t = correctContainerLocation(s, { containerId: c.id, blockCode: 'BLOCK-A', bay: free[0], row: free[1], tier: free[2] });
    expect(t.containers.find((x) => x.id === c.id)!.currentBlock).toBe('BLOCK-A');
    const plain = { ...c, id: 'x-plain', openingStock: undefined, containerNo: 'ZZZU0000000' };
    expect(() => correctContainerLocation({ ...s, containers: [plain, ...s.containers] }, { containerId: 'x-plain', blockCode: 'BLOCK-A', bay: free[0], row: free[1], tier: free[2] })).toThrow(/chưa có vị trí/);
  });
});

describe('DEC-227: Xe nâng Đảo chuyển xếp ô cont tồn đầu kỳ chưa có vị trí', () => {
  it('shiftContainer nhận cont tồn đầu kỳ chưa có block → có vị trí + lịch sử ĐẢO CHUYỂN', async () => {
    const { parseOpeningStockGrid, importOpeningStock } = await import('../src/services/openingStock');
    const { shiftContainer } = await import('../src/services/depotOperations');
    const { checkDigit } = await import('../src/services/containerOcr');
    const no = `ZZZU100011${checkDigit('ZZZU100011')}`;
    const d = as(createDemoState(), 'usr-admin');
    const s = as(importOpeningStock(d, parseOpeningStockGrid(d, [['Số container', 'Size', 'Type', 'Hãng tàu', 'Ngày vào bãi', 'Trạng thái'], [no, '40', 'HC', 'MSK', '15/11/2026 08:30:00', 'AV']]).rows), 'usr-forklift');
    const c = s.containers.find((x) => x.containerNo === no)!;
    const t = shiftContainer(s, { containerId: c.id, blockCode: 'BLOCK-SUA-CHUA', bay: '04' });
    expect(t.containers.find((x) => x.id === c.id)).toMatchObject({ currentBlock: 'BLOCK-SUA-CHUA', currentBay: '04' });
    expect(t.locationHistory.some((h) => h.masterDossierCode === c.masterDossierCode && h.actionType === 'YARD_SHIFT')).toBe(true);
  });
});

describe('DEC-227: Báo cáo Hạ vỏ gắn nhãn TỒN ĐẦU KỲ', () => {
  it('Excel Hạ vỏ ghi TỒN ĐẦU KỲ ở cột Trạng thái hồ sơ', async () => {
    const { parseOpeningStockGrid, importOpeningStock } = await import('../src/services/openingStock');
    const { checkDigit } = await import('../src/services/containerOcr');
    const no = `ZZZU100012${checkDigit('ZZZU100012')}`;
    const d = as(createDemoState(), 'usr-admin');
    const s = importOpeningStock(d, parseOpeningStockGrid(d, [['Số container', 'Size', 'Type', 'Hãng tàu', 'Ngày vào bãi', 'Trạng thái'], [no, '40', 'HC', 'MSK', '15/11/2026 08:30:00', 'AV']]).rows);
    const o = s.gateInOrders.find((g) => g.containerNo === no)!;
    const sheet = gateInSheetOf('HẠ VỎ', [o], s);
    expect(sheet.rows[0][sheet.columns.indexOf('TRẠNG THÁI HỒ SƠ')]).toBe('TỒN ĐẦU KỲ');
  });
});

describe('DEC-229: Hủy lệnh Cấp vỏ / hồ sơ Hạ vỏ đã thanh toán + phiếu hoàn PHT-', () => {
  const load = async () => ({ ...(await import('../src/services/cancellation')), d: as(createDemoState(), 'usr-office') });
  const voucherOf = (s: DepotState, id?: string) => s.vouchers.find((v) => v.id === id)!;

  it('Cấp vỏ TT đã OUT chưa trả chứng từ → PHT- hoàn toàn bộ, phiếu thu ĐÃ HOÀN, cont chờ Xe nâng hạ lại', async () => {
    const { cancelReleaseOrder, d } = await load();
    const o = d.gateOutOrders.find((x) => x.status === 'GATE_OUT_OK' && !x.documentsReturnedAt && voucherOf(d, x.voucherId).paymentCategory === 'TTTT')!;
    const v = voucherOf(d, o.voucherId);
    const s = cancelReleaseOrder(d, { gateOutOrderId: o.id, reason: 'Khách hủy chuyến' });
    expect(s.gateOutOrders.find((x) => x.id === o.id)).toMatchObject({ status: 'CANCELLED', cancelReason: 'Khách hủy chuyến' });
    expect(voucherOf(s, o.voucherId).status).toBe('REFUNDED');
    const slip = s.refunds![0];
    expect(slip.refundNo).toMatch(/^PHT-\d{6}-\d{4}$/);
    expect(slip).toMatchObject({ amount: v.amount, dossierCode: o.gateOutCode, containerNo: o.containerNo });
    expect(s.paymentReceipts.find((r) => r.voucherId === v.id)?.refundNo).toBe(slip.refundNo);
    const c = s.containers.find((x) => x.containerNo === o.containerNo && x.masterDossierCode === o.masterDossierCode)!;
    expect(c).toMatchObject({ status: 'WAITING_PLACEMENT', outDossierCode: undefined });
    expect(c.swapReturn?.reason).toBe('CANCEL');
    expect(() => cancelReleaseOrder(s, { gateOutOrderId: o.id, reason: 'x' })).toThrow(/đã hủy/);
  });

  it('Cấp vỏ TTS chưa nâng → hủy công nợ, cont về TRONG BÃI; TTR → cộng lại phiếu trả trước', async () => {
    const { cancelReleaseOrder, d } = await load();
    const o = d.gateOutOrders.find((x) => x.status === 'PENDING_FORKLIFT' && voucherOf(d, x.voucherId).status === 'DEFERRED')!;
    const s = cancelReleaseOrder(d, { gateOutOrderId: o.id, reason: 'Hãng đổi booking' });
    expect(voucherOf(s, o.voucherId).status).toBe('CANCELLED');
    expect(s.containers.find((x) => x.containerNo === o.containerNo && x.status !== 'GATED_OUT')?.status).toBe('IN_YARD');
    expect(s.refunds || []).toHaveLength(0);
    // TTR: gắn chứng từ vào phiếu trả trước đang có số dư (dựng dữ liệu thử)
    const m = d.masterReceipts.find((x) => x.status === 'ACTIVE')!;
    const ttr = { ...d, vouchers: d.vouchers.map((x) => (x.id === o.voucherId ? { ...x, status: 'CONFIRMED' as const, paymentCategory: 'TTT' as const, masterReceiptCode: m.receiptCode } : x)) };
    const t = cancelReleaseOrder(ttr, { gateOutOrderId: o.id, reason: 'Hãng đổi booking' });
    const v = voucherOf(t, o.voucherId);
    expect(v.status).toBe('REFUNDED');
    expect(t.masterReceipts.find((x) => x.id === m.id)!.remainingAmount).toBe(m.remainingAmount + v.amount);
    expect(t.receiptDeductions[0]).toMatchObject({ voucherNo: v.voucherNo, deductedAmount: -v.amount });
  });

  it('Từ chối: thiếu lý do, sai quyền, đã trả chứng từ', async () => {
    const { cancelReleaseOrder, d } = await load();
    const o = d.gateOutOrders.find((x) => x.status === 'GATE_OUT_OK' && !x.documentsReturnedAt)!;
    expect(() => cancelReleaseOrder(d, { gateOutOrderId: o.id, reason: ' ' })).toThrow(/lý do/);
    expect(() => cancelReleaseOrder(as(d, 'usr-forklift'), { gateOutOrderId: o.id, reason: 'x' })).toThrow();
    const done = { ...d, gateOutOrders: d.gateOutOrders.map((x) => (x.id === o.id ? { ...x, documentsReturnedAt: new Date().toISOString() } : x)) };
    expect(() => cancelReleaseOrder(done, { gateOutOrderId: o.id, reason: 'x' })).toThrow(/trả chứng từ/);
  });

  it('Hạ vỏ đã GATE IN OK chưa hạ bãi → hủy + PHT-, cont ra khỏi hàng chờ; đã hạ bãi → chặn', async () => {
    const { cancelGateIn, canCancelGateIn, d } = await load();
    const waiting = d.gateInOrders.find((o) => canCancelGateIn(d, o) && voucherOf(d, o.voucherId)?.paymentCategory === 'TTTT')!;
    const s = cancelGateIn(d, { gateInId: waiting.id, reason: 'Khách hạ nhầm depot' });
    expect(s.gateInOrders.find((o) => o.id === waiting.id)).toMatchObject({ status: 'CANCELLED', cancelReason: 'Khách hạ nhầm depot' });
    expect(s.refunds![0]).toMatchObject({ dossierCode: waiting.masterDossierCode, containerNo: waiting.containerNo });
    expect(s.containers.some((c) => c.masterDossierCode === waiting.masterDossierCode && c.status !== 'GATED_OUT')).toBe(false);
    const placed = d.gateInOrders.find((o) => o.status === 'GATE_IN_OK' && d.containers.some((c) => c.masterDossierCode === o.masterDossierCode && c.status === 'IN_YARD'))!;
    expect(() => cancelGateIn(d, { gateInId: placed.id, reason: 'x' })).toThrow(/đã được Xe nâng hạ bãi/);
    expect(() => cancelGateIn(as(d, 'usr-inspector'), { gateInId: waiting.id, reason: 'x' })).toThrow();
  });
});

describe('DEC-231: Sửa sai hồ sơ Hạ vỏ đã GATE IN OK / lệnh Cấp vỏ', () => {
  it('Hạ vỏ: sửa khách / số xe / SĐT / số lệnh → hồ sơ + cont + K80 đổi theo, nhật ký cũ → mới; từ chối thiếu lý do / không đổi / sai quyền', async () => {
    const { correctGateInInfo } = await import('../src/services/correction');
    const d = as(createDemoState(), 'usr-office');
    const o = d.gateInOrders.find((x) => x.status === 'GATE_IN_OK' && d.containers.some((c) => c.masterDossierCode === x.masterDossierCode && c.status === 'IN_YARD'))!;
    const s = correctGateInInfo(d, { gateInId: o.id, customerRep: 'KHÁCH SỬA', truckNo: '51c-99999', driverPhone: '0901 234 567', orderDocNo: 'LENH-2', reason: 'Gõ nhầm' });
    expect(s.gateInOrders.find((x) => x.id === o.id)).toMatchObject({ customerRep: 'KHÁCH SỬA', truckNo: '51C-99999', driverPhone: '0901234567', orderDocNo: 'LENH-2' });
    const c = s.containers.find((x) => x.masterDossierCode === o.masterDossierCode && x.status !== 'GATED_OUT')!;
    expect(c).toMatchObject({ customerRep: 'KHÁCH SỬA', truckNo: '51C-99999' });
    expect(c.yardEvents?.at(-1)?.detail).toMatch(/Khách hàng: .* → KHÁCH SỬA.*Lý do: Gõ nhầm/);
    expect(s.auditLogs[0].actionCode).toBe('GATE_IN_CORRECTED');
    expect(() => correctGateInInfo(d, { gateInId: o.id, truckNo: 'X', reason: ' ' })).toThrow(/lý do/);
    expect(() => correctGateInInfo(s, { gateInId: o.id, customerRep: 'KHÁCH SỬA', reason: 'x' })).toThrow(/Không có thông tin/);
    expect(() => correctGateInInfo(d, { gateInId: o.id, driverPhone: '12', reason: 'x' })).toThrow();
    expect(() => correctGateInInfo(as(d, 'usr-forklift'), { gateInId: o.id, truckNo: 'X', reason: 'x' })).toThrow();
  });
  it('Cấp vỏ: sửa khách nhận / số xe / SĐT → lệnh + K80 + cont phân bổ đổi theo; lệnh đã hủy bị chặn', async () => {
    const { correctReleaseOrderInfo } = await import('../src/services/correction');
    const { cancelReleaseOrder } = await import('../src/services/cancellation');
    const d = as(createDemoState(), 'usr-office');
    const o = d.gateOutOrders.find((x) => x.status === 'PENDING_FORKLIFT')!;
    const s = correctReleaseOrderInfo(d, { gateOutOrderId: o.id, receiverRep: 'KH NHẬN MỚI', truckNo: '29h-12345', reason: 'Đổi xe' });
    expect(s.gateOutOrders.find((x) => x.id === o.id)).toMatchObject({ receiverRep: 'KH NHẬN MỚI', truckNo: '29H-12345' });
    expect(s.containers.find((c) => c.outDossierCode === o.gateOutCode)?.allocatedTruckNo).toBe('29H-12345');
    expect(s.k80Tickets.filter((t) => t.outDossierCode === o.gateOutCode).every((t) => t.truckNo === '29H-12345')).toBe(true);
    expect(() => correctReleaseOrderInfo(d, { gateOutOrderId: o.id, truckNo: ' ', reason: 'x' })).toThrow(/Số xe/);
    const cx = cancelReleaseOrder(d, { gateOutOrderId: o.id, reason: 'hủy' });
    expect(() => correctReleaseOrderInfo(cx, { gateOutOrderId: o.id, truckNo: '1', reason: 'x' })).toThrow(/đã hủy/);
  });
});

describe('DEC-230: Báo cáo công nợ TTS + đối soát tiền', () => {
  it('Công nợ: chỉ lượt TTS trong khoảng ngày, gộp theo khách; lượt TTS bị hủy (DEC-229) ra khỏi báo cáo', async () => {
    const { debtReport, debtSheets, DEBT_COLUMNS } = await import('../src/services/finance');
    const { cancelReleaseOrder } = await import('../src/services/cancellation');
    const d = as(createDemoState(), 'usr-office');
    const all = { dateFrom: '01/01/2000 00:00:00', dateTo: '31/12/2099 23:59:59' };
    const r = debtReport(d, all);
    const deferred = d.vouchers.filter((v) => v.status === 'DEFERRED');
    expect(r.rows).toHaveLength(deferred.length);
    expect(r.total).toBe(deferred.reduce((s, v) => s + v.amount, 0));
    expect(r.byPayer.reduce((s, g) => s + g.count, 0)).toBe(r.rows.length);
    expect(debtSheets(r)[0].columns).toEqual(DEBT_COLUMNS);
    expect(debtReport(d, { dateFrom: '01/01/2000 00:00:00', dateTo: '02/01/2000 00:00:00' }).rows).toHaveLength(0);
    const o = d.gateOutOrders.find((x) => x.status === 'PENDING_FORKLIFT' && d.vouchers.find((v) => v.id === x.voucherId)?.status === 'DEFERRED')!;
    expect(debtReport(cancelReleaseOrder(d, { gateOutOrderId: o.id, reason: 'hủy' }), all).rows).toHaveLength(r.rows.length - 1);
  });
  it('Đối soát: tiền mặt / chuyển khoản theo phiếu thu, trừ phiếu hoàn PHT- → thực thu', async () => {
    const { reconciliationReport, reconSheets } = await import('../src/services/finance');
    const { cancelReleaseOrder } = await import('../src/services/cancellation');
    const d = as(createDemoState(), 'usr-office');
    const all = { dateFrom: '01/01/2000 00:00:00', dateTo: '31/12/2099 23:59:59' };
    const before = reconciliationReport(d, all);
    const sum = d.paymentReceipts.reduce((s, p) => s + p.amount, 0);
    expect(before.total.cash + before.total.transfer).toBe(sum);
    const o = d.gateOutOrders.find((x) => x.status === 'GATE_OUT_OK' && !x.documentsReturnedAt && d.vouchers.find((v) => v.id === x.voucherId)?.paymentCategory === 'TTTT')!;
    const amount = d.vouchers.find((v) => v.id === o.voucherId)!.amount;
    const after = reconciliationReport(cancelReleaseOrder(d, { gateOutOrderId: o.id, reason: 'hủy' }), all);
    expect(after.total.refund).toBe(amount);
    expect(after.total.net).toBe(before.total.net - amount);
    expect(reconSheets(after)[0].rows.at(-1)?.[0]).toBe('TỔNG');
  });
});

describe('DEC-232: EDI CODECO — tồn đầu kỳ không gửi, gate-in lại khi hủy lệnh đã OUT, không tạo file rỗng', () => {
  it('cont tồn đầu kỳ không có tin; hủy lệnh đã OUT + Xe nâng hạ lại → tin gate-in TRA_LAI; giờ không có tin → empty', async () => {
    const { codecoEvents, buildCodecoFile } = await import('../src/services/carriers/standards/codeco');
    const { MAERSK_CODECO } = await import('../src/services/carriers/maersk/config');
    const { cancelReleaseOrder } = await import('../src/services/cancellation');
    const { parseOpeningStockGrid, importOpeningStock } = await import('../src/services/openingStock');
    const { checkDigit } = await import('../src/services/containerOcr');
    const { updateContainerLocation } = await import('../src/services/depotOperations');
    const all = { from: new Date(2000, 0, 1), to: new Date(2100, 0, 1) };
    const d = as(createDemoState(), 'usr-admin');
    const no = `MSKU300001${checkDigit('MSKU300001')}`;
    const s = importOpeningStock(d, parseOpeningStockGrid(d, [['Số container', 'Size', 'Type', 'Hãng tàu', 'Ngày vào bãi', 'Trạng thái'], [no, '40', 'HC', 'MSK', '15/11/2026 08:30:00', 'AV']]).rows);
    expect(codecoEvents(s, all, MAERSK_CODECO).some((e) => e.containerNo === no)).toBe(false);
    // Hủy lệnh đã OUT → Xe nâng hạ lại → gate-in TRA_LAI
    const office = as(createDemoState(), 'usr-office');
    const o = office.gateOutOrders.find((x) => x.status === 'GATE_OUT_OK' && !x.documentsReturnedAt && office.containers.some((c) => c.containerNo === x.containerNo && c.shippingLineCode === 'MSK'))!;
    let t = cancelReleaseOrder(office, { gateOutOrderId: o.id, reason: 'hủy' });
    const c = t.containers.find((x) => x.containerNo === o.containerNo && x.status === 'WAITING_PLACEMENT')!;
    const used = new Set(t.containers.filter((x) => x.status !== 'GATED_OUT' && x.currentBlock === 'BLOCK-SUA-CHUA').map((x) => `${x.currentBay}-${x.currentRow}-${x.currentTier}`));
    const slot = ['01', '01', '01'].join('-');
    expect(used.has(slot)).toBe(false);
    t = updateContainerLocation(as(t, 'usr-forklift'), { containerNo: c.containerNo, blockCode: 'BLOCK-SUA-CHUA', bay: '01', row: '01', tier: '01', reason: '' });
    expect(codecoEvents(t, all, MAERSK_CODECO).some((e) => e.source === 'TRA_LAI' && e.containerNo === o.containerNo && e.gateIn)).toBe(true);
    expect(buildCodecoFile([], new Date(), MAERSK_CODECO).empty).toBe(true);
  });
});

describe('DEC-231 (2026-12-12): sửa hồ sơ Nhập tàu — Số xe', () => {
  it('Văn phòng sửa số xe cont NT- đã có hồ sơ → dòng tàu + cont đổi theo; thiếu lý do / sai quyền bị chặn', async () => {
    const { correctVesselImportInfo } = await import('../src/services/correction');
    const d = as(createDemoState(), 'usr-office');
    const item = (d.vesselLists || []).filter((l) => l.mode === 'NHAP_TAU').flatMap((l) => l.items).find((i) => i.dossierCode)!;
    expect(item).toBeTruthy();
    const s = correctVesselImportInfo(d, { itemId: item.id, truckNo: '15c-77777', reason: 'Gõ nhầm' });
    expect(s.vesselLists!.flatMap((l) => l.items).find((i) => i.id === item.id)?.truckNo).toBe('15C-77777');
    expect(s.containers.find((c) => c.masterDossierCode === item.dossierCode)?.truckNo).toBe('15C-77777');
    expect(() => correctVesselImportInfo(d, { itemId: item.id, truckNo: '15C-1', reason: '' })).toThrow(/lý do/);
    expect(() => correctVesselImportInfo(as(d, 'usr-inspector'), { itemId: item.id, truckNo: '15C-1', reason: 'x' })).toThrow();
  });
});

describe('2026-12-12: Phiếu thu — cột Size | Type | Hãng tàu, Khách hàng (màn + Excel)', () => {
  it('receiptContainerInfo lấy size/type + hãng theo hồ sơ HV- / CV-; Excel có SIZE/TYPE, HÃNG TÀU, KHÁCH HÀNG', async () => {
    const { receiptContainerInfo, receiptsSheet } = await import('../src/services/reports');
    const d = as(createDemoState(), 'usr-office');
    const rows = d.paymentTransactions.filter((t) => t.purpose === 'VOUCHER' && t.status === 'SUCCEEDED').map((t) => ({ transaction: t, receipt: d.paymentReceipts.find((r) => r.transactionId === t.id) }));
    expect(rows.length).toBeGreaterThan(0);
    const t = rows[0].transaction;
    const info = receiptContainerInfo(d, t);
    expect(info.size).toMatch(/^\d{2}$/);
    expect(info.type).toMatch(/^[A-Z]{2}$/);
    expect(info.line).toBe('MSK');
    const sheet = receiptsSheet(d, rows);
    expect(sheet.columns.slice(2, 6)).toEqual(['SỐ CONTAINER', 'SIZE', 'TYPE', 'HÃNG TÀU']);
    expect(sheet.columns).toContain('KHÁCH HÀNG');
    expect(sheet.columns).not.toContain('BÊN THANH TOÁN');
    expect(sheet.rows[0].slice(3, 5)).toEqual([info.size, info.type]);
  });
});

describe('2026-12-12: Xe nâng MNR LIST — hạ sửa chữa nhiều cont 1 lần', () => {
  it('đúng quyền; cont hạ được rời danh sách; cont trùng ô bị bỏ qua và báo lý do', async () => {
    const { pendingRepairPlacement, bulkPlaceRepair } = await import('../src/services/repairPlacement');
    const demo = createDemoState();
    const list = pendingRepairPlacement(demo);
    expect(list.length).toBeGreaterThan(1);
    const [a, b] = list;
    const p2 = (n: number) => String(n).padStart(2, '0');
    const blk = demo.yardBlocks.find((x) => !x.isInspectionRack && x.maxBay > 0 && x.blockCode !== a.currentBlock && x.blockCode !== b.currentBlock)!;
    const slot = { blockCode: blk.blockCode, bay: p2(blk.maxBay), row: p2(blk.maxRow), tier: p2(blk.maxTier) };
    expect(() => bulkPlaceRepair(as(demo, 'usr-cleaning'), { containerIds: [a.id], ...slot })).toThrow(/Không đủ quyền/);
    expect(() => bulkPlaceRepair(as(demo, 'usr-forklift'), { containerIds: [], ...slot })).toThrow(/Chưa chọn/);
    const res = bulkPlaceRepair(as(demo, 'usr-forklift'), { containerIds: [a.id, b.id], ...slot }); // DEC-238: cùng 1 dãy là bình thường → cả 2 hạ được
    expect(res.done).toEqual([a.containerNo, b.containerNo]);
    expect(res.skipped).toEqual([]);
    expect(pendingRepairPlacement(res.state).some((x) => x.id === a.id || x.id === b.id)).toBe(false);
  });
});

// DEC-235: GIÁM ĐỊNH SAU không bắt buộc ảnh cửa (Hạ vỏ + Nhập tàu); giám định trực tiếp vẫn bắt buộc
describe('DEC-235: Giám định sau không cần ảnh cửa', () => {
  it('Hạ vỏ: W-SURVEY lưu được không ảnh; AV không ảnh bị chặn', () => {
    const s0 = as(createInitialState(), 'usr-inspector');
    const base = { gateInType: 'CUSTOMER_RETURN' as const, shippingLineCode: 'MAERSK', doorPhotoUrl: '', cleaningItems: ['WP - QUÉT'] as never };
    expect(() => recordGateInFieldStep(s0, { ...base, conditionClass: 'AV', stuffingClass: 'E', manufactureYear: 2019 })).toThrow(/ảnh cửa/);
    const s = recordGateInFieldStep(s0, { ...base, conditionClass: 'W-SURVEY' });
    expect(s.gateInOrders[0]).toMatchObject({ conditionClass: 'W-SURVEY', doorPhotoUrl: '' });
  });
  it('Nhập tàu: W-SURVEY lưu được không ảnh', () => {
    const s0 = createVesselList223(as(createInitialState(), 'usr-office'), {
      mode: 'NHAP_TAU', vesselName: 'Ever Gentle', plannedAt: new Date().toISOString(), truckNos: ['15C-111.11'], shippingLineCode: 'MAERSK',
      importItems: [{ containerNo: 'TCLU1234567', size: '40', type: 'HC' }],
    }).state;
    const l = s0.vesselLists[0];
    const s = inspectNT224(as(s0, 'usr-inspector'), { listId: l.id, itemId: l.items[0].id, actualContainerNo: 'TCLU1234567', truckNo: '15C-111.11', cleaningItems: ['KHÔNG VỆ SINH'], conditionClass: 'W-SURVEY' });
    expect(s.vesselLists[0].items[0].status).toBe('INSPECTED');
  });
});

describe('2026-12-12: Vệ sinh hoàn tất hàng loạt (chọn nhiều cont)', () => {
  it('Đúng quyền; hoàn tất cont đang chờ; bỏ qua cont không còn chờ vệ sinh', async () => {
    const { bulkCompleteCleaning } = await import('../src/services/depotOperations');
    const base = createInitialState();
    const vs = as(base, 'usr-cleaning');
    const waiting = vs.containers.filter((c) => c.needsCleaning && c.status !== 'GATED_OUT');
    const notWaiting = vs.containers.find((c) => !c.needsCleaning && c.status !== 'GATED_OUT');
    expect(waiting.length).toBeGreaterThan(0);
    expect(() => bulkCompleteCleaning(as(base, 'usr-forklift'), { containerIds: [waiting[0].id] })).toThrow(/Không đủ quyền/);
    expect(() => bulkCompleteCleaning(vs, { containerIds: [] })).toThrow(/Chưa chọn/);
    const res = bulkCompleteCleaning(vs, { containerIds: [...waiting.map((c) => c.id), ...(notWaiting ? [notWaiting.id] : [])] });
    expect(res.done).toEqual(waiting.map((c) => c.containerNo));
    if (notWaiting) expect(res.skipped).toEqual([{ containerNo: notWaiting.containerNo, reason: 'Không còn chờ vệ sinh' }]);
    expect(res.state.containers.filter((c) => waiting.some((w) => w.id === c.id)).every((c) => !c.needsCleaning)).toBe(true);
  });
});

// DEC-236: LÁI XE — Admin gán xe (đầu kéo + rơ moóc); lái xe đăng ký cont Nhập tàu; Giám định lấy số xe đăng ký
describe('DEC-236: Lái xe đăng ký cont Nhập tàu', () => {
  const setup = async () => {
    const { addStaffUser } = await import('../src/services/depotOperations');
    const { updateDriverVehicles } = await import('../src/services/driver');
    let s = addStaffUser(as(createInitialState(), 'usr-admin'), { fullName: 'Lái Xe A', email: 'lxa@test.vn', roles: ['DRIVER'] });
    const lx = s.staffUsers.find((u) => u.email === 'lxa@test.vn')!;
    expect(() => updateDriverVehicles(as(s, 'usr-office'), { userId: lx.id, vehicles: [{ truckNo: '15C-111.11' }] })).toThrow(/Admin|quyền/);
    expect(() => updateDriverVehicles(s, { userId: lx.id, vehicles: [{ truckNo: '', trailerNo: '15R-1' }] })).toThrow(/ĐẦU KÉO/);
    s = updateDriverVehicles(s, { userId: lx.id, vehicles: [{ truckNo: '15c-111.11', trailerNo: '15R-01234' }] });
    s = createVesselList223(as(s, 'usr-office'), {
      mode: 'NHAP_TAU', vesselName: 'Ever Gentle', plannedAt: new Date().toISOString(), truckNos: ['15C-111.11', '15C-222.22'], shippingLineCode: 'MAERSK',
      importItems: [{ containerNo: 'TCLU1234567', size: '40', type: 'HC' }, { containerNo: 'TCLU7654321', size: '20', type: 'DC' }],
    }).state;
    return { s, lxId: lx.id };
  };
  it('đăng ký / hủy: đúng quyền, đúng xe của mình, 1 cont 1 xe', async () => {
    const { registerVesselImportTruck, cancelVesselImportTruck, driverOpenItems, driverRegisteredItems } = await import('../src/services/driver');
    const { s, lxId } = await setup();
    const lx = as(s, lxId);
    const l = s.vesselLists[0];
    const [a, b] = l.items;
    expect(driverOpenItems(lx)).toHaveLength(2);
    expect(() => registerVesselImportTruck(as(s, 'usr-inspector'), { listId: l.id, itemId: a.id, truckNo: '15C-111.11' })).toThrow(/Không đủ quyền/);
    expect(() => registerVesselImportTruck(lx, { listId: l.id, itemId: a.id, truckNo: '15C-222.22' })).toThrow(/không được gán/);
    const s1 = registerVesselImportTruck(lx, { listId: l.id, itemId: a.id, truckNo: '15C-111.11' });
    expect(s1.vesselLists[0].items[0].registeredTruckNo).toBe('15C-111.11');
    expect(() => registerVesselImportTruck(s1, { listId: l.id, itemId: a.id, truckNo: '15C-111.11' })).toThrow(/đã có xe/);
    expect(driverOpenItems(s1).map((x) => x.item.id)).toEqual([b.id]);
    expect(driverRegisteredItems(s1).map((x) => x.item.id)).toEqual([a.id]);
    const s2 = cancelVesselImportTruck(s1, { listId: l.id, itemId: a.id });
    expect(s2.vesselLists[0].items[0].registeredTruckNo).toBeUndefined();
  });
  it('Giám định lấy số xe đăng ký, không cần nhập; sau giám định không hủy được', async () => {
    const { registerVesselImportTruck, cancelVesselImportTruck } = await import('../src/services/driver');
    const { vesselStepInfo } = await import('../src/services/vessel');
    const { s, lxId } = await setup();
    const l = s.vesselLists[0];
    const s1 = registerVesselImportTruck(as(s, lxId), { listId: l.id, itemId: l.items[0].id, truckNo: '15C-111.11' });
    expect(vesselStepInfo(s1, 'NT_INSPECT', s1.vesselLists[0].items[0]).note).toBe('Xe 15C-111.11');
    const s2 = inspectNT224(as(s1, 'usr-inspector'), { listId: l.id, itemId: l.items[0].id, actualContainerNo: 'TCLU1234567', cleaningItems: ['KHÔNG VỆ SINH'], conditionClass: 'W-SURVEY' });
    expect(s2.vesselLists[0].items[0].truckNo).toBe('15C-111.11');
    expect(() => cancelVesselImportTruck(as(s2, lxId), { listId: l.id, itemId: l.items[0].id })).toThrow(/đã giám định/);
  });
});

// Đối chiếu file CODECO thật 202612101600.txt (2026-12-13): cấp sale PONU8241695 — EQD ++8+4, RFF+BN:<Sale code>
describe('EDI CODECO: cấp sale khớp file thật (Q-050)', () => {
  it('message cấp sale = EQD ++8+4 + RFF+BN:SALE…; cấp thường = ++2+4 + booking', async () => {
    const { buildCodecoFile } = await import('../src/services/carriers/standards/codeco');
    const { MAERSK_CODECO } = await import('../src/services/carriers/maersk/config');
    const base = { gateIn: false, size: '40', type: 'DC', isoCode: '4200', dossierCode: 'CV-1' } as const;
    const f = buildCodecoFile([
      { ...base, key: 'a', source: 'CAP_SALE', containerNo: 'PONU8241695', at: '2026-12-10T08:57:00.000Z', ref: 'SALE0053065', eqdStatus: '8' },
      { ...base, key: 'b', source: 'CAP_VO', containerNo: 'MRSU3738020', at: '2026-12-10T08:46:00.000Z', ref: 'IK0234751', eqdStatus: '2' },
    ], new Date('2026-12-10T09:00:00.000Z'), MAERSK_CODECO);
    expect(f.fileName).toBe('202612101600.txt');
    expect(f.content).toContain("EQD+CN+PONU8241695+4200:102:5++8+4'");
    expect(f.content).toContain("RFF+BN:SALE0053065'");
    expect(f.content).toContain("DTM+7:202612101557:203'");
    expect(f.content).toContain("EQD+CN+MRSU3738020+4200:102:5++2+4'");
    expect(f.content).toContain("RFF+BN:IK0234751'");
    expect(f.content).toContain("UNT+11+1'");
  });
});

// File thật 202612100600.txt (người dùng xác nhận 2026-12-13): MRKU0247442 là 40DC → 4200; các file khác 40HC → 4200
describe('EDI CODECO: mã size / type theo file thật — 20DC 2200, 40DC / 40HC 4200, 45HC 4500 (Q-047)', () => {
  it('bảng mã Maersk: 20DC 2200, 40DC 4200, 40HC 4200', async () => {
    const { codecoSizeType } = await import('../src/services/carriers/standards/codeco');
    const { MAERSK_CODECO } = await import('../src/services/carriers/maersk/config');
    expect(codecoSizeType({ size: '20', type: 'DC', isoCode: '' }, MAERSK_CODECO)).toBe('2200');
    expect(codecoSizeType({ size: '40', type: 'DC', isoCode: '' }, MAERSK_CODECO)).toBe('4200');
    expect(codecoSizeType({ size: '40', type: 'HC', isoCode: '' }, MAERSK_CODECO)).toBe('4200');
    expect(codecoSizeType({ size: '45', type: 'HC', isoCode: '' }, MAERSK_CODECO)).toBe('4500'); // CAIU5861699, file 202610141100.txt
  });
});

// DEC-240: EDI gửi hãng tàu — file đã tạo, trạng thái gửi, SFTP (không mật khẩu), tự động gửi
describe('DEC-240: EDI — tạo file, gửi lại, thiết lập SFTP / tự động gửi', () => {
  const setup = async () => {
    const m = await import('../src/services/ediTransfer');
    const { MAERSK_CODECO } = await import('../src/services/carriers/maersk/config');
    const { codecoEvents } = await import('../src/services/carriers/standards/codeco');
    const { vi } = await import('vitest');
    const demo = { ...createDemoState(), ediFiles: [], ediSettings: [] }; // Demo đã có file EDI thử → test bắt đầu từ trống
    // Dữ liệu Demo vừa tạo nằm trong giờ hiện tại → chạy như đã sang giờ sau (file giờ đó đã tới hạn)
    const now = new Date(Date.now() + 3600e3);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(now);
    const evs = codecoEvents(demo, { from: new Date(now.getTime() - 40 * 3600e3), to: m.hourStart(now) }, MAERSK_CODECO);
    return { m, cfg: MAERSK_CODECO, demo, evs, now, done: () => vi.useRealTimers() };
  };
  it('tạo file: đúng quyền, mỗi lượt chỉ 1 file, không trùng tên, giờ trống không tạo', async () => {
    const { m, cfg, demo, evs, now, done } = await setup();
    try {
    expect(evs.length).toBeGreaterThan(0);
    const stamp = m.hourStart(now);
    expect(() => m.createEdiFile(as(demo, 'usr-forklift'), { cfg, stamp })).toThrow(/Không đủ quyền/);
    const s1 = m.createEdiFile(as(demo, 'usr-office'), { cfg, stamp });
    const f = s1.ediFiles![0];
    expect(f).toMatchObject({ status: 'PENDING', carrier: 'MSK' });
    expect(f.count).toBeGreaterThan(0);
    expect(() => m.createEdiFile(s1, { cfg, stamp })).toThrow(/đã tạo rồi/);
    // file giờ khác không được lặp lại lượt đã nằm trong file trước (mỗi lượt chỉ 1 file)
    let s2 = s1;
    try { s2 = m.createEdiFile(s1, { cfg, stamp: new Date(stamp.getTime() - 3600e3) }); } catch (e) { expect(String(e)).toMatch(/không có lượt/); }
    const keys = (s2.ediFiles || []).flatMap((x) => x.eventKeys);
    expect(new Set(keys).size).toBe(keys.length);
    // giờ không có lượt nào (5 ngày trước, ngoài dữ liệu Demo) → không tạo file
    expect(() => m.createEdiFile({ ...s1, ediFiles: [] }, { cfg, stamp: new Date(stamp.getTime() - 120 * 3600e3) })).toThrow(/không có lượt/);
    } finally { done(); }
  });
  it('kết quả gửi: lỗi tự thử lại rồi LỖI; gửi lại file ĐÃ GỬI phải xác nhận + lý do', async () => {
    const { m, cfg, demo, now, done } = await setup();
    try {
    let s = m.createEdiFile(as(demo, 'usr-office'), { cfg, stamp: m.hourStart(now) });
    const id = s.ediFiles![0].id;
    for (let i = 0; i < 3; i++) s = m.recordEdiSendResult(s, { fileId: id, ok: false, error: 'timeout' });
    expect(s.ediFiles![0].status).toBe('PENDING'); // còn lượt thử lại (mặc định 3)
    s = m.recordEdiSendResult(s, { fileId: id, ok: false, error: 'timeout' });
    expect(s.ediFiles![0].status).toBe('FAILED');
    expect(m.ediFailedCount(s)).toBe(1);
    s = m.requestEdiResend(s, { fileId: id });
    expect(s.ediFiles![0].status).toBe('PENDING');
    s = m.recordEdiSendResult(s, { fileId: id, ok: true });
    expect(s.ediFiles![0].status).toBe('SENT');
    expect(() => m.requestEdiResend(s, { fileId: id })).toThrow(/xác nhận/);
    expect(() => m.requestEdiResend(s, { fileId: id, confirmDuplicate: true })).toThrow(/lý do/);
    expect(m.requestEdiResend(s, { fileId: id, confirmDuplicate: true, reason: 'Maersk báo thiếu' }).ediFiles![0].status).toBe('PENDING');
    expect(() => m.requestEdiResend(as(s, 'usr-cleaning'), { fileId: id, confirmDuplicate: true, reason: 'x' })).toThrow(/Không đủ quyền/);
    } finally { done(); }
  });
  it('SFTP + tự động gửi: chỉ Admin, kiểm dữ liệu, chưa có SFTP thì không bật tự động', async () => {
    const { m, demo, done } = await setup();
    done();
    const ad = as(demo, 'usr-admin');
    expect(() => m.updateEdiSftp(as(demo, 'usr-office'), { carrier: 'MSK', host: 'h', port: 22, username: 'u', remoteDir: '/' })).toThrow(/Admin|quyền/i);
    expect(() => m.updateEdiAutoSend(ad, { carrier: 'MSK', autoSend: true, retryCount: 3, retryMinutes: 5 })).toThrow(/Chưa thiết lập SFTP/);
    expect(() => m.updateEdiSftp(ad, { carrier: 'MSK', host: 'sftp://x', port: 22, username: 'u', remoteDir: '/' })).toThrow(/sftp:\/\//);
    expect(() => m.updateEdiSftp(ad, { carrier: 'MSK', host: 'x.com', port: 70000, username: 'u', remoteDir: '/' })).toThrow(/Cổng/);
    let s = m.updateEdiSftp(ad, { carrier: 'MSK', host: 'sftp.maersk.com', port: 22, username: 'vnhphvi', remoteDir: '/in' });
    expect(m.sftpReady(m.ediSettingsOf(s, 'MSK'))).toBe(true);
    expect(JSON.stringify(s.ediSettings)).not.toMatch(/password|pass|key/i); // không lưu mật khẩu
    s = m.updateEdiAutoSend(s, { carrier: 'MSK', autoSend: true, retryCount: 3, retryMinutes: 5 });
    expect(m.ediSettingsOf(s, 'MSK')).toMatchObject({ autoSend: true, retryCount: 3, retryMinutes: 5 });
    expect(() => m.updateEdiAutoSend(s, { carrier: 'MSK', autoSend: true, retryCount: 11, retryMinutes: 5 })).toThrow(/0 → 10/);
  });
});

// DEC-240: bundle CODECO của Edge Function edi-send phải khớp code src (quên chạy npm run build:edge → test báo)
describe('DEC-240: supabase/functions/edi-send/codeco.bundle.js cập nhật theo src', () => {
  it('build lại bundle = file đang có', async () => {
    const fs = await import('node:fs');
    const esbuild = await import('esbuild');
    const r = await esbuild.build({
      entryPoints: ['src/services/edi/serverEntry.ts'], bundle: true, format: 'esm', platform: 'neutral', target: 'es2022', mainFields: ['module', 'main'],
      external: ['@supabase/supabase-js'], write: false, banner: { js: '// TỰ SINH bởi npm run build:edge (src/services/edi/serverEntry.ts) — KHÔNG SỬA TAY' },
    });
    const fresh = r.outputFiles[0].text.replace(/\r\n/g, '\n');
    const onDisk = fs.readFileSync('supabase/functions/edi-send/codeco.bundle.js', 'utf8').replace(/\r\n/g, '\n');
    expect(onDisk, 'Chạy npm run build:edge rồi commit lại bundle').toBe(fresh);
  });
});

describe('DEC-240: Demo có dữ liệu EDI thử trong 3 ngày', () => {
  it('lượt hạ / cấp rải 2–3 ngày; file EDI theo giờ với đủ trạng thái; mỗi lượt chỉ 1 file', () => {
    const d = createDemoState();
    const ins = d.gateInOrders.filter((o) => o.officeVerifiedAt).map((o) => new Date(o.officeVerifiedAt!).getTime());
    expect(Date.now() - Math.min(...ins)).toBeGreaterThan(48 * 3600e3); // lượt cũ nhất > 2 ngày trước
    const files = d.ediFiles || [];
    expect(files.length).toBeGreaterThan(10);
    const st = new Set(files.map((f) => f.status));
    expect(st.has('SENT') && st.has('FAILED') && st.has('PENDING')).toBe(true);
    const keys = files.flatMap((f) => f.eventKeys);
    expect(new Set(keys).size).toBe(keys.length);
    expect(files.some((f) => f.content.includes('BGM+36'))).toBe(true); // có cấp vỏ
    expect(files.some((f) => f.content.includes('BGM+34'))).toBe(true); // có hạ vỏ
    for (const f of files) expect(Math.abs(new Date(f.createdAt).getTime() - new Date(f.stamp).getTime() - 60e3)).toBeLessThan(1000); // tạo lúc Giờ file + 1 phút (như tự động)
  });
});

describe('2026-12-13: Trả chứng từ HẠ VỎ hiện ngay khi Văn phòng thu phí xong', () => {
  it('gateInTicketsInProgress gồm phiếu còn chờ bộ phận khác; trả chứng từ vẫn bị chặn tới khi đủ lộ trình', async () => {
    const { createDemoState } = await import('../src/services/demoData');
    const { gateInTicketsInProgress, nextRouteStep, ticketsAwaitingReturn, confirmDocumentsReturn } = await import('../src/services/driverRoute');
    const demo = createDemoState();
    const list = gateInTicketsInProgress(demo);
    const ready = ticketsAwaitingReturn(demo).filter((t) => t.operationMode === 'HA_VO');
    // mọi phiếu sẵn sàng đều có trong danh sách mới
    for (const t of ready) expect(list.some((x) => x.ticketCode === t.ticketCode)).toBe(true);
    const pending = list.find((t) => nextRouteStep(demo, t)?.key !== 'OFFICE_RETURN');
    expect(pending).toBeTruthy();
    expect(['CLEANING', 'FORKLIFT_PLACE']).toContain(nextRouteStep(demo, pending!)!.key);
    // vẫn chặn trả chứng từ khi còn chờ
    expect(() => confirmDocumentsReturn(as(demo, 'usr-office'), { scannedQrCode: pending!.qrCode })).toThrow(/VỆ SINH|XE NÂNG|chưa|Chưa/);
  });
});

describe('DEC-242: Mẫu in K80 / A5 / A4 — chỉ Admin, chung cả depot', () => {
  it('Admin lưu được; Văn phòng bị chặn; khổ / loại phiếu lạ bị chặn; mặc định K80; lưu Công ty không mất mẫu in', async () => {
    const { updatePrintFormats, printFormatOf } = await import('../src/services/printFormats');
    const { updateCompanyProfile } = await import('../src/services/depotOperations');
    const base = createInitialState();
    expect(printFormatOf(base, 'EEIR_HA_VO')).toBe('K80');
    expect(() => updatePrintFormats(as(base, 'usr-office'), { EEIR_HA_VO: 'A4' })).toThrow(/ADMIN/);
    const admin = as(base, 'usr-admin');
    expect(() => updatePrintFormats(admin, { EEIR_HA_VO: 'A3' as never })).toThrow(/không hợp lệ/);
    expect(() => updatePrintFormats(admin, { PHIEU_LA: 'A4' } as never)).toThrow(/không hợp lệ/);
    const s = updatePrintFormats(admin, { EEIR_HA_VO: 'A4', RECEIPT: 'A5' });
    expect(printFormatOf(s, 'EEIR_HA_VO')).toBe('A4');
    expect(printFormatOf(s, 'RECEIPT')).toBe('A5');
    expect(printFormatOf(s, 'CUSTOMER_SLIP')).toBe('K80');
    const s2 = updateCompanyProfile(s, { ...s.companyProfile, name: 'CTY MỚI' });
    expect(printFormatOf(s2, 'EEIR_HA_VO')).toBe('A4');
  });
});

describe('DEC-244: EDI đủ IN / OUT — đổi cont, hủy lệnh, hủy hồ sơ (lượt bù), 30 ngày, đối chiếu', async () => {
  const { codecoEvents } = await import('../src/services/carriers/standards/codeco');
  const { MAERSK_CODECO } = await import('../src/services/carriers/maersk/config');
  const { buildEdiFileForHour, stuckEdiEvents, ediReconcile, ediWaitsForClick, EDI_LOOKBACK_HOURS } = await import('../src/services/ediTransfer');
  const { cancelReleaseOrder, cancelGateIn, canCancelGateIn } = await import('../src/services/cancellation');
  const ops = await import('../src/services/depotOperations');
  const ALL = { from: new Date(2000, 0, 1), to: new Date(2100, 0, 1) };
  const SOON = () => new Date(Date.now() + 3 * 3600e3); // giờ file / giờ kiểm tra: vài giờ sau (trong cửa sổ 30 ngày)
  const keys = (s: DepotState) => codecoEvents(s, ALL, MAERSK_CODECO).map((e) => e.key);
  const setup = () => {
    const demo = createDemoState();
    const order = demo.gateOutOrders.find((o) => o.status === 'GATE_OUT_OK' && !o.documentsReturnedAt && demo.containers.some((c) => c.containerNo === o.containerNo && c.shippingLineCode === 'MSK'))!;
    const old = demo.containers.find((c) => c.masterDossierCode === order.masterDossierCode && c.containerNo === order.containerNo)!;
    const fresh = ops.swapCandidates(demo, order.id)[0];
    const yard = demo.yardBlocks.find((b) => !b.isInspectionRack)!;
    let s = ops.swapGateOutContainer(as(demo, 'usr-office'), { gateOutOrderId: order.id, reason: 'KEN_VO', newContainerNo: fresh.containerNo });
    s = ops.updateContainerLocation(as(s, 'usr-forklift'), { containerNo: old.containerNo, blockCode: yard.blockCode, bay: String(yard.maxBay).padStart(2, '0'), reason: '' });
    s = ops.executeGateOut(as(s, 'usr-forklift'), { scannedQrCode: `QR-${order.gateOutCode}` });
    return { demo, order, old, fresh, s };
  };

  it('A: đổi cont sau khi đã nâng — cont cũ OUT (khóa cũ) → cont cũ IN → cont mới OUT (khóa có số cont)', () => {
    const { demo, order, old, fresh, s } = setup();
    expect(keys(demo)).toContain(`OUT-${order.id}`); // trước khi đổi: khóa cũ
    const evs = codecoEvents(s, ALL, MAERSK_CODECO);
    const oldOut = evs.find((e) => e.key === `OUT-${order.id}`)!;
    expect(oldOut.containerNo).toBe(old.containerNo); // file đã gửi trước đây không bị gửi lại
    expect(evs.some((e) => e.source === 'TRA_LAI' && e.containerNo === old.containerNo)).toBe(true);
    const newOut = evs.find((e) => e.key === `OUT-${order.id}-${fresh.containerNo}`)!;
    expect(newOut.containerNo).toBe(fresh.containerNo);
    // OUT cũ ĐÃ nằm trong file → file sau vẫn có OUT cont mới (trước DEC-244: bị bỏ vì trùng khóa)
    const f = buildEdiFileForHour(s, MAERSK_CODECO, SOON(), keys(demo));
    expect(f.eventKeys).toContain(newOut.key);
    expect(f.eventKeys).not.toContain(oldOut.key);
  });

  it('A: hủy lệnh đã nâng TRONG CÙNG GIỜ (chưa vào file) → vẫn gửi OUT theo giờ nâng + IN khi hạ lại', () => {
    const demo = as(createDemoState(), 'usr-office');
    const o = demo.gateOutOrders.find((x) => x.status === 'GATE_OUT_OK' && !x.documentsReturnedAt && demo.containers.some((c) => c.containerNo === x.containerNo && c.shippingLineCode === 'MSK'))!;
    const t = cancelReleaseOrder(demo, { gateOutOrderId: o.id, reason: 'khách không lấy' });
    const out = codecoEvents(t, ALL, MAERSK_CODECO).find((e) => e.key === `OUT-${o.id}`)!;
    expect(out.at).toBe(o.confirmedAt);
    // Hủy trước khi nâng → không có OUT
    const pend = demo.gateOutOrders.find((x) => x.status === 'PENDING_FORKLIFT');
    if (pend) expect(codecoEvents(cancelReleaseOrder(demo, { gateOutOrderId: pend.id, reason: 'x' }), ALL, MAERSK_CODECO).some((e) => e.key.startsWith(`OUT-${pend.id}`))).toBe(false);
  });

  it('C: hủy hồ sơ Hạ vỏ — IN chưa gửi → không gửi gì; IN đã vào file → gửi OUT bù', () => {
    const demo = as(createDemoState(), 'usr-office');
    const gi = demo.gateInOrders.find((g) => canCancelGateIn(demo, g) && demo.containers.some((c) => c.masterDossierCode === g.masterDossierCode && c.shippingLineCode === 'MSK' && !c.openingStock))!;
    expect(gi).toBeTruthy();
    const c = demo.containers.find((x) => x.masterDossierCode === gi.masterDossierCode)!;
    const t = cancelGateIn(demo, { gateInId: gi.id, reason: 'nhập nhầm' });
    const end = SOON();
    const none = buildEdiFileForHour(t, MAERSK_CODECO, end, []);
    expect(none.eventKeys.some((k) => k === `IN-${c.id}` || k === `CXL-${c.id}`)).toBe(false);
    const comp = buildEdiFileForHour(t, MAERSK_CODECO, end, [`IN-${c.id}`]);
    expect(comp.eventKeys).toContain(`CXL-${c.id}`);
    expect(comp.content).toContain(`EQD+CN+${c.containerNo}`);
  });

  it('B: lượt muộn vẫn gom trong 30 ngày; lượt thiếu dữ liệu quá 2 giờ → cảnh báo kèm lý do', () => {
    expect(EDI_LOOKBACK_HOURS).toBe(720);
    const demo = createDemoState();
    const stuck = stuckEdiEvents({ ...demo, ediFiles: [] }, MAERSK_CODECO, SOON());
    expect(stuck.length).toBeGreaterThan(0);
    expect(stuck.every((x) => x.reason)).toBe(true);
    const all = stuckEdiEvents({ ...demo, ediFiles: [{ id: 'f', carrier: 'MSK', fileName: 'x', stamp: '', createdAt: '', createdBy: '', content: '', count: 1, eventKeys: keys(demo), status: 'SENT', attempts: [] }] }, MAERSK_CODECO, SOON());
    expect(all.length).toBe(0);
  });

  it('D: file CHỜ GỬI khi Tự động gửi TẮT và chưa bấm Gửi → chờ bấm; bấm Gửi (manual) / BẬT → không chờ', () => {
    const f = { id: 'f', carrier: 'MSK', fileName: 'x', stamp: '', createdAt: '', createdBy: '', content: '', count: 1, eventKeys: [], status: 'PENDING' as const, attempts: [] };
    const off = { carrier: 'MSK', sftp: { host: 'h', port: 22, username: 'u', remoteDir: '/' }, autoSend: false, retryCount: 3, retryMinutes: 5 };
    expect(ediWaitsForClick(f, off)).toBe(true);
    expect(ediWaitsForClick({ ...f, attempts: [{ at: '', by: 'VP', ok: false, manual: true }] }, off)).toBe(false);
    expect(ediWaitsForClick(f, { ...off, autoSend: true })).toBe(false);
  });

  it('E: đối chiếu — ĐÃ GỬI / TRONG FILE CHƯA GỬI / CHƯA VÀO FILE', () => {
    const demo = createDemoState();
    const evs = codecoEvents(demo, ALL, MAERSK_CODECO);
    const [a, b] = evs;
    const base = { carrier: 'MSK', stamp: '', createdAt: '', createdBy: '', content: '', count: 1, attempts: [] };
    const s = { ...demo, ediFiles: [{ ...base, id: '1', fileName: 'a.txt', eventKeys: [a.key], status: 'SENT' as const }, { ...base, id: '2', fileName: 'b.txt', eventKeys: [b.key], status: 'FAILED' as const }] };
    const r = ediReconcile(s, MAERSK_CODECO, ALL);
    expect(r.find((x) => x.event.key === a.key)!.status).toBe('SENT');
    expect(r.find((x) => x.event.key === b.key)!.status).toBe('IN_FILE');
    expect(r.filter((x) => x.status === 'NOT_IN_FILE').length).toBe(evs.length - 2);
  });
});

describe('DEC-247: EDI — Tự động TẠO file tách khỏi Tự động GỬI', async () => {
  const { updateEdiAutoCreate, updateEdiAutoSend, ediSettingsOf, ediCreatesHourly, ediWaitsForClick } = await import('../src/services/ediTransfer');
  it('chỉ Admin; không cần SFTP; tạo khi autoCreate hoặc autoSend; file vẫn chờ bấm Gửi khi chỉ autoCreate', () => {
    const base = createInitialState();
    expect(() => updateEdiAutoCreate(as(base, 'usr-office'), { carrier: 'MSK', autoCreate: true })).toThrow(/ADMIN/);
    const s = updateEdiAutoCreate(as(base, 'usr-admin'), { carrier: 'MSK', autoCreate: true });
    const set = ediSettingsOf(s, 'MSK');
    expect(set.autoCreate).toBe(true);
    expect(set.autoSend).toBe(false);
    expect(ediCreatesHourly(set)).toBe(true);
    expect(ediCreatesHourly(ediSettingsOf(base, 'MSK'))).toBe(false);
    const f = { id: 'f', carrier: 'MSK', fileName: 'x', stamp: '', createdAt: '', createdBy: '', content: '', count: 1, eventKeys: [], status: 'PENDING' as const, attempts: [] };
    expect(ediWaitsForClick(f, set)).toBe(true); // tạo tự động nhưng không tự gửi
    // Tự động gửi vẫn cần SFTP
    expect(() => updateEdiAutoSend(as(base, 'usr-admin'), { carrier: 'MSK', autoSend: true, retryCount: 3, retryMinutes: 5 })).toThrow(/SFTP/);
  });
});

describe('2026-12-14: migration — UPDATE luôn có WHERE (Supabase bật pg_safeupdate)', () => {
  it('không còn UPDATE thiếu WHERE (trừ 2 hàm cũ đã thay ở 20261214000002)', async () => {
    const fs = await import('node:fs');
    const dir = 'supabase/migrations';
    const superseded = ['20261205000003_company_bank_qr.sql', '20261213000003_print_formats.sql'];
    const bad: string[] = [];
    for (const f of fs.readdirSync(dir)) {
      if (superseded.includes(f)) continue;
      const sql = fs.readFileSync(`${dir}/${f}`, 'utf8').replace(/--[^\n]*/g, '');
      for (const m of sql.matchAll(/\bupdate\s+(public\.)?[a-z_]+\s+(?:[a-z]\s+)?set\b[\s\S]*?;/gi)) if (!/\bwhere\b/i.test(m[0])) bad.push(`${f}: ${m[0].slice(0, 80)}`);
    }
    expect(bad).toEqual([]);
  });
});

// DEC-248: Biểu giá — mã BG0001 tự nhảy, sửa tên / thời gian, dừng / dùng lại, xóa khi chưa dùng, chặn trùng thời gian
describe('DEC-248: biểu giá BG0001, thời gian sử dụng, dừng / xóa', () => {
  const fee = (s: DepotState, code: string) => s.feeCatalog.find((f) => f.code === code)!;
  const add = (s: DepotState, over: Partial<Parameters<typeof addDepotFeeCatalogItem>[1]> = {}) =>
    addDepotFeeCatalogItem(as(s, 'usr-admin'), { category: 'KHAC', name: 'PHÍ CẮT SEAL', defaultAmountInclVat: 50000, validFrom: '2026-01-01T00:00:00.000Z', validTo: '2026-06-30T23:59:59.000Z', ...over });

  it('mã BG0001 tự nhảy, không dùng lại số sau khi xóa', () => {
    let s = add(createInitialState());
    expect(fee(s, 'BG0001')).toBeTruthy();
    s = deleteDepotFeeCatalogItem(as(s, 'usr-admin'), fee(s, 'BG0001').id);
    s = add(s);
    expect(s.feeCatalog.some((f) => f.code === 'BG0001')).toBe(false);
    expect(fee(s, 'BG0002')).toBeTruthy();
    // dữ liệu có sẵn mã BG (VD nạp từ database) nhưng chưa có bộ đếm → vẫn nối tiếp, không trùng
    const loaded = { ...s, codeCounters: {}, feeCatalog: [...s.feeCatalog, { ...s.feeCatalog[0], id: 'x', code: 'BG0007' }] };
    expect(nextFeeCode(loaded).code).toBe('BG0008');
  });

  it('chỉ Admin; chặn trùng thời gian cùng phạm vi; Đến phải sau Từ', () => {
    const s = add(createInitialState());
    expect(() => addDepotFeeCatalogItem(as(s, 'usr-office'), { category: 'KHAC', name: 'X', defaultAmountInclVat: 1 })).toThrow(/ADMIN/);
    expect(() => add(s, { validFrom: '2026-06-01T00:00:00.000Z', validTo: undefined })).toThrow(/Trùng thời gian/);
    expect(() => add(s, { validFrom: '2026-07-01T00:00:00.000Z', validTo: '2026-07-01T00:00:00.000Z' })).toThrow(/phải sau/);
    expect(add(s, { validFrom: '2026-07-01T00:00:00.000Z', validTo: undefined }).feeCatalog).toHaveLength(s.feeCatalog.length + 1);
    // khác tên (nhóm Khác) → không coi là trùng
    expect(() => add(s, { name: 'PHÍ KHÁC', validTo: undefined })).not.toThrow();
  });

  it('sửa tên + thời gian (không đổi giá); dùng lại bị chặn khi trùng', () => {
    let s = add(createInitialState());
    const id = fee(s, 'BG0001').id;
    s = updateFeeCatalogItem(as(s, 'usr-admin'), id, { name: 'PHÍ CẮT SEAL MỚI', validFrom: '2026-01-01T00:00:00.000Z', validTo: '2026-03-31T23:59:59.000Z' });
    expect(fee(s, 'BG0001')).toMatchObject({ name: 'PHÍ CẮT SEAL MỚI', defaultAmountInclVat: 50000 });
    s = setFeeCatalogActive(as(s, 'usr-admin'), id, false);
    expect(feeStatus(fee(s, 'BG0001'))).toBe('STOPPED');
    s = add(s, { name: 'PHÍ CẮT SEAL MỚI', validFrom: '2026-02-01T00:00:00.000Z', validTo: undefined, defaultAmountInclVat: 60000 });
    expect(() => setFeeCatalogActive(as(s, 'usr-admin'), id, true)).toThrow(/Trùng thời gian/);
  });

  it('đã dừng / ngoài thời gian → không lập chi phí; đã dùng → không xóa, chỉ dừng', () => {
    let s = gateInTts(createInitialState(), 'MSKU7777770').state;
    expect(isFeeUsed(s, fee(s, s.feeCatalog.find((f) => f.id === FEE_LOLO_40HC_MSK)!.code).code)).toBe(true);
    expect(() => deleteDepotFeeCatalogItem(as(s, 'usr-admin'), FEE_LOLO_40HC_MSK)).toThrow(/Dừng sử dụng/);
    s = setFeeCatalogActive(as(s, 'usr-admin'), FEE_LOLO_40HC_MSK, false);
    expect(usableFees(s.feeCatalog).some((f) => f.id === FEE_LOLO_40HC_MSK)).toBe(false);
    expect(() => requireUsableFee(s, FEE_LOLO_40HC_MSK)).toThrow(/đã dừng hoặc ngoài thời gian/);
    const expired = { ...s, feeCatalog: s.feeCatalog.map((f) => (f.id === FEE_RAC_40 ? { ...f, validTo: '2020-01-01T00:00:00.000Z' } : f)) };
    expect(() => requireUsableFee(expired, FEE_RAC_40)).toThrow(/ngoài thời gian/);
    expect(feeStatus(expired.feeCatalog.find((f) => f.id === FEE_RAC_40)!)).toBe('EXPIRED');
  });
});

// Hồ sơ container (database): việc làm SAU lúc tải hồ sơ (VD Trả chứng từ) không bị bản tải cũ đè
describe('DEC-178: ghép hồ sơ đã tải — giữ thay đổi mới hơn', () => {
  it('Trả chứng từ sau khi mở hồ sơ → hồ sơ thấy đã trả; dòng chưa đổi dùng bản tải', async () => {
    const { mergeDossier } = await import('../src/services/remote/dossierSource');
    const base = gateInTts(createInitialState(), 'MSKU7777771').state;
    const order = base.gateInOrders[0];
    const loaded: DepotState = { ...base, gateInOrders: [{ ...order, note: 'đủ trường' } as typeof order] };
    // chưa đổi gì → dùng bản tải
    expect((mergeDossier(base, loaded, base).gateInOrders[0] as { note?: string }).note).toBe('đủ trường');
    // trả chứng từ sau khi tải → giữ bản đang có
    const after = { ...base, gateInOrders: [{ ...order, documentsReturnedAt: '2026-12-14T08:00:00.000Z' }] };
    expect(mergeDossier(after, loaded, base).gateInOrders[0].documentsReturnedAt).toBe('2026-12-14T08:00:00.000Z');
  });
});

// 2026-12-14: nút QUÉT QR cạnh ô 7 số seri (Giám định / Xe nâng / Vệ sinh) — mã phiếu → số cont của phiếu
describe('containerNoFromQr: mã QR phiếu tác nghiệp → số cont', () => {
  it('K80 Hạ vỏ / Cấp vỏ (QR + mã hồ sơ), số cont trực tiếp; mã lạ → không nhận', async () => {
    const { containerNoFromQr } = await import('../src/services/driverRoute');
    const s = createDemoState();
    const hv = s.k80Tickets.find((t) => t.operationMode === 'HA_VO')!;
    const hvNo = s.gateInOrders.find((g) => g.masterDossierCode === hv.masterDossierCode)!.containerNo;
    expect(containerNoFromQr(s, hv.qrCode)).toBe(hvNo);
    expect(containerNoFromQr(s, ` ${hv.qrCode.toLowerCase()} `)).toBe(hvNo);
    const cv = s.k80Tickets.find((t) => t.operationMode === 'CAP_VO')!;
    const cvNo = s.gateOutOrders.find((o) => o.gateOutCode === cv.outDossierCode)!.containerNo;
    expect(containerNoFromQr(s, cv.qrCode)).toBe(cvNo);
    expect(containerNoFromQr(s, cv.outDossierCode!)).toBe(cvNo);
    expect(containerNoFromQr(s, 'MSKU1234565')).toBe('MSKU1234565');
    expect(containerNoFromQr(s, 'QR-XX-000')).toBeUndefined();
    expect(containerNoFromQr(s, '')).toBeUndefined();
  });
});

describe('qrNextStep: quét phiếu không phải việc của bộ phận → chỉ đường bước tiếp theo', () => {
  it('bước kế = bước chưa xong đầu tiên của lộ trình phiếu; đã trả chứng từ → hết bước; mã lạ → không nhận', async () => {
    const { qrNextStep, qrGuideText, getDriverRoute, confirmDocumentsReturn } = await import('../src/services/driverRoute');
    let s = createDemoState();
    const t = s.k80Tickets.find((k) => getDriverRoute(s, k).some((x) => !x.done))!;
    const want = getDriverRoute(s, t).find((x) => !x.done)!;
    const g = qrNextStep(s, t.qrCode)!;
    expect(g.next).toEqual({ dept: want.dept, action: want.action });
    expect(qrGuideText(g, 'Vệ sinh')).toContain(`Hướng dẫn lái xe đến ${want.dept}`);
    s = { ...s, currentUser: s.staffUsers.find((u) => u.id === 'usr-office')! };
    const r = s.k80Tickets.find((k) => getDriverRoute(s, k).find((x) => !x.done)?.key === 'OFFICE_RETURN')!;
    s = confirmDocumentsReturn(s, { scannedQrCode: r.qrCode }).state;
    expect(qrNextStep(s, r.qrCode)!.next).toBeUndefined();
    expect(qrNextStep(s, 'QR-KHONG-CO')).toBeUndefined();
  });
});

describe('Tổ sửa chữa: mã tự sinh SC001 (2026-12-14)', () => {
  it('nối tiếp số lớn nhất (kể cả mã cũ TO-SC-NN), không trùng; chỉ Admin; số lượng 1–50', async () => {
    const { addRepairTeamsByCount, repairTeamsToCreate } = await import('../src/services/depotOperations');
    const s0 = createInitialState(); // có sẵn TO-SC-01
    expect(repairTeamsToCreate(s0, 2)).toEqual([{ code: 'SC002', name: 'TỔ SỬA CHỮA 2' }, { code: 'SC003', name: 'TỔ SỬA CHỮA 3' }]);
    const s1 = addRepairTeamsByCount(as(s0, 'usr-admin'), { count: 2 });
    expect(repairTeamsToCreate(s1, 1)[0].code).toBe('SC004');
    const empty = { ...s0, repairTeams: [] };
    expect(repairTeamsToCreate(empty, 1)[0].code).toBe('SC001');
    expect(() => addRepairTeamsByCount(as(s0, 'usr-office'), { count: 1 })).toThrow(/ADMIN/);
    expect(() => repairTeamsToCreate(s0, 0)).toThrow(/1 đến 50/);
  });
});

describe('CODE CEDEX: File mẫu Excel nhập lại được (2026-12-14)', () => {
  it('mỗi loại mã: file mẫu (chỉ tiêu đề) → Nhập Excel đọc được tiêu đề, không báo thiếu cột', async () => {
    const { cedexColumns, readCedexExcel, readRepairExcel, REPAIR_COLUMNS: RC } = await import('../src/services/cedexCatalog');
    const { toXlsxBuffer } = await import('../src/services/reports');
    for (const kind of ['COMPONENT', 'DAMAGE', 'METHOD', 'LOCATION', 'MATERIAL'] as const) {
      const buf = await toXlsxBuffer([{ name: kind, columns: cedexColumns(kind), rows: [] }]);
      await expect(readCedexExcel(buf, kind).then((p) => p.rows.length)).resolves.toBe(0);
    }
    const rbuf = await toXlsxBuffer([{ name: 'MA SUA CHUA', columns: RC, rows: [] }]);
    await expect(readRepairExcel(rbuf).then((p) => p.rows.length)).resolves.toBe(0);
  });
});

describe('Cài đặt chung → Sửa chữa: Admin thêm / sửa / xóa mọi mã (2026-12-14)', () => {
  it('Tổ: sửa tên; xóa khi chưa có phiếu sửa chữa, đã có → chặn; chỉ Admin', async () => {
    const { renameRepairTeam, deleteRepairTeam } = await import('../src/services/repairCatalog');
    const { addRepairTeamsByCount } = await import('../src/services/depotOperations');
    let s = addRepairTeamsByCount(as(createInitialState(), 'usr-admin'), { count: 1 });
    const t = s.repairTeams.find((x) => x.code === 'SC002')!;
    s = renameRepairTeam(s, { teamId: t.id, name: 'TỔ HÀN' });
    expect(s.repairTeams.find((x) => x.id === t.id)!.name).toBe('TỔ HÀN');
    expect(() => renameRepairTeam(s, { teamId: t.id, name: ' ' })).toThrow(/tên tổ/);
    expect(() => deleteRepairTeam(as(s, 'usr-office'), t.id)).toThrow(/ADMIN/);
    const used = { ...s, workOrders: [...s.workOrders, { ...(s.workOrders[0] || {}), id: 'wo-x', repairTeamCode: 'SC002' } as (typeof s.workOrders)[number]] };
    expect(() => deleteRepairTeam(used, t.id)).toThrow(/đã có phiếu sửa chữa/);
    expect(deleteRepairTeam(s, t.id).repairTeams.some((x) => x.id === t.id)).toBe(false);
  });
  it('Bậc thợ: xóa khi chưa gán cho thợ; đang gán → chặn', async () => {
    const { deleteRepairGrade } = await import('../src/services/repairCatalog');
    const { upsertRepairGrade } = await import('../src/services/depotOperations');
    let s = upsertRepairGrade(as(createInitialState(), 'usr-admin'), { name: 'Bậc 1', hourlyRate: 30000 });
    const g = s.repairGrades[0];
    const assigned = { ...s, repairTeams: s.repairTeams.map((t, i) => (i === 0 ? { ...t, members: t.members.map((m, j) => (j === 0 ? { ...m, gradeId: g.id } : m)) } : t)) };
    expect(() => deleteRepairGrade(assigned, g.id)).toThrow(/đang gán cho thợ/);
    s = deleteRepairGrade(s, g.id);
    expect(s.repairGrades).toHaveLength(0);
  });
  it('Mã CEDEX / mã sửa chữa: xóa (chỉ Admin), mã không có → báo', async () => {
    const { deleteCedexCode, deleteRepairCode } = await import('../src/services/cedexCatalog');
    let s = upsertCedexCodes(as(createDemoState(), 'usr-admin'), { shippingLineCode: 'MSK', kind: 'DAMAGE', rows: [{ code: 'ZZ', name: 'Hư thử' }] });
    s = upsertRepairCodes(s, { shippingLineCode: 'MSK', rows: [{ itemName: 'ZZ001', repairMode: '01', repairName: 'Sửa thử', manHour: 1, repairCode: '01', materialRate: 0 }] });
    expect(() => deleteCedexCode(as(s, 'usr-office'), { shippingLineCode: 'MSK', kind: 'DAMAGE', code: 'ZZ' })).toThrow(/ADMIN/);
    s = deleteCedexCode(s, { shippingLineCode: 'MSK', kind: 'DAMAGE', code: 'zz' });
    expect(s.cedexCodes.some((c) => c.code === 'ZZ' && c.kind === 'DAMAGE')).toBe(false);
    s = deleteRepairCode(s, { shippingLineCode: 'MSK', itemName: 'ZZ001' });
    expect(s.repairCodes.some((c) => c.itemName === 'ZZ001')).toBe(false);
    expect(() => deleteRepairCode(s, { shippingLineCode: 'MSK', itemName: 'ZZ001' })).toThrow(/Không tìm thấy/);
  });
});
