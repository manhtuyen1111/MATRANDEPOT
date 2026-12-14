import React, { useMemo, useState } from 'react';
import { ArrowDownToLine, ArrowLeftRight, ArrowUpFromLine, CheckCircle2, Ship, Wrench, X } from 'lucide-react';
import type { DepotState } from '../../services/depotStore';
import type { ContainerRecord } from '../../types/depot';
import { conditionLabel, RETURN_REASON_LABELS } from '../../types/depot';
import { executeGateOut, shiftContainer, updateContainerLocation } from '../../services/api';
import { swapPlacementBlocker } from '../../services/depotOperations';
import { pendingRepairPlacement, REPAIR_PLACE_NOTE } from '../../services/repairPlacement';
import { matchContainerNo, normalizeContainerQuery } from '../../services/containerSearch';
import { openVesselLists } from '../../services/vessel';
import { containerNoFromQr, qrNextStep, type QrNextStep } from '../../services/driverRoute';
import { EMPTY_SLOT, Feedback, isSlotComplete, LocationText, SlotPicker, SlotValue , ConditionBadge, ContSearch, cardListCls, cardRowCls, QrGuideBox } from '../../components/shared';
import { getFieldQueue } from '../field-queues/FieldQueueWorkspaces';
import type { ForkliftTaskId } from '../../components/ForkliftHome';

// ============================================================================
// XE NÂNG — TÌM CONT RỒI LÀM (người dùng 2026-12-06: việc chính của xe nâng trên điện thoại là CẬP NHẬT VỊ TRÍ;
//   nâng hạ chỉ là xác nhận). 1 ô gõ 7 số seri ở màn Nâng hạ → tìm cont trong MỌI việc xe nâng + cont đang trong bãi →
//   mỗi cont hiện đúng 1 việc cần làm (ưu tiên: CẤP VỎ > HẠ VỎ > HẠ SỬA CHỮA > ĐỔI VỊ TRÍ) → bấm → chọn vị trí / xác nhận.
//   Chỉ gọi hàm nghiệp vụ sẵn có (updateContainerLocation / executeGateOut / shiftContainer) — quyền & điều kiện do services kiểm.
// ============================================================================
type Action = 'CAP' | 'HA' | 'HA_SC' | 'DOI' | 'TAU';
const ACTION: Record<Action, { label: string; verb: string; icon: React.ComponentType<{ className?: string }>; tone: string }> = {
  CAP: { label: 'CHỜ CẤP', verb: 'XÁC NHẬN ĐÃ CẤP LÊN XE', icon: ArrowUpFromLine, tone: 'bg-op-cap-vo/10 text-op-cap-vo' },
  HA: { label: 'CHỜ HẠ', verb: 'HẠ VỎ VÀO VỊ TRÍ', icon: ArrowDownToLine, tone: 'bg-op-ha-vo/10 text-op-ha-vo' },
  HA_SC: { label: 'CHỜ HẠ SC', verb: 'HẠ SỬA CHỮA', icon: Wrench, tone: 'bg-danger-bg text-danger-fg' },
  DOI: { label: 'TRONG BÃI', verb: 'ĐỔI VỊ TRÍ', icon: ArrowLeftRight, tone: 'bg-navy-50 text-navy-700' },
  TAU: { label: 'TÀU', verb: 'MỞ MÀN TÀU', icon: Ship, tone: 'bg-op-nhap-tau/10 text-op-nhap-tau' },
};
interface Hit { c: ContainerRecord; action: Action; vesselTask?: ForkliftTaskId }
const MAX = 8;

