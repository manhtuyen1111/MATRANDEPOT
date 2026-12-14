import React from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createInitialState, DepotState } from '../src/services/depotStore';
import { App } from '../src/app/App';
import { FeedbackButton, FeedbackPanel } from '../src/components/FeedbackButton';
import { FeedbackReport } from '../src/features/reports/FeedbackReport';
import { InvoicePortal } from '../src/features/invoice/InvoicePortal';
import { demoBackend } from '../src/features/invoice/portalBackend';
import { InvoicePanel } from '../src/features/receipts/ReceiptsWorkspace';
import { createDemoState } from '../src/services/demoData';
import { YardFeature } from '../src/features/yard/YardFeature';
import { OfficeCapVoWorkspace, OfficeHaVoWorkspace } from '../src/features/office/OfficeWorkspaces';
import { ExportPicker, ListDetail, OfficeVesselWorkspace } from '../src/features/vessel/OfficeVesselWorkspace';
import { VesselFieldMobile } from '../src/features/vessel/VesselFieldMobile';
import { createVesselList, inspectVesselImportItem } from '../src/services/vessel';
import { FieldQueueWorkspaces, FieldQueueMode, getFieldQueue, QueueListRow } from '../src/features/field-queues/FieldQueueWorkspaces';
import { YardShiftWorkspace } from '../src/features/forklift/YardShiftWorkspace';
import { yardCondition } from '../src/services/yardStatus';
import { InvoiceGroupDetail, MasterUsagePanel, ReceiptsWorkspace } from '../src/features/receipts/ReceiptsWorkspace';
import { ReportsWorkspace } from '../src/features/reports/ReportsWorkspace';
import { MasterCatalogWorkspace } from '../src/features/catalog/MasterCatalogWorkspace';
import { HistoryTable, MasterDossierModal } from '../src/components/MasterDossierModal';
import { dossierHistory, resolveDossier } from '../src/services/dossierHistory';
import { InspectorHaVoMobile } from '../src/features/inspector/InspectorHaVoMobile';
import { InspectorCapVoMobile } from '../src/features/inspector/InspectorCapVoMobile';
import { RepairTeamCatalog } from '../src/features/catalog/RepairTeamCatalog';
import { UserRoleCatalog } from '../src/features/catalog/UserRoleCatalog';
import { DocumentReturnWorkspace } from '../src/features/office/DocumentReturnWorkspace';
import { CustomerSlipK80, EeirK80Sheet, K80TicketModal, slipPrintCount, VesselEeirPrintSheet } from '../src/components/K80TicketModal';
import { documentPackOf } from '../src/services/driverRoute';
import { CompanyCatalog } from '../src/features/catalog/CompanyCatalog';
import { ReceiptPrintSheet } from '../src/components/ReceiptPrint';
import { DetailDrawer, FeeLinesEditor, Pager } from '../src/components/shared';
import { confirmGateInPaymentAndComplete, recordGateInFieldStep, toggleContainerHold, verifyGateInOfficeAndCreatePayment } from '../src/services/depotOperations';

// Smoke test: mỗi màn hình render được với dữ liệu mẫu, không ném lỗi khi render
const noop = () => {};
const base = createInitialState();
const as = (s: DepotState, id: string) => ({ ...s, currentUser: s.staffUsers.find((u) => u.id === id)! });

