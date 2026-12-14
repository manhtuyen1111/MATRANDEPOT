import React from 'react';
import { Check, Copy, Printer, X } from 'lucide-react';
import { QrImage } from './Qr';
import { printNow } from './printNow';
import { InvoiceRequestBox, PrintFooter, ReceiptSummaryCompact, PrintPortal, Signatures } from './ReceiptPrint';
import { receiptCollectorName } from '../services/payments';
import { K80InternalTicket, PaymentReceipt, VesselList, VesselListItem } from '../types/depot';
import { conditionLabel } from '../types/depot';
import { getVesselRoute, vesselQrCode } from '../services/vessel';
import type { DepotState } from '../services/depotStore';
import { getDriverRoute, isTicketClosed } from '../services/driverRoute';
import { formatDateTime } from '../services/datetime';
import { printFormatOf } from '../services/printFormats';
import { sheetCls } from './printSheet';

interface Props {
  ticket: K80InternalTicket | null;
  state?: DepotState; // có state → hiển thị tiến độ từng bước (✓ đã xong)
  onClose: () => void;
  onSimulateScanQr?: (qrCode: string) => void;
}

const Row: React.FC<{ label: string; value?: React.ReactNode; big?: boolean }> = ({ label, value, big }) => (
  <div className="flex items-baseline justify-between gap-2 border-b border-dotted border-line-strong py-0.5">
    <span className="shrink-0 font-bold">{label}</span>
    <span className={`text-right ${big ? 'text-sm font-black tracking-wide' : 'font-semibold'}`}>{value || '-'}</span>
  </div>
);

// ĐẦU PHIẾU dùng chung PHIẾU EEIR (Hạ vỏ / Cấp vỏ / Nhập tàu / Xuất tàu) và PHIẾU TRẢ KHÁCH HÀNG:
// thông tin depot → (tên phiếu / Số / TÁC NGHIỆP | mã QR tác nghiệp)
const SheetHeader: React.FC<{ state?: DepotState; title?: string; number: string; operation: string; qrCode?: string; qrAtBottom?: boolean }> = ({ state, title, number, operation }) => {
  const company = state?.companyProfile;
  return (
    <div className="sheet-head border-b-2 border-ink pb-2">
      {/* Thông tin depot — cùng mẫu đầu Phiếu thu (K80) */}
      {company && (
        <div className="sheet-company text-center">
          <p className="text-xs font-black uppercase">{company.name}</p>
          {company.address && <p className="text-[10px]">{company.address}</p>}
          {(company.phone || company.email) && <p className="text-[10px]">{[company.phone && `ĐT: ${company.phone}`, company.email].filter(Boolean).join(' • ')}</p>}
          {company.taxCode && <p className="text-[10px]">MST: {company.taxCode}</p>}
        </div>
      )}
      {/* 2026-12-13 (người dùng): đầu phiếu không còn mã QR (EEIR: QR to ở cuối phiếu; phiếu trả khách: không cần QR) →
          tên phiếu / Số / TÁC NGHIỆP căn giữa */}
      <div className="sheet-title mt-2 space-y-1 text-center">
        {title && <p className="text-sm font-black tracking-wide">{title}</p>}
        <p className="text-xs font-bold">Số: {number}</p>
        <p className="inline-block bg-navy-900 px-2 py-0.5 text-xs font-black text-white">TÁC NGHIỆP: {operation}</p>
      </div>
    </div>
  );
};

const TicketHeader: React.FC<{ ticket: K80InternalTicket; state?: DepotState; title?: string; qrAtBottom?: boolean }> = ({ ticket, state, title, qrAtBottom }) => (
  <SheetHeader
    state={state}
    title={title}
    number={ticket.outDossierCode || ticket.masterDossierCode}
    operation={ticket.operationMode === 'CAP_VO' ? 'CẤP VỎ' : 'HẠ VỎ'}
    qrCode={ticket.qrCode}
    qrAtBottom={qrAtBottom}
  />
);