export const ForkliftQuickPanel: React.FC<{
  state: DepotState;
  onUpdateState: (s: DepotState) => void;
  onOpenTask: (id: ForkliftTaskId, containerNo?: string) => void;
  onFocusChange?: (busy: boolean) => void; // đang tìm / đang làm → màn Nâng hạ ẩn lưới ô vuông cho gọn
}> = ({ state, onUpdateState, onOpenTask, onFocusChange }) => {
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<Hit | null>(null);
  const [slot, setSlot] = useState<SlotValue>(EMPTY_SLOT);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [guide, setGuide] = useState<QrNextStep | null>(null);

  // việc của từng cont
  const actionOf = useMemo(() => {
    const m = new Map<string, Hit>();
    const put = (c: ContainerRecord, action: Action, vesselTask?: ForkliftTaskId) => { if (!m.has(c.id)) m.set(c.id, { c, action, vesselTask }); };
    getFieldQueue(state, 'XN_CHO_CAP_VO').forEach((c) => put(c, 'CAP'));
    getFieldQueue(state, 'XN_CHO_HA_VO').forEach((c) => put(c, 'HA'));
    pendingRepairPlacement(state).forEach((c) => put(c, 'HA_SC'));
    return m;
  }, [state]);
  const vesselNos = useMemo(() => {
    const s = new Map<string, ForkliftTaskId>();
    openVesselLists(state, 'NHAP_TAU').forEach((l) => l.items.forEach((i) => s.set(i.containerNo, 'XN_NHAP_TAU')));
    openVesselLists(state, 'XUAT_TAU').forEach((l) => l.items.forEach((i) => s.set(i.containerNo, 'XN_XUAT_TAU')));
    return s;
  }, [state]);

  const term = normalizeContainerQuery(q);
  const busy = Boolean(sel) || term.length >= 3;
  React.useEffect(() => { onFocusChange?.(busy); }, [busy, onFocusChange]);
  const findHits = (term: string): Hit[] => {
    if (term.length < 3) return [];
    const out: Hit[] = [];
    for (const c of state.containers) {
      if (c.status === 'GATED_OUT' || !matchContainerNo(c.containerNo, term)) continue;
      const h = actionOf.get(c.id);
      if (h) out.push(h);
      else if (vesselNos.has(c.containerNo) && (vesselNos.get(c.containerNo) === 'XN_XUAT_TAU' || c.status !== 'IN_YARD')) out.push({ c, action: 'TAU', vesselTask: vesselNos.get(c.containerNo) });
      else if ((c.status === 'IN_YARD' || c.status === 'ALLOCATED') && c.currentBlock) out.push({ c, action: 'DOI' });
    }
    const order: Action[] = ['CAP', 'HA', 'HA_SC', 'TAU', 'DOI'];
    return out.sort((a, b) => order.indexOf(a.action) - order.indexOf(b.action) || a.c.containerNo.localeCompare(b.c.containerNo)).slice(0, MAX);
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const hits: Hit[] = useMemo(() => findHits(term), [term, state.containers, actionOf, vesselNos]);

  const waitingImport = useMemo(() => term.length < 3 ? [] : openVesselLists(state, 'NHAP_TAU').flatMap((l) => l.items)
    .filter((i) => i.status === 'PENDING' && matchContainerNo(i.containerNo, term) && !hits.some((h) => h.c.containerNo === i.containerNo)).map((i) => i.containerNo).slice(0, 5), [term, state, hits]);
  const pick = (h: Hit) => {
    setError(null); setSuccess(null);
    if (h.action === 'TAU' && h.vesselTask) return onOpenTask(h.vesselTask, h.c.containerNo); // mở màn tàu, chọn sẵn cont
    setSel(h); setSlot(EMPTY_SLOT);
  };
  // 2026-12-14: QUÉT QR phiếu tác nghiệp → việc chờ Xe nâng của cont (cấp / hạ / hạ sửa chữa / tàu) → mở ngay màn xác nhận
  //   (chưa ghi gì — vẫn phải bấm xác nhận). Cont chỉ đang nằm bãi (ĐỔI VỊ TRÍ) không phải việc chờ → chỉ hiện để chọn.
  const scan = (raw: string) => {
    setError(null); setSuccess(null); setGuide(null);
    const no = containerNoFromQr(state, raw);
    if (!no) return setError(`Mã "${raw}" không phải phiếu tác nghiệp.`);
    const pending = findHits(normalizeContainerQuery(no)).filter((h) => h.c.containerNo === no && h.action !== 'DOI');
    if (pending.length === 1) return pick(pending[0]);
    if (!pending.length) {
      const g = qrNextStep(state, raw); // không phải việc Xe nâng → chỉ đường bộ phận kế tiếp
      return g ? setGuide(g) : (setQ(no), setError(`Cont ${no} không có việc chờ Xe nâng.`));
    }
    setQ(no);
  };
  const run = (fn: () => DepotState, msg: string) => {
    setError(null);
    try {
      onUpdateState(fn());
      setSuccess(msg); setSel(null); setQ(''); setSlot(EMPTY_SLOT);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thực hiện được');
    }
  };
  const where = `${slot.blockCode}${slot.bay ? ` / ${slot.bay}-${slot.row}-${slot.tier}` : ''}`;
  const confirm = () => {
    if (!sel) return;
    const c = sel.c;
    if (sel.action === 'CAP') return run(() => executeGateOut(state, { containerNo: c.containerNo, pickupBlock: c.currentBlock || undefined }), `Đã CẤP VỎ ${c.containerNo} lên xe.`);
    if (sel.action === 'HA') return run(() => updateContainerLocation(state, { containerNo: c.containerNo, ...slot, reason: 'Xe nâng hạ vỏ (tìm cont)' }), `Đã HẠ ${c.containerNo} → ${where}.`);
    if (sel.action === 'HA_SC') return run(() => shiftContainer(state, { containerId: c.id, ...slot, note: REPAIR_PLACE_NOTE }), `Đã HẠ SỬA CHỮA ${c.containerNo} → ${where}.`);
    return run(() => shiftContainer(state, { containerId: c.id, ...slot }), `Đã ĐỔI VỊ TRÍ ${c.containerNo} → ${where}.`);
  };
  const needsSlot = sel && sel.action !== 'CAP';
  const swapWait = sel?.action === 'CAP' ? swapPlacementBlocker(state, state.gateOutOrders.find((o) => o.gateOutCode === sel.c.outDossierCode)) : null;
  const ready = sel && (needsSlot ? isSlotComplete(slot, state) : !swapWait);

  if (sel) {
    const A = ACTION[sel.action];
    const c = sel.c;
    return (
      <div className="space-y-3" data-testid="forklift-quick-action">
        <Feedback error={error} success={null} onClose={() => setError(null)} />
        <div className="rounded-2xl bg-navy-900 p-3 text-white">
          <div className="flex items-start gap-2">
            <span className={`rounded-md px-2 py-0.5 text-[11px] font-black ${A.tone} bg-white`}>{A.label}</span>
            <button type="button" onClick={() => setSel(null)} aria-label="Bỏ chọn" className="ml-auto rounded-lg p-1 text-white/70"><X className="h-5 w-5" /></button>
          </div>
          <p className="mt-1 font-mono text-3xl font-black tracking-wider">{c.containerNo}</p>
          <div className="mt-2 grid grid-cols-3 gap-2 border-t border-white/20 pt-2 text-sm">
            <div><span className="block text-[10px] uppercase text-white/70">Size/Type</span><b className="font-mono">{c.size}{c.type}</b></div>
            <div><span className="block text-[10px] uppercase text-white/70">Trạng thái</span><b className={c.conditionClass === 'DAMAGE' ? 'text-danger-bg' : 'text-success-bg'}>{conditionLabel(c.conditionClass)}</b></div>
            <div className="text-right"><span className="block text-[10px] uppercase text-white/70">Vị trí</span><b className="font-mono text-amber-300">{c.currentBlock ? <LocationText loc={c} /> : 'Ngoài cổng'}</b></div>
          </div>
          {c.forkliftShiftTask === 'HA_KE_GIAM_DINH' && sel.action === 'HA' && <p className="mt-2 rounded bg-amber-400 px-2 py-1 text-center text-sm font-black text-ink">HẠ KỆ GIÁM ĐỊNH — không hạ về bay</p>}
          {c.swapReturn && sel.action === 'HA' && <p className="mt-2 rounded bg-amber-400 px-2 py-1 text-center text-xs font-black text-ink">ĐỔI CONTAINER — {RETURN_REASON_LABELS[c.swapReturn.reason]}</p>}
          {swapWait && <p className="mt-2 rounded bg-danger-fg px-2 py-1 text-center text-xs font-black">ĐỔI CONT — {swapWait}</p>}
          {c.officeNote?.trim() && <p className="mt-2 rounded bg-amber-50 px-2 py-1 text-xs uppercase text-danger-fg">Ghi chú: {c.officeNote}</p>}
          {sel.action === 'CAP' && <p className="mt-2 text-xs text-white/70">Xe <b className="text-white">{c.allocatedTruckNo || '-'}</b>{c.allocatedDriverPhone ? ` · ${c.allocatedDriverPhone}` : ''}</p>}
        </div>
        {needsSlot && (
          <div className="space-y-2 rounded-xl border border-line bg-white p-3">
            <span className="block text-xs font-bold text-ink">{sel.action === 'HA_SC' ? 'VỊ TRÍ KHU SỬA CHỮA *' : 'VỊ TRÍ MỚI *'}</span>
            <SlotPicker state={state} value={slot} onChange={setSlot}
              onlyBlocks={sel.action === 'HA' && c.forkliftShiftTask === 'HA_KE_GIAM_DINH' ? state.yardBlocks.filter((b) => b.isInspectionRack).map((b) => b.blockCode) : undefined} />
          </div>
        )}
        <button type="button" onClick={confirm} disabled={!ready} data-testid="forklift-quick-confirm"
          className="sticky bottom-7 flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-success-fg text-base font-black text-white shadow-lg disabled:bg-ink-muted/40 lg:static">
          <CheckCircle2 className="h-5 w-5" /> {A.verb}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-2" data-testid="forklift-quick">
      <Feedback error={error} success={success} onClose={() => { setError(null); setSuccess(null); }} />
      <ContSearch sticky value={q} onChange={(v) => { setQ(v); setGuide(null); }} ariaLabel="Tìm container xe nâng" onScanQr={scan} />
      {guide && <QrGuideBox guide={guide} myDept="Xe nâng" onClose={() => setGuide(null)} />}
      {term.length >= 3 && (
        <ul className={cardListCls} data-testid="forklift-quick-results">
          {hits.map((h) => {
            const A = ACTION[h.action];
            const Icon = A.icon;
            return (
              <li key={h.c.id}>
                <button type="button" onClick={() => pick(h)} className={cardRowCls}>
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${A.tone}`}><Icon className="h-5 w-5" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="font-mono text-base font-black text-ink">{h.c.containerNo}</span>
                      <span className="text-[11px] font-bold text-ink-muted">{h.c.size}{h.c.type}</span>
                      <span className={`ml-auto rounded-md px-1.5 py-0.5 text-[10px] font-black ${A.tone}`}>{A.label}</span>
                    </span>
                    <span className="block font-mono text-[11px] text-ink-muted">{h.c.currentBlock ? <LocationText loc={h.c} /> : 'Ngoài cổng'} <ConditionBadge condition={h.c.conditionClass} className="ml-1 align-middle" /></span>
                    {/* 2026-12-06: GHI CHÚ (VD cont trong danh sách XUẤT TÀU — DEC-131 chỉ có thông tin ở ghi chú) */}
                    {h.c.officeNote?.trim() && <span className="mt-0.5 block truncate rounded bg-amber-50 px-1.5 py-0.5 text-[11px] uppercase text-danger-fg">Ghi chú: {h.c.officeNote}</span>}
                  </span>
                </button>
              </li>
            );
          })}
          {/* cont NHẬP TÀU chưa giám định → báo rõ (xe nâng chưa hạ được) */}
          {waitingImport.map((no) => <li key={no} className="px-3 py-2.5 text-xs text-ink-muted"><b className="font-mono text-ink">{no}</b> — NHẬP TÀU, chờ Giám định xong mới hạ bãi.</li>)}
          {!hits.length && !waitingImport.length && <li className="px-3 py-5 text-center text-xs text-ink-muted">Không có cont "{q}" trong bãi / việc xe nâng.</li>}
        </ul>
      )}
    </div>
  );
};