describe('UI smoke — render các màn hình với dữ liệu mẫu', () => {
  it('App khung menu', () => {
    // DEC-106: App mở với dữ liệu sạch; smoke này cần dữ liệu mẫu → nạp qua localStorage giả
    const store: Record<string, string> = { matran_depot_erp_state_v13: JSON.stringify(base) };
    const prev = (globalThis as { localStorage?: unknown }).localStorage;
    (globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; }, removeItem: (k: string) => { delete store[k]; } };
    const html = renderToString(<App />);
    (globalThis as { localStorage?: unknown }).localStorage = prev;
    expect(html).toContain('MATRAN DEPOT');
    expect(html).toContain('Nâng hạ'); // 2026-12-05: Xe nâng 5 mục gộp 1 màn Nâng hạ (MNR-V3)
    expect(html).not.toContain('HẠ SỬA CHỮA');
    expect(html.match(/aria-label="Tác nghiệp mobile"/g)?.length).toBe(8); // DEC-236: + Lái xe Nhập tàu. 2026-12-05: Giám định Hạ vỏ + Cấp vỏ gộp 1 mục; Xe nâng 5 mục gộp Nâng hạ
    // DEC-075: việc hiện trường đang chờ được tô cam + chấm nhấp nháy
    expect(html).toContain('Có việc đang chờ');
    // DEC-078: biểu tượng mobile nằm trong cột cố định → thẳng hàng
    expect(html.match(/flex w-6 shrink-0 justify-center"><span title="Tác nghiệp mobile"/g)?.length).toBe(8);
    // DEC-190: chỉ mở 1 bộ phận một lúc — các nhóm khác thu gọn; DEC-243: Điều hành luôn mở (+1)
    expect(html.match(/aria-expanded="true"/g)).toHaveLength(2);
    expect(html.match(/<ul hidden=""/g)!.length).toBeGreaterThanOrEqual(5); // các bộ phận còn lại đều thu gọn
  });

  it('Tồn vỏ hiển thị biểu tượng khóa và dấu - cho container chưa có vị trí', () => {
    const locked = toggleContainerHold(as(base, 'usr-office'), { containerNo: 'MSKU4089123', hold: true, reason: 'Giữ' });
    const html = renderToString(<YardFeature state={locked} onUpdateState={noop} />);
    expect(html).toContain('Container đang bị khóa');
    expect(html).toContain('>-<');
    expect(html).toContain('Lưu bãi');
    // DEC-074: cột Date in nằm giữa Hãng tàu và Trạng thái
    // DEC-132: mỗi cont 1 dòng (không xuống dòng), Date in ngày + giờ cùng 1 dòng
    expect(html).toMatch(/cursor-pointer whitespace-nowrap[^"]*" data-testid="yard-row"/);
    expect(html).not.toContain('block text-[10px] text-ink-muted');
    // DEC-129: AGE ngay sau Hãng tàu; Date in vẫn trước Trạng thái
    expect(html).toMatch(/Hãng tàu<\/th><th[^>]*>AGE<\/th><th[^>]*>Thời gian hạ vỏ \/ nhập tàu<\/th><th[^>]*>Trạng thái/);
    // DEC-202: giữ 2 cột Trạng thái (DAMAGE / AV) + Tiến độ (1 tiến độ chờ thực tế); cột Tiến độ nằm ngay bên cạnh cột Trạng thái, sau đó là Phân loại
    expect(html).toMatch(/>Trạng thái<\/th><th[^>]*>Tiến độ<\/th><th[^>]*>Phân loại<\/th>/);
    expect(html).toMatch(/>Thanh toán<\/th><th[^>]*>Ghi chú<\/th>/); // DEC-245
    expect(html).toContain('data-testid="yard-status"');
    expect(html).toContain('data-testid="yard-progress"');
    expect(html).toMatch(/bg-accent-soft text-ink">CHỜ /); // DEC-202: tiến độ CHỜ màu nền nhẹ accent-soft theo DESIGN_SYSTEM
    expect(html).toContain('Tìm hàng loạt');
    expect(html).toContain('Container không khóa');
    // DEC-099: cột thanh toán
    expect(html).toContain('>Thanh toán<');
    expect(html).not.toContain('>Mã phiếu thu<');
    expect(html).toContain('>TRẢ TRƯỚC<'); // DEC-127: không kèm ký hiệu
    expect(html).not.toContain('TTR — TRẢ TRƯỚC');
    expect(html).not.toContain('>Thao tác<');
  });

  it('DEC-109: Danh mục Vị trí có cột / ô đánh dấu Kệ giám định', () => {
    const html = renderToString(<MasterCatalogWorkspace state={as(base, 'usr-admin')} onUpdateState={noop} tab="VI_TRI" />);
    expect(html).toContain('Kệ giám định');
    expect(html).toContain('data-testid="catalog-add"'); // 2026-12-14: form thêm (có ô Đây là KỆ GIÁM ĐỊNH) mở bằng nút +
    expect(html).toContain('aria-label="Kệ giám định BLOCK-DAMAGE"');
  });

  it('DEC-105: mã phiếu thu ở Tồn vỏ là link mở phiếu thu thực tế', () => {
    // Dữ liệu mẫu chưa có phiếu nạp của PTT-2026-001 → thêm 1 giao dịch nạp + phiếu thu để có link
    const m = base.masterReceipts.find((x) => x.receiptCode === 'PTT-2026-001')!;
    const s = {
      ...base,
      paymentTransactions: [...base.paymentTransactions, { id: 'tx-topup', masterReceiptId: m.id, status: 'SUCCEEDED' } as DepotState['paymentTransactions'][number]],
      paymentReceipts: [...base.paymentReceipts, { id: 'rc-topup', transactionId: 'tx-topup', receiptNo: 'PT-TTR-261019-0001' } as DepotState['paymentReceipts'][number]],
    };
    const html = renderToString(<YardFeature state={s} onUpdateState={noop} onOpenReceipt={noop} />);
    expect(html).toContain('title="Mở chứng từ Tài chính PTT-2026-001"'); // 2026-12-06: nút mở chứng từ cạnh phương thức thanh toán
    // DEC-118: mã hồ sơ ở Tồn vỏ cũng là link (cùng kiểu)
    expect(html).toMatch(/<button type="button" class="font-mono text-navy-700 hover:underline">HV-/);
    expect(renderToString(<YardFeature state={base} onUpdateState={noop} />)).not.toContain('Mở chứng từ Tài chính');
  });

  it('Văn phòng / Xe nâng / Vệ sinh / Báo giá / Sửa chữa / Phiếu thu / Báo cáo / Danh mục / Hồ sơ', () => {
    const office = as(base, 'usr-office');
    const screens: React.ReactElement[] = [
      <OfficeHaVoWorkspace state={office} onUpdateState={noop} onOpenK80Ticket={noop} />,
      <OfficeCapVoWorkspace state={office} onUpdateState={noop} onOpenK80Ticket={noop} />,
      <OfficeVesselWorkspace mode="NHAP_TAU" state={office} onUpdateState={noop} />,
      <OfficeVesselWorkspace mode="XUAT_TAU" state={office} onUpdateState={noop} />,
      <ReportsWorkspace state={base} section="BC_NHAP_TAU" onOpenDossier={noop} />,
      <ReportsWorkspace state={base} section="BC_XUAT_TAU" onOpenDossier={noop} />,
      <InspectorHaVoMobile state={base} onUpdateState={noop} />,
      <InspectorCapVoMobile state={base} onUpdateState={noop} />,
      <YardShiftWorkspace state={base} onUpdateState={noop} />,
      <ReceiptsWorkspace state={as(base, 'usr-acc')} onUpdateState={noop} />,
      <ReportsWorkspace state={base} section="BC_CAP_VO" onOpenDossier={noop} />,
      <ReportsWorkspace state={base} section="BC_TONG_HOP" onOpenDossier={noop} />,
      <MasterCatalogWorkspace state={base} onUpdateState={noop} tab="BIEU_GIA" />,
      <RepairTeamCatalog state={base} onUpdateState={noop} />,
      <UserRoleCatalog state={base} onUpdateState={noop} />,
      <ReportsWorkspace state={base} section="BC_HA_VO" onOpenDossier={noop} />,
      <ReportsWorkspace state={base} section="BC_SUA_CHUA" onOpenDossier={noop} />,
      <ReportsWorkspace state={base} section="BC_SC_SAN_LUONG" onOpenDossier={noop} />,
      <ReportsWorkspace state={base} section="BC_GD_CHI_TIET" onOpenDossier={noop} />,
      <ReportsWorkspace state={base} section="BC_VS_CHI_TIET" onOpenDossier={noop} />,
      <ReportsWorkspace state={base} section="BC_XN_CHI_TIET" onOpenDossier={noop} />,
      <MasterDossierModal masterDossierCode="HV-261019-001" state={base} onClose={noop} />,
      <MasterDossierModal masterDossierCode="CV-261018-001" state={base} onClose={noop} />,
      ...(['VS_CHO_VE_SINH', 'XN_CHO_HA_VO', 'XN_CHO_CAP_VO', 'BG_CHO_BAO_GIA', 'SC_CHO_SUA_CHUA'] as FieldQueueMode[]).map((m) => (
        <FieldQueueWorkspaces key={m} mode={m} state={base} onUpdateState={noop} />
      )),
    ];
    for (const el of screens) expect(renderToString(el).length).toBeGreaterThan(50);
  });

  it('Cấp vỏ mặc định lọc AV và có cột phân loại đóng hàng', () => {
    const html = renderToString(<OfficeCapVoWorkspace state={as(base, 'usr-office')} onUpdateState={noop} onOpenK80Ticket={noop} />);
    expect(html).toContain('Đóng hàng');
    expect(html).toContain('MSKU4089123'); // AV, đã có vị trí
    expect(html).not.toContain('CSNU7712309'); // DAMAGE, còn chờ vệ sinh
  });
});

describe('Tác nghiệp mobile dùng khung max-w-lg', () => {
  it('Giám định Hạ vỏ, Đảo chuyển, các hàng chờ hiện trường', () => {
    const screens = [
      <InspectorHaVoMobile state={base} onUpdateState={noop} />,
      <YardShiftWorkspace state={base} onUpdateState={noop} />,
      <FieldQueueWorkspaces mode="XN_CHO_HA_VO" state={base} onUpdateState={noop} />,
    ];
    for (const el of screens) expect(renderToString(el)).toContain('max-w-lg');
  });
});

describe('DEC-051: hồ sơ container link về Phiếu thu', () => {
  it('Khung Thu tiền nổi bật, link phiếu thu khi được vào menu Phiếu thu; chỉ chữ khi không có quyền', () => {
    const office = as(base, 'usr-office');
    let s = recordGateInFieldStep(as(base, 'usr-inspector'), {
      gateInType: 'CUSTOMER_RETURN', shippingLineCode: 'MAERSK', doorPhotoUrl: 'data:x', conditionClass: 'AV', stuffingClass: 'E',
      cleaningItems: ['KHÔNG VỆ SINH'], manufactureYear: 2019,
    });
    const gi = s.gateInOrders[0];
    s = verifyGateInOfficeAndCreatePayment({ ...s, currentUser: office.currentUser }, {
      gateInId: gi.id, containerNo: 'MSKU1234567', size: '40', type: 'HC', truckNo: '15C', driverPhone: '0912345678',
      customerName: 'Công ty Tiếp Vận Việt (VietLog)', shippingLineCode: 'MAERSK', orderDocNo: '', feeCatalogIds: ['fee-rac-40'],
    });
    s = confirmGateInPaymentAndComplete(s, { gateInId: gi.id, paymentCategory: 'TTTT', directMethod: 'CASH' });
    const ptNo = s.paymentReceipts[0].receiptNo;

    const withLink = renderToString(<MasterDossierModal masterDossierCode={gi.masterDossierCode} state={s} onClose={noop} onOpenReceipt={noop} />);
    // DEC-181: LỊCH SỬ HỒ SƠ — bảng THỜI GIAN / TÁC NGHIỆP / NỘI DUNG / CHI TIẾT / NHÂN VIÊN, cũ trên mới dưới; việc chưa làm ở dòng ĐANG CHỜ
    const plain = withLink.replace(/<!-- -->/g, '');
    for (const col of ['Thời gian', 'Bộ phận', 'Nội dung', 'Chi tiết', 'Nhân viên']) expect(plain).toContain(col);
    // DEC-184: ĐANG CHỜ mỗi việc 1 dòng, có bộ phận phụ trách
    expect(plain.match(/data-testid="dossier-pending"/g)!.length).toBeGreaterThan(1);
    // DEC-187: cột BỘ PHẬN | TÁC NGHIỆP
    const cell = (dept: string, task: string) => `>${dept}</td><td class="px-2.5 py-2">${task}<`;
    const order = [cell('Giám định', 'Hạ vỏ'), cell('Văn phòng', 'Hạ vỏ'), cell('Văn phòng', 'Thanh toán Hạ vỏ'), cell('Văn phòng', 'GATE IN OK'), 'ĐANG CHỜ'].map((x) => plain.indexOf(x));
    expect(order.every((i) => i > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(plain.split(cell('Văn phòng', 'Thanh toán Hạ vỏ'))).toHaveLength(2);
    expect(plain).toContain('>Tác nghiệp<');
    // DEC-188: cột TRẠNG THÁI bên phải Nhân viên — tích xanh mỗi dòng đã làm, đồng hồ cát mỗi dòng chờ
    expect(plain.indexOf('>Nhân viên<')).toBeLessThan(plain.indexOf('>Trạng thái<'));
    expect(plain.match(/data-testid="status-done"/g)!.length).toBe(plain.match(/<tr><td class="px-2.5 py-2 font-mono">/g)!.length);
    expect(plain.match(/data-testid="status-wait"/g)!.length).toBe(plain.match(/data-testid="dossier-pending"/g)!.length);
    expect(plain).toContain('TẠO MỚI');
    expect(plain).toContain('Chờ xe nâng hạ vỏ');
    // DEC-183: chi tiết luôn ẩn (nút mắt), mỗi tác nghiệp 1 dòng; có nút MỞ TOÀN BỘ CHI TIẾT
    expect(plain).toContain('MỞ TOÀN BỘ CHI TIẾT');
    expect(plain).toContain('aria-label="Xem chi tiết"');
    expect(plain).not.toContain('data-testid="dossier-detail"');
    expect(plain).not.toContain(`Phiếu thu ${ptNo}`);
    // Mở chi tiết (bản in A4 luôn mở hết): link phiếu thu khi có quyền, chỉ chữ khi không
    const history = dossierHistory(s, resolveDossier(s, gi.masterDossierCode)!);
    const opened = renderToString(<HistoryTable history={history} onOpenReceipt={noop} printMode />);
    expect(opened).toContain('data-testid="dossier-detail"');
    expect(opened).toContain("font-mono text-navy-700 hover:underline");
    expect(opened).toContain(`Phiếu thu ${ptNo}`);
    expect(opened).not.toContain('MỞ TOÀN BỘ CHI TIẾT');
    const noLink = renderToString(<HistoryTable history={history} printMode />);
    expect(noLink).toContain(ptNo);
    expect(noLink).not.toContain("font-mono text-navy-700 hover:underline");
  });
});

describe('DEC-052: phiếu K80 có lộ trình; màn Trả chứng từ', () => {
  it('K80 hiển thị thông tin chung + LỘ TRÌNH; màn Trả chứng từ render', () => {
    const ticket = base.k80Tickets[0];
    const html = renderToString(<K80TicketModal ticket={ticket} state={base} onClose={noop} />);
    expect(html).toContain('k80-route'); // 2026-12-13: lộ trình gọn 1 dải bước
    expect(html).toContain('k80-qr-bottom'); // mã QR to ở cuối phiếu
    expect(html).toContain('SĐT LÁI XE');
    expect(html).toContain('nhận EEIR / phiếu thu');
    expect(renderToString(<DocumentReturnWorkspace state={as(base, 'usr-office')} onUpdateState={noop} />)).toContain('Trả chứng từ');
  });
});

describe('DEC-102 (thay DEC-056): màn Phiếu thu / Báo cáo có ô lọc nhanh, mặc định Hôm nay', () => {
  it('mọi màn có bộ lọc thời gian đều có ô Lọc nhanh, chọn sẵn Hôm nay', () => {
    for (const el of [
      <ReceiptsWorkspace state={as(base, 'usr-office')} onUpdateState={noop} />,
      <ReportsWorkspace state={base} section="BC_HA_VO" onOpenDossier={noop} />,
      <ReportsWorkspace state={base} section="BC_SUA_CHUA" onOpenDossier={noop} />,
      <ReportsWorkspace state={base} section="BC_TONG_HOP" onOpenDossier={noop} />,
    ]) {
      expect(renderToString(el)).toMatch(/aria-label="Lọc nhanh thời gian"[^>]*><option value="TODAY" selected/);
    }
  });
});

describe('DEC-059: nút xóa hồ sơ ở Giám định', () => {
  it('Màn Giám định render được (nút xóa nằm trong chi tiết hồ sơ chưa qua Văn phòng)', () => {
    expect(renderToString(<InspectorHaVoMobile state={as(base, 'usr-inspector')} onUpdateState={noop} />)).toContain('Hạ vỏ');
  });
});

describe('DEC-062/064: mẫu in phiếu thu thống nhất; Trả chứng từ 2 phần; Danh mục Công ty', () => {
  it('Phiếu thu in có tên công ty + TÁC NGHIỆP; bản in lại có nhãn; Trả chứng từ có 2 tab', () => {
    const office = as(base, 'usr-office');
    let s = recordGateInFieldStep(as(base, 'usr-inspector'), {
      gateInType: 'CUSTOMER_RETURN', shippingLineCode: 'MAERSK', doorPhotoUrl: 'data:x', conditionClass: 'AV', stuffingClass: 'E', cleaningItems: ['KHÔNG VỆ SINH'], manufactureYear: 2019,
    });
    const gi = s.gateInOrders[0];
    s = verifyGateInOfficeAndCreatePayment({ ...s, currentUser: office.currentUser }, {
      gateInId: gi.id, containerNo: 'MSKU1234567', size: '40', type: 'HC', truckNo: '15C', driverPhone: '0912345678',
      customerName: 'Công ty Tiếp Vận Việt (VietLog)', shippingLineCode: 'MAERSK', orderDocNo: '', feeCatalogIds: ['fee-rac-40'],
    });
    s = confirmGateInPaymentAndComplete(s, { gateInId: gi.id, paymentCategory: 'TTTT', directMethod: 'CASH' });
    const r = s.paymentReceipts[0];
    const first = renderToString(<ReceiptPrintSheet state={s} receipt={r} printNo={1} />);
    expect(first).toContain(s.companyProfile.name);
    expect(first.replace(/<!-- -->/g, '')).toContain('TÁC NGHIỆP: HẠ VỎ');
    expect(first).not.toContain('BẢN IN LẠI');
    expect(renderToString(<ReceiptPrintSheet state={s} receipt={r} printNo={2} />)).toContain('BẢN IN LẠI');

    const ret = renderToString(<DocumentReturnWorkspace state={office} onUpdateState={noop} />);
    expect(ret.replace(/<!-- -->/g, '')).toContain('Đang chờ TRẢ CHỨNG TỪ HẠ VỎ');
    expect(ret.replace(/<!-- -->/g, '')).toContain('Đang chờ TRẢ CHỨNG TỪ CẤP VỎ');
    // DEC-110 → 2026-12-14: nút 👁 Xem trước ở đầu mỗi dòng; thanh quét không còn nút Xem trước / Xác nhận & in
    expect(ret).toContain('aria-label="Xem trước"');
    expect(ret).not.toContain('Xác nhận &amp; in');
    expect(renderToString(<CompanyCatalog state={as(base, 'usr-admin')} onUpdateState={noop} />)).toContain('Lưu thông tin công ty');
  });
});

describe('DEC-069: màn Nhập tàu / Xuất tàu', () => {
  it('Văn phòng thấy danh sách + tiến độ; mobile Giám định / Xe nâng / Vệ sinh khung max-w-lg; hồ sơ NT- / XT-', () => {
    const office = as(createInitialState(), 'usr-office');
    const nt = createVesselList(office, {
      mode: 'NHAP_TAU', vesselName: 'Ever Gentle', plannedAt: new Date().toISOString(), truckNos: ['15C-111.11'], shippingLineCode: 'MAERSK',
      importItems: [{ containerNo: 'TCLU1234567', size: '40', type: 'HC' }],
    }).state;
    const yardId = nt.containers.find((c) => c.status === 'IN_YARD')!.id;
    const both = createVesselList(nt, { mode: 'XUAT_TAU', destinationPort: 'VNHPHTM', vesselName: 'Wan Hai', plannedAt: new Date().toISOString(), truckNos: ['15C-333.33'], exportContainerIds: [yardId] }).state;
    const strip = (h: string) => h.replace(/<!-- -->/g, '');

    const vpNt = strip(renderToString(<OfficeVesselWorkspace mode="NHAP_TAU" state={both} onUpdateState={noop} />));
    expect(vpNt).toContain('EVER GENTLE');
    expect(vpNt).toContain('Lập danh sách NHẬP TÀU');
    expect(vpNt).toContain('0/1'); // DEC-165: tiến độ 1 dòng trong bảng
    // DEC-165: bảng DANH SÁCH NHẬP TÀU đủ cột + trạng thái
    for (const col of ['Hãng tàu', 'Số lượng', 'Thời gian bắt đầu', 'Tiến độ', 'Trạng thái', 'Người tạo', 'Người duyệt']) expect(vpNt).toContain(col);
    expect(vpNt).toContain('Danh sách NHẬP TÀU');
    expect(vpNt).toContain('ĐANG THỰC HIỆN');
    expect(vpNt).not.toContain('Đã duyệt gần đây');
    const vpXt = strip(renderToString(<OfficeVesselWorkspace mode="XUAT_TAU" state={both} onUpdateState={noop} />));
    expect(vpXt).toContain('WAN HAI');
    expect(vpXt).toContain('Lập danh sách XUẤT TÀU');

    const gd = strip(renderToString(<VesselFieldMobile kind="GD_NHAP_TAU" state={as(both, 'usr-inspector')} onUpdateState={noop} />));
    expect(gd).toContain('max-w-lg');
    expect(gd).toContain('TCLU1234567');
    expect(gd).toContain('Chờ làm (1)');
    expect(gd).toContain('Đã xong (0)');
    expect(gd).toContain('data-testid="vessel-card"'); // 2026-12-06: thẻ tàu gọn — chi tiết (Bạn đã làm…) mở khi bấm
    const xnNt = strip(renderToString(<VesselFieldMobile kind="XN_NHAP_TAU" state={as(both, 'usr-forklift')} onUpdateState={noop} />));
    expect(xnNt).toContain('vessel-card');
    expect(xnNt).toContain('Chưa về — chờ Giám định');
    const xn = strip(renderToString(<VesselFieldMobile kind="XN_XUAT_TAU" state={as(both, 'usr-forklift')} onUpdateState={noop} />));
    expect(xn).toContain('max-w-lg');
    expect(xn).toContain('Bộ phận Xe nâng');

    const xtCode = both.vesselLists[0].items[0].dossierCode!;
    expect(strip(renderToString(<MasterDossierModal masterDossierCode={xtCode} state={both} onClose={noop} />))).toContain('Lập danh sách xuất tàu');

    const ntList = both.vesselLists.find((l) => l.mode === 'NHAP_TAU')!;
    const inspected = inspectVesselImportItem(as(both, 'usr-inspector'), { doorPhotoUrl: 'data:image/jpeg;base64,AAA',
      listId: ntList.id, itemId: ntList.items[0].id, actualContainerNo: 'TCLU1234567', truckNo: '15C-111.11',
      conditionClass: 'AV', stuffingClass: 'E', cleaningItems: ['WW'], manufactureYear: 2015,
    });
    const ntCode = inspected.vesselLists.find((l) => l.id === ntList.id)!.items[0].dossierCode!;
    const ntHtml = strip(renderToString(<MasterDossierModal masterDossierCode={ntCode} state={inspected} onClose={noop} />));
    expect(ntHtml).toContain('Lập danh sách nhập tàu');
    expect(ntHtml).toContain('>Giám định</td><td class="px-2.5 py-2">Nhập tàu<');
    expect(ntHtml).toContain('Vệ sinh');
    expect(ntHtml).toContain('Chờ duyệt nhập tàu');
  });
});

describe('DEC-070: menu Vệ sinh không còn Nhập tàu; cont nhập tàu có vệ sinh vào Chờ vệ sinh chung', () => {
  it('Cont NT- chờ vệ sinh hiện trong Vệ sinh → Chờ vệ sinh', () => {
    const office = as(createInitialState(), 'usr-office');
    const { state: s, listId } = createVesselList(office, {
      mode: 'NHAP_TAU', vesselName: 'Tàu VS', plannedAt: new Date().toISOString(), truckNos: ['15C-1'], shippingLineCode: 'MAERSK',
      importItems: [{ containerNo: 'TCLU5555555', size: '20', type: 'DC' }],
    });
    const done = inspectVesselImportItem(as(s, 'usr-inspector'), { doorPhotoUrl: 'data:image/jpeg;base64,AAA',
      listId, itemId: s.vesselLists[0].items[0].id, actualContainerNo: 'TCLU5555555', truckNo: '15C-1',
      conditionClass: 'AV', stuffingClass: 'E', cleaningItems: ['WW'], manufactureYear: 2018,
    });
    expect(getFieldQueue(done, 'VS_CHO_VE_SINH').some((c) => c.containerNo === 'TCLU5555555' && c.masterDossierCode.startsWith('NT-'))).toBe(true);
    const html = renderToString(<FieldQueueWorkspaces startInList mode="VS_CHO_VE_SINH" state={as(done, 'usr-cleaning')} onUpdateState={noop} />);
    expect(html).toContain('Chờ vệ sinh');
    expect(renderToString(<App />)).not.toContain('VS_NHAP_TAU');
  });
});

describe('DEC-161: Phiếu EEIR (K80) + Phiếu thu (K80); in hồ sơ container A4', () => {
  const strip = (h: string) => h.replace(/<!-- -->/g, '');
  it('Phiếu K80 = PHIẾU EEIR TÁC NGHIỆP (khổ k80-sheet); không còn EEIR A4 cho Hạ vỏ / Cấp vỏ', () => {
    const s = createInitialState();
    const t = s.k80Tickets[0];
    expect(t).toBeTruthy();
    const eeir = strip(renderToString(<EeirK80Sheet state={s} ticket={t} />));
    expect(eeir).toContain('PHIẾU EEIR TÁC NGHIỆP');
    expect(eeir).not.toContain('— PHIẾU EEIR TÁC NGHIỆP'); // không lặp tên depot ở tiêu đề
    expect(eeir).toContain(s.companyProfile.name); // đầu phiếu = thông tin depot như Phiếu thu (K80)
    expect(eeir).toMatch(/TÁC NGHIỆP: (HẠ|CẤP) VỎ/);
    expect(eeir).toContain('Văn phòng xác nhận'); // dưới cùng: xác nhận Văn phòng (QR đã lên góc phải trên)
    expect(eeir.indexOf('qr-image') < 0 || eeir.indexOf(`Mã QR ${t.qrCode}`) < eeir.indexOf('LỘ TRÌNH')).toBe(true);
    expect(eeir).toContain('k80-sheet');
    expect(eeir).toContain(t.containerNo);
    expect(eeir).toContain('k80-route');
    expect(eeir).not.toContain('print-sheet');
    const modal = strip(renderToString(<K80TicketModal ticket={t} state={s} onClose={noop} />));
    expect(modal).toContain('In phiếu EEIR');
  });
  it('Phiếu thu in khổ K80 (cùng khung EEIR K80), giữ đủ thông tin: công ty, Số, tác nghiệp, chữ ký', () => {
    const s = createDemoState();
    const r = s.paymentReceipts[0];
    expect(r).toBeTruthy();
    const html = strip(renderToString(<ReceiptPrintSheet state={s} receipt={r} printNo={1} />));
    expect(html).toContain('k80-sheet');
    expect(html).not.toContain('print-sheet');
    expect(html).toContain(s.companyProfile.name);
    expect(html).toContain(`Số: ${r.receiptNo}`);
    expect(html).toContain('Người thu tiền');
    expect(html).toContain('In lúc');
  });
  it('Hồ sơ: PHIẾU EEIR HẠ VỎ / CẤP VỎ + PHIẾU TRẢ KHÁCH HÀNG (DEC-162), không còn nút Xem phiếu EEIR (K80), HỒ SƠ CONTAINER (A4)', () => {
    const s = createInitialState();
    const t = s.k80Tickets[0];
    const dossier = strip(renderToString(<MasterDossierModal masterDossierCode={t.masterDossierCode} state={s} onClose={noop} onUpdateState={noop} onOpenK80Ticket={noop} />));
    expect(dossier).toMatch(/PHIẾU EEIR (HẠ|CẤP) VỎ/);
    expect(dossier).toContain('PHIẾU TRẢ KHÁCH HÀNG');
    expect(dossier).not.toContain('Xem / in phiếu EEIR (K80)');
    expect(dossier).toContain('HỒ SƠ CONTAINER');
    expect(dossier).not.toContain('EEIR — PHIẾU GIAO NHẬN CONTAINER');
  });
});

describe('DEC-162: PHIẾU TRẢ KHÁCH HÀNG — gộp EEIR + phiếu thu, đếm in theo phiếu thu', () => {
  const strip = (h: string) => h.replace(/<!-- -->/g, '');
  it('Có phiếu thu: đầu chỉ Số / TÁC NGHIỆP + QR, bỏ LỘ TRÌNH, khối PHIẾU THU (Khách hàng, Số phiếu thu, xuất hóa đơn); BẢN IN LẠI dưới khối phiếu thu', () => {
    const demo = createDemoState();
    const r = demo.paymentReceipts.find((x) => x.invoiceSecret && x.dossierCode)!;
    expect(r).toBeTruthy();
    const t = demo.k80Tickets.find((k) => (k.outDossierCode || k.masterDossierCode) === r.dossierCode)!;
    expect(t).toBeTruthy();
    const pack = documentPackOf(demo, t);
    expect(pack.receipts.length).toBeGreaterThan(0);
    const html = strip(renderToString(<CustomerSlipK80 state={demo} ticket={t} receipts={pack.receipts} printNo={1} />));
    expect(html).not.toContain('MATRAN EEIR - PHIẾU THU');
    expect(html).toContain(`Số: ${t.outDossierCode || t.masterDossierCode}`);
    expect(html).toMatch(/TÁC NGHIỆP: (HẠ|CẤP) VỎ/);
    expect(html).toContain('k80-sheet');
    expect(html).not.toContain(`Mã QR ${t.qrCode}`); // 2026-12-13: phiếu trả khách không cần mã QR tác nghiệp (đã tác nghiệp xong)
    expect(html).toMatch(/mt-2 space-y-1 text-center/); // Số / TÁC NGHIỆP căn giữa
    expect(html).toContain(t.containerNo);
    expect(html).not.toContain('LỘ TRÌNH');
    // 2026-12-05: bỏ khối PHIẾU THU — chỉ còn YÊU CẦU XUẤT HÓA ĐƠN (QR + link + mã bảo mật)
    expect(html).not.toContain('>PHIẾU THU<');
    expect(html).toContain(pack.receipts[0].receiptNo); // + các khoản đã thanh toán + tổng (gồm VAT)
    expect(html).toContain('TỔNG THANH TOÁN (gồm VAT)');
    expect(html).toContain('data-testid="invoice-request"');
    expect(html).toContain(pack.receipts[0].invoiceSecret!);
    expect(html).not.toContain('BẢN IN LẠI');
    const re = strip(renderToString(<CustomerSlipK80 state={demo} ticket={t} receipts={pack.receipts} printNo={2} />));
    expect(re).toContain('BẢN IN LẠI — LẦN 2');
    expect(re.indexOf('BẢN IN LẠI')).toBeGreaterThan(re.indexOf('invoice-request')); // nhãn in lại nằm dưới khối hóa đơn
    // Đếm in = bộ đếm phiếu thu (lớn nhất của các phiếu thu kèm theo)
    expect(slipPrintCount([])).toBe(0);
    expect(slipPrintCount([{ ...pack.receipts[0], printLog: [{ at: 'x', by: 'a' }, { at: 'y', by: 'b' }] }])).toBe(2);
  });
  it('Không có phiếu thu (TTS / trừ trả trước): vẫn in được, ghi hình thức thanh toán, không có khối xuất hóa đơn', () => {
    const s = createInitialState();
    const t = s.k80Tickets[0];
    const html = strip(renderToString(<CustomerSlipK80 state={s} ticket={t} receipts={[]} />));
    expect(html).toContain(t.paymentLabel);
    expect(html).not.toContain('data-testid="invoice-request"');
  });
});

describe('DEC-073: Lập danh sách XUẤT TÀU có Tìm hàng loạt như Tồn vỏ', () => {
  it('Bộ chọn cont từ tồn vỏ có nút Tìm hàng loạt', () => {
    const html = renderToString(<ExportPicker state={as(base, 'usr-office')} picked={new Set()} onChange={noop} />);
    expect(html).toContain('Tìm hàng loạt');
    expect(html).toContain('Chọn container từ tồn vỏ');
  });
});

describe('DEC-076: Phiếu thu — nút Tạo phiếu thu TTT cùng hàng Tra cứu', () => {
  it('Nút Tạo phiếu thu TTT nằm trong hàng nút tra cứu; form chưa mở sẵn', () => {
    const html = renderToString(<ReceiptsWorkspace state={as(base, 'usr-office')} onUpdateState={noop} />).replace(/<!-- -->/g, '');
    expect(html).toMatch(/Tra cứu<\/button>.*Tạo phiếu thu TTR \(trả trước\)<\/button>/s);
    expect(html).not.toContain('Tạo phiếu thu (chờ thanh toán)');
    // DEC-102: ô lọc nhanh thời gian, mặc định Hôm nay; chưa chọn Tùy chọn thì chưa hiện ô Từ - Đến
    expect(html).toContain('aria-label="Lọc nhanh thời gian"');
    for (const t of ['Hôm nay', 'Hôm qua', 'Tuần này', 'Tuần trước', 'Tháng này', 'Tháng trước', 'Năm nay', 'Tùy chọn']) expect(html).toContain(t);
    expect(html).not.toContain('Từ (dd/mm/yyyy hh:mm:ss)');
  });
});

describe('DEC-077: phiếu thu trước — biểu giá × số lượng, bản in riêng', () => {
  it('In PHIẾU THU TRƯỚC: tên khác, khung PTT-, cột SL / Đơn giá; khối Chi phí có số lượng', async () => {
    const { createMasterPrepaidReceipt, confirmPrepaidCash } = await import('../src/services/payments');
    const office = as(createInitialState(), 'usr-office');
    const fee = office.feeCatalog[0];
    let s = createMasterPrepaidReceipt(office, { customerCode: office.partners.find((p) => p.isCustomer)!.code, lotDescription: 'Lô tháng 11', method: 'CASH', feeItems: [{ catalogId: fee.id, quantity: 3 }] });
    const master = s.masterReceipts[0];
    s = confirmPrepaidCash(s, { transactionId: s.paymentTransactions[0].id });
    const receipt = s.paymentReceipts.find((r) => r.masterReceiptId === master.id)!;
    const html = renderToString(<ReceiptPrintSheet state={s} receipt={receipt} />).replace(/<!-- -->/g, '');
    expect(html).toContain('PHIẾU THU TRẢ TRƯỚC (TTR)');
    expect(html).toContain(master.receiptCode);
    expect(html).toContain('SỐ TIỀN NẠP TRƯỚC');
    expect(html).toContain('Lô tháng 11');
    expect(html).toContain('>SL<');
    const editor = renderToString(<FeeLinesEditor catalog={s.feeCatalog} selectedIds={[fee.id]} onChange={noop} quantities={[3]} onQuantitiesChange={noop} />);
    expect(editor).toContain('Số lượng');
  });
});

describe('DEC-079: khối Sử dụng phiếu thu trả trước', () => {
  it('Hiện tổng nạp, số lượt, đã trừ, còn lại và bảng từng lần trừ (link hồ sơ)', () => {
    const html = renderToString(<MasterUsagePanel state={base} code="PTT-2026-001" />).replace(/<!-- -->/g, '');
    expect(html).toMatch(/Sử dụng phiếu thu trả trước<\/span><span[^>]*>PTT-2026-001</);
    expect(html).toContain('1 lượt');
    expect(html).toContain('HV-261019-001');
    expect(html).toContain('Còn lại');
  });
});

describe('DEC-080: trang nhiều dữ liệu — chi tiết mở cửa sổ trượt phải, chọn số dòng', () => {
  it('DetailDrawer có tiêu đề + nút đóng; Pager có ô chọn 20 / 50 / 100', () => {
    const drawer = renderToString(<DetailDrawer open title="Chi tiết thử" onClose={noop}><p>Nội dung</p></DetailDrawer>);
    expect(drawer).toContain('Chi tiết thử');
    expect(drawer).toContain('aria-label="Đóng"');
    expect(drawer).toContain('justify-end');
    expect(renderToString(<DetailDrawer open={false} title="x" onClose={noop}>y</DetailDrawer>)).toBe('');
    const pager = renderToString(<Pager page={1} pageCount={3} total={120} onPage={noop} pageSize={50} onPageSize={noop} />).replace(/<!-- -->/g, '');
    expect(pager).toContain('Số dòng mỗi trang');
    expect(pager).toContain('>100</option>');
  });
});

describe('DEC-081: EEIR cho hồ sơ Nhập tàu / Xuất tàu', () => {
  it('Hồ sơ NT- / XT- có nút In EEIR; mẫu EEIR tàu cùng khung, có tình trạng vỏ Giám định', async () => {
    const { executeVesselExport } = await import('../src/services/vessel');
    const strip = (h: string) => h.replace(/<!-- -->/g, '');
    const office = as(createInitialState(), 'usr-office');
    let { state: s, listId } = createVesselList(office, {
      mode: 'NHAP_TAU', vesselName: 'Tàu EEIR', plannedAt: new Date().toISOString(), truckNos: ['15C-9'], shippingLineCode: 'MAERSK',
      importItems: [{ containerNo: 'TCLU8888888', size: '40', type: 'HC' }],
    });
    s = inspectVesselImportItem(as(s, 'usr-inspector'), { doorPhotoUrl: 'data:image/jpeg;base64,AAA',
      listId, itemId: s.vesselLists[0].items[0].id, actualContainerNo: 'TCLU8888888', truckNo: '15C-9',
      conditionClass: 'DAMAGE', damageRemarks: ['Móp vách'], stuffingClass: 'E', cleaningItems: ['WW'], manufactureYear: 2016,
    });
    const nt = s.vesselLists[0];
    const ntItem = nt.items[0];
    expect(strip(renderToString(<MasterDossierModal masterDossierCode={ntItem.dossierCode!} state={s} onClose={noop} />))).toContain('EEIR NHẬP TÀU');
    const ntSheet = strip(renderToString(<VesselEeirPrintSheet state={s} list={nt} item={ntItem} />));
    // DEC-163: cùng mẫu phiếu tác nghiệp Hạ vỏ / Cấp vỏ — mã QR + LỘ TRÌNH
    expect(ntSheet).toContain('PHIẾU EEIR TÁC NGHIỆP');
    expect(ntSheet).toContain(`Mã QR QR-${ntItem.dossierCode}`);
    expect(ntSheet).not.toContain('QUÉT MÃ TẠI TỪNG BỘ PHẬN'); // 2026-12-13: bỏ tiêu đề dài
    expect(ntSheet).toContain('k80-qr-bottom');
    expect(ntSheet).toContain('GIÁM ĐỊNH');
    expect(ntSheet).toContain('Duyệt nhập tàu');
    expect(ntSheet).toContain('Văn phòng xác nhận');
    expect(ntSheet).toContain('k80-sheet'); // DEC-161: EEIR tàu khổ K80
    // Vệ sinh / Xe nâng: cont Nhập tàu hiện cả SỐ XE (danh sách chờ + khung cont vừa quét)
    const { OperationBadge } = await import('../src/features/vessel/VesselShared');
    const ntCont = s.containers.find((c) => c.masterDossierCode === ntItem.dossierCode)!;
    const row = strip(renderToString(<QueueListRow state={s} container={ntCont} onClick={noop} />));
    expect(row).toContain('Tàu TÀU EEIR · Xe 15C-9'); // 2026-12-06: thẻ IN / OUT 2 dòng
    expect(strip(renderToString(<OperationBadge state={s} container={ntCont} large />))).toContain('Xe 15C-9');
    expect(ntSheet).toContain(`Số: ${ntItem.dossierCode}`);
    expect(ntSheet).toContain('TÁC NGHIỆP: NHẬP TÀU');
    expect(ntSheet).toContain('TÀU EEIR');
    expect(ntSheet).toContain('GIÁM ĐỊNH');
    expect(ntSheet).toContain('Móp vách');
    expect(ntSheet).toContain('Không thu phí');

    // Xuất tàu: cont đang tồn bãi → lập danh sách → xuất → EEIR XUẤT TÀU
    const yardId = s.containers.find((c) => c.status === 'IN_YARD')!.id;
    const xt = createVesselList(as(s, 'usr-office'), { mode: 'XUAT_TAU', destinationPort: 'VNHPHTM', vesselName: 'Tàu Ra', plannedAt: new Date().toISOString(), truckNos: ['15C-7'], exportContainerIds: [yardId] });
    s = executeVesselExport(as(xt.state, 'usr-forklift'), { listId: xt.listId, itemId: xt.state.vesselLists[0].items[0].id, truckNo: '15C-7' });
    const xtList = s.vesselLists.find((l) => l.id === xt.listId)!;
    const xtSheet = strip(renderToString(<VesselEeirPrintSheet state={s} list={xtList} item={xtList.items[0]} />));
    expect(xtSheet).toContain('TÁC NGHIỆP: XUẤT TÀU');
    expect(xtSheet).toContain('>OUT<');
    expect(xtSheet).toContain(`Mã QR QR-${xtList.items[0].dossierCode}`);
    expect(xtSheet).toContain('Quét mã • xuất cont lên xe');
    expect(xtSheet).toContain('15C-7');
    expect(strip(renderToString(<MasterDossierModal masterDossierCode={xtList.items[0].dossierCode!} state={s} onClose={noop} />))).toContain('EEIR XUẤT TÀU');
  });
});

describe('UI-02: form Giám định dùng chung (Hạ vỏ / Nhập tàu)', () => {
  it('progressive: chỉ hiện mục 1 khi trống, đủ mục trước mới hiện mục sau; không progressive hiện cả 4', async () => {
    const m = await import('../src/components/InspectionFields');
    const { InspectionFields, EMPTY_INSPECTION, isInspectionComplete, inspectionRemarks } = m;
    const MKE = ['M', 'K', 'E'];
    const empty = renderToString(<InspectionFields stuffingOptions={MKE} progressive value={EMPTY_INSPECTION} onChange={noop} />);
    expect(empty).toContain('1. TRẠNG THÁI');
    expect(empty).not.toContain('2. PHÂN LOẠI ĐÓNG HÀNG');
    const step2 = renderToString(<InspectionFields stuffingOptions={MKE} progressive value={{ ...EMPTY_INSPECTION, condition: 'AV' }} onChange={noop} />);
    expect(step2).toContain('2. PHÂN LOẠI ĐÓNG HÀNG');
    expect(step2).not.toContain('3. TÌNH TRẠNG VỆ SINH');
    const damageNoRemark = renderToString(<InspectionFields stuffingOptions={MKE} progressive value={{ ...EMPTY_INSPECTION, condition: 'DAMAGE' }} onChange={noop} />);
    expect(damageNoRemark).not.toContain('2. PHÂN LOẠI ĐÓNG HÀNG');
    const all = renderToString(<InspectionFields stuffingOptions={MKE} value={EMPTY_INSPECTION} onChange={noop} />);
    expect(all).toContain('4. AGE');
    const full = { condition: 'DAMAGE' as const, damage: ['Móp vách'], damageNote: 'Thủng sàn, ', stuffing: 'E' as const, cleaning: ['WW - RỬA NƯỚC' as const], year: '2018' };
    expect(isInspectionComplete(full, MKE)).toBe(true);
    // DEC-166: hãng không dùng phân loại → không hiện mục 2, không cần đóng hàng; hãng dùng → mã phải đúng bộ của hãng
    const noLine = renderToString(<InspectionFields stuffingOptions={[]} progressive value={{ ...EMPTY_INSPECTION, condition: 'AV' }} onChange={noop} />);
    expect(noLine).not.toContain('2. PHÂN LOẠI ĐÓNG HÀNG');
    expect(noLine).toContain('3. TÌNH TRẠNG VỆ SINH');
    expect(isInspectionComplete({ ...full, stuffing: '' }, [])).toBe(true);
    expect(isInspectionComplete({ ...full, stuffing: '' }, MKE)).toBe(false);
    expect(isInspectionComplete({ ...full, stuffing: 'X' }, MKE)).toBe(false);
    expect(isInspectionComplete({ ...full, year: '18' }, MKE)).toBe(false);
    expect(isInspectionComplete({ ...full, damage: [], damageNote: '' }, MKE)).toBe(false);
    expect(inspectionRemarks(full)).toEqual(['Móp vách', 'Thủng sàn']);
  });
});

describe('DEC-082: chọn vị trí chỉ hiện chiều Block có cấu hình', () => {
  it('BLOCK-A hiện Bay / Row / Tier; BLOCK-B (chỉ Block) không hiện, báo chỉ cần Block', async () => {
    const { SlotPicker, isSlotComplete } = await import('../src/components/shared');
    const a = renderToString(<SlotPicker state={base} value={{ blockCode: 'BLOCK-A', bay: '', row: '', tier: '' }} onChange={noop} />);
    expect(a).toContain('Dãy'); // DEC-238: chỉ Khu → Dãy
    expect(a).not.toContain('Tier');
    const b = renderToString(<SlotPicker state={base} value={{ blockCode: 'BLOCK-B', bay: '', row: '', tier: '' }} onChange={noop} />);
    expect(b).not.toContain('>Bay');
    expect(b).toContain('chỉ quản lý theo Block');
    expect(isSlotComplete({ blockCode: 'BLOCK-B', bay: '', row: '', tier: '' }, base)).toBe(true);
    expect(isSlotComplete({ blockCode: 'BLOCK-A', bay: '01', row: '', tier: '' }, base)).toBe(true); // DEC-238: Khu + Dãy là đủ
    expect(isSlotComplete({ blockCode: 'BLOCK-A', bay: '', row: '', tier: '' }, base)).toBe(false);
  });
});

describe('DEC-125 + DEC-238: chọn vị trí từng bước (Khu → Dãy), tóm tắt ở trên', () => {
  it('chưa chọn: chỉ hiện toàn bộ Block dạng nút; chọn dần thì tóm tắt hiện giá trị đã chọn và bước tiếp theo', async () => {
    const { SlotPicker } = await import('../src/components/shared');
    const empty = renderToString(<SlotPicker state={base} value={{ blockCode: '', bay: '', row: '', tier: '' }} onChange={noop} />).replace(/<!-- -->/g, '');
    expect(empty).toContain('Chọn Block *');
    // DEC-136: nút Block hiện icon + tên bỏ tiền tố BLOCK-
    for (const b of base.yardBlocks) expect(empty).toContain(`</svg>${b.blockCode.replace(/^BLOCK-/, '')}</span></button>`);
    expect(empty).not.toContain('Chọn Bay');
    const bay = renderToString(<SlotPicker state={base} value={{ blockCode: 'BLOCK-A', bay: '', row: '', tier: '' }} onChange={noop} />).replace(/<!-- -->/g, '');
    expect(bay).toContain('Chọn Dãy * (01 → 20)');
    expect(bay).not.toContain('Chọn Block *');
    expect(bay).toMatch(/data-testid="slot-summary"[\s\S]*<\/svg>A<\/span><\/button>/);
    const row = renderToString(<SlotPicker state={base} value={{ blockCode: 'BLOCK-A', bay: '05', row: '', tier: '' }} onChange={noop} />).replace(/<!-- -->/g, '');
    expect(row).toContain('>05</button>');
    expect(row).toContain('✓ Đủ vị trí'); // DEC-238: chọn Khu + Dãy là xong (bỏ Row / Tier)
    expect(row).not.toContain('Chọn Row');
    const rack = renderToString(<SlotPicker state={base} value={{ blockCode: '', bay: '', row: '', tier: '' }} onChange={noop} onlyBlocks={['BLOCK-DAMAGE']} />);
    expect(rack).toContain('</svg>DAMAGE</span></button>');
    expect(rack).not.toContain('</svg>A</span></button>');
  });
});

describe('DEC-083: nhãn tác nghiệp ở màn Vệ sinh / Xe nâng', () => {
  it('OperationBadge hiện HẠ VỎ cho cont thường', async () => {
    const { OperationBadge } = await import('../src/features/vessel/VesselShared');
    const c = base.containers.find((x) => x.status === 'IN_YARD')!;
    expect(renderToString(<OperationBadge state={base} container={c} large />)).toContain('HẠ VỎ');
  });
});

describe('DEC-084: Báo giá → Chờ báo giá hiển thị như Tồn vỏ', () => {
  it('Bảng full cột như Tồn vỏ + cột Hư hỏng; có lọc, Excel, chọn số dòng; không còn thẻ form cũ', () => {
    const q = getFieldQueue(base, 'BG_CHO_BAO_GIA');
    const html = renderToString(<FieldQueueWorkspaces mode="BG_CHO_BAO_GIA" state={as(base, 'usr-quotation')} onUpdateState={noop} />).replace(/<!-- -->/g, '');
    expect(html).toContain('Chờ báo giá');
    for (const col of ['Mã hồ sơ', 'Số container', 'Hãng tàu', 'Thời gian hạ vỏ / nhập tàu', 'Trạng thái', 'Lưu bãi', 'Vị trí', 'Tình trạng sửa chữa', 'Giờ công', 'Ghi chú', 'Tác nghiệp']) expect(html).toContain(col);
    expect(html).not.toContain('Hư hỏng (giám định)');
    if (q.length) expect(html).toContain('Xác nhận chờ sửa chữa');
    // DEC-088: tìm hàng loạt + chọn nhiều
    expect(html).toContain('Tìm hàng loạt');
    expect(html).toContain('Chọn tất cả theo bộ lọc');
    expect(html).toContain('Xuất Excel');
    if (q.length) {
      expect(html).toContain(q[0].containerNo);
      expect(html).toContain('Số dòng mỗi trang');
    }
    expect(html).not.toContain('max-w-2xl');
  });
});

describe('DEC-089: dòng danh sách chờ Vệ sinh / Xe nâng — ô tác nghiệp riêng bên trái', () => {
  it('Ô tác nghiệp đứng đầu (không kèm tên tàu); bên phải số cont rồi tên tàu ở tầng 2', () => {
    const strip = (h: string) => h.replace(/<!-- -->/g, '');
    const office = as(createInitialState(), 'usr-office');
    const nt = createVesselList(office, { mode: 'NHAP_TAU', vesselName: 'Tàu Tên Rất Dài', plannedAt: new Date().toISOString(), truckNos: ['15C-1'], shippingLineCode: 'MAERSK', importItems: [{ containerNo: 'TCLU4444444', size: '20', type: 'DC' }] });
    const s = inspectVesselImportItem(as(nt.state, 'usr-inspector'), { doorPhotoUrl: 'data:image/jpeg;base64,AAA', listId: nt.listId, itemId: nt.state.vesselLists[0].items[0].id, actualContainerNo: 'TCLU4444444', truckNo: '15C-1', conditionClass: 'AV', stuffingClass: 'E', cleaningItems: ['WW'], manufactureYear: 2018 });
    const c = s.containers.find((x) => x.containerNo === 'TCLU4444444')!;
    const html = strip(renderToString(<QueueListRow state={s} container={c} onClick={noop} />));
    const iOp = html.indexOf('NHẬP TÀU');
    const iCont = html.indexOf('TCLU4444444');
    const iVessel = html.indexOf('Tàu TÀU TÊN RẤT DÀI');
    // 2026-12-06: thẻ như Giám định — ô IN đầu, dòng 1 số cont, dòng 2 tác nghiệp · tàu
    expect(html).toContain('data-testid="move-box-NT"'); // Nhập tàu = NT, Xuất tàu = XT (không dùng IN / OUT)
    expect(iCont).toBeGreaterThan(-1);
    expect(iOp).toBeGreaterThan(iCont);
    expect(iVessel).toBeGreaterThan(iOp);
    expect(html.match(/TÀU TÊN RẤT DÀI/g)?.length).toBe(1);
  });
});

describe('DEC-090: Xe nâng → Đảo chuyển — vị trí thẳng cột', () => {
  it('Mỗi dòng dùng lưới cột cố định (số cont | size/type | vị trí canh trái)', () => {
    // 2026-12-05: danh sách cont chỉ hiện khi gõ tìm (không hiện cả tồn bãi) → tìm theo tiếp đầu ngữ
    const html = renderToString(<YardShiftWorkspace state={base} onUpdateState={noop} initialSearch="MSKU" />).replace(/<!-- -->/g, '');
    const rows = html.match(/data-testid="shift-row"/g)?.length || 0;
    expect(rows).toBeGreaterThan(0);
    // DEC-092: 1 dòng số cont | size/type | "BLOCK-A / 04-02-01"; ô Block rộng = mã Block dài nhất (ch) → Bay-Row-Tier thẳng cột
    expect(html.match(/data-testid="shift-slot"/g)?.length).toBe(rows);
    const ch = Math.max(4, ...base.yardBlocks.map((b) => b.blockCode.replace(/^BLOCK-/, '').length)) + 2; // DEC-136: icon thay chữ BLOCK-
    expect(html.split(`style="width:${ch}ch"`).length - 1).toBe(rows);
    expect(html).toMatch(/<\/svg>A<\/span><span class="truncate"> \/ 04-02-01<\/span>/);
    const bCont = base.containers.find((x) => x.currentBlock === 'BLOCK-B' && !x.currentBay && x.status !== 'GATED_OUT')!;
    expect(renderToString(<YardShiftWorkspace state={base} onUpdateState={noop} initialSearch={bCont.containerNo} />).replace(/<!-- -->/g, '')).toMatch(/<\/svg>B<\/span><span class="truncate"><\/span>/);
    expect(html).not.toContain('>BLOCK-A<');
    expect(html).not.toContain('>Tier</span>');
    // DEC-094 / DEC-202: ô TRẠNG THÁI đầu dòng (DAMAGE / AV), tiến độ chờ ở cuối dòng 1
    expect(html.match(/data-testid="shift-status"/g)?.length).toBe(rows);
    expect(html.match(/data-testid="shift-progress"/g)?.length).toBe(rows);
    expect(html).toContain('aria-label="Lọc tiến độ"');
    const c = base.containers.find((x) => x.containerNo === 'MSKU4089123')!;
    const at = html.indexOf(c.containerNo);
    const statusAt = html.lastIndexOf('data-testid="shift-status"', at);
    const progressAt = html.indexOf('data-testid="shift-progress"', at);
    expect(statusAt).toBeGreaterThan(-1);
    expect(html.slice(statusAt, at)).toContain(`>${yardCondition(c)}<`);
    // DEC-115: 2 dòng — dòng 1 số cont | size/type | tiến độ; dòng 2 vị trí | ghi chú; không xuống dòng
    expect(progressAt).toBeLessThan(html.indexOf('/ 04-02-01', at));
    expect(html.indexOf('data-testid="shift-slot"', at)).toBeGreaterThan(progressAt);
    expect(html.match(/data-testid="shift-note"/g)?.length).toBe(rows);
    expect(html.indexOf('data-testid="shift-note"', at)).toBeGreaterThan(html.indexOf('data-testid="shift-slot"', at));
    expect(html.match(/flex items-center gap-2 overflow-hidden whitespace-nowrap/g)?.length).toBe(rows * 2);
    const noted = toggleContainerHold(as(base, 'usr-office'), { containerNo: 'MSKU4089123', hold: true, reason: 'Chờ hãng tàu' });
    const html2 = renderToString(<YardShiftWorkspace state={noted} onUpdateState={noop} initialSearch="MSKU" />).replace(/<!-- -->/g, '');
    expect(html2).toMatch(/bg-amber-50[^"]*text-danger-fg[^"]*"[^>]*>Ghi chú: Chờ hãng tàu</); // ghi chú như Tồn vỏ
    // DEC-096: ô trạng thái cùng kích thước ô tác nghiệp ở danh sách Xe nâng (cột 5rem, px-1.5 py-1 text-[10px])
    expect(html).toContain('grid grid-cols-[5rem_1fr] items-center gap-2.5" data-testid="shift-row"');
    expect(html).toMatch(/data-testid="shift-status" class="[^"]*px-1\.5 py-1 text-center text-\[10px\]/);
    const row = renderToString(<QueueListRow state={base} container={c} onClick={noop} />);
    expect(row).toContain('data-testid="move-box-'); // 2026-12-06: danh sách chờ dạng thẻ IN / OUT
  });
});

describe('DEC-093: ô Khách hàng gõ tay + gợi ý Danh mục', () => {
  it('Có datalist gợi ý khách trong Danh mục; gõ tên mới thì cảnh báo chỉ Tiền mặt / Chuyển khoản', async () => {
    const { CustomerInput } = await import('../src/components/shared');
    const known = base.partners.find((p) => p.isCustomer)!;
    const a = renderToString(<CustomerInput id="t" state={base} value={known.name} onChange={noop} />);
    expect(a).toContain('<datalist id="t-list">');
    expect(a).toContain(known.name);
    expect(a).not.toContain('Khách ngoài Danh mục');
    const b = renderToString(<CustomerInput id="t" state={base} value="Anh Ba Vận Tải" onChange={noop} />);
    expect(b).toContain('Khách ngoài Danh mục');
    const ha = renderToString(<OfficeHaVoWorkspace state={as(base, 'usr-office')} onUpdateState={noop} onOpenK80Ticket={noop} />);
    expect(ha).not.toContain('<select value="" class') ;
  });
});

describe('DEC-097: Hình thức thanh toán — TTTT Trực tiếp đứng đầu và chọn sẵn', () => {
  it('Thứ tự TTTT → TTT → TTS; mặc định TTTT + Tiền mặt', async () => {
    const { PaymentPanel, EMPTY_PAYMENT } = await import('../src/components/shared');
    expect(EMPTY_PAYMENT).toMatchObject({ paymentCategory: 'TTTT', directMethod: 'CASH' });
    const html = renderToString(<PaymentPanel state={base} value={EMPTY_PAYMENT} onChange={noop} />);
    const iTTTT = html.indexOf('TT — Trực tiếp');
    expect(iTTTT).toBeGreaterThan(-1);
    expect(iTTTT).toBeLessThan(html.indexOf('TTR — Trả trước'));
    expect(html.indexOf('TTR — Trả trước')).toBeLessThan(html.indexOf('TTS — Thanh toán sau'));
    expect(html).toMatch(/aria-checked="true"[^>]*><span[^>]*>TT — Trực tiếp/);
  });
});

describe('DEC-111: xuất hóa đơn từ phiếu thu', () => {
  const demo = createDemoState();
  it('trang khách hàng: ô dán mã bảo mật, chưa hiện form khi chưa tra cứu', () => {
    const html = renderToString(<InvoicePortal backend={demoBackend()} />);
    expect(html).toContain('Yêu cầu xuất hóa đơn');
    expect(html).toContain('aria-label="Mã bảo mật"');
    expect(html).not.toContain('Gmail nhận hóa đơn *'); // form chỉ hiện sau khi tra cứu đúng mã
    // DEC-113: hướng dẫn từng bước + xử lý khi sai thông tin / đã xuất
    expect(html).toContain('data-testid="invoice-guide"');
    expect(html).toContain('Cập nhật yêu cầu');
    expect(html).toContain('liên hệ Kế toán');
    // DEC-114: hướng dẫn nằm dưới ô mã bảo mật
    expect(html.indexOf('aria-label="Mã bảo mật"')).toBeLessThan(html.indexOf('data-testid="invoice-guide"'));
  });
  it('phiếu thu in kèm đường link + mã bảo mật', () => {
    const r = demo.paymentReceipts.find((x) => x.invoiceSecret)!;
    const html = renderToString(<ReceiptPrintSheet state={demo} receipt={r} printNo={1} />);
    expect(html).toContain('data-testid="invoice-secret"');
    expect(html).toContain('Quét để mở'); // QR nhỏ link trang xuất hóa đơn
    expect(html).toContain(r.invoiceSecret!);
    expect(html).toContain('#/hoa-don');
  });
  it('Phiếu thu có cột / lọc Hóa đơn; Kế toán thấy nút Đã xuất hóa đơn khi khách đã yêu cầu', async () => {
    const html = renderToString(<ReceiptsWorkspace state={as(demo, 'usr-acc')} onUpdateState={noop} />).replace(/<!-- -->/g, '');
    expect(html).toContain('>Trạng thái hóa đơn<');
    expect(html).toContain('>Trạng thái thanh toán<');
    expect(html).toContain('YÊU CẦU XHD');
    const req = demo.paymentReceipts.find((x) => x.invoiceStatus === 'YEU_CAU_XHD')!;
    const panel = renderToString(<InvoicePanel receipt={req} canIssue onIssue={noop} />);
    expect(panel).toContain('Đã xuất hóa đơn');
    expect(panel).toContain(req.invoiceRequest!.taxCode);
    expect(panel).toContain(req.invoiceSecret!); // DEC-112: hiện mã bảo mật để đối soát
    expect(panel).toContain('#/hoa-don'); // DEC-113: kèm đường link
    expect(renderToString(<InvoicePanel receipt={req} canIssue={false} onIssue={noop} />)).not.toContain('Đã xuất hóa đơn</button>');
    // DEC-130: phiếu trả trước → các yêu cầu theo lượt, Kế toán xuất từng yêu cầu
    const { prepaidInvoiceView } = await import('../src/services/invoice');
    const topup = demo.paymentReceipts.find((x) => x.purpose === 'PREPAID_TOPUP' && (x.invoiceGroups || []).length)!;
    const pp = renderToString(<InvoicePanel receipt={topup} canIssue onIssue={noop} prepaid={prepaidInvoiceView(demo, topup)} />).replace(/<!-- -->/g, '');
    // DEC-133: khối Xuất hóa đơn chỉ tóm tắt; trạng thái + yêu cầu nằm ở cột HÓA ĐƠN từng lượt
    expect(pp).toContain('data-testid="prepaid-invoice-summary"');
    const view = prepaidInvoiceView(demo, topup)!;
    const usage = renderToString(<MasterUsagePanel state={demo} code={topup.masterReceiptCode!} invoice={{ view, canIssue: true, onIssue: noop }} />).replace(/<!-- -->/g, '');
    expect(usage).toContain('>Hóa đơn<');
    expect((usage.match(/data-testid="lot-invoice"/g) || []).length).toBe(view.lots.length);
    const g = view.groups.find((x) => x.status === 'YEU_CAU_XHD') || view.groups[0];
    const detail = renderToString(<InvoiceGroupDetail view={view} groupId={g.id} canIssue onIssue={noop} />).replace(/<!-- -->/g, '');
    expect(detail).toContain('Yêu cầu 1');
    expect(detail).toContain(g.taxCode);
    if (g.status === 'YEU_CAU_XHD') expect(detail).toContain('Đã xuất hóa đơn</button>');
    expect(renderToString(<InvoiceGroupDetail view={view} canIssue onIssue={noop} />)).toContain('chưa gửi yêu cầu');
  });
});

// DEC-116: quy tắc chữ 16px cho ô nhập trên màn nhỏ nằm ở src/index.css (môi trường test không nạp CSS — kiểm tra bằng tay trên điện thoại)
describe('DEC-116: Đảo chuyển không có ghi chú tác nghiệp', () => {
  it('Đảo chuyển: không còn ô Ghi chú tác nghiệp', () => {
    const c = base.containers.find((x) => x.status === 'IN_YARD' && x.currentBlock)!;
    const html = renderToString(<YardShiftWorkspace state={base} onUpdateState={noop} />);
    expect(c).toBeTruthy();
    expect(html).not.toContain('Ghi chú tác nghiệp');
  });
});

describe('DEC-120: Góp ý', () => {
  const demo = createDemoState();
  const opts = [
    { id: 'TON_VO', label: 'Văn phòng → Tồn vỏ', group: 'Văn phòng', item: 'Tồn vỏ' },
    { id: 'VP_PHIEU_THU', label: 'Văn phòng → Phiếu thu', group: 'Văn phòng', item: 'Phiếu thu' },
  ];
  it('nút Góp ý + form chọn menu / nội dung + Góp ý của tôi', () => {
    expect(renderToString(<FeedbackButton state={demo} onUpdateState={noop} menuOptions={opts} />)).toContain('data-testid="feedback-button"');
    const html = renderToString(<FeedbackPanel state={as(demo, 'usr-forklift')} onUpdateState={noop} menuOptions={opts} />).replace(/<!-- -->/g, '');
    expect(html).toContain('aria-label="Menu góp ý"');
    expect(html).toContain('>Khác<');
    // DEC-123: chọn menu chính trước — chưa hiện ô Tính năng / Nội dung
    expect(html).toContain('>Văn phòng<');
    expect(html).not.toContain('aria-label="Tính năng góp ý"');
    expect(html).not.toContain('3. Nội dung góp ý');
    expect(html).toContain('Góp ý của tôi (1)');
  });
  it('Báo cáo → Góp ý có bộ lọc + Tra cứu', () => {
    const html = renderToString(<FeedbackReport state={as(demo, 'usr-admin')} onUpdateState={noop} menuOptions={opts} />);
    expect(html).toContain('Báo cáo Góp ý');
    expect(html).toContain('aria-label="Lọc nhanh thời gian"');
  });
});

describe('DEC-129: Tồn vỏ — thứ tự cột màn hình = thứ tự cột Excel', () => {
  it('mọi cột hiển thị trên màn đều có trong Excel, đúng thứ tự', async () => {
    const { yardStockSheet } = await import('../src/services/reports');
    const html = renderToString(<YardFeature state={base} onUpdateState={noop} />).replace(/<!-- -->/g, '');
    const thead = html.slice(html.indexOf('<thead'), html.indexOf('</thead>'));
    const screen = [...thead.matchAll(/<th[^>]*>([^<]+)<\/th>/g)].map((m) => m[1].trim().toUpperCase()).filter(Boolean);
    const excel = yardStockSheet(base.containers, base).columns;
    const positions = screen.map((label) => excel.findIndex((col) => col === label || col.startsWith(label + ' ')));
    screen.forEach((label, i) => expect(positions[i], `Excel thiếu cột "${label}"`).toBeGreaterThan(-1));
    for (let i = 1; i < positions.length; i++) expect(positions[i], `Sai thứ tự cột "${screen[i]}"`).toBeGreaterThan(positions[i - 1]);
  });
});

// DEC-134: bảng / danh sách — mỗi thông tin chỉ 1 dòng (không xuống dòng, cuộn ngang khi rộng)
describe('DEC-135: giới hạn chữ mỗi ô', () => {
  it('clipText cắt đúng N ký tự + "…"; CellText có title khi bị cắt', async () => {
    const { clipText, CellText, CELL_MAX } = await import('../src/components/shared');
    expect(clipText('ABC', 5)).toBe('ABC');
    const long = 'X'.repeat(60);
    expect(clipText(long, CELL_MAX.LONG)).toHaveLength(CELL_MAX.LONG);
    expect(clipText(long, CELL_MAX.LONG).endsWith('…')).toBe(true);
    const html = renderToString(<CellText text={long} max={CELL_MAX.LONG} />);
    expect(html).toContain(`title="${long}"`);
    expect(renderToString(<CellText text="Ngắn" />)).not.toContain('title=');
    expect(renderToString(<CellText text="" />)).toBe('-');
  });
});

describe('DEC-134: bảng 1 dòng', () => {
  const demo = createDemoState();
  it('Phiếu thu + Báo cáo Hạ vỏ / Cấp vỏ / Nhập tàu / Xuất tàu / Sửa chữa: bảng whitespace-nowrap', () => {
    const screens = [
      <ReceiptsWorkspace state={as(demo, 'usr-office')} onUpdateState={noop} />,
      ...(['BC_HA_VO', 'BC_CAP_VO', 'BC_NHAP_TAU', 'BC_XUAT_TAU', 'BC_SUA_CHUA'] as const).map((s) => <ReportsWorkspace state={demo} section={s} onOpenDossier={noop} />),
    ];
    for (const el of screens) {
      const html = renderToString(el);
      const tables = html.match(/<table[^>]*>/g) || [];
      for (const tb of tables) expect(tb).toContain('whitespace-nowrap');
    }
  });
});

// DEC-136: vị trí hiển thị icon định vị thay chữ "BLOCK-" (mã lưu vẫn BLOCK-…)
describe('DEC-136: vị trí dùng icon thay chữ BLOCK', () => {
  it('LocationText / blockLabel bỏ tiền tố BLOCK-, có icon; Tồn vỏ không hiện chữ BLOCK- ở cột vị trí', async () => {
    const { LocationText, blockLabel } = await import('../src/components/shared');
    expect(blockLabel('BLOCK-A')).toBe('A');
    const html = renderToString(<LocationText loc={{ currentBlock: 'BLOCK-A', currentBay: '17', currentRow: '02', currentTier: '02' }} />).replace(/<!-- -->/g, '');
    expect(html).toContain('data-testid="block-icon"');
    expect(html).toContain('>A / 17-02-02<');
    expect(html).toContain('title="BLOCK-A / 17-02-02"');
    expect(renderToString(<LocationText loc={{ currentBlock: null, currentBay: null, currentRow: null, currentTier: null }} />)).not.toContain('block-icon');
    const demo = createDemoState();
    const yard = renderToString(<YardFeature state={demo} onUpdateState={noop} />);
    expect(yard).toContain('data-testid="block-icon"');
  });
});

// DEC-137: Cấp vỏ — "Container được chọn" chia ô rõ ràng (chỉ đọc, tự điền khi chọn ở danh sách)
describe('DEC-137: Cấp vỏ — container được chọn chia ô', () => {
  it('có đủ 6 ô: Số container, Size/Type, Hãng tàu, Trạng thái, Đóng hàng, Vị trí', () => {
    const html = renderToString(<OfficeCapVoWorkspace state={as(base, 'usr-office')} onUpdateState={noop} onOpenK80Ticket={noop} />).replace(/<!-- -->/g, '');
    const i = html.indexOf('data-testid="selected-container"');
    expect(i).toBeGreaterThan(0);
    const box = html.slice(i, i + 4000);
    for (const l of ['Số container', 'Size/Type', 'Hãng tàu', 'Trạng thái', 'Đóng hàng', 'Vị trí']) expect(box).toContain(`>${l}</span>`);
    expect(box).toContain('bấm chọn ở danh sách bên trái');
  });
});

// DEC-139: cố định cột đầu khi cuộn ngang — Mã hồ sơ | Số container | Size | Type | Hãng tàu (tàu: Tên tàu + 5 cột); Excel cùng thứ tự
describe('DEC-139 / DEC-141: thứ tự 5 cột đầu (không cố định cột)', () => {
  const demo = createDemoState();
  const head = (html: string) => (html.match(/<th[^>]*>[\s\S]*?<\/th>/g) || []).map((th) => ({ sticky: /class="[^"]*sticky/.test(th), label: th.replace(/<[^>]+>/g, '').trim() }));
  const STD = ['Mã hồ sơ', 'Số container', 'Size', 'Type', 'Hãng tàu'];
  it('Tồn vỏ: 5 cột đầu đúng thứ tự; không cố định cột (DEC-141)', () => {
    const cols = head(renderToString(<YardFeature state={as(demo, 'usr-office')} onUpdateState={noop} />).replace(/<!-- -->/g, '')).filter((c) => c.label);
    expect(cols.slice(0, 5).map((c) => c.label)).toEqual(STD);
    expect(cols.some((c) => c.sticky)).toBe(false);
  });
  it('Excel cùng thứ tự 5 / 6 cột đầu', async () => {
    const r = await import('../src/services/reports');
    const STDX = ['SỐ CONTAINER', 'SIZE', 'TYPE', 'HÃNG TÀU'];
    expect(r.gateInSheet('HẠ VỎ', [], demo).columns.slice(0, 5)).toEqual(['MÃ HỒ SƠ', ...STDX]);
    expect(r.gateOutSheet('CẤP VỎ', demo, []).columns.slice(0, 5)).toEqual(['MÃ HỒ SƠ CẤP', ...STDX]);
    expect(r.repairReportSheet([]).columns.slice(0, 5)).toEqual(['MÃ HỒ SƠ', ...STDX]);
    expect(r.yardStockSheet([], demo).columns.slice(0, 5)).toEqual(['MÃ HỒ SƠ', ...STDX]);
    expect(r.vesselReportSheet('NHAP_TAU', []).columns.slice(0, 6)).toEqual(['TÊN TÀU', 'MÃ HỒ SƠ', ...STDX]);
    expect(r.vesselReportSheet('XUAT_TAU', []).columns.slice(0, 6)).toEqual(['TÊN TÀU', 'MÃ HỒ SƠ', ...STDX]);
  });
});

// DEC-140: Báo cáo Nhập / Xuất tàu — Trạng thái và Phân loại là 2 cột riêng (Excel cùng tên)
describe('DEC-140: báo cáo tàu tách Trạng thái / Phân loại', () => {
  it('Excel có cột TRẠNG THÁI và PHÂN LOẠI riêng', async () => {
    const r = await import('../src/services/reports');
    for (const m of ['NHAP_TAU', 'XUAT_TAU'] as const) {
      const cols = r.vesselReportSheet(m, []).columns;
      expect(cols.indexOf('PHÂN LOẠI')).toBe(cols.indexOf('TRẠNG THÁI') + 1);
      expect(cols).not.toContain('ĐÓNG HÀNG');
    }
  });
});

// DEC-142: Báo giá → Chờ báo giá — mỗi cont 1 dòng như Tồn vỏ
describe('DEC-142: Chờ báo giá 1 dòng', () => {
  it('bảng whitespace-nowrap, Date in ngày + giờ cùng dòng', () => {
    const demo = createDemoState();
    const html = renderToString(<FieldQueueWorkspaces mode="BG_CHO_BAO_GIA" state={as(demo, 'usr-quotation')} onUpdateState={noop} />).replace(/<!-- -->/g, '');
    expect(html).toMatch(/<table class="[^"]*whitespace-nowrap/);
    expect(html).toContain('data-testid="quote-row"');
    expect(html).not.toContain('block text-[10px] text-ink-muted');
  });
});

describe('DEC-145: design system v2 (navy + accent, Be Vietnam Pro)', () => {
  it('thành phần dùng chung lấy màu theo token, nhãn tác nghiệp theo op-*', async () => {
    const shared = await import('../src/components/shared');
    expect(shared.primaryBtn).toContain('bg-navy-900');
    expect(shared.primaryBtn).not.toContain('bg-blue-600');
    expect(shared.secondaryBtn).toContain('border-line-strong');
    expect(shared.labelCls).not.toContain('uppercase');
    expect(shared.linkCls).toBe('font-mono text-navy-700 hover:underline');
  });
});

describe('DEC-145: code giao diện chỉ dùng token design system (docs/DESIGN_SYSTEM.md)', () => {
  it('không còn class màu cũ bị cấm trong src/', () => {
    const files = import.meta.glob('../src/**/*.tsx', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
    expect(Object.keys(files).length).toBeGreaterThan(10);
    // 2026-12-11: chặn MỌI sắc độ màu Tailwind cũ (slate / gray / red / rose / emerald / green / blue) — chỉ dùng token (ink, line, navy, success-*, danger-*, warn-*…)
    const banned = /(^|[\s"'`:])(bg|text|border|ring|from|to|fill|stroke)-(slate|gray|red|rose|emerald|green|blue)-[0-9]+/m;
    const offenders = Object.entries(files).filter(([, src]) => banned.test(src)).map(([f]) => f);
    expect(offenders).toEqual([]);
  });
});

describe('DEC-146: Văn phòng → Nhập / Xuất tàu — bảng chi tiết tàu mỗi cột 1 thông tin, 1 dòng', () => {
  it('tách Size | Type | Hãng tàu | Trạng thái | Phân loại | Người thực hiện | Thời gian; không còn cột gộp', () => {
    const office = as(createInitialState(), 'usr-office');
    const nt = createVesselList(office, {
      mode: 'NHAP_TAU', vesselName: 'Ever Gentle', plannedAt: new Date().toISOString(), truckNos: ['15C-111.11'], shippingLineCode: 'MAERSK',
      importItems: [{ containerNo: 'TCLU1234567', size: '40', type: 'HC' }],
    }).state;
    const yardId = nt.containers.find((c) => c.status === 'IN_YARD')!.id;
    const both = createVesselList(nt, { mode: 'XUAT_TAU', destinationPort: 'VNHPHTM', vesselName: 'Wan Hai', plannedAt: new Date().toISOString(), truckNos: ['15C-333.33'], exportContainerIds: [yardId] }).state;
    for (const mode of ['NHAP_TAU', 'XUAT_TAU'] as const) {
      const list = both.vesselLists.find((l) => l.mode === mode)!;
      const html = renderToString(<ListDetail list={list} mode={mode} state={both} canManage run={() => true} onDeleted={noop} />).replace(/<!-- -->/g, '');
      expect(html).toMatch(/<table class="[^"]*whitespace-nowrap[^"]*" data-testid="vessel-detail-table"/);
      expect(html).toMatch(/Mã hồ sơ<\/th><th[^>]*>Số container<\/th><th[^>]*>Size<\/th><th[^>]*>Type<\/th><th[^>]*>Hãng tàu<\/th><th[^>]*>Trạng thái<\/th><th[^>]*>Phân loại<\/th>/);
      expect(html).toContain('>Người thực hiện</th>');
      expect(html).toMatch(/>Thời gian (nhập tàu|xuất tàu)<\/th>/); // 2026-12-12: ghi rõ mốc thời gian
      for (const merged of ['Size/Type', 'Trạng thái • Phân loại', 'Người / giờ', '>Giám định</th>']) expect(html).not.toContain(merged);
    }
    expect(renderToString(<ListDetail list={both.vesselLists.find((l) => l.mode === 'NHAP_TAU')!} mode="NHAP_TAU" state={both} canManage run={() => true} onDeleted={noop} />)).toContain('MAERSK');
  });
});

describe('DEC-147: Giám định – Hạ vỏ có tab Chờ giám định trên kệ', () => {
  it('dữ liệu Demo có cont W-SURVEY → hiện tab với số đếm', () => {
    const s = as(createDemoState(), 'usr-inspector');
    const html = renderToString(<InspectorHaVoMobile state={s} onUpdateState={noop} />).replace(/<!-- -->/g, '');
    expect(html).toContain('data-testid="inspector-tab-TREN_KE"');
    expect(html).toMatch(/Giám định sau \([1-9]/);
    expect(html).toContain('max-w-lg');
  });
});

describe('DEC-155: màn đăng nhập (chế độ database)', () => {
  it('dựng được, không dùng màu cũ', async () => {
    const { LoginScreen } = await import('../src/features/auth/LoginScreen');
    const html = renderToString(<LoginScreen onSignIn={async () => {}} />);
    expect(html).toContain('data-testid="login-screen"');
    expect(html).toContain('bg-navy-900');
  });
});

describe('DEC-155: giao diện ghi dữ liệu chỉ qua services/api.ts', () => {
  it('màn hình / thành phần không import hàm ghi thẳng từ file nghiệp vụ gốc', async () => {
    const api = await import('../src/services/api');
    const writeNames = new Set(Object.keys(api));
    const files = import.meta.glob(['../src/features/**/*.tsx', '../src/components/**/*.tsx', '../src/app/**/*.tsx'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
    const bad: string[] = [];
    const re = /import\s*\{([^}]*)\}\s*from\s*['"][./]*services\/(depotOperations|payments|vessel|invoice|feedback|driverRoute)['"]/g;
    for (const [path, src] of Object.entries(files)) {
      for (const m of src.matchAll(re)) {
        m[1].split(',').map((x) => x.trim().replace(/^type\s+/, '').split(/\s+as\s+/)[0]).filter((n) => writeNames.has(n)).forEach((n) => bad.push(`${path}: ${n} (${m[2]})`));
      }
    }
    expect(bad).toEqual([]);
  });
});

describe('DEC-164: bảng danh sách đồng bộ chiều cao dòng (mốc Tồn vỏ 40px)', () => {
  it('mọi <table> trong màn hình / thành phần có class "data-table" (trừ bảng không phải danh sách)', () => {
    // Bảng không phải danh sách: bảng phí trên phiếu in, bảng con trong hồ sơ / ô Chi phí / ô danh sách lệnh cấp
    const NOT_LIST = ['/components/ReceiptPrint.tsx', '/components/MasterDossierModal.tsx', '/components/shared.tsx', '/features/office/OfficeWorkspaces.tsx#mt-2'];
    const files = import.meta.glob(['../src/features/**/*.tsx', '../src/components/**/*.tsx'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
    const bad: string[] = [];
    for (const [path, src] of Object.entries(files)) {
      for (const m of src.matchAll(/<table className="([^"]*)"/g)) {
        if (m[1].includes('data-table')) continue;
        if (NOT_LIST.some((x) => { const [f, mark] = x.split('#'); return path.endsWith(f) && (!mark || m[1].includes(mark)); })) continue;
        bad.push(`${path}: <table className="${m[1]}">`);
      }
    }
    expect(bad).toEqual([]);
  });
});

describe('Danh mục Sửa chữa + kính lúp ảnh cửa cont', () => {
  it('Danh mục Sửa chữa (DEC-173): 3 tab, mặc định DANH SÁCH NHÂN VIÊN SỬA CHỮA (user vai trò Sửa chữa), thiếu cấu hình được báo', () => {
    const html = renderToString(<RepairTeamCatalog state={{ ...createInitialState(), currentUser: createInitialState().staffUsers.find((u) => u.roles.includes('ADMIN'))! }} onUpdateState={() => {}} />);
    for (const t of ['NHÂN VIÊN SỬA CHỮA', 'TỔ SỬA CHỮA', 'BẬC THỢ']) expect(html).toContain(t);
    expect(html).toContain('whitespace-nowrap');
    expect(html).toMatch(/<tr[^>]*cursor-pointer[^>]*>.*NV-006/); // usr-repair
    expect(html).toContain('Thiếu cấu hình');
    expect(html).not.toContain('Hoặc nhập họ tên nhân viên'); // bỏ gõ tên tay (DEC-173)
  });

  it('PhotoZoom: ảnh nhỏ có kính lúp + bấm để phóng to', async () => {
    const { PhotoZoom } = await import('../src/components/shared');
    const html = renderToString(<PhotoZoom src="https://example.invalid/door.jpg" alt="Ảnh cửa container" className="h-28 w-44" />);
    expect(html).toContain('cursor-zoom-in');
    expect(html).toContain('bấm để phóng to');
    expect(html).toContain('https://example.invalid/door.jpg');
  });
});

describe('DEC-057: mã QR tác nghiệp THẬT + quét bằng camera', () => {
  it('Mã QR tạo được, thưa (phiên bản nhỏ → quét nhanh), đúng nội dung', async () => {
    const QR = await import('qrcode');
    const code = base.k80Tickets[0].qrCode;
    const qr = QR.create(code, { errorCorrectionLevel: 'M' });
    expect(qr.version).toBeLessThanOrEqual(3); // ≤ 29×29 ô — đọc trong tích tắc
    expect(qr.segments.map((s) => s.data.toString()).join('')).toBe(code);
    expect(await QR.toDataURL(code, { errorCorrectionLevel: 'M', margin: 1 })).toMatch(/^data:image\/png;base64,/);
  });

  it('Phiếu K80 dùng mã QR thật (không còn hình minh họa); màn hiện trường + Trả chứng từ có nút camera quét', () => {
    const ticket = base.k80Tickets[0];
    const k80 = renderToString(<K80TicketModal ticket={ticket} state={base} onClose={noop} />);
    expect(k80).toContain(`aria-label="Mã QR ${ticket.qrCode}"`);
    expect(k80).not.toContain('lucide-qr-code');
    const field = renderToString(<FieldQueueWorkspaces mode="XN_CHO_HA_VO" state={as(base, 'usr-forklift')} onUpdateState={noop} />);
    expect(field).toContain('Mở camera quét QR');
    expect(renderToString(<DocumentReturnWorkspace state={as(base, 'usr-office')} onUpdateState={noop} />)).toContain('Mở camera quét QR');
  });

  it('DEC-176: Chờ sửa chữa không quét QR — tìm theo số container', () => {
    const html = renderToString(<FieldQueueWorkspaces mode="SC_CHO_SUA_CHUA" state={as(base, 'usr-repair')} onUpdateState={noop} />);
    expect(html).toContain('data-testid="repair-search"');
    expect(html).toContain('Tìm theo số container');
    expect(html).not.toContain('Mở camera quét QR');
    expect(html).not.toContain('Quét mã QR trên phiếu EEIR');
  });

  it('DEC-176: màn chụp ảnh kiểu iPhone — nút chụp, số ảnh / tối đa, nút đèn, Xong', async () => {
    const { PhotoCamera } = await import('../src/components/PhotoCamera');
    const html = renderToString(<PhotoCamera title="Hoàn thành sửa chữa" count={3} max={30} onAdd={noop} onClose={noop} />).replace(/<!-- -->/g, '');
    expect(html).toContain('aria-label="Chụp ảnh"');
    expect(html).toContain('3/30');
    expect(html).toContain('Bật đèn');
    expect(html).toContain('Xong');
    expect(html).toContain('capture="environment"'); // dự phòng: camera của máy
  });

  it('DEC-176 + DEC-178: hồ sơ container có ảnh sửa chữa nhưng KHÔNG tải ảnh — chỉ nút XEM ẢNH (n)', () => {
    const demo = createDemoState();
    const wo = demo.workOrders.find((w) => w.category === 'REPAIR' && w.workStatus === 'COMPLETED' && w.repairPhotos?.length)!;
    // DEC-183: mở hồ sơ chưa mở chi tiết → không có ảnh nào
    const closed = renderToString(<MasterDossierModal state={demo} masterDossierCode={wo.masterDossierCode} onClose={noop} />);
    expect(closed).not.toContain('<img');
    const html = renderToString(<HistoryTable history={dossierHistory(demo, resolveDossier(demo, wo.masterDossierCode)!)} printMode />).replace(/<!-- -->/g, '');
    expect(html).toContain('data-testid="repair-photo-list"');
    // 2026-12-13 (người dùng): ảnh chỉ còn REMARK + nút PDF — không tải / không hiện ảnh nào (thay DEC-182)
    expect(html).toContain('Ảnh sửa chữa');
    expect(html).toContain(`${wo.repairPhotos!.length} ảnh`);
    expect(html).toContain('Ảnh giám định');
    expect(html).not.toContain('<img');
  });

  it('DEC-182: PhotoGallery autoShow — hiện ảnh ngay, không có nút XEM ẢNH', async () => {
    const { PhotoGallery } = await import('../src/components/shared');
    const html = renderToString(<PhotoGallery photos={['data:image/jpeg;base64,AA']} alt="Ảnh cửa container" className="h-24 w-36" autoShow />).replace(/<!-- -->/g, '');
    expect(html).toContain('<img');
    expect(html).not.toContain('XEM ẢNH');
  });

  it('DEC-178: PhotoGallery — chưa bấm thì không có ảnh; không có ảnh thì không hiện nút', async () => {
    const { PhotoGallery } = await import('../src/components/shared');
    const html = renderToString(<PhotoGallery photos={['ANH-GATE-IN/2026/10/29/HV-1.jpg']} alt="Ảnh cửa container" className="h-24 w-36" />).replace(/<!-- -->/g, '');
    expect(html).toContain('XEM ẢNH (1)');
    expect(html).not.toContain('<img');
    expect(renderToString(<PhotoGallery photos={[undefined]} alt="Ảnh cửa container" className="h-24 w-36" />)).toBe('');
  });
});

describe('DEC-166: màn Danh mục → Phân loại đóng hàng', () => {
  it('Admin thấy form thêm + bảng theo hãng; Văn phòng chỉ xem; hãng không dùng được liệt kê', async () => {
    const { StuffingClassCatalog } = await import('../src/features/catalog/StuffingClassCatalog');
    const { setStuffingClassActive } = await import('../src/services/depotOperations');
    let s = as(createInitialState(), 'usr-admin');
    for (const code of ['M', 'K', 'E']) s = setStuffingClassActive(s, { shippingLineCode: 'ONE', code, isActive: false });
    const admin = renderToString(<StuffingClassCatalog state={s} onUpdateState={noop} />).replace(/<!-- -->/g, '');
    expect(admin).toContain('Thêm phân loại đóng hàng');
    expect(admin).toContain('data-table');
    expect(admin).toMatch(/không dùng phân loại.*ONE/);
    const office = renderToString(<StuffingClassCatalog state={as(s, 'usr-office')} onUpdateState={noop} />);
    expect(office).not.toContain('Thêm phân loại đóng hàng');
    expect(office).not.toContain('Ngừng dùng</button>');
  });
});

describe('DEC-179 + DEC-180: menu Báo cáo chỉ có bộ phận, báo cáo con là tab', () => {
  it('Menu chỉ có bộ phận (không có báo cáo con); trang bộ phận hiện đúng tab theo quyền; màn mới có bộ lọc + Tra cứu', async () => {
    const { App } = await import('../src/app/App');
    const { DepartmentReportPage } = await import('../src/features/reports/ReportsWorkspace');
    const demo = createDemoState();
    const admin = renderToString(<App initialState={as(demo, 'usr-admin')} />).replace(/<!-- -->/g, '');
    for (const t of ['Giám định', 'Văn phòng', 'Vệ sinh', 'Xe nâng', 'Sửa chữa']) expect(admin).toContain(t);
    for (const t of ['Xuất vỏ', 'Nhập vỏ', 'Sản lượng sửa chữa', 'Tổng hợp']) expect(admin).not.toContain(`>${t}<`);
    const page = (dept: Parameters<typeof DepartmentReportPage>[0]['dept'], user: string) =>
      renderToString(<DepartmentReportPage dept={dept} state={as(demo, user)} onOpenDossier={noop} />).replace(/<!-- -->/g, '');
    const vp = page('BC_BP_VAN_PHONG', 'usr-office');
    for (const t of ['HẠ VỎ', 'CẤP VỎ', 'XUẤT VỎ', 'NHẬP VỎ', 'TỔNG HỢP']) expect(vp).toContain(`>${t}<`);
    const sc = page('BC_BP_SUA_CHUA', 'usr-repair');
    expect(sc).toContain('>CHI TIẾT<');
    expect(sc).toContain('>SẢN LƯỢNG SỬA CHỮA<');
    expect(page('BC_BP_VAN_PHONG', 'usr-repair')).toContain('chưa được xem báo cáo');
    for (const [dept, title] of [['BC_BP_GIAM_DINH', 'Báo cáo Giám định — Chi tiết'], ['BC_BP_VE_SINH', 'Báo cáo Vệ sinh — Chi tiết'], ['BC_BP_XE_NANG', 'Báo cáo Xe nâng — Chi tiết']] as const) {
      const html = page(dept, 'usr-admin');
      expect(html).toContain(title);
      expect(html).toContain('Tra cứu');
      expect(html).toContain('aria-label="Lọc nhanh thời gian"');
    }
  });
});

describe('DEC-185: ĐỔI CONTAINER khi chờ trả chứng từ cấp vỏ', () => {
  const strip = (h: string) => h.replace(/<!-- -->/g, '');
  it('Trả chứng từ có nút ĐỔI CONTAINER; cửa sổ đổi có 2 lý do + cont thay thế; Xe nâng thấy nhãn hạ lại / hạ khu sửa chữa', async () => {
    const { SwapContainerModal } = await import('../src/features/office/SwapContainerModal');
    const { swapCandidates, swapGateOutContainer } = await import('../src/services/depotOperations');
    const demo = as(createDemoState(), 'usr-office');
    const order = demo.gateOutOrders.find((o) => o.status === 'GATE_OUT_OK' && !o.documentsReturnedAt)!;
    expect(strip(renderToString(<DocumentReturnWorkspace state={demo} onUpdateState={noop} />))).toContain('title="Đổi container"');

    const modal = strip(renderToString(<SwapContainerModal state={demo} gateOutOrderId={order.id} onClose={noop} onDone={noop} />));
    expect(modal).toContain('Khách kén vỏ, yêu cầu đổi cont khác'); // 2026-12-06: thẻ lý do (không đánh số)
    expect(modal).toContain('Container phát sinh hư hỏng, không đủ điều kiện cấp khách');
    const fresh = swapCandidates(demo, order.id)[0];
    expect(modal).toContain(fresh.containerNo);

    const s = swapGateOutContainer(demo, { gateOutOrderId: order.id, reason: 'DAMAGE', newContainerNo: fresh.containerNo });
    // Xe nâng — Chờ hạ vỏ: cont trả về có nhãn tác nghiệp ĐỔI CONT (danh sách chờ mặc định thu gọn → kiểm tra dòng danh sách)
    const back = s.containers.find((c) => c.masterDossierCode === order.masterDossierCode && c.containerNo === order.containerNo)!;
    expect(getFieldQueue(s, 'XN_CHO_HA_VO').some((c) => c.id === back.id)).toBe(true);
    const row = strip(renderToString(<QueueListRow state={s} container={back} extra="HẠ KHU SỬA CHỮA (cont hư)" onClick={noop} />));
    expect(row).toContain('ĐỔI CONT');
    // DEC-186: Chờ cấp vỏ — cont cấp thay cũng mang nhãn ĐỔI CONT
    const freshRow = strip(renderToString(<QueueListRow state={s} container={s.containers.find((c) => c.containerNo === fresh.containerNo && c.status === 'ALLOCATED')!} extra="CHỜ HẠ CONT CŨ TRƯỚC" onClick={noop} />));
    expect(freshRow).toContain('ĐỔI CONT');
  });
});

describe('DEC-189: Danh mục chung → Database', () => {
  it('Demo (không có database): hiện thông báo, không số liệu giả', async () => {
    const { DatabaseHealthWorkspace } = await import('../src/features/catalog/DatabaseHealthWorkspace');
    const html = renderToString(<DatabaseHealthWorkspace />);
    expect(html).toContain('data-testid="db-health-demo"');
    expect(html).not.toContain('db-health-checks');
  });
});

describe('DEC-191: User - Role dạng tab + Thông tin chi tiết ở icon khiên', () => {
  const strip = (h: string) => h.replace(/<!-- -->/g, '');
  it('Tab DANH SÁCH NHÂN VIÊN (mặc định) + VAI TRÒ & QUYỀN; cột Phòng ban / Thông tin chi tiết', () => {
    const html = strip(renderToString(<UserRoleCatalog state={as(base, 'usr-admin')} onUpdateState={noop} />));
    expect(html).toContain('DANH SÁCH NHÂN VIÊN');
    expect(html).toContain('VAI TRÒ &amp; QUYỀN');
    expect(html).toContain('THÊM NHÂN VIÊN');
    for (const col of ['Mã NV', 'Họ và tên', 'Phòng ban', 'Vai trò', 'Tên đăng nhập', 'Thông tin chi tiết', 'Trạng thái']) expect(html).toContain(`>${col}<`);
    expect(html).toContain('Thiếu 5 mục');
  });
  it('Thông tin chi tiết của mình: chỉ xem, ô trống ghi Chưa cập nhật', async () => {
    const { MyProfile } = await import('../src/components/AccountMenu');
    const html = strip(renderToString(<MyProfile user={{ ...base.staffUsers[0], gender: 'NU', birthYear: 1990 }} onClose={noop} />));
    expect(html).toContain('Nữ');
    expect(html).toContain('1990');
    expect(html).toContain('Chưa cập nhật');
    expect(html).not.toContain('<input');
  });
});

describe('DEC-192: Trả chứng từ CẤP VỎ hiện đủ lệnh + icon nâng hạ; đổi cont khi chưa nâng hạ', () => {
  const strip = (h: string) => h.replace(/<!-- -->/g, '');
  it('chưa nâng hạ: icon vàng, nút Trả chứng từ khóa, vẫn có ĐỔI CONTAINER; đã nâng hạ: icon xanh', async () => {
    const demo = as(createDemoState(), 'usr-office');
    const html = strip(renderToString(<DocumentReturnWorkspace state={demo} onUpdateState={noop} />));
    const { releaseTicketsInProgress } = await import('../src/services/driverRoute');
    const rows = releaseTicketsInProgress(demo);
    expect(rows.some((r) => !r.lifted)).toBe(true);
    expect(html.match(/data-testid="next-FORKLIFT_RELEASE"/g)!.length).toBe(rows.filter((r) => !r.lifted).length); // 2026-12-13: 1 icon việc kế tiếp
    expect(html).toMatch(/data-testid="next-(OFFICE_RETURN|SURVEY_RELEASE_PHOTO|CLEANING|FORKLIFT_PLACE)"/);
    expect(html).toContain('title="Chưa nâng hạ — chờ Xe nâng cấp cont"');
    expect(html.match(/title="Đổi container"/g)!.length).toBeGreaterThanOrEqual(rows.length);
    const { SwapContainerModal } = await import('../src/features/office/SwapContainerModal');
    const wait = rows.find((r) => !r.lifted)!;
    expect(strip(renderToString(<SwapContainerModal state={demo} gateOutOrderId={wait.order.id} onClose={noop} onDone={noop} />))).toContain('CHƯA NÂNG HẠ');
  });
});

describe('DEC-194: Văn phòng → Cấp vỏ có ô Tác nghiệp', () => {
  it('mặc định Release for customer; có lựa chọn Release for sale', () => {
    const html = renderToString(<OfficeCapVoWorkspace state={as(base, 'usr-office')} onUpdateState={noop} onOpenK80Ticket={noop} />).replace(/<!-- -->/g, '');
    expect(html).toContain('data-testid="release-purpose"');
    expect(html).toMatch(/<option value="CUSTOMER" selected="">Release for customer<\/option>/);
    expect(html).toContain('Release for sale');
    expect(html).not.toContain('data-testid="sale-code"'); // chỉ hiện khi chọn Release for sale
  });
});

describe('DEC-195: Danh mục Container có mã ISO 6346', () => {
  it('khung mã ISO hiện bảng Size - Type → mã', async () => {
    const { ContainerIsoCodeCard } = await import('../src/features/catalog/ContainerIsoCodeCard');
    const html = renderToString(<ContainerIsoCodeCard state={as(base, 'usr-admin')} isAdmin onUpdateState={noop} />).replace(/<!-- -->/g, '');
    expect(html).toContain('Mã ISO 6346 theo Size - Type');
    expect(html).toContain('40HC');
    expect(html).toContain('45G1');
    expect(html).toContain('L5G1');
  });
});

describe('DEC-197: Danh mục chung → EDI hãng tàu (chạy thử)', () => {
  it('màn có nhãn CHẠY THỬ, ô giờ file, bộ mã; chưa tạo thì chưa có file', async () => {
    const { EdiDryRun } = await import('../src/features/catalog/EdiWorkspace');
    const html = renderToString(<EdiDryRun state={as(base, 'usr-admin')} />).replace(/<!-- -->/g, '');
    expect(html).toContain('data-testid="edi-dry-run"');
    expect(html).toContain('Chưa gửi Maersk');
    expect(html).toContain('Giờ file (HH:00)');
    expect(html).toContain('Mã app cũ (2200 / 4200 / 4500)');
    expect(html).not.toContain('data-testid="edi-file"');
  });
});


// DEC-203: Giám định Hạ vỏ cont MSK — khối tình trạng eEIR (3 phần như app Maersk, 7 mặt cont)
import { CedexGridPicker, EeirSurveyFields } from '../src/components/EeirSurveyFields';
import { InspectionFields, EMPTY_INSPECTION } from '../src/components/InspectionFields';

describe('DEC-203: tình trạng eEIR ở Giám định', () => {
  it('3 phần Không hư / Hao mòn / Hư bên thứ 3, đủ 11 mặt như app eEIR, trạng thái tự tính', () => {
    const html = renderToString(
      <EeirSurveyFields
        value={{ size: '40', noDamagePhotos: ['data:a'], wearTearPhotos: [], damages: [{ id: 'd1', side: 'L', location: 'LT89', damageType: 5, source: 2, photos: ['data:b'] }] }}
        onChange={noop}
      />
    ).replace(/<!-- -->/g, '');
    for (const id of ['eeir-no-damage', 'eeir-wear-tear', 'eeir-third-party']) expect(html).toContain(`data-testid="${id}"`);
    for (const side of ['Cửa (D)', 'Mặt trước (F)', 'Vách trái (L)', 'Vách phải (R)', 'Nóc (T)', 'Khung đáy (U)', 'Sàn (B)', 'Mặt ngoài (E)', 'Bên trong (I)', 'Không xác định (N)', 'Toàn bộ cont (X)']) expect(html).toContain(side);
    expect(html).toContain('2/60 ảnh'); // ảnh cửa + 1 ảnh không hư (app eEIR: 20)
    expect(html).toMatch(/data-testid="eeir-condition"[^>]*>DAMAGE</);
    expect(html.match(/data-testid="eeir-damage-item"/g)?.length).toBe(1);
  });

  it('form Giám định: hãng MSK thay mục 1 bằng nút GIÁM ĐỊNH THEO eEIR + W-SURVEY', () => {
    const html = renderToString(
      <InspectionFields value={EMPTY_INSPECTION} onChange={noop} progressive allowDeferred stuffingOptions={['M', 'K', 'E']} survey={{ value: { noDamagePhotos: [], wearTearPhotos: [], damages: [] }, onChange: noop }} />
    );
    expect(html).toContain('data-testid="condition-eeir"');
    expect(html).toContain('data-testid="condition-deferred"');
    expect(html).not.toContain('>AV<');
  });

  it('DEC-204: GIÁM ĐỊNH SAU — ẩn mục 1, chỉ còn Vệ sinh', () => {
    const html = renderToString(
      <InspectionFields value={{ ...EMPTY_INSPECTION, condition: 'W-SURVEY' }} onChange={noop} progressive hideCondition stuffingOptions={['M', 'K', 'E']} survey={{ value: { noDamagePhotos: [], wearTearPhotos: [], damages: [] }, onChange: noop }} />
    );
    expect(html).not.toContain('data-testid="condition-eeir"');
    expect(html).not.toContain('1. TÌNH TRẠNG');
    expect(html).toContain('3. TÌNH TRẠNG VỆ SINH');
    expect(html).not.toContain('4. AGE');
  });
});

describe('Giám định gộp Hạ vỏ + Cấp vỏ (như app giám định): danh sách IN / OUT + MoveType', () => {
  it('danh sách có bộ lọc Gate in / Gate out, bộ đếm cont, ô tìm; dòng IN từ phiếu Hạ vỏ', async () => {
    const { InspectionHistoryList, inspectionRows } = await import('../src/features/inspector/InspectionHistoryList');
    const html = renderToString(<InspectionHistoryList state={base} onOpen={noop} />).replace(/<!-- -->/g, '');
    expect(html).toContain('data-testid="inspection-history"');
    expect(html).toContain('>Gate in<');
    expect(html).toContain('>Gate out<');
    expect(html).toContain('placeholder="Nhập 7 số seri"');
    expect(html).toContain('data-testid="inspection-count"');
    const rows = inspectionRows(base);
    expect(rows.some((r) => r.kind === 'IN')).toBe(true);
    expect(rows.every((r, i) => i === 0 || (rows[i - 1].at || '') >= (r.at || ''))).toBe(true); // mới nhất trên cùng
  });
});

describe('Xe nâng theo MNR-V3: màn Nâng hạ ô vuông', () => {
  it('màn chính: thẻ CHỜ HẠ / CHỜ CẤP / TÀU, ô vuông theo quyền, số chờ đỏ, nút +; bấm ô → màn tác nghiệp + nút quay lại', async () => {
    const { ForkliftHome } = await import('../src/components/ForkliftHome');
    const all = ['XN_CHO_HA_VO', 'XN_CHO_CAP_VO', 'XN_DAO_CHUYEN', 'XN_NHAP_TAU', 'XN_XUAT_TAU'] as const;
    const html = renderToString(<ForkliftHome tasks={[...all]} badges={{ XN_CHO_HA_VO: 3 }} active={null} onOpen={noop} renderTask={() => null} />).replace(/<!-- -->/g, '');
    expect(html).toContain('data-testid="forklift-home"');
    expect(html).toContain('NÂNG HẠ');
    expect(html).toContain('aria-label="ĐẢO CHUYỂN TRONG BÃI"');
    expect(html).toContain('aria-label="Đảo chuyển trong bãi"');
    expect(html).toMatch(/bg-danger-fg[^>]*>3</);
    const only = renderToString(<ForkliftHome tasks={['XN_DAO_CHUYEN']} badges={{}} active={null} onOpen={noop} renderTask={() => null} />);
    expect(only).not.toContain('HẠ VỎ');
    const sub = renderToString(<ForkliftHome tasks={[...all]} badges={{}} active="XN_DAO_CHUYEN" onOpen={noop} renderTask={() => <p>màn đảo chuyển</p>} />);
    expect(sub).toContain('Về màn Nâng hạ');
    expect(sub).toContain('màn đảo chuyển');
  });
});

describe('Khung mobile: thanh tab đáy theo bộ phận + tab con + thanh trạng thái đáy', () => {
  it('mỗi bộ phận 1 tab (số việc chờ cam nhấp nháy), tab con khi ≥ 2 màn; thanh đáy có By MT + giờ', async () => {
    const { MobileTabBar, MobileSubTabs, MobileStatusBar } = await import('../src/components/MobileShell');
    const Icon = () => <svg />;
    const html = renderToString(<MobileTabBar active="GD_HA_VO" onSelect={noop} items={[
      { id: 'GD_HA_VO', top: 'GD', bottom: 'Giám định', icon: Icon, badge: 3, urgent: true },
      { id: 'VP_HA_VO', top: 'VP', bottom: 'Văn phòng', icon: Icon, badge: 0 },
    ]} />).replace(/<!-- -->/g, '');
    expect(html).toContain('data-testid="mobile-tab-bar"');
    expect(html).toContain('lg:hidden');
    expect(html).toContain('aria-label="Giám định"');
    expect(html).toContain('aria-current="page"');
    expect(html).toMatch(/bg-amber-500[^>]*>3</); // 2026-12-06: thanh bộ phận mới — chấm số chờ màu cam
    expect(renderToString(<MobileTabBar active="" onSelect={noop} items={[]} />)).toBe('');
    const { DeptHome } = await import('../src/components/DeptHome');
    const home = renderToString(<DeptHome title="Văn phòng" icon={Icon} onOpen={noop} tasks={[{ id: 'VP_HA_VO', top: 'HẠ', bottom: 'VỎ', icon: Icon, badge: 2 }, { id: 'VP_PHIEU_THU', top: 'PHIẾU', bottom: 'THU', icon: Icon }]} />).replace(/<!-- -->/g, '');
    expect(home).toContain('data-testid="dept-home"');
    expect(home).toContain('aria-label="HẠ VỎ"');
    expect(home).toContain('2 việc chờ');
    const sub = renderToString(<MobileSubTabs active="a" onSelect={noop} items={[{ id: 'a', label: 'Hạ vỏ' }, { id: 'b', label: 'Nhập tàu' }]} />);
    expect(sub).toContain('data-testid="mobile-sub-tabs"');
    expect(renderToString(<MobileSubTabs active="a" onSelect={noop} items={[{ id: 'a', label: 'X' }]} />)).toBe('');
    const bar = renderToString(<MobileStatusBar />);
    expect(bar).toContain('data-testid="mobile-status-bar"');
    expect(bar).toContain('>MT<');
  });
});

describe('Ô nhập số container (theo app giám định): 4 chữ + 7 số, gợi ý, nút QUÉT', () => {
  it('2 ô chữ lớn, gợi ý tiếp đầu ngữ, nút quét khi có onScan; đủ 11 ký tự → báo đã nhập đủ', async () => {
    const { ContainerNoInput } = await import('../src/components/ContainerNoInput');
    const html = renderToString(<ContainerNoInput value="" onChange={noop} onScan={noop} />);
    expect(html).toContain('aria-label="4 chữ tiếp đầu ngữ"');
    expect(html).toContain('input-xl');
    expect(html).toContain('aria-label="Quét số cont bằng camera"');
    expect(html).toContain('>MSKU<');
    const done = renderToString(<ContainerNoInput value="CSQU3054383" onChange={noop} />);
    expect(done).toContain('Đã nhập đủ số container');
    expect(done).not.toContain('QUÉT SỐ CONT');
  });
});

describe('DEC-209: nhập chỗ hư 5 bước theo CODE CEDEX', () => {
  const code = (kind: 'COMPONENT' | 'DAMAGE' | 'METHOD', c: string, extra = {}) => ({ id: c, shippingLineCode: 'MSK', kind, code: c, name: c, isActive: true, ...extra });
  const catalog = { components: [code('COMPONENT', 'PAA', { sides: ['L'], rows: ['T'] })], damages: [code('DAMAGE', 'DT', { eeirType: 5 })], methods: [code('METHOD', 'GS')] };
  it('chỗ hư mới mở bước ① Bộ phận, thanh 1–5, bộ phận lọc theo vị trí', async () => {
    const { DamageSteps } = await import('../src/components/DamageSteps');
    const html = renderToString(<DamageSteps catalog={catalog} location="LT89" value={{}} onChange={noop} />).replace(/<!-- -->/g, '');
    expect(html).toContain('data-testid="damage-steps"');
    expect(html).toContain('1. Bộ phận');
    expect(html).toContain('>PAA<');
    expect(renderToString(<DamageSteps catalog={catalog} location="RT89" value={{}} onChange={noop} />).replace(/<!-- -->/g, '')).toContain('Chưa có mã bộ phận cho mặt R');
  });
  it('chỗ hư đã nhập → thu gọn, thanh số hiện mã đã chọn', async () => {
    const { DamageSteps } = await import('../src/components/DamageSteps');
    const html = renderToString(<DamageSteps catalog={catalog} location="LT89" value={{ component: 'PAA', damageCode: 'DT', method: 'GS', qty: 1 }} onChange={noop} />);
    expect(html).not.toContain('1. Bộ phận');
    expect(html).toContain('>PAA<');
    expect(html).toContain('>DT<');
  });
});

describe('DEC-203: sơ đồ lưới vị trí hư', () => {
  it('mặt trước F: ô đánh số trái → phải 4-3-2-1 (đứng ngoài nhìn vào); cửa D vẫn 1-2-3-4', async () => {
    const { CedexGridPicker } = await import('../src/components/EeirSurveyFields');
    const firstRow = (side: 'F' | 'D') => (renderToString(<CedexGridPicker side={side} location={side} onChange={noop} />).match(/aria-label="Ô [A-Z]+(\d)"/g) || []).slice(0, 4).map((s) => s.slice(-2, -1)).join('');
    expect(firstRow('F')).toBe('4321');
    expect(firstRow('D')).toBe('1234');
  });
  it('lưới ảnh đã chụp: bấm ảnh để xem to + nút xóa từng ảnh (PhotoThumbs dùng cho eEIR / Cấp vỏ / Sửa chữa)', async () => {
    const { PhotoThumbs } = await import('../src/components/EeirSurveyFields');
    const html = renderToString(<PhotoThumbs photos={['data:image/jpeg;base64,AA', 'data:image/jpeg;base64,BB']} alt="Ảnh cấp vỏ" onRemove={noop} />);
    expect(html).toContain('aria-label="Xem to Ảnh cấp vỏ 1"');
    expect(html).toContain('aria-label="Xóa Ảnh cấp vỏ 2"');
    expect(renderToString(<PhotoThumbs photos={[]} alt="x" onRemove={noop} />)).toBe('');
  });
  it('form chi tiết hư mở được, không còn ô gõ tay mã CEDEX', () => {
    const html = renderToString(<EeirSurveyFields value={{ noDamagePhotos: [], wearTearPhotos: [], damages: [] }} onChange={noop} />);
    expect(html).not.toContain('VD T89');
    // chưa chọn SIZE CONT → chỉ hiện ô chọn size, chưa hiện 3 phần
    expect(html).toContain('data-testid="eeir-size"');
    expect(html).not.toContain('data-testid="eeir-no-damage"');
  });
  it('Nhập tàu: size cố định theo danh sách tàu, không có ảnh cửa (0/60)', () => {
    const html = renderToString(<EeirSurveyFields value={{ size: '20', noDamagePhotos: [], wearTearPhotos: [], damages: [] }} onChange={noop} fixedSize="20" hasDoorPhoto={false} />).replace(/<!-- -->/g, '');
    expect(html).toContain('data-testid="eeir-fixed-size"');
    expect(html).toContain('(theo danh sách tàu)');
    expect(html).toContain('0/60 ảnh');
    expect(html).not.toContain('aria-pressed');
  });
  it('vách trái 40 = 10 cột × 4 hàng (H T B G), nóc 2 hàng, cửa 4 cột; mặt E không có lưới', () => {
    const cellsOf = (h: string) => (h.match(/aria-label="Ô /g) || []).length;
    expect(cellsOf(renderToString(<CedexGridPicker side="L" location="L" onChange={noop} />))).toBe(40);
    expect(cellsOf(renderToString(<CedexGridPicker side="T" location="T" onChange={noop} />))).toBe(20);
    expect(cellsOf(renderToString(<CedexGridPicker side="D" location="D" onChange={noop} />))).toBe(16);
    expect(renderToString(<CedexGridPicker side="E" location="EXXX" onChange={noop} />)).toBe('');
    expect(renderToString(<CedexGridPicker side="L" location="LT89" onChange={noop} />)).toContain('>LT89<');
  });
});

// DEC-205: PWA — cài lên điện thoại như ứng dụng; trên máy tính mở bằng link như cũ
import { existsSync, readFileSync } from 'node:fs';
import { isIosSafari } from '../src/lib/pwa';
describe('DEC-205: PWA cài như ứng dụng', () => {
  it('manifest đủ trường cài đặt + icon 192 / 512 / maskable tồn tại; index.html gắn manifest', () => {
    const m = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf-8'));
    expect(m).toMatchObject({ name: 'MATRAN DEPOT', start_url: '/', scope: '/', display: 'standalone' });
    expect(m.icons.map((i: { sizes: string; purpose: string }) => `${i.sizes}:${i.purpose}`)).toEqual(['192x192:any', '512x512:any', '512x512:maskable']);
    for (const i of m.icons) expect(existsSync(`public${i.src}`)).toBe(true);
    const html = readFileSync('index.html', 'utf-8');
    expect(html).toContain('rel="manifest" href="/manifest.webmanifest"');
    expect(html).toContain('rel="apple-touch-icon"');
  });

  it('service worker không lưu dữ liệu nghiệp vụ: bỏ qua tên miền khác (Supabase / ảnh kho) và lệnh ghi', () => {
    const sw = readFileSync('public/sw.js', 'utf-8');
    expect(sw).toContain("if (req.method !== 'GET') return;");
    expect(sw).toContain('if (url.origin !== self.location.origin) return;');
  });

  it('nhận đúng iPhone Safari (hiện hướng dẫn Thêm vào Màn hình chính)', () => {
    expect(isIosSafari('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1')).toBe(true);
    expect(isIosSafari('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) CriOS/120.0 Mobile Safari/604.1')).toBe(false);
    expect(isIosSafari('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0 Safari/537.36')).toBe(false);
  });
});

// Dòng CURRENT MOVE • LOCATION trên màn Giám định cont MSK (người dùng duyệt 2026-11-02)
import { EeirMoveLine } from '../src/components/EeirMoveLine';
describe('eEIR: dòng CURRENT MOVE trên màn Giám định', () => {
  it('Hạ vỏ / Cấp sale hiện đúng Current Move + Location, chỉ đọc', () => {
    const st = createDemoState();
    const hv = renderToString(<EeirMoveLine state={st} source="HA_VO" />).replace(/<!-- -->/g, '');
    expect(hv).toContain('IN-EMPTY-IMPORT_RETURN');
    expect(hv).toContain('3HY - MATRAN DEPOT');
    expect(hv).not.toMatch(/<(input|select|button)/);
    expect(renderToString(<EeirMoveLine state={st} source="CAP_SALE" />)).toContain('OUT-EMPTY-POSITION');
  });
});

// DEC-206: Danh mục chung → Sửa chữa → CODE CEDEX
import { CedexCatalog } from '../src/features/catalog/CedexCatalog';
import { upsertRepairCodes } from '../src/services/cedexCatalog';
describe('DEC-206: tab CODE CEDEX', () => {
  it('Admin thấy NHẬP EXCEL / THÊM MÃ + bảng MÃ SỬA CHỮA đúng cột mẫu; Văn phòng chỉ xem', () => {
    const base = createDemoState();
    const s = upsertRepairCodes(as(base, 'usr-admin'), { shippingLineCode: 'MSK', rows: [{ itemName: 'DR008', repairMode: '03', repairName: 'General - Replace missing rivets', maxQty: 7, manHour: 0.1, repairCode: '0804', materialRate: 9215.85 }] });
    const html = renderToString(<CedexCatalog state={s} isAdmin run={() => true} />).replace(/<!-- -->/g, '');
    for (const t of ['MÃ VỊ TRÍ', 'MÃ HƯ HỎNG', 'MÃ VẬT LIỆU', 'MÃ SỬA CHỮA', 'data-testid="excel-menu"', 'THÊM MÃ', 'Material Rate (Excluding VAT)', '9,215.85', '0804']) expect(html).toContain(t);
    expect(html).toContain('data-table');
    const view = renderToString(<CedexCatalog state={as(s, 'usr-office')} isAdmin={false} run={() => true} />);
    expect(view).not.toContain('THÊM MÃ'); // Văn phòng: chỉ xem (menu Excel chỉ có Xuất)
    expect(view).toContain('DR008');
  });
});

// DEC-207: Báo giá AEMS — cont MSK chờ báo giá
import { AemsQuoteForm } from '../src/features/quotation/AemsQuoteForm';
import { saveAemsQuotation } from '../src/services/aemsQuotation';
describe('DEC-207: form Báo giá AEMS', () => {
  it('chưa lưu: dòng tạo sẵn từ Giám định (TPI T + Loc), đủ khối giờ công / tổng tiền; nút xác nhận khóa khi chưa Approved', () => {
    const s = as(createDemoState(), 'usr-quotation');
    const c = s.containers.find((x) => x.needsQuotation && x.shippingLineCode === 'MSK' && !x.aemsQuote)!;
    const html = renderToString(<AemsQuoteForm state={s} container={c} onSave={() => {}} onApproval={() => {}} onConfirm={() => {}} />).replace(/<!-- -->/g, '');
    for (const t of ['Damage Code', 'Repair Code', 'Repair Loc code', 'TPI', 'Man Hrs/pc', 'Material cost/pc', 'Ordinary Hours', 'Preparation Time', 'Total Labor Cost', 'Total Third Party', 'Chưa lưu', 'VND • VAT 0']) expect(html).toContain(t);
    expect((html.match(/data-testid="aems-line"/g) || []).length).toBeGreaterThan(0);
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>XÁC NHẬN CHỜ SỬA CHỮA/);
    // Repair Code: ô gõ số + gợi ý (datalist) theo Mode — không gợi ý mã giờ công / PREPARATION
    expect(html).toContain('data-testid="aems-repair-code"');
    expect(html).toMatch(/<datalist id="aems-repair-codes-[^"]+">.*value="0804"/);
    expect(html).not.toMatch(/<datalist[^>]*>.*value="0003"/);
  });
  it('đã lưu: hiện trạng thái Draft + khối cập nhật trạng thái Maersk', () => {
    const s0 = as(createDemoState(), 'usr-quotation');
    const c0 = s0.containers.find((x) => x.needsQuotation && x.shippingLineCode === 'MSK' && !x.aemsQuote)!;
    const s = saveAemsQuotation(s0, { containerNo: c0.containerNo, lines: [{ damageCode: 'CU', repairCode: '0804', locCode: 'LB34', tpi: 'T', pcs: 1 }] });
    const c = s.containers.find((x) => x.id === c0.id)!;
    const html = renderToString(<AemsQuoteForm state={s} container={c} onSave={() => {}} onApproval={() => {}} onConfirm={() => {}} />).replace(/<!-- -->/g, '');
    expect(html).toMatch(/data-testid="aems-approval">Draft</);
    for (const t of ['CẬP NHẬT TRẠNG THÁI', 'Pending Approval', 'Approved', 'Rejected', 'Work Order AEMS']) expect(html).toContain(t);
  });
});

describe('Màn Điều hành (2026-12-05): các lượt đang mở theo bước chờ — PC bảng cột, điện thoại ô gọn', () => {
  it('đủ bước theo quyền Văn phòng, có tồn bãi + tổng việc chờ; Giám định không vào được', async () => {
    const { OperationsBoard, operationStages } = await import('../src/features/dashboard/OperationsBoard');
    const { canOpenMenu } = await import('../src/services/permissions');
    const demo = createDemoState();
    const office = as(demo, 'usr-office');
    const html = renderToString(<OperationsBoard state={office} onOpenMenu={() => {}} />);
    expect(html).toContain('data-testid="operations-board"');
    expect(html).toContain('Tồn bãi');
    expect(html).toContain('data-testid="stage-VP_TRA_CHUNG_TU"');
    expect(html).toContain('lg:grid-cols-4');
    expect(operationStages(demo).length).toBe(8);
    expect(canOpenMenu(as(demo, 'usr-inspector').currentUser, 'DIEU_HANH')).toBe(false);
    expect(canOpenMenu(office.currentUser, 'DIEU_HANH')).toBe(true);
  });
});

describe('Ô tìm số cont đầu trang (2026-12-05): mọi màn → mở hồ sơ', () => {
  it('gõ ≥ 3 ký tự mới tìm; cont trong bãi xếp trước; header có ô tìm', async () => {
    const { searchContainers } = await import('../src/components/GlobalContainerSearch');
    const demo = createDemoState();
    const c = demo.containers[0];
    expect(searchContainers(demo, 'AB')).toEqual([]);
    expect(searchContainers(demo, c.containerNo).some((x) => x.id === c.id)).toBe(true);
    const r = searchContainers(demo, c.containerNo.slice(4, 8));
    expect(r.length).toBeLessThanOrEqual(8);
    const firstOut = r.findIndex((x) => x.status === 'GATED_OUT');
    if (firstOut >= 0) expect(r.slice(firstOut).every((x) => x.status === 'GATED_OUT')).toBe(true);
    expect(renderToString(<App initialState={as(demo, 'usr-office')} />)).toContain('data-testid="global-search"');
  });
});

describe('DEC-212: bảng .data-table → thẻ trên điện thoại', () => {
  it('CSS dưới 1024px ẩn tiêu đề, mỗi dòng 1 thẻ 2 cột có nhãn data-label', async () => {
    const fs = await import('node:fs');
    const css = fs.readFileSync('src/index.css', 'utf8');
    expect(css).toContain('@media (max-width: 1023.98px)');
    expect(css).toContain('.data-table > thead { display: none; }');
    expect(css).toContain('content: attr(data-label)');
  });
});

describe('DEC-212: Tồn vỏ điện thoại = thẻ gọn, máy tính = bảng', () => {
  it('có danh sách thẻ lg:hidden và bảng hidden lg:block', () => {
    const demo = createDemoState();
    const html = renderToString(<YardFeature state={as(demo, 'usr-office')} onUpdateState={noop} />);
    expect(html).toContain('data-testid="yard-cards"');
    expect(html).toContain('hidden rounded-lg border border-line bg-white lg:block');
  });
});

describe('DEC-212: Tài chính điện thoại = thẻ gọn', () => {
  it('có thẻ phiếu thu (lg:hidden) + bảng bọc hidden lg:block', async () => {
    // danh sách tải sau (usePagedReport) → kiểm tra mã nguồn
    const src = (await import('node:fs')).readFileSync('src/features/receipts/ReceiptsWorkspace.tsx', 'utf8');
    expect(src).toContain('data-testid="receipt-cards"');
    expect(src).toContain('<ScrollTable className="hidden lg:block"');
  });
});

describe('M&R Sửa chữa (theo tab MNR app MNR-V3): Danh sách M&R + nút + nghiệm thu', () => {
  it('danh sách cont CHỜ SC + nút + Chụp ảnh nghiệm thu MNR', async () => {
    const { RepairMobile } = await import('../src/features/field-queues/RepairMobile');
    const demo = createDemoState();
    const html = renderToString(<RepairMobile state={as(demo, 'usr-repair')} onUpdateState={noop} />).replace(/<!-- -->/g, '');
    // 2026-12-12: màn ngoài M&R như Xe nâng — 2 ô MNR LIST | BÁO CÁO (bộ lọc chỉ ở Báo cáo)
    expect(html).toContain('data-testid="repair-home"');
    expect(html).toContain('MNR LIST');
    expect(html).toContain('BÁO CÁO');
    expect(html).toContain('CHỜ SC');
    expect(html).not.toContain('Lọc trạng thái');
  });
});

describe('Giám định Cấp vỏ (2026-12-05): ô tìm + Danh sách chờ chụp ảnh cấp vỏ (thẻ, chia trang)', () => {
  it('màn Cấp vỏ không còn danh sách lịch sử — chỉ hàng chờ chụp', async () => {
    const demo = createDemoState();
    const html = renderToString(<InspectorHaVoMobile section="CAP_VO" state={as(demo, 'usr-inspector')} onUpdateState={noop} />).replace(/<!-- -->/g, '');
    expect(html).toContain('data-testid="release-photo-queue"');
    expect(html).toContain('Danh sách chờ chụp ảnh cấp vỏ');
    expect(html).not.toContain('data-testid="inspection-history"');
  });
});

describe('Giám định Hạ vỏ (2026-12-05): lọc thời gian mặc định Hôm nay, ẩn cont đã OUT', () => {
  it('only=IN: không có ô Thời gian; cont đã ra bãi không hiện', async () => {
    const { InspectionHistoryList } = await import('../src/features/inspector/InspectionHistoryList');
    const demo = createDemoState();
    const out = demo.containers.find((c) => c.status === 'GATED_OUT')!;
    const html = renderToString(<InspectionHistoryList state={demo} onOpen={noop} only="IN" />);
    expect(html).not.toContain('aria-label="Thời gian"'); // 2026-12-13: Đã hạ vỏ chỉ còn cont Văn phòng chưa làm — bỏ lọc thời gian
    const officeDone = demo.gateInOrders.find((o) => o.status === 'GATE_IN_OK' && o.containerNo)!;
    expect(html).not.toContain(`>${officeDone.masterDossierCode}<`); // Văn phòng làm xong → biến mất
    expect(out).toBeTruthy();
    expect(html).not.toContain(`>${out.masterDossierCode}<`);
  });
});

describe('Giám định sau (2026-12-05): thẻ như Đã giám định; xong thì sang Đã giám định', () => {
  it('cont W-SURVEY chỉ ở tab Giám định sau (ô IN đồng hồ), không ở Đã giám định', async () => {
    const { InspectionHistoryList } = await import('../src/features/inspector/InspectionHistoryList');
    const { pendingRackInspections: pr } = await import('../src/services/depotOperations');
    const demo = createDemoState();
    const c = pr(demo)[0];
    expect(c).toBeTruthy();
    const done = renderToString(<InspectionHistoryList state={demo} onOpen={noop} only="IN" />);
    expect(done).not.toContain(`>${c.containerNo}<`);
    const html = renderToString(<InspectorHaVoMobile section="HA_VO" state={as(demo, 'usr-inspector')} onUpdateState={noop} />);
    expect(html).toContain('data-testid="inspector-tab-TREN_KE"');
  });
});

describe('Xe nâng — tìm cont rồi làm (2026-12-06)', () => {
  it('màn Nâng hạ có ô tìm 7 số; panel render được', async () => {
    const { ForkliftQuickPanel } = await import('../src/features/forklift/ForkliftQuickPanel');
    const demo = as(createDemoState(), 'usr-forklift');
    const html = renderToString(<ForkliftQuickPanel state={demo} onUpdateState={noop} onOpenTask={noop} />);
    expect(html).toContain('data-testid="forklift-quick"');
    expect(html).toContain('aria-label="Tìm container xe nâng"');
  });
});

describe('Giám định — tìm cont rồi làm (2026-12-06)', () => {
  it('ô tìm ở màn Giám định; render được', async () => {
    const { InspectorQuickPanel } = await import('../src/features/inspector/InspectorQuickPanel');
    const html = renderToString(<InspectorQuickPanel state={as(createDemoState(), 'usr-inspector')} onIntent={noop} onOpenVessel={noop} />);
    expect(html).toContain('data-testid="inspector-quick"');
    expect(html).toContain('aria-label="Tìm container giám định"');
  });
});

describe('DEC-217: trạng thái cont đồng nhất như Tồn vỏ', () => {
  it('ConditionBadge: AV xanh, DAMAGE đỏ, W-SURVEY nhãn W-SURVEY', async () => {
    const { ConditionBadge } = await import('../src/components/shared');
    expect(renderToString(<ConditionBadge condition="AV" />)).toContain('bg-success-bg text-success-fg');
    expect(renderToString(<ConditionBadge condition="DAMAGE" />)).toContain('bg-danger-bg text-danger-fg');
    expect(renderToString(<ConditionBadge condition="W-SURVEY" />)).toContain('GIÁM ĐỊNH SAU');
    // màn mobile mới không tự tô màu chữ trạng thái
    const fs = await import('node:fs');
    for (const f of ['src/features/inspector/ReleasePhotoQueue.tsx', 'src/features/inspector/InspectionHistoryList.tsx', 'src/features/forklift/ForkliftQuickPanel.tsx']) {
      expect(fs.readFileSync(f, 'utf8')).toContain('ConditionBadge');
    }
  });
});

describe('Ảnh giám định = file PDF (2026-12-06, đổi tên 2026-12-13)', () => {
  it('tạo được PDF từ phiếu Hạ vỏ; W-SURVEY chưa có hồ sơ', async () => {
    const { buildInspectionPdf } = await import('../src/components/inspectionPdf');
    const { InspectionPhotoSet } = await import('../src/components/InspectionPhotoSet');
    const demo = createDemoState();
    const gi = demo.gateInOrders.find((g) => g.survey && g.conditionClass !== 'W-SURVEY')!;
    const blob = await buildInspectionPdf({ order: gi, sizeType: '40HC', depot: 'TEST' });
    expect(blob.size).toBeGreaterThan(500);
    expect(renderToString(<InspectionPhotoSet order={gi} />)).toContain('aria-label="Ảnh giám định PDF');
    const ws = demo.gateInOrders.find((g) => g.conditionClass === 'W-SURVEY')!;
    expect(renderToString(<InspectionPhotoSet order={ws} />)).toContain('chưa có ảnh');
  });
});

describe('DEC-227: Danh mục chung → Import tồn đầu kỳ', () => {
  it('màn có hướng dẫn cột, nút tải file; chưa có file thì khóa Ghi vào hệ thống', async () => {
    const { OpeningStockImport } = await import('../src/features/catalog/OpeningStockImport');
    const html = renderToString(<OpeningStockImport state={as(base, 'usr-admin')} onUpdateState={() => {}} />).replace(/<!-- -->/g, '');
    expect(html).toContain('data-testid="opening-stock-import"');
    expect(html).toContain('Số container | Size | Type | Hãng tàu | Ngày vào bãi | Trạng thái | AGE');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>.*Ghi vào hệ thống/);
  });
});

describe('DEC-229: hộp thoại Hủy đã thanh toán', () => {
  it('báo trước cách xử lý tiền, nút XÁC NHẬN HỦY khóa khi chưa có lý do', async () => {
    const { CancelPaidModal } = await import('../src/features/office/CancelPaidModal');
    const { createDemoState } = await import('../src/services/demoData');
    const d = as(createDemoState(), 'usr-office');
    const o = d.gateOutOrders.find((x) => x.status === 'GATE_OUT_OK' && !x.documentsReturnedAt)!;
    const html = renderToString(<CancelPaidModal state={d} target={{ kind: 'GATE_OUT', id: o.id }} onClose={() => {}} onDone={() => {}} />).replace(/<!-- -->/g, '');
    expect(html).toContain('data-testid="cancel-paid"');
    expect(html).toContain('Hoàn tiền (phiếu PHT-)');
    expect(html).toContain('Xe nâng hạ lại bãi');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*data-testid="cancel-paid-confirm"/);
  });
});


describe('DEC-230: Báo cáo Văn phòng → Công nợ TTS / Đối soát tiền', () => {
  it('2 tab có bộ lọc thời gian + nút Tra cứu; Văn phòng thấy, Giám định không', async () => {
    const { DebtReportView, ReconReportView } = await import('../src/features/reports/FinanceReports');
    const { canOpenMenu } = await import('../src/services/permissions');
    const d = as(createInitialState(), 'usr-office');
    expect(renderToString(<DebtReportView state={d} onOpenDossier={() => {}} />)).toContain('data-testid="debt-report"');
    expect(renderToString(<ReconReportView state={d} />)).toContain('data-testid="recon-report"');
    expect(canOpenMenu(d.currentUser, 'BC_CONG_NO')).toBe(true);
    expect(canOpenMenu(as(d, 'usr-inspector').currentUser, 'BC_DOI_SOAT')).toBe(false);
  });
});

describe('DEC-231 (2026-12-12): Hồ sơ container — sửa trực tiếp, nút bút chì cạnh X, phần đầu nền nhạt', () => {
  it('Văn phòng thấy nút bút chì; Xe nâng không; phần đầu không còn nền navy đậm', async () => {
    const { MasterDossierModal } = await import('../src/components/MasterDossierModal');
    const { createDemoState } = await import('../src/services/demoData');
    const d = as(createDemoState(), 'usr-office');
    const gi = d.gateInOrders.find((o) => o.status === 'GATE_IN_OK')!;
    const html = renderToString(<MasterDossierModal masterDossierCode={gi.masterDossierCode} state={d} onClose={() => {}} onUpdateState={() => {}} />);
    expect(html).toContain('data-testid="dossier-edit"');
    expect(html).toContain('bg-navy-50');
    expect(html).not.toMatch(/<header class="bg-navy-900/);
    const fork = renderToString(<MasterDossierModal masterDossierCode={gi.masterDossierCode} state={as(d, 'usr-forklift')} onClose={() => {}} onUpdateState={() => {}} />);
    expect(fork).not.toContain('data-testid="dossier-edit"');
  });
});

describe('2026-12-12: danh sách chọn nhiều Vệ sinh / MNR LIST', async () => {
  const { PickRow, PickHeader, PickBar } = await import('../src/features/field-queues/PickQueue');
  it('dòng chọn tô xanh + tích; nút > mở thông tin; đầu danh sách có Chọn tất cả / Hủy chọn tất cả', () => {
    const on = renderToString(<ul><PickRow code="VS" codeCls="" selected expanded onToggle={noop} onExpand={noop} line1="A" line2="B" detail={<span>CHI-TIET</span>} /></ul>);
    expect(on).toContain('bg-accent-soft');
    expect(on).toContain('CHI-TIET');
    const off = renderToString(<ul><PickRow code="VS" codeCls="" selected={false} expanded={false} onToggle={noop} onExpand={noop} line1="A" line2="B" detail={<span>CHI-TIET</span>} /></ul>);
    expect(off).not.toContain('CHI-TIET');
    expect(renderToString(<PickHeader title="X" total={5} selected={2} onAll={noop} onNone={noop} />)).not.toContain('Hủy chọn tất cả'); // 1 nút bật / tắt
    expect(renderToString(<PickHeader title="X" total={5} selected={5} onAll={noop} onNone={noop} />)).toContain('Hủy chọn tất cả');
    expect(renderToString(<PickBar count={3} total={9} onClear={noop} label="Hoàn tất" onAction={noop} />).replace(/<[^>]+>/g, '')).toContain('Đã chọn 3/9');
  });
  it('màn Vệ sinh dùng danh sách chọn nhiều', () => {
    const html = renderToString(<FieldQueueWorkspaces startInList mode="VS_CHO_VE_SINH" state={as(base, 'usr-cleaning')} onUpdateState={noop} />);
    expect(html).toContain('cleaning-pick-list');
  });
});

describe('DEC-236: màn Lái xe — Nhập tàu', async () => {
  const { DriverVesselMobile } = await import('../src/features/driver/DriverVesselMobile');
  it('chưa gán xe → báo liên hệ Admin; có xe → khung max-w-lg, 2 tab', () => {
    const driver = { ...base.staffUsers[0], id: 'usr-lx', roles: ['DRIVER' as const] };
    const noCar = renderToString(<DriverVesselMobile state={{ ...base, currentUser: driver }} onUpdateState={noop} />);
    expect(noCar).toContain('driver-no-vehicle');
    const html = renderToString(<DriverVesselMobile state={{ ...base, currentUser: { ...driver, vehicles: [{ truckNo: '15C-111.11', trailerNo: '15R-1' }] } }} onUpdateState={noop} />);
    expect(html).toContain('max-w-lg');
    expect(html).toContain('Chọn cont');
    expect(html).toContain('Đã đăng ký');
  });
});

describe('2026-12-12: ô tìm số cont mobile thống nhất (ContSearch)', async () => {
  const fs = await import('node:fs');
  const { ContSearch } = await import('../src/components/shared');
  it('1 kiểu: kính lúp, bàn phím số, nút X khi có chữ', () => {
    const html = renderToString(<ContSearch value="123" onChange={noop} />);
    expect(html).toMatch(/inputmode="numeric"/i);
    expect(html).toContain('Xóa ô tìm');
    expect(html).toContain('Nhập 7 số seri');
  });
  it('màn mobile không tự viết ô tìm số cont riêng', () => {
    const files = ['field-queues/RepairMobile.tsx', 'field-queues/FieldQueueWorkspaces.tsx', 'forklift/ForkliftQuickPanel.tsx', 'forklift/RepairPlacementList.tsx', 'forklift/YardShiftWorkspace.tsx',
      'inspector/InspectionHistoryList.tsx', 'inspector/InspectorHaVoMobile.tsx', 'inspector/InspectorQuickPanel.tsx', 'inspector/ReleasePhotoQueue.tsx', 'vessel/VesselFieldMobile.tsx', 'driver/DriverVesselMobile.tsx'];
    for (const f of files) {
      const src = fs.readFileSync(`src/features/${f}`, 'utf8');
      expect(src, f).toContain('<ContSearch');
      expect(src, f).not.toMatch(/placeholder="(Nhập 7 số seri|Tìm số cont(ainer)?|Gõ số cont[^"]*)"/);
    }
  });
});

describe('2026-12-12: thẻ danh sách mobile 1 kiểu (cardRowCls / cardLine1Cls / cardLine2Cls)', async () => {
  const fs = await import('node:fs');
  it('các màn mobile dùng class thẻ chung, không tự viết lại', () => {
    for (const f of ['field-queues/FieldQueueWorkspaces.tsx', 'field-queues/RepairMobile.tsx', 'field-queues/PickQueue.tsx', 'forklift/YardShiftWorkspace.tsx', 'inspector/InspectionHistoryList.tsx',
      'inspector/InspectorHaVoMobile.tsx', 'inspector/ReleasePhotoQueue.tsx', 'vessel/VesselFieldMobile.tsx', 'driver/DriverVesselMobile.tsx']) {
      const src = fs.readFileSync(`src/features/${f}`, 'utf8');
      expect(src, f).toMatch(/cardLine2Cls/);
      expect(src, f).not.toContain('whitespace-nowrap text-[11px] text-ink-muted"');
    }
  });
});

describe('2026-12-12: Vệ sinh màn ngoài (VỆ SINH | BÁO CÁO) + tìm nhanh', () => {
  it('mở Vệ sinh → màn ngoài có ô tìm nhanh 7 số + 2 ô', () => {
    const html = renderToString(<FieldQueueWorkspaces mode="VS_CHO_VE_SINH" state={as(base, 'usr-cleaning')} onUpdateState={noop} />);
    expect(html).toContain('cleaning-home');
    expect(html).toContain('cont-search');
    expect(html).toContain('VỆ SINH');
    expect(html).toContain('BÁO CÁO');
  });
});

describe('2026-12-13: ô Quét QR tìm được theo 7 số seri', () => {
  it('gõ 7 số seri ở Xe nâng Chờ hạ vỏ → gợi ý đúng cont trong hàng chờ', () => {
    const demo = createDemoState();
    const c = getFieldQueue(demo, 'XN_CHO_HA_VO')[0];
    expect(c).toBeTruthy();
    const serial = c.containerNo.slice(4);
    const html = renderToString(<FieldQueueWorkspaces mode="XN_CHO_HA_VO" state={as(demo, 'usr-forklift')} onUpdateState={noop} initialScannedQr={serial} />).replace(/<!-- -->/g, '');
    expect(html).toContain('scan-serial-hits');
    expect(html).toContain(c.containerNo.slice(4));
  });
});

describe('2026-12-13: Xe nâng Đảo chuyển — lịch sử lưu mọi tác nghiệp vị trí', async () => {
  const { YardShiftWorkspace } = await import('../src/features/forklift/YardShiftWorkspace');
  it('có hạ vỏ (IN), cấp vỏ (OUT), đảo chuyển (ĐC) — kể cả cont đã ra bãi', () => {
    const demo = createDemoState();
    const html = renderToString(<YardShiftWorkspace state={as(demo, 'usr-forklift')} onUpdateState={noop} />).replace(/<!-- -->/g, '');
    expect(html).toContain('Lịch sử nâng hạ / đảo chuyển');
    expect(html).toContain(`>${demo.locationHistory.length}<`);
    const kinds = new Set(demo.locationHistory.map((h) => h.actionType));
    expect(kinds.has('INITIAL_BLOCK') && kinds.has('YARD_SHIFT')).toBe(true);
  });
});

describe('2026-12-13: vị trí hiển thị ghi liền Khu + Dãy (A1, KEGD1)', async () => {
  const { blockLabel, LocationText } = await import('../src/components/shared');
  it('blockLabel / LocationText', () => {
    expect(blockLabel('BLOCK-A-1')).toBe('A1');
    expect(blockLabel('BLOCK-A-03')).toBe('A3');
    expect(blockLabel('BLOCK-KE-GD-1')).toBe('KEGD1');
    expect(blockLabel('BLOCK-SUA-CHUA')).toBe('SUACHUA');
    expect(blockLabel('BLOCK-A / 04-02-01')).toBe('A / 04-02-01'); // dữ liệu cũ 3 chiều giữ nguyên
    const html = renderToString(<LocationText loc={{ currentBlock: 'BLOCK-KE-GD', currentBay: '02', currentRow: null, currentTier: null }} />).replace(/<!-- -->/g, '');
    expect(html).toContain('</svg>KEGD2</span>');
  });
});

describe('DEC-240 / DEC-243: EDI — Điều hành → EDI MAERSK (danh sách file) + Cài đặt chung → EDI hãng tàu (cài đặt)', async () => {
  const { EdiWorkspace, EdiFilesWorkspace } = await import('../src/features/catalog/EdiWorkspace');
  const { EdiFilesTab, EdiSftpTab, EdiAutoTab } = await import('../src/features/catalog/EdiTransferTabs');
  it('tab Danh sách file mặc định; SFTP không có ô mật khẩu; Tự động gửi có bật / tắt + thử lại', () => {
    const ad = as(base, 'usr-admin');
    const html = renderToString(<EdiWorkspace state={ad} onUpdateState={noop} />);
    for (const k of ['DRY', 'SFTP', 'AUTO']) expect(html).toContain(`edi-tab-${k}`);
    expect(html).not.toContain('edi-tab-FILES'); // DEC-243: danh sách file ở Điều hành
    const files = renderToString(<EdiFilesWorkspace state={ad} onUpdateState={noop} />);
    expect(files).toContain('edi-files');
    expect(files).not.toContain('edi-tab-SFTP'); // không có cài đặt
    expect(renderToString(<EdiFilesTab state={ad} onUpdateState={noop} />)).toContain('Thời gian tạo');
    const sftp = renderToString(<EdiSftpTab state={ad} onUpdateState={noop} />);
    expect(sftp).not.toMatch(/type="password"/);
    expect(sftp).toContain('supabase secrets set');
    const auto = renderToString(<EdiAutoTab state={ad} onUpdateState={noop} />);
    expect(auto).toContain('xx:00');
    expect(auto).toContain('tự thử lại');
  });
});

describe('DEC-240: cảnh báo EDI gửi lỗi trên thanh trên cùng (Điều hành + Văn phòng)', async () => {
  const { EdiAlertBadge } = await import('../src/components/EdiAlertBadge');
  const fs = await import('node:fs');
  it('có file LỖI → ô cảnh báo; 0 → không hiện; App đặt ô giữa header cho nhóm DH / VP', () => {
    expect(renderToString(<EdiAlertBadge count={2} onOpen={noop} />).replace(/<!-- -->/g, '')).toContain('LỖI: 2 file');
    expect(renderToString(<EdiAlertBadge count={0} onOpen={noop} />)).toBe('');
    const app = fs.readFileSync('src/app/App.tsx', 'utf8');
    expect(app).toMatch(/activeGroup?.key === 'DH' || activeGroup?.key === 'VP'/);
    expect(app).toContain('<EdiAlertBadge');
  });
});

describe('2026-12-13: Tồn vỏ + Cấp vỏ — chỉ danh sách cuộn, tiêu đề cột đứng yên', () => {
  it('bảng nằm trong ScrollTable (thead dính, mép dưới = dòng phân trang)', async () => {
    const fs = await import('node:fs');
    for (const f of ['src/features/yard/YardFeature.tsx', 'src/features/office/OfficeWorkspaces.tsx', 'src/features/quotation/QuotationWorkspace.tsx', 'src/features/receipts/ReceiptsWorkspace.tsx']) {
      expect(fs.readFileSync(f, 'utf8')).toContain('<ScrollTable');
    }
    const demo = createDemoState();
    const html = renderToString(<YardFeature state={as(demo, 'usr-office')} onUpdateState={noop} />);
    expect(html).toContain('lg:[&amp;_thead]:sticky');
  });
});

describe('2026-12-13: Trả chứng từ — tìm 7 số seri, 2 danh sách chờ phân trang + cuộn', () => {
  it('ô tìm dùng matchContainerNo, mỗi danh sách có ScrollTable + Pager', async () => {
    const src = (await import('node:fs')).readFileSync('src/features/office/DocumentReturnWorkspace.tsx', 'utf8');
    expect(src).toContain('matchContainerNo(t.containerNo, code)');
    expect(src).toContain('<ScrollTable');
    expect(src).toContain('<Pager');
    expect(src).toContain('7 số seri');
    expect(src).toContain('truckHit(t.truckNo)'); // tìm theo 4–5 số cuối biển số
  });
});

describe('DEC-242: Mẫu in — phiếu theo khổ đã chọn', () => {
  it('EEIR Hạ vỏ chọn A4 → khung paper-a4 (bố cục chứng từ); chưa chọn → k80-sheet', async () => {
    const { updatePrintFormats } = await import('../src/services/printFormats');
    const { EeirK80Sheet } = await import('../src/components/K80TicketModal');
    const demo = createDemoState();
    const t = demo.k80Tickets.find((x) => x.operationMode === 'HA_VO')!;
    expect(renderToString(<EeirK80Sheet ticket={t} state={demo} />)).toContain('k80-sheet');
    const a4 = updatePrintFormats(as(demo, 'usr-admin'), { EEIR_HA_VO: 'A4' });
    const html = renderToString(<EeirK80Sheet ticket={t} state={a4} />);
    expect(html).toContain('paper-sheet paper-a4');
    expect(html).toContain('sheet-info');
    expect(html).not.toContain('k80-sheet');
  });
  it('cửa sổ phiếu EEIR sau khi Văn phòng hoàn thiện: rộng theo khổ A5 (không bóp 350px)', async () => {
    const { updatePrintFormats } = await import('../src/services/printFormats');
    const demo = createDemoState();
    const t = demo.k80Tickets.find((x) => x.operationMode === 'CAP_VO')!;
    expect(renderToString(<K80TicketModal ticket={t} state={demo} onClose={noop} />)).toContain('max-w-[350px]');
    const a5 = updatePrintFormats(as(demo, 'usr-admin'), { EEIR_CAP_VO: 'A5' });
    const html = renderToString(<K80TicketModal ticket={t} state={a5} onClose={noop} />);
    expect(html).toContain('max-w-[620px]');
    expect(html).toContain('paper-sheet paper-a5');
    expect(html).not.toContain('k80-sheet');
  });
  it('màn Mẫu in: 6 loại phiếu × 3 khổ', async () => {
    const { PrintFormatCatalog } = await import('../src/features/catalog/PrintFormatCatalog');
    const html = renderToString(<PrintFormatCatalog state={as(createDemoState(), 'usr-admin')} onUpdateState={noop} />);
    expect(html.match(/type="radio"/g)!.length).toBe(18);
  });
});

describe('DEC-243: menu — Cài đặt chung; Điều hành có Trả chứng từ + EDI MAERSK', () => {
  it('App khai báo đúng nhóm; quyền DH_EDI cho Văn phòng, DM_EDI chỉ Admin', async () => {
    const src = (await import('node:fs')).readFileSync('src/app/App.tsx', 'utf8');
    expect(src).toContain("label: 'Cài đặt chung'");
    expect(src).not.toContain("label: 'Danh mục chung'");
    const dh = src.slice(src.indexOf("{ key: 'DH'"), src.indexOf("{ key: 'TON_VO'"));
    expect(dh).toContain("'VP_TRA_CHUNG_TU'");
    expect(dh).toContain("{ id: 'DH_EDI', label: 'EDI Maersk' }");
    const vp = src.slice(src.indexOf("key: 'VP'"), src.indexOf("key: 'VS'"));
    expect(vp).not.toContain('VP_TRA_CHUNG_TU');
    const { canOpenMenu } = await import('../src/services/permissions');
    const demo = createDemoState();
    expect(canOpenMenu(as(demo, 'usr-office').currentUser, 'DH_EDI')).toBe(true);
    expect(canOpenMenu(as(demo, 'usr-office').currentUser, 'DM_EDI')).toBe(false);
    expect(canOpenMenu(as(demo, 'usr-admin').currentUser, 'DM_EDI')).toBe(true);
  });
});

describe('DEC-244: Điều hành → EDI Maersk — tab Danh sách file | Đối chiếu', () => {
  it('có 2 tab; Đối chiếu có bộ lọc + Tra cứu', async () => {
    const { EdiFilesWorkspace } = await import('../src/features/catalog/EdiWorkspace');
    const { EdiReconcileTab } = await import('../src/features/catalog/EdiReconcileTab');
    const st = as(createDemoState(), 'usr-office');
    const html = renderToString(<EdiFilesWorkspace state={st} onUpdateState={noop} />);
    expect(html).toContain('edi-tab-FILES');
    expect(html).toContain('edi-tab-RECONCILE');
    const rec = renderToString(<EdiReconcileTab state={st} />);
    expect(rec).toContain('Tình trạng gửi');
    expect(rec).toContain('Tra cứu');
  });
});

describe('DEC-246: thanh menu — nền nav đậm hơn, menu con dạng cây', () => {
  it('aside bg-nav; menu con trong ul.nav-tree; mục đang mở có data-active', async () => {
    const src = (await import('node:fs')).readFileSync('src/app/App.tsx', 'utf8');
    expect(src).toContain('bg-nav lg:flex');
    expect(src).toContain('className="nav-tree');
    expect(src).toContain('data-active={active || undefined}');
    const css = (await import('node:fs')).readFileSync('src/index.css', 'utf8');
    expect(css).toContain('--color-nav:');
    expect(css).toContain('.nav-tree > li:last-child::after');
  });
});

describe('2026-12-14: EDI Maersk — 4 thẻ tổng hợp trạng thái, bỏ cảnh báo "quá 2 giờ"', () => {
  it('có 4 thẻ CHỜ GỬI / ĐANG GỬI / ĐÃ GỬI / LỖI + ô Tự động gửi; không còn khung edi-stuck', async () => {
    const { EdiFilesTab } = await import('../src/features/catalog/EdiTransferTabs');
    const html = renderToString(<EdiFilesTab state={as(createDemoState(), 'usr-office')} onUpdateState={noop} />);
    for (const s of ['PENDING', 'SENDING', 'SENT', 'FAILED']) expect(html).toContain(`edi-card-${s}`);
    expect(html).toContain('edi-auto-state');
    expect(html).not.toContain('edi-stuck');
  });
});

describe('DEC-247: Cài đặt chung → EDI Maersk → Tự động gửi có 2 công tắc', () => {
  it('Tự động TẠO file (không gửi) + Tự động tạo + GỬI', async () => {
    const { EdiAutoTab } = await import('../src/features/catalog/EdiTransferTabs');
    const html = renderToString(<EdiAutoTab state={as(createDemoState(), 'usr-admin')} onUpdateState={noop} />);
    expect(html).toContain('edi-auto-create');
    expect(html).toContain('Tự động TẠO file EDI mỗi giờ');
    expect(html).toContain('Tự động tạo + GỬI file EDI');
  });
});

describe('2026-12-14: Cài đặt chung → Biểu giá — thiết kế lại', () => {
  it('thanh tìm + nút [+] (Admin) + chip nhóm; bảng data-table; danh mục trống không hiện biểu giá mặc định', async () => {
    const { FeeCatalogTab } = await import('../src/features/catalog/FeeCatalogTab');
    const demo = createDemoState();
    const props = { onUpdateState: noop, containerSizes: ['20', '40'], containerTypes: ['DC', 'HC'], shippingLineCodes: ['MSK'] };
    const admin = renderToString(<FeeCatalogTab state={as(demo, 'usr-admin')} isAdmin {...props} />);
    expect(admin).toContain('data-testid="catalog-add"');
    expect(admin).toContain('data-table');
    expect(admin.match(/data-testid="fee-row"/g)!.length).toBeGreaterThan(0);
    const office = renderToString(<FeeCatalogTab state={as(demo, 'usr-office')} isAdmin={false} {...props} />);
    expect(office).not.toContain('data-testid="catalog-add"');
    const empty = renderToString(<FeeCatalogTab state={{ ...as(demo, 'usr-admin'), feeCatalog: [] }} isAdmin {...props} />);
    expect(empty).not.toContain('data-testid="fee-row"');
    expect(empty).toContain('Chưa có biểu giá');
  });
});

describe('2026-12-14: Cài đặt chung — 5 màn cùng 1 khung (tìm + [+] + chip, bảng cuộn + phân trang)', () => {
  it('Khách hàng / Hãng tàu / Vị trí / Container / Biểu giá đều có thanh công cụ chung; nút + chỉ Admin', () => {
    for (const tab of ['KHACH_HANG', 'HANG_TAU', 'VI_TRI', 'CONTAINER', 'BIEU_GIA'] as const) {
      const admin = renderToString(<MasterCatalogWorkspace state={as(base, 'usr-admin')} onUpdateState={noop} tab={tab} />);
      expect(admin, tab).toContain('data-testid="catalog-toolbar"');
      expect(admin, tab).toContain('data-testid="catalog-add"');
      expect(admin, tab).toContain('data-table');
      const office = renderToString(<MasterCatalogWorkspace state={as(base, 'usr-office')} onUpdateState={noop} tab={tab} />);
      expect(office, tab).not.toContain('data-testid="catalog-add"');
    }
  });
});

describe('EDI Maersk (Cài đặt chung): tải thiết lập đã lưu trước khi hiện form', () => {
  it('database: chưa tải xong → không hiện form (tránh hiện TẮT rồi Lưu ghi đè); Demo: hiện ngay', async () => {
    const { EdiWorkspace } = await import('../src/features/catalog/EdiWorkspace');
    const { setEdiTransferLoader } = await import('../src/services/remote/ediSource');
    const demo = as(createDemoState(), 'usr-admin');
    expect(renderToString(<EdiWorkspace state={demo} onUpdateState={noop} />)).not.toContain('edi-settings-loading');
    setEdiTransferLoader(async (s) => s);
    try {
      const html = renderToString(<EdiWorkspace state={demo} onUpdateState={noop} />);
      expect(html).toContain('edi-settings-loading');
      expect(html).not.toContain('data-testid="edi-sftp"');
    } finally {
      setEdiTransferLoader(null);
    }
  });
});

describe('Hồ sơ container: nút copy số container cạnh số cont', () => {
  it('có nút copy (ẩn khi in)', () => {
    const html = renderToString(<MasterDossierModal masterDossierCode="HV-261019-001" state={createInitialState()} onClose={noop} />);
    expect(html).toContain('data-testid="copy-container-no"');
    expect(html).toMatch(/Copy số container [A-Z]{4}\d{7}/);
  });
});

describe('Giám định mobile: bấm + → bàn phím chữ ngay; đủ 4 chữ → bàn phím số ngay (2026-12-14)', () => {
  it('ô 7 số không bị khóa (để chuyển focus ngay trong lần gõ), bàn phím số; nút + gọi primeMobileKeyboard', async () => {
    const { ContainerNoInput, primeMobileKeyboard } = await import('../src/components/ContainerNoInput');
    expect(typeof primeMobileKeyboard).toBe('function');
    const html = renderToString(<ContainerNoInput value="MSK" onChange={noop} />);
    const num = html.match(/<input[^>]*aria-label="7 chữ số"[^>]*>/)![0];
    expect(num).not.toContain('disabled');
    expect(num).toContain('inputMode="numeric"');
    const fs = await import('node:fs');
    expect(fs.readFileSync('src/features/inspector/InspectorHaVoMobile.tsx', 'utf8')).toContain("primeMobileKeyboard(); handleCreateNewKey('IN')");
    expect(fs.readFileSync('src/app/App.tsx', 'utf8')).toContain("primeMobileKeyboard(); selectMenu('GD_HA_VO')");
  });
});

describe('Nút QUÉT QR phiếu tác nghiệp cạnh ô 7 số seri (Giám định / Xe nâng / Vệ sinh)', () => {
  it('ContSearch có onScanQr → hiện nút camera; 3 màn chính đều truyền onScanQr', async () => {
    const { ContSearch } = await import('../src/components/shared');
    expect(renderToString(<ContSearch value="" onChange={noop} onScanQr={noop} />)).toContain('data-testid="cont-search-qr"');
    expect(renderToString(<ContSearch value="" onChange={noop} />)).not.toContain('cont-search-qr');
    const fs = await import('node:fs');
    for (const f of ['src/features/inspector/InspectorQuickPanel.tsx', 'src/features/forklift/ForkliftQuickPanel.tsx', 'src/features/field-queues/CleaningHome.tsx']) {
      expect(fs.readFileSync(f, 'utf8')).toMatch(/onScanQr=\{/);
    }
  });
});

describe('Khung hướng dẫn sau khi quét QR (không phải việc của bộ phận)', () => {
  it('hiện bộ phận cần đến chữ to + việc; hết bước → đã hoàn tất', async () => {
    const { QrGuideBox } = await import('../src/components/shared');
    const html = renderToString(<QrGuideBox guide={{ containerNo: 'MSKU1234565', code: 'HV-261214-001', next: { dept: 'VĂN PHÒNG', action: 'Quét mã • nhận EEIR / phiếu thu' } }} myDept="Xe nâng" />).replace(/<!-- -->/g, '');
    expect(html).toContain('Hướng dẫn lái xe đến');
    expect(html).toContain('VĂN PHÒNG');
    expect(html).toContain('không phải việc của Xe nâng');
    expect(renderToString(<QrGuideBox guide={{ containerNo: 'MSKU1234565', code: 'HV-1' }} myDept="Xe nâng" />)).toContain('Đã hoàn tất lộ trình');
  });
});

describe('Giám định + → cont đang tồn bãi: Thời gian + Ghi chú (Khóa) mỗi cái 1 dòng (2026-12-14)', () => {
  it('2 ô trải hết bề ngang, thời gian đủ dd/MM/yyyy HH:mm:ss (không cắt), ghi chú không bị cắt', async () => {
    const src = (await import('node:fs')).readFileSync('src/features/inspector/InspectorHaVoMobile.tsx', 'utf8');
    const block = src.slice(src.indexOf('data-testid="inspector-stock-merge"'), src.indexOf('data-testid="stock-note"') + 400);
    expect(block).toMatch(/col-span-3[^\n]*data-testid="stock-gate-in-at"/);
    expect(block).toContain('{formatDateTime(stockCont.gateInAt)}');
    expect(block).not.toContain('formatDateTime(stockCont.gateInAt).slice');
    expect(block).toMatch(/col-span-3[^\n]*data-testid="stock-note"/);
    expect(block).toContain('break-words');
  });
});

describe('User - Role: Đổi mật khẩu của chính mình + Đặt lại 123456 cho người khác (2026-12-14)', () => {
  it('chi tiết nhân viên: chính mình → Đổi mật khẩu (hộp đổi mật khẩu của app); người khác → Đặt lại; App truyền hàm mở', async () => {
    const fs = await import('node:fs');
    const src = fs.readFileSync('src/features/catalog/UserRoleCatalog.tsx', 'utf8');
    expect(src).toMatch(/user\.id !== state\.currentUser\.id[\s\S]{0,200}data-testid="reset-password"/);
    expect(src).toMatch(/user\.id === state\.currentUser\.id[\s\S]{0,200}data-testid="change-own-password"/);
    expect(fs.readFileSync('src/app/App.tsx', 'utf8')).toContain('onChangeOwnPassword={remote?.onChangePassword}');
  });
});

describe('Biểu thức lọc chữ số không bị mất dấu \ (2026-12-14)', () => {
  it('không còn /D/g, (d+) thay cho \D, \d+ trong src', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const walk = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : /\.tsx?$/.test(e.name) ? [path.join(d, e.name)] : []));
    const bad = walk('src').filter((f) => /replace\(\/D\/g|\(d\+\)\$\//.test(fs.readFileSync(f, 'utf8')));
    expect(bad).toEqual([]);
  });
});

describe('ExcelMenu: 1 icon Excel → File mẫu / Xuất Excel / Nhập Excel (2026-12-14)', () => {
  it('icon 1 nút; CODE CEDEX dùng ExcelMenu (bỏ nút NHẬP EXCEL / Xuất Excel rời)', async () => {
    const { ExcelMenu } = await import('../src/components/shared');
    const html = renderToString(<ExcelMenu fileName="x.xlsx" getSheets={() => []} template={{ fileName: 'm.xlsx', sheets: () => [] }} onImport={noop} />);
    expect(html).toContain('data-testid="excel-menu"');
    expect(html).toContain('aria-label="Excel"');
    const src = (await import('node:fs')).readFileSync('src/features/catalog/CedexCatalog.tsx', 'utf8');
    expect(src).toContain('<ExcelMenu');
    expect(src).not.toContain('NHẬP EXCEL\n');
    expect(src).not.toContain('<ExportExcelButton');
  });
});

describe('Cài đặt chung → Sửa chữa: nút Sửa / Xóa cho mọi mã (2026-12-14)', () => {
  it('Tổ: Lưu tên + Xóa tổ; Bậc thợ: Xóa; CODE CEDEX: XÓA MÃ (chỉ khi không phải chỉ xem)', async () => {
    const fs = await import('node:fs');
    const rt = fs.readFileSync('src/features/catalog/RepairTeamCatalog.tsx', 'utf8');
    for (const id of ['data-testid="team-name"', 'data-testid="delete-team"', 'data-testid="delete-grade"']) expect(rt).toContain(id);
    const cx = fs.readFileSync('src/features/catalog/CedexCatalog.tsx', 'utf8');
    expect(cx).toMatch(/!readOnly && onDelete[\s\S]{0,120}data-testid="delete-code"/);
  });
});
