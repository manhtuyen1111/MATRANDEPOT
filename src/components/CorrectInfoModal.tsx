import React, { useState } from 'react';
import { X } from 'lucide-react';
import type { DepotState } from '../services/depotStore';
import { correctGateInInfo, correctReleaseOrderInfo } from '../services/api';
import { inputCls, labelCls, primaryBtn, secondaryBtn } from './shared';

// DEC-231: SỬA SAI hồ sơ Hạ vỏ đã GATE IN OK / lệnh Cấp vỏ — chỉ Khách hàng, Số xe, SĐT, Số lệnh; bắt buộc lý do.
//   Số cont / size / type / hãng / tiền không sửa được — sai thì hủy (DEC-229) rồi làm lại.
export const CorrectInfoModal: React.FC<{
  state: DepotState;
  target: { kind: 'GATE_IN'; id: string } | { kind: 'GATE_OUT'; id: string };
  onClose: () => void;
  onDone: (next: DepotState) => void;
}> = ({ state, target, onClose, onDone }) => {
  const gi = target.kind === 'GATE_IN' ? state.gateInOrders.find((o) => o.id === target.id) : undefined;
  const go = target.kind === 'GATE_OUT' ? state.gateOutOrders.find((o) => o.id === target.id) : undefined;
  const [customer, setCustomer] = useState(gi?.customerRep || go?.receiverRep || '');
  const [truck, setTruck] = useState(gi?.truckNo || go?.truckNo || '');
  const [phone, setPhone] = useState(gi?.driverPhone || go?.driverPhone || '');
  const [doc, setDoc] = useState(gi?.orderDocNo || '');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  if (!gi && !go) return null;
  const code = gi?.masterDossierCode || go!.gateOutCode;

  const submit = () => {
    setError(null);
    try {
      onDone(
        gi
          ? correctGateInInfo(state, { gateInId: gi.id, customerRep: customer, truckNo: truck, driverPhone: phone, orderDocNo: doc, reason })
          : correctReleaseOrderInfo(state, { gateOutOrderId: go!.id, receiverRep: customer, truckNo: truck, driverPhone: phone, reason })
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không sửa được.');
    }
  };

  const field = (label: string, value: string, set: (v: string) => void, upper = false) => (
    <label className="block">
      <span className={labelCls}>{label}</span>
      <input value={value} onChange={(e) => set(upper ? e.target.value.toUpperCase() : e.target.value)} className={inputCls} />
    </label>
  );

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-navy-900/40 sm:items-center" role="dialog" aria-modal="true" data-testid="correct-info" onClick={(e) => e.stopPropagation()}>
      <div className="w-full max-w-md rounded-t-2xl bg-white p-4 shadow-xl sm:rounded-2xl">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-black text-ink">{gi ? 'Sửa hồ sơ Hạ vỏ' : 'Sửa lệnh Cấp vỏ'} {code}</h3>
          <button type="button" onClick={onClose} aria-label="Đóng" className={secondaryBtn}><X className="h-3.5 w-3.5" /></button>
        </div>
        <p className="mt-1 text-[11px] text-ink-muted">Số cont / Size / Type / Hãng tàu / tiền không sửa ở đây — sai thì hủy rồi làm lại.</p>
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {field(gi ? 'Khách hàng' : 'Khách hàng nhận vỏ', customer, setCustomer)}
          {field('Số xe', truck, setTruck, true)}
          {field('SĐT lái xe', phone, setPhone)}
          {gi && field('Số lệnh / chứng từ', doc, setDoc)}
        </div>
        <label className="mt-3 block">
          <span className={labelCls}>Lý do sửa *</span>
          <input value={reason} onChange={(e) => setReason(e.target.value)} className={inputCls} placeholder="VD: Gõ nhầm số xe" />
        </label>
        {error && <p className="mt-2 rounded-md bg-danger-bg px-2.5 py-2 text-xs text-danger-fg">{error}</p>}
        <button type="button" disabled={!reason.trim()} onClick={submit} className={`${primaryBtn} mt-3 w-full`} data-testid="correct-info-save">LƯU THAY ĐỔI</button>
      </div>
    </div>
  );
};
