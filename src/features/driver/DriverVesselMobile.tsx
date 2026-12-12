import React, { useState } from 'react';
import { Check, Search, Truck, X } from 'lucide-react';
import type { DepotState } from '../../services/depotStore';
import { cancelVesselImportTruck, registerVesselImportTruck } from '../../services/api';
import { driverOpenItems, driverRegisteredItems } from '../../services/driver';
import { vesselStepInfo } from '../../services/vessel';
import { matchContainerNo, normalizeContainerQuery } from '../../services/containerSearch';
import { formatDateTime } from '../../services/datetime';
import { Feedback } from '../../components/shared';

// ============================================================================
// DEC-236: LÁI XE — NHẬP TÀU. Chọn xe (đầu kéo / rơ moóc) → chạm cont trong danh sách tàu để đăng ký nhận.
//   Tab Đã đăng ký: cont của mình + tiến độ; hủy được khi chưa giám định. Nghiệp vụ ở services/driver.ts.
// ============================================================================
export const DriverVesselMobile: React.FC<{ state: DepotState; onUpdateState: (s: DepotState) => void }> = ({ state, onUpdateState }) => {
  const vehicles = state.currentUser.vehicles || [];
  const [truckNo, setTruckNo] = useState(vehicles[0]?.truckNo || '');
  const [tab, setTab] = useState<'OPEN' | 'MINE'>('OPEN');
  const [q, setQ] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const term = normalizeContainerQuery(q);
  const open = driverOpenItems(state).filter((x) => x.list.truckNos.includes(truckNo) && (!term || matchContainerNo(x.item.containerNo, term)));
  const mine = driverRegisteredItems(state);
  const vehicle = vehicles.find((v) => v.truckNo === truckNo);

  const run = (fn: () => DepotState, msg: string) => {
    setError(null);
    setSuccess(null);
    try {
      onUpdateState(fn());
      setSuccess(msg);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thực hiện được');
    }
  };

  if (!vehicles.length) {
    return (
      <div className="mx-auto w-full max-w-lg rounded-xl border border-line bg-white p-6 text-center text-sm text-ink-muted" data-testid="driver-no-vehicle">
        Tài khoản chưa được gán xe. Liên hệ Admin (User - Role) để gán số đầu kéo / rơ moóc.
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-lg space-y-2.5 pb-6" data-testid="driver-vessel">
      <Feedback error={error} success={success} onClose={() => (setError(null), setSuccess(null))} />
      {/* Xe đang dùng */}
      <div className="flex items-center gap-2 rounded-xl border border-line bg-white px-3 py-2.5">
        <Truck className="h-5 w-5 shrink-0 text-navy-700" />
        {vehicles.length > 1 ? (
          <select value={truckNo} onChange={(e) => setTruckNo(e.target.value)} aria-label="Chọn xe" className="min-w-0 flex-1 rounded-lg border border-line-strong bg-white px-2 py-2 font-mono font-bold text-ink">
            {vehicles.map((v) => <option key={v.truckNo} value={v.truckNo}>{v.truckNo}{v.trailerNo ? ` / ${v.trailerNo}` : ''}</option>)}
          </select>
        ) : (
          <span className="font-mono text-base font-black text-ink">{truckNo}</span>
        )}
        {vehicles.length === 1 && vehicle?.trailerNo && <span className="font-mono text-xs font-bold text-ink-muted">Rơ moóc {vehicle.trailerNo}</span>}
      </div>

      <div className="grid grid-cols-2 gap-1 rounded-lg border border-line bg-white p-1" role="tablist">
        {([['OPEN', `Chọn cont (${driverOpenItems(state).filter((x) => x.list.truckNos.includes(truckNo)).length})`], ['MINE', `Đã đăng ký (${mine.length})`]] as const).map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={`rounded-md py-2.5 text-xs font-bold ${tab === k ? 'bg-navy-900 text-white' : 'text-ink-muted'}`}>{label}</button>
        ))}
      </div>

      {tab === 'OPEN' && (
        <>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
            <input value={q} onChange={(e) => setQ(e.target.value.toUpperCase())} placeholder="Tìm số container" aria-label="Tìm cont nhập tàu"
              className="h-10 w-full rounded-lg border border-line-strong bg-white pl-9 pr-2 font-mono text-sm" />
          </div>
          <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-white" data-testid="driver-open-list">
            {open.map(({ list, item }) => (
              <li key={item.id}>
                <button type="button" data-testid="driver-open-row"
                  onClick={() => window.confirm(`Đăng ký xe ${truckNo} nhận cont ${item.containerNo} (tàu ${list.vesselName})?`) &&
                    run(() => registerVesselImportTruck(state, { listId: list.id, itemId: item.id, truckNo }), `Đã đăng ký xe ${truckNo} nhận cont ${item.containerNo}.`)}
                  className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left active:bg-canvas">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-success-bg text-[11px] font-extrabold text-op-nhap-tau">NT</span>
                  <span className="min-w-0 flex-1 space-y-0.5">
                    <span className="flex items-center gap-2 whitespace-nowrap">
                      <span className="font-mono text-sm font-bold text-ink">{item.containerNo}</span>
                      <span className="rounded bg-canvas px-1.5 text-[10px] font-bold text-ink-muted">{item.size}{item.type}</span>
                      <span className="ml-auto rounded bg-amber-50 px-1.5 py-0.5 text-[11px] font-bold text-amber-800">CHỜ NHẬP TÀU</span>
                    </span>
                    <span className="block truncate text-[11px] text-ink-muted">Tàu {list.vesselName} · {formatDateTime(list.plannedAt)}</span>
                  </span>
                </button>
              </li>
            ))}
            {!open.length && <li className="px-3 py-8 text-center text-xs text-ink-muted">Không có cont Nhập tàu nào cho xe {truckNo}.</li>}
          </ul>
        </>
      )}

      {tab === 'MINE' && (
        <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-white" data-testid="driver-mine-list">
          {mine.map(({ list, item }) => {
            const info = vesselStepInfo(state, 'NT_INSPECT', item);
            const pending = item.status === 'PENDING';
            return (
              <li key={item.id} className="flex items-center gap-2.5 px-3 py-2.5">
                <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[11px] font-extrabold ${pending ? 'bg-amber-50 text-ink' : 'bg-success-bg text-success-fg'}`}>
                  {pending ? 'NT' : <Check className="h-4 w-4" strokeWidth={3} />}
                </span>
                <span className="min-w-0 flex-1 space-y-0.5">
                  <span className="flex items-center gap-2 whitespace-nowrap">
                    <span className="font-mono text-sm font-bold text-ink">{item.containerNo}</span>
                    <span className="rounded bg-canvas px-1.5 text-[10px] font-bold text-ink-muted">{item.size}{item.type}</span>
                    <span className="ml-auto font-mono text-[11px] font-bold text-ink">{item.registeredTruckNo}</span>
                  </span>
                  <span className="block truncate text-[11px] text-ink-muted">Tàu {list.vesselName} · {pending ? 'Chờ giám định' : info.note}</span>
                </span>
                {pending && (
                  <button type="button" aria-label={`Hủy đăng ký ${item.containerNo}`} data-testid="driver-cancel"
                    onClick={() => window.confirm(`Hủy đăng ký cont ${item.containerNo}?`) && run(() => cancelVesselImportTruck(state, { listId: list.id, itemId: item.id }), `Đã hủy đăng ký cont ${item.containerNo}.`)}
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-line-strong text-ink-muted">
                    <X className="h-4 w-4" />
                  </button>
                )}
              </li>
            );
          })}
          {!mine.length && <li className="px-3 py-8 text-center text-xs text-ink-muted">Chưa đăng ký cont nào.</li>}
        </ul>
      )}
    </div>
  );
};