// LỘ TRÌNH gọn (người dùng 2026-12-13): 1 dải bước "① VỆ SINH → ② XE NÂNG → ③ VĂN PHÒNG" — ✓ bước đã xong, khung đậm bước kế tiếp.
//   Không tiêu đề dài; người cầm phiếu nhìn là biết phải đi đâu.
type RouteItem = { key: string; dept: string; action: string; done: boolean; doneAt?: string };
const NUM = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨'];
const RouteBox: React.FC<{ steps: RouteItem[]; live: boolean }> = ({ steps, live }) => {
  const nextStep = steps.find((s) => !s.done);
  return (
    <div className="border-t-2 border-ink py-1.5" data-testid="k80-route">
      <p className="flex flex-wrap items-center gap-x-1 gap-y-1 text-[11px] font-black leading-tight">
        {steps.map((s, i) => (
          <React.Fragment key={s.key}>
            {i > 0 && <span className="text-ink-muted">→</span>}
            <span className={`whitespace-nowrap px-0.5 ${live && nextStep?.key === s.key ? 'border-2 border-ink' : ''} ${live && s.done ? 'line-through decoration-1 opacity-60' : ''}`} title={s.action}>
              {live && s.done ? '✓' : NUM[i] || `${i + 1}.`} {s.dept}
            </span>
          </React.Fragment>
        ))}
      </p>
    </div>
  );
};

// MÃ QR TÁC NGHIỆP to, cuối phiếu (người dùng 2026-12-13): rõ, dễ quét
const BigQr: React.FC<{ code: string }> = ({ code }) => (
  <div className="flex flex-col items-center border-t-2 border-ink pt-2" data-testid="k80-qr-bottom">
    <QrImage value={code} size={150} />
    <span className="mt-0.5 text-xs font-black tracking-wide">{code}</span>
  </div>
);

// VĂN PHÒNG XÁC NHẬN — người lập phiếu / danh sách
const OfficeConfirm: React.FC<{ by?: string; at?: string }> = ({ by, at }) => (
  <div className="pt-2 text-center">
    <p className="text-[10px] font-black uppercase">Văn phòng xác nhận</p>
    <p className="text-[9px] text-ink-muted">(Ký, ghi rõ họ tên)</p>
    <p className="mt-6 text-xs font-black">{by || '-'}</p>
    <p className="text-[9px] text-ink-muted">Lập phiếu lúc {formatDateTime(at)}</p>
  </div>
);

// THÔNG TIN CONTAINER dùng chung 2 phiếu
const TicketInfoRows: React.FC<{ ticket: K80InternalTicket }> = ({ ticket }) => (
  <div className="sheet-info py-2">
    <Row label="SỐ CONT" value={ticket.containerNo} big />
    <Row label="SIZE / TYPE" value={`${ticket.size} / ${ticket.type}${ticket.manufactureYear ? ` • AGE ${ticket.manufactureYear}` : ''}`} />
    <Row label="SỐ XE" value={ticket.truckNo} big />
    <Row label="SĐT LÁI XE" value={ticket.driverPhone} />
    <Row label="TRẠNG THÁI" value={ticket.stuffingClass ? `${conditionLabel(ticket.conditionClass)} • Đóng hàng ${ticket.stuffingClass}` : conditionLabel(ticket.conditionClass)} />
    {ticket.damageRemarks && ticket.damageRemarks.length > 0 && <Row label="HƯ HỎNG" value={ticket.damageRemarks.join(', ')} />}
    <Row label="VỆ SINH" value={ticket.cleaningItems.join(' + ')} />
    <Row label="THANH TOÁN" value={`${ticket.isPaid ? '✓' : '✗'} ${ticket.paymentLabel}`} />
  </div>
);

