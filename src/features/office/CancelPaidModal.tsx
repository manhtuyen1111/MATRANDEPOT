import React, { useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import type { DepotState } from '../../services/depotStore';
import { formatVnd } from '../../services/depotStore';
import { cancelGateIn, cancelReleaseOrder } from '../../services/api';
import { REFUND_KIND_LABELS, refundKindOf } from '../../services/cancellation';
import { inputCls, labelCls, secondaryBtn } from '../../components/shared';

// DEC-229: HỦY lệnh Cấp vỏ / hồ sơ Hạ vỏ đã thanh toán — báo trước cách xử lý tiền, bắt buộc lý do. Hủy là cuối cùng (DEC-231).
export const CancelPaidModal: React.FC<{
  state: DepotState;
  target: { kind: 'GATE_OUT'; id: string } | { kind: 'GATE_IN'; id: string };
  onClose: () => void;
  onDone: (next: DepotState, message: string) => void;
}> = ({ state, target, onClose, onDone }) => {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const order = target.kind === 'GATE_OUT' ? state.gateOutOrders.find((o) => o.id === target.id) : state.gateInOrders.find((o) => o.id === target.id);
  if (!order) return null;
  const code = 'gateOutCode' in order ? order.gateOutCode : order.masterDossierCode;
  const voucher = state.vouchers.find((v) => v.id === order.voucherId);
  const kind = refundKindOf(voucher);
  const lifted = 'gateOutCode' in order && order.status === 'GATE_OUT_OK';

  const submit = () => {
    setError(null);
    try {
      const next = target.kind === 'GATE_OUT' ? cancelReleaseOrder(state, { gateOutOrderId: target.id, reason }) : cancelGateIn(state, { gateInId: target.id, reason });
      const slip = (next.refunds || []).find((r) => r.voucherId === voucher?.id);
      onDone(next, `Đã hủy ${code} (${order.containerNo}) — ${REFUND_KIND_LABELS[kind]}${slip ? ` ${slip.refundNo}: trả khách ${formatVnd(slip.amount)}` : ''}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không hủy được.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-navy-900/40 sm:items-center" role="dialog" aria-modal="true" data-testid="cancel-paid">
      <div className="w-full max-w-md rounded-t-2xl bg-white p-4 shadow-xl sm:rounded-2xl">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-black text-ink">{target.kind === 'GATE_OUT' ? 'Hủy lệnh Cấp vỏ' : 'Hủy hồ sơ Hạ vỏ'} {code}</h3>
          <button type="button" onClick={onClose} aria-label="Đóng" className={secondaryBtn}><X className="h-3.5 w-3.5" /></button>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
          {([
            ['Container', <span className="font-mono font-bold">{order.containerNo}</span>],
            ['Số tiền', voucher ? formatVnd(voucher.amount) : '-'],
            ['Xử lý tiền', REFUND_KIND_LABELS[kind]],
            ['Container sau khi hủy', target.kind === 'GATE_IN' ? 'Ra khỏi hàng chờ (chưa vào bãi)' : lifted ? 'Xe nâng hạ lại bãi' : 'Trở lại tồn bãi'],
          ] as [string, React.ReactNode][]).map(([k, v]) => (
            <div key={k} className="rounded-md border border-line bg-canvas px-2.5 py-1.5">
              <span className="block text-[11px] text-ink-muted">{k}</span>
              <span className="block font-semibold text-ink">{v}</span>
            </div>
          ))}
        </div>
        {kind === 'REFUND_CASH' && (
          <p className="mt-2 flex items-start gap-1.5 rounded-md bg-warn-bg px-2.5 py-2 text-[11px] text-ink">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />App lập phiếu hoàn PHT- và ghi phiếu thu gốc ĐÃ HOÀN. Văn phòng trả tiền cho khách ngoài app.
          </p>
        )}
        <label className="mt-3 block">
          <span className={labelCls}>Lý do hủy *</span>
          <input value={reason} onChange={(e) => setReason(e.target.value)} autoFocus className={inputCls} placeholder="VD: Khách hủy chuyến" />
        </label>
        {error && <p className="mt-2 rounded-md bg-danger-bg px-2.5 py-2 text-xs text-danger-fg">{error}</p>}
        <p className="mt-2 text-[11px] text-ink-muted">Hủy là cuối cùng, không khôi phục được — cần lại thì lập hồ sơ / lệnh mới.</p>
        <button type="button" disabled={!reason.trim()} onClick={submit} className="mt-3 w-full rounded-lg bg-danger-fg py-2.5 text-sm font-bold text-white disabled:opacity-40" data-testid="cancel-paid-confirm">
          XÁC NHẬN HỦY
        </button>
      </div>
    </div>
  );
};
