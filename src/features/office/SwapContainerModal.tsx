import React, { useMemo, useState } from 'react';
import { AlertTriangle, ArrowRight, Check, PackageX, Repeat, Search, Wrench, X } from 'lucide-react';
import { SWAP_REASON_LABELS, SwapReason } from '../../types/depot';
import { DepotState } from '../../services/depotStore';
import { swapGateOutContainer } from '../../services/api';
import { isGateOutLifted, swapCandidates } from '../../services/depotOperations';
import { CONTAINER_SEARCH_HINT, matchContainerNo } from '../../services/containerSearch';
import { storageDays } from '../../services/core';
import { ConditionBadge, inputCls, LocationText, primaryBtn, secondaryBtn } from '../../components/shared';

const SHOW_MAX = 20; // danh sách cont thay thế: gõ số seri để lọc, chỉ hiện 20 cont đầu

// DEC-185 / DEC-192: ĐỔI CONTAINER — lệnh đã thu tiền, đang chờ TRẢ CHỨNG TỪ CẤP VỎ (đã hoặc chưa nâng hạ lên xe).
//   Bắt buộc chọn 1 trong 2 lý do + cont thay thế. Giữ lệnh CV-, chứng từ, phiếu thu, QR phiếu K80.
// 2026-12-06 (người dùng): thiết kế lại — 2 thẻ CŨ → MỚI ở đầu, 2 bước (Lý do / Cont thay thế), chân cố định tóm tắt + xác nhận;
//   cont Giám định phát hiện hư sau khi lập lệnh (releaseDamage) → chọn sẵn lý do HƯ HỎNG.
export const SwapContainerModal: React.FC<{
  state: DepotState;
  gateOutOrderId: string;
  onClose: () => void;
  onDone: (next: DepotState, message: string) => void;
}> = ({ state, gateOutOrderId, onClose, onDone }) => {
  const order = state.gateOutOrders.find((o) => o.id === gateOutOrderId);
  const oldCont = order ? state.containers.find((c) => c.masterDossierCode === order.masterDossierCode && c.containerNo === order.containerNo) : undefined;
  const flaggedDamage = Boolean(oldCont?.releaseDamage && oldCont.conditionClass === 'DAMAGE');
  const [reason, setReason] = useState<SwapReason | null>(flaggedDamage ? 'DAMAGE' : null);
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const now = new Date();
  // cont lưu bãi lâu xếp trước (ưu tiên xuất cont tồn lâu)
  const candidates = useMemo(
    () => [...swapCandidates(state, gateOutOrderId)].sort((a, b) => (a.gateInAt || '').localeCompare(b.gateInAt || '')),
    [state, gateOutOrderId]
  );
  const shown = candidates.filter((c) => matchContainerNo(c.containerNo, query)).slice(0, SHOW_MAX);
  const pickedCont = candidates.find((c) => c.containerNo === picked);
  if (!order) return null;
  const lifted = isGateOutLifted(order); // DEC-192: chưa nâng hạ → cont cũ giữ chỗ, không cần Xe nâng hạ lại

  const outcome = (r: SwapReason) =>
    lifted
      ? r === 'KEN_VO'
        ? 'Xe nâng hạ lại cont, chọn vị trí mới — cont tồn bãi, cấp được cho khách khác.'
        : 'Cont chuyển DAMAGE (PHÁT SINH CẤP VỎ) — Xe nâng hạ khu sửa chữa, hạ xong vào Chờ báo giá.'
      : r === 'KEN_VO'
      ? 'Cont giữ nguyên vị trí, tồn bãi — cấp được cho khách khác.'
      : 'Cont giữ nguyên vị trí, chuyển DAMAGE (PHÁT SINH CẤP VỎ) và vào Chờ báo giá ngay.';

  const submit = () => {
    setError(null);
    if (!reason) return setError('Vui lòng chọn lý do ĐỔI CONTAINER.');
    if (!picked) return setError('Vui lòng chọn container thay thế.');
    try {
      const next = swapGateOutContainer(state, { gateOutOrderId, reason, newContainerNo: picked, note });
      onDone(
        next,
        lifted
          ? `Đã đổi ${order.containerNo} → ${picked} (${order.gateOutCode}). Xe nâng: hạ lại ${order.containerNo}${reason === 'DAMAGE' ? ' (khu sửa chữa)' : ''} rồi cấp ${picked}.`
          : `Đã đổi ${order.containerNo} → ${picked} (${order.gateOutCode}). Xe nâng — Chờ cấp vỏ đã chuyển sang ${picked} (ĐỔI CONT)${reason === 'DAMAGE' ? `; ${order.containerNo} vào Chờ báo giá` : ''}.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không đổi được container');
    }
  };

  const StepTitle: React.FC<{ n: number; title: string; done: boolean }> = ({ n, title, done }) => (
    <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-ink">
      <span className={`grid h-5 w-5 place-items-center rounded-full text-[11px] ${done ? 'bg-success-fg text-white' : 'bg-navy-900 text-white'}`}>
        {done ? <Check className="h-3 w-3" strokeWidth={3} /> : n}
      </span>
      {title}
    </h3>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-black/50 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="Đổi container">
      <div className="flex h-full w-full flex-col overflow-hidden bg-canvas text-xs shadow-2xl sm:h-auto sm:max-h-[92vh] sm:max-w-2xl sm:rounded-2xl">
        {/* Đầu màn */}
        <div className="flex items-center gap-2.5 border-b border-line bg-white px-4 py-3">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-navy-900 text-white"><Repeat className="h-4 w-4" /></span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-bold text-ink">Đổi container</span>
            <span className="block truncate text-[11px] text-ink-muted">
              Lệnh <b className="font-mono text-ink">{order.gateOutCode}</b> · Booking <b className="font-mono text-ink">{order.bookingNo}</b> · Xe {order.truckNo || '-'}
            </span>
          </span>
          <button type="button" onClick={onClose} aria-label="Đóng" className="rounded-lg p-2 text-ink-muted hover:bg-canvas"><X className="h-4 w-4" /></button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {/* CŨ → MỚI */}
          <div className="grid grid-cols-[1fr_auto_1fr] items-stretch gap-2" data-testid="swap-compare">
            <div className="rounded-xl border border-line bg-white p-3">
              <span className="text-[10px] font-bold uppercase text-ink-muted">Đang cấp</span>
              <span className="mt-0.5 block font-mono text-base font-black text-ink sm:text-lg">{order.containerNo}</span>
              <span className="mt-1 flex flex-wrap items-center gap-1">
                {oldCont && <span className="rounded bg-canvas px-1.5 py-0.5 text-[10px] font-bold text-ink-muted">{oldCont.size}{oldCont.type}</span>}
                {oldCont && <ConditionBadge condition={oldCont.conditionClass} />}
                <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${lifted ? 'bg-success-bg text-success-fg' : 'bg-canvas text-ink-muted'}`}>{lifted ? 'ĐÃ NÂNG HẠ' : 'CHƯA NÂNG HẠ'}</span>
              </span>
            </div>
            <span className="grid place-items-center text-ink-muted"><ArrowRight className="h-5 w-5" /></span>
            <div className={`rounded-xl border p-3 ${pickedCont ? 'border-navy-900 bg-white' : 'border-dashed border-line-strong bg-white/60'}`}>
              <span className="text-[10px] font-bold uppercase text-ink-muted">Thay bằng</span>
              {pickedCont ? (
                <>
                  <span className="mt-0.5 block font-mono text-base font-black text-ink sm:text-lg">{pickedCont.containerNo}</span>
                  <span className="mt-1 flex flex-wrap items-center gap-1">
                    <span className="rounded bg-canvas px-1.5 py-0.5 text-[10px] font-bold text-ink-muted">{pickedCont.size}{pickedCont.type}</span>
                    <ConditionBadge condition={pickedCont.conditionClass} />
                    <span className="text-[11px]"><LocationText loc={pickedCont} /></span>
                  </span>
                </>
              ) : (
                <span className="mt-1 block text-[11px] text-ink-muted">Chọn ở bước 2</span>
              )}
            </div>
          </div>

          {flaggedDamage && (
            <p className="flex items-start gap-2 rounded-lg bg-danger-bg px-3 py-2 text-danger-fg">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>Giám định phát hiện <b>HƯ HỎNG</b> sau khi lập lệnh{oldCont?.damageRemarks?.length ? ` (${oldCont.damageRemarks.join(', ')})` : ''} — cont không được xuất, phải đổi container khác cho khách.</span>
            </p>
          )}

          {/* Bước 1: Lý do */}
          <section className="space-y-2">
            <StepTitle n={1} title="Lý do đổi" done={Boolean(reason)} />
            <div className="grid gap-2 sm:grid-cols-2">
              {(Object.keys(SWAP_REASON_LABELS) as SwapReason[]).map((r) => {
                const Icon = r === 'DAMAGE' ? Wrench : PackageX;
                const on = reason === r;
                return (
                  <button key={r} type="button" onClick={() => setReason(r)} aria-pressed={on} data-testid={`swap-reason-${r}`}
                    className={`flex items-start gap-2.5 rounded-xl border-2 bg-white p-3 text-left transition ${on ? 'border-navy-900 shadow-sm' : 'border-transparent ring-1 ring-line hover:ring-line-strong'}`}>
                    <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${r === 'DAMAGE' ? 'bg-danger-bg text-danger-fg' : 'bg-navy-50 text-navy-700'}`}><Icon className="h-4 w-4" /></span>
                    <span className="min-w-0">
                      <span className="block text-[13px] font-bold text-ink">{SWAP_REASON_LABELS[r]}</span>
                      <span className="mt-0.5 block text-[11px] leading-snug text-ink-muted">{outcome(r)}</span>
                    </span>
                    {on && <Check className="ml-auto h-4 w-4 shrink-0 text-navy-900" strokeWidth={3} />}
                  </button>
                );
              })}
            </div>
            <input value={note} onChange={(e) => setNote(e.target.value)} aria-label="Ghi chú đổi container"
              placeholder={reason === 'DAMAGE' ? 'Ghi chú hư hỏng (VD: thủng sàn, rách vách…) — không bắt buộc' : 'Ghi chú — không bắt buộc'} className={inputCls} />
          </section>

          {/* Bước 2: Cont thay thế */}
          <section className="space-y-2">
            <StepTitle n={2} title={`Container thay thế · ${candidates.length} cont sẵn sàng`} done={Boolean(picked)} />
            <p className="text-[11px] text-ink-muted">Cùng hãng tàu / size / type theo booking · cont lưu bãi lâu xếp trước.</p>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={CONTAINER_SEARCH_HINT} aria-label="Tìm container thay thế" className={`${inputCls} pl-9 font-mono uppercase`} />
            </div>
            {shown.length === 0 ? (
              <p className="rounded-xl border border-dashed border-line-strong bg-white p-6 text-center text-ink-muted">Không có container sẵn sàng phù hợp.</p>
            ) : (
              <ul className="space-y-1.5" data-testid="swap-candidates">
                {shown.map((c) => {
                  const on = picked === c.containerNo;
                  return (
                    <li key={c.id}>
                      <button type="button" onClick={() => setPicked(c.containerNo)} aria-pressed={on}
                        className={`flex w-full items-center gap-3 rounded-xl border-2 bg-white px-3 py-2 text-left transition ${on ? 'border-navy-900 shadow-sm' : 'border-transparent ring-1 ring-line hover:ring-line-strong'}`}>
                        <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 ${on ? 'border-navy-900 bg-navy-900 text-white' : 'border-line-strong'}`}>
                          {on && <Check className="h-3 w-3" strokeWidth={3} />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-2">
                            <span className="font-mono text-sm font-bold text-ink">{c.containerNo}</span>
                            <span className="rounded bg-canvas px-1.5 py-0.5 text-[10px] font-bold text-ink-muted">{c.size}{c.type}</span>
                            <ConditionBadge condition={c.conditionClass} />
                          </span>
                          <span className="mt-0.5 flex flex-wrap items-center gap-x-3 text-[11px] text-ink-muted">
                            <LocationText loc={c} />
                            <span>AGE {c.manufactureYear || '-'}</span>
                            {c.stuffingClass && <span>Phân loại {c.stuffingClass}</span>}
                            <span>Lưu bãi {storageDays(c.gateInAt, now)} ngày</span>
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>

        {/* Chân cố định */}
        <div className="space-y-2 border-t border-line bg-white px-4 py-3">
          {error && <p className="rounded-lg bg-danger-bg px-3 py-2 font-semibold text-danger-fg">{error}</p>}
          <div className="flex items-center gap-2">
            <span className="hidden min-w-0 flex-1 truncate text-[11px] text-ink-muted sm:block">
              {reason ? SWAP_REASON_LABELS[reason] : 'Chưa chọn lý do'} · <b className="font-mono text-ink">{order.containerNo}</b> → <b className="font-mono text-ink">{picked || '…'}</b>
            </span>
            <button type="button" onClick={onClose} className={secondaryBtn}>Hủy</button>
            <button type="button" onClick={submit} disabled={!reason || !picked} className={`${primaryBtn} flex-1 justify-center sm:flex-none`}>
              <Repeat className="h-3.5 w-3.5" />
              Xác nhận đổi{picked ? ` → ${picked}` : ''}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