// PHIẾU TRẢ KHÁCH HÀNG (DEC-162): gộp EEIR + phiếu thu thành 1 phiếu K80 giao khách khi Trả chứng từ.
// Đầu phiếu (depot → Số / TÁC NGHIỆP | QR) + thông tin cont như phiếu EEIR; thay LỘ TRÌNH bằng khối PHIẾU THU (+ yêu cầu xuất hóa đơn);
// BẢN IN LẠI — LẦN n ghi ngay dưới khối PHIẾU THU.
// Số lần in = bộ đếm của phiếu thu kèm theo (recordReceiptPrint); không có phiếu thu (TTS / trừ trả trước) → không đếm.
export const CustomerSlipK80: React.FC<{ ticket: K80InternalTicket; state: DepotState; receipts: PaymentReceipt[]; printNo?: number }> = ({ ticket, state, receipts, printNo }) => (
  <div className={sheetCls(printFormatOf(state, 'CUSTOMER_SLIP'))}>
    <TicketHeader ticket={ticket} state={state} />
    <TicketInfoRows ticket={ticket} />
    {/* 2026-12-05: bỏ khối PHIẾU THU — chỉ còn YÊU CẦU XUẤT HÓA ĐƠN (QR + link + mã bảo mật) cho phiếu gọn */}
    <div className="space-y-1.5 border-t-2 border-ink pt-2">
      {receipts.map((r) => <ReceiptSummaryCompact key={r.id} state={state} receipt={r} />)}
      {receipts.filter((r) => r.invoiceSecret).map((r) => <InvoiceRequestBox key={r.id} secret={r.invoiceSecret!} />)}
      {!receipts.some((r) => r.invoiceSecret) && <p className="text-center text-[10px]">{ticket.paymentLabel}</p>}
      {printNo && printNo > 1 && <p className="border-2 border-danger-fg py-0.5 text-center text-[11px] font-black text-danger-fg">BẢN IN LẠI — LẦN {printNo}</p>}
    </div>
    <Signatures
      left="Lái xe / Khách hàng"
      right="Văn phòng xác nhận"
      rightName={receipts[0] ? receiptCollectorName(state, receipts[0]) : state.currentUser.fullName}
    />
    <PrintFooter note={printNo ? `lần in thứ ${printNo}` : undefined} />
  </div>
);

// Lần in hiện tại của phiếu trả khách hàng = lần in của phiếu thu kèm theo (lớn nhất)
export const slipPrintCount = (receipts: PaymentReceipt[]): number => Math.max(0, ...receipts.map((r) => r.printLog?.length || 0));

// PHIẾU EEIR TÁC NGHIỆP (K80) (DEC-023, DEC-052, DEC-161): đầu phiếu → thông tin cont → LỘ TRÌNH → Văn phòng xác nhận.
// Lái xe cầm đi các bộ phận quét mã. Giao khách khi Trả chứng từ là PHIẾU TRẢ KHÁCH HÀNG (CustomerSlipK80).
export const EeirK80Sheet: React.FC<{ ticket: K80InternalTicket; state?: DepotState }> = ({ ticket, state }) => {
  const isOut = ticket.operationMode === 'CAP_VO';
  type Step = { key: string; dept: string; action: string; done: boolean; doneAt?: string };
  const steps: Step[] = state
    ? getDriverRoute(state, ticket)
    : [
        { key: 'OFFICE_PAY', dept: 'VĂN PHÒNG', action: 'Thu phí & in phiếu', done: true },
        ...(!isOut && ticket.cleaningItems.some((i) => i !== 'KHÔNG VỆ SINH')
          ? [{ key: 'CLEANING', dept: 'VỆ SINH', action: `Quét mã • ${ticket.cleaningItems.join(' + ')}`, done: false }]
          : []),
        { key: 'FORKLIFT', dept: 'XE NÂNG', action: isOut ? 'Quét mã • nhận vỏ' : 'Quét mã • hạ vỏ', done: false },
        { key: 'OFFICE_RETURN', dept: 'VĂN PHÒNG', action: 'Quét mã • nhận EEIR / phiếu thu', done: false },
      ];
  return (
    // DEC-242: khổ theo Cài đặt chung → Mẫu in (mặc định K80)
    <div className={sheetCls(printFormatOf(state, isOut ? 'EEIR_CAP_VO' : 'EEIR_HA_VO'))}>
      <TicketHeader ticket={ticket} state={state} title="PHIẾU EEIR TÁC NGHIỆP" qrAtBottom />
      <TicketInfoRows ticket={ticket} />
      <RouteBox steps={steps} live={Boolean(state)} />
      <div className="sheet-foot">
        <OfficeConfirm by={ticket.issuedBy} at={ticket.issuedAt} />
        {ticket.qrCode && <BigQr code={ticket.qrCode} />}
      </div>
    </div>
  );
};

// PHIẾU EEIR NHẬP TÀU / XUẤT TÀU (K80) (DEC-081, DEC-161, DEC-163): cùng mẫu phiếu tác nghiệp Hạ vỏ / Cấp vỏ —
// đầu phiếu + mã QR (QR-<NT- / XT->) → thông tin cont + tàu + tình trạng vỏ → LỘ TRÌNH (getVesselRoute) → Văn phòng xác nhận.
export const VesselEeirPrintSheet: React.FC<{ state: DepotState; list: VesselList; item: VesselListItem }> = ({ state, list, item }) => {
  const isImport = list.mode === 'NHAP_TAU';
  const container = state.containers.find((c) => c.id === item.containerId);
  const visit = container?.masterDossierCode;
  const loc = state.locationHistory.filter((l) => l.masterDossierCode === visit);
  const location = isImport
    ? [...loc].reverse().find((l) => l.actionType === 'INITIAL_BLOCK')?.toLocation
    : item.locationAtList || loc.find((l) => l.actionType === 'GATE_OUT_CLEAR')?.fromLocation;
  // Tình trạng vỏ: Nhập tàu = kết quả Giám định của lượt này; Xuất tàu = tình trạng hiện tại + Giám định lúc cont vào bãi
  const origin = visit ? state.gateInOrders.find((o) => o.masterDossierCode === visit) : undefined;
  const originVessel = visit?.startsWith('NT-') ? (state.vesselLists || []).flatMap((l) => l.items).find((i) => i.dossierCode === visit) : undefined;
  const cond = isImport
    ? { condition: item.conditionClass, stuffing: item.stuffingClass, damage: item.damageRemarks, cleaning: item.cleaningItems, age: item.manufactureYear, by: item.inspectedBy, at: item.inspectedAt }
    : {
        condition: container?.conditionClass,
        stuffing: container?.stuffingClass,
        damage: container?.damageRemarks,
        cleaning: container?.cleaningItems,
        age: container?.manufactureYear,
        by: origin?.fieldStaffName || originVessel?.inspectedBy,
        at: origin?.fieldRecordedAt || originVessel?.inspectedAt,
      };
  return (
    <div className={sheetCls(printFormatOf(state, isImport ? 'EEIR_NHAP_TAU' : 'EEIR_XUAT_TAU'))}>
      <SheetHeader state={state} title="PHIẾU EEIR TÁC NGHIỆP" number={item.dossierCode || '-'} operation={isImport ? 'NHẬP TÀU' : 'XUẤT TÀU'} qrCode={vesselQrCode(item)} qrAtBottom />
      <div className="sheet-info py-2">
        <Row label="SỐ CONT" value={item.containerNo} big />
        <Row label="SIZE / TYPE" value={`${item.size} / ${item.type}${cond.age ? ` • AGE ${cond.age}` : ''}`} />
        <Row label="SỐ XE" value={item.truckNo} big />
        <Row label="TÊN TÀU" value={list.vesselName} />
        <Row label="HÃNG TÀU" value={list.shippingLineCode || container?.shippingLineCode} />
        <Row label={isImport ? 'NHẬP TÀU' : 'XUẤT TÀU'} value={formatDateTime(list.plannedAt)} />
        <Row label={isImport ? 'VÀO BÃI' : 'OUT'} value={formatDateTime(isImport ? container?.gateInAt : item.doneAt)} />
        {!isImport && <Row label="THỜI GIAN HẠ VỎ" value={formatDateTime(container?.gateInAt)} />}
        <Row label={isImport ? 'VỊ TRÍ HẠ' : 'VỊ TRÍ LẤY'} value={location} />
        <Row label="TRẠNG THÁI" value={cond.stuffing ? `${conditionLabel(cond.condition) || '-'} • Đóng hàng ${cond.stuffing}` : conditionLabel(cond.condition)} />
        {cond.damage && cond.damage.length > 0 && <Row label="HƯ HỎNG" value={cond.damage.join(', ')} />}
        <Row label="VỆ SINH" value={(cond.cleaning || []).join(' + ')} />
        <Row label="GIÁM ĐỊNH" value={cond.by ? `${cond.by} • ${formatDateTime(cond.at)}` : '-'} />
        <Row label="THANH TOÁN" value="Không thu phí (tác nghiệp tàu)" />
      </div>
      <RouteBox steps={getVesselRoute(state, list, item)} live />
      <div className="sheet-foot">
        <OfficeConfirm by={list.createdBy} at={list.createdAt} />
        {vesselQrCode(item) && <BigQr code={vesselQrCode(item)} />}
      </div>
    </div>
  );
};

// Cửa sổ xem / in PHIẾU EEIR (khổ theo Mẫu in — K80 / A5 / A4)
export const K80TicketModal: React.FC<Props> = ({ ticket, state, onClose, onSimulateScanQr }) => {
  const [copied, setCopied] = React.useState(false);
  if (!ticket) return null;

  const nextStep = state ? getDriverRoute(state, ticket).find((s) => !s.done) : undefined;
  const closed = state ? isTicketClosed(state, ticket) : false;
  // DEC-242: cửa sổ xem rộng theo khổ đã cài ở Cài đặt chung → Mẫu in (trước cố định 350px → phiếu A5 / A4 bị bóp méo)
  const format = printFormatOf(state, ticket.operationMode === 'CAP_VO' ? 'EEIR_CAP_VO' : 'EEIR_HA_VO');
  const boxW = format === 'A4' ? 'max-w-[820px]' : format === 'A5' ? 'max-w-[620px]' : 'max-w-[350px]';

  const handleCopy = () => {
    navigator.clipboard?.writeText(ticket.qrCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-navy-900/60 p-4" role="dialog" aria-modal="true" aria-label={`Phiếu EEIR (${format})`}>
      <div className={`relative my-auto w-full ${boxW} rounded-2xl border border-line-strong bg-white p-4 shadow-2xl`} data-print-format={format}>
        <button type="button" onClick={onClose} aria-label="Đóng" className="absolute right-3 top-3 rounded-lg p-1.5 text-ink-muted hover:bg-navy-50 hover:text-ink">
          <X className="h-5 w-5" />
        </button>

        <EeirK80Sheet ticket={ticket} state={state} />
        {/* Bản in qua lớp in riêng (giống Trả chứng từ / hồ sơ) → khổ K80 vừa đủ phiếu */}
        <PrintPortal>
          <EeirK80Sheet ticket={ticket} state={state} />
        </PrintPortal>

        {closed && (
          <p className="mt-3 rounded-md bg-navy-50 px-3 py-1.5 text-center text-xs font-semibold text-ink">
            Phiếu đã hoàn tất lộ trình & trả chứng từ — mã QR đã đóng, không in lại.
          </p>
        )}
        {state && nextStep && (
          <p className="mt-3 rounded-md bg-amber-50 px-3 py-1.5 text-center text-xs font-semibold text-amber-900">
            Bước tiếp theo: {nextStep.dept} — {nextStep.action}
          </p>
        )}

        <div className="mt-3 space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <button type="button" disabled={closed} onClick={printNow} className="flex items-center justify-center gap-1.5 rounded-xl bg-navy-900 px-3 py-2.5 text-xs font-bold text-white hover:bg-navy-700 disabled:cursor-not-allowed disabled:opacity-40">
              <Printer className="h-4 w-4" />
              In phiếu EEIR
            </button>
            <button type="button" onClick={handleCopy} className="flex items-center justify-center gap-1.5 rounded-xl border border-line-strong bg-canvas px-3 py-2.5 text-xs font-bold text-ink hover:bg-navy-50">
              {copied ? <Check className="h-4 w-4 text-success-fg" /> : <Copy className="h-4 w-4" />}
              {copied ? 'Đã chép QR' : 'Copy mã QR'}
            </button>
          </div>
          {onSimulateScanQr && !closed && (
            <button
              type="button"
              onClick={() => {
                onSimulateScanQr(ticket.qrCode);
                onClose();
              }}
              className="w-full rounded-xl bg-navy-900 px-3 py-2 text-xs font-bold text-white hover:bg-navy-700"
            >
              Chuyển sang Xe nâng & quét thử mã QR này
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
