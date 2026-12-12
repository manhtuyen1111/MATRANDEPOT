import React, { useState } from 'react';
import { conditionLabel } from '../../types/depot';
import { surveyCatalogOf } from '../../services/damageSteps';
import { executeVesselExport, inspectVesselImportItem, updateContainerLocation } from '../../services/api';
import { CheckCircle2, ChevronDown, Search, Truck, X } from 'lucide-react';
import {
  FieldConditionClass,
  VesselListItem,
  VesselMode,
} from '../../types/depot';
import { DepotState } from '../../services/depotStore';

import { openVesselLists, sortVesselItems, VesselFieldStep, vesselStepInfo, vesselStepSummary } from '../../services/vessel';
import { formatDateTime } from '../../services/datetime';
import { stuffingDescriptions, stuffingOptions } from '../../services/stuffing';
import { ConditionBadge, linkCls, EMPTY_SLOT, Feedback, inputCls, isSlotComplete, Pager, primaryBtn, SlotPicker, SlotValue, QUEUE_PAGE_SIZE , BlockIcon, blockLabel } from '../../components/shared';
import { ChoiceButtons } from './VesselShared';
import { EMPTY_INSPECTION, InspectionFields, InspectionValue, inspectionRemarks, isInspectionComplete } from '../../components/InspectionFields';
import { containerSerial as containerSerialOf, matchContainerNo } from '../../services/containerSearch';
import { EMPTY_SURVEY, usesInspectionSurvey } from '../../services/inspectionSurvey';
import { EeirMoveLine } from '../../components/EeirMoveLine';
import { MoveBox } from '../inspector/InspectionHistoryList';
import { isEeirLine } from '../../services/inspectionSurvey';
import type { InspectionSurvey } from '../../types/depot';

export type VesselFieldMode = 'GD_NHAP_TAU' | 'GD_XUAT_TAU' | 'XN_NHAP_TAU' | 'XN_XUAT_TAU';

const TITLES: Record<VesselFieldMode, { dept: string; name: string; mode: VesselMode; step: VesselFieldStep; action: string; doneWord: string }> = {
  GD_NHAP_TAU: { dept: 'Bộ phận Giám định', name: 'Nhập tàu', mode: 'NHAP_TAU', step: 'NT_INSPECT', action: 'Xác nhận cont nhập tàu', doneWord: 'giám định' },
  XN_NHAP_TAU: { dept: 'Bộ phận Xe nâng', name: 'Nhập tàu', mode: 'NHAP_TAU', step: 'NT_PLACE', action: 'Xác nhận hạ bãi', doneWord: 'hạ bãi' },
  GD_XUAT_TAU: { dept: 'Bộ phận Giám định', name: 'Xuất tàu', mode: 'XUAT_TAU', step: 'XT_EXPORT', action: 'Xác nhận xuất tàu', doneWord: 'xuất tàu' },
  XN_XUAT_TAU: { dept: 'Bộ phận Xe nâng', name: 'Xuất tàu', mode: 'XUAT_TAU', step: 'XT_EXPORT', action: 'Xác nhận xuất tàu', doneWord: 'xuất tàu' },
};
type Tab = 'TODO' | 'DONE' | 'ALL';

// MOBILE — NHẬP TÀU / XUẤT TÀU (DEC-069, DEC-071): tiến độ + "đã làm / chờ làm" rõ ràng cho từng bộ phận
export const VesselFieldMobile: React.FC<{
  kind: VesselFieldMode;
  state: DepotState;
  onUpdateState: (next: DepotState) => void;
  onOpenDossier?: (code: string) => void;
  focusNo?: string; // 2026-12-06: mở từ ô tìm cont (Giám định / Xe nâng) → chọn sẵn cont này để tác nghiệp luôn
  onInspect?: (containerNo: string) => void; // DEC-224: Giám định Nhập tàu dùng chung form Giám định Hạ vỏ
}> = ({ kind, state, onUpdateState, onOpenDossier, focusNo, onInspect }) => {
  const t = TITLES[kind];
  const isInspect = t.step === 'NT_INSPECT';
  const isPlace = t.step === 'NT_PLACE';
  const lists = openVesselLists(state, t.mode);
  const [listId, setListId] = useState('');
  const list = lists.find((l) => l.id === listId) || lists[0];
  const rows = list ? sortVesselItems(list.items).map((item) => ({ item, info: vesselStepInfo(state, t.step, item) })) : [];
  const sum = list ? vesselStepSummary(state, t.step, list) : undefined;

  const [tab, setTab] = useState<Tab>('TODO');
  const [code, setCode] = useState('');
  const [itemId, setItemId] = useState('');
  const [showInfo, setShowInfo] = useState(false); // thẻ tàu: mặc định thu gọn
  const [page, setPage] = useState(1);
  const pageSize = QUEUE_PAGE_SIZE; // danh sách chờ mobile: tối đa 20 / trang
  const [recent, setRecent] = useState<{ no: string; truck?: string; at: string; code?: string }[]>([]);
  const [truckNo, setTruckNo] = useState('');
  const [insp, setInsp] = useState<InspectionValue>(EMPTY_INSPECTION); // UI-02: form Giám định dùng chung
  const [survey, setSurvey] = useState<InspectionSurvey>(EMPTY_SURVEY); // DEC-203: hãng MSK — tình trạng eEIR như Hạ vỏ
  const [slot, setSlot] = useState<SlotValue>(EMPTY_SLOT);
  const [error, setError] = useState<string | null>(null);

  const active = rows.find((r) => r.item.id === itemId && r.info.status === 'TODO');
  const item = active?.item;
  // Tìm như Tồn vỏ: lọc ngay khi gõ — 7 số seri / số cont, gợi ý theo đầu seri (DEC-178)
  // Quét mã QR phiếu EEIR tàu (QR-NT-… / QR-XT-…, DEC-163) → bỏ tiền tố QR-, tra như mã hồ sơ
  const q = code.trim().toUpperCase().replace(/^QR-(?=(NT|XT)-)/, '');
  const tabRows = rows.filter((r) => tab === 'ALL' || (tab === 'DONE' ? r.info.status === 'DONE' : r.info.status !== 'DONE'));
  const shownRows = q && !item ? tabRows.filter((r) => matchContainerNo(r.item.containerNo, q)) : tabRows;

  const resetForm = () => {
    setItemId('');
    setCode('');
    setTruckNo('');
    setInsp(EMPTY_INSPECTION);
    setSurvey(EMPTY_SURVEY);
    setSlot(EMPTY_SLOT);
  };

  const pick = (i: VesselListItem) => {
    if (isInspect && onInspect) return onInspect(i.containerNo); // DEC-224
    resetForm();
    setError(null);
    setItemId(i.id);
    setCode(i.containerNo);
  }
  // chọn sẵn cont từ ô tìm (1 lần khi mở)
  const focused = React.useRef('');
  React.useEffect(() => {
    if (!focusNo || focused.current === focusNo) return;
    const l = lists.find((x) => x.items.some((i) => i.containerNo === focusNo));
    const it = l?.items.find((i) => i.containerNo === focusNo);
    if (!l || !it) return;
    focused.current = focusNo;
    setListId(l.id);
    if (vesselStepInfo(state, t.step, it).status === 'TODO') pick(it);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusNo]);;

  // Bấm tìm: đúng 1 cont khớp → mở; cont đã làm / chưa tới lượt → báo rõ, không cho làm trùng
  const lookup = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!q) return;
    const matches = rows.filter((r) => matchContainerNo(r.item.containerNo, q) || r.item.dossierCode === q);
    const exact = rows.find((r) => r.item.containerNo === q || containerSerialOf(r.item.containerNo) === q || r.item.dossierCode === q);
    const hit = exact || (matches.length === 1 ? matches[0] : undefined);
    if (!hit) {
      setItemId('');
      if (matches.length > 1) {
        setTab('ALL');
        return setError(`Có ${matches.length} container khớp "${q}" — chọn trong danh sách bên dưới.`);
      }
      return setError(`Container "${q}" KHÔNG có trong danh sách tàu ${list?.vesselName || ''}. Kiểm tra lại số cont hoặc báo Văn phòng.`);
    }
    if (hit.info.status === 'DONE') {
      setItemId('');
      setTab('DONE');
      return setError(`${hit.item.containerNo} ĐÃ ${t.doneWord.toUpperCase()} — ${hit.info.by || ''} lúc ${formatDateTime(hit.info.at)}${hit.info.truckNo ? `, xe ${hit.info.truckNo}` : ''}. Không làm lại.`);
    }
    if (hit.info.status === 'WAIT') {
      setItemId('');
      return setError(`${hit.item.containerNo}: ${hit.info.note} — chưa tới lượt ${t.doneWord}.`);
    }
    pick(hit.item);
  };

  const remarks = inspectionRemarks(insp);
  const surveyMode = isInspect && usesInspectionSurvey(list?.shippingLineCode); // DEC-203
  const ready = Boolean(
    item &&
      (isPlace
        ? isSlotComplete(slot, state)
        : (truckNo || (isInspect && item.registeredTruckNo)) && (!isInspect || isInspectionComplete(insp, stuffingOptions(state, list?.shippingLineCode))))
  );

  const confirm = () => {
    if (!item || !list) return;
    setError(null);
    try {
      let next: DepotState;
      if (isInspect) {
        next = inspectVesselImportItem(state, {
          listId: list.id, itemId: item.id, actualContainerNo: code, truckNo,
          conditionClass: insp.condition as FieldConditionClass, damageRemarks: remarks, stuffingClass: insp.stuffing || undefined,
          cleaningItems: insp.cleaning, manufactureYear: Number(insp.year),
          survey: surveyMode ? { ...survey, size: item.size } : undefined, // DEC-203: size theo danh sách tàu
        });
      } else if (isPlace) {
        next = updateContainerLocation(state, { containerNo: item.containerNo, ...slot, reason: `Xe nâng hạ cont NHẬP TÀU (tàu ${list.vesselName})` });
      } else {
        next = executeVesselExport(state, { listId: list.id, itemId: item.id, truckNo });
      }
      onUpdateState(next);
      const after = next.vesselLists.find((l) => l.id === list.id)!.items.find((i) => i.id === item.id)!;
      const info = vesselStepInfo(next, t.step, after);
      setRecent((prev) => [{ no: item.containerNo, truck: info.truckNo, at: info.at || new Date().toISOString(), code: after.dossierCode }, ...prev].slice(0, 5));
      resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi xác nhận');
    }
  };

  const pct = sum && sum.total ? Math.round((sum.done / sum.total) * 100) : 0;

  return (
    <div className="mx-auto w-full max-w-lg space-y-3 pb-16">
      <div className="hidden items-center justify-between rounded-lg border border-line bg-white px-4 py-2.5 lg:flex">
        <div>
          <span className="block text-[11px] font-semibold uppercase text-ink-muted">{t.dept}</span>
          <h2 className="text-sm font-bold text-ink">{t.name}</h2>
        </div>
        <span className="rounded bg-navy-900 px-2.5 py-1 text-xs font-bold text-white" title="Số cont chờ làm">{sum?.todo ?? 0}</span>
      </div>

      {!list || !sum ? (
        <p className="rounded-lg border border-dashed border-line-strong bg-white p-8 text-center text-xs text-ink-muted">
          Chưa có danh sách {t.name.toLowerCase()} nào — chờ Văn phòng lập danh sách.
        </p>
      ) : (
        <>
          {/* 2026-12-06: THẺ TÀU GỌN 1 dòng (tàu · xong/tổng · thanh tiến độ) — bấm ▾ xem chi tiết (giờ, chờ làm, bạn đã làm, theo xe, vừa làm) */}
          <div className="overflow-hidden rounded-xl border border-line bg-white text-xs" data-testid="vessel-card">
            <button type="button" onClick={() => setShowInfo((v) => !v)} aria-expanded={showInfo} className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left">
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="truncate text-sm font-black text-ink">{list.vesselName}</span>
                  {lists.length > 1 && <span className="shrink-0 rounded bg-canvas px-1.5 text-[10px] font-bold text-ink-muted">{lists.length} tàu</span>}
                  <span className="ml-auto shrink-0 font-mono text-sm font-black"><span className="text-success-fg">{sum.done}</span><span className="text-ink-muted">/{sum.total}</span></span>
                </span>
                <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-line"><span className="block h-full bg-success-bg0" style={{ width: `${pct}%` }} /></span>
              </span>
              <ChevronDown className={`h-4 w-4 shrink-0 text-ink-muted transition-transform ${showInfo ? 'rotate-180' : ''}`} />
            </button>
            {showInfo && (
              <div className="space-y-2 border-t border-line px-3 py-2.5">
                {lists.length > 1 && (
                  <select value={list.id} onChange={(e) => { setListId(e.target.value); resetForm(); setError(null); }} className={`${inputCls} py-2 text-sm font-black`} aria-label="Chọn tàu">
                    {lists.map((l) => {
                      const s = vesselStepSummary(state, t.step, l);
                      return <option key={l.id} value={l.id}>{l.vesselName} — xong {s.done}/{s.total}</option>;
                    })}
                  </select>
                )}
                <dl className="grid grid-cols-2 gap-1.5">
                  <div className="rounded-lg bg-canvas px-2 py-1"><dt className="text-[10px] font-bold uppercase text-ink-muted">Thời gian</dt><dd className="font-mono font-semibold">{formatDateTime(list.plannedAt)}</dd></div>
                  <div className="rounded-lg bg-canvas px-2 py-1"><dt className="text-[10px] font-bold uppercase text-ink-muted">Chờ làm</dt><dd className="font-semibold">{sum.todo}{sum.wait > 0 && <span className="text-amber-700"> · chưa tới lượt {sum.wait}</span>}</dd></div>
                  <div className="rounded-lg bg-canvas px-2 py-1"><dt className="text-[10px] font-bold uppercase text-ink-muted">Đã {t.doneWord}</dt><dd className="font-semibold">{sum.done} / {sum.total}</dd></div>
                  <div className="rounded-lg bg-canvas px-2 py-1"><dt className="text-[10px] font-bold uppercase text-ink-muted">Bạn đã làm</dt><dd className="font-semibold text-navy-700">{sum.mine}</dd></div>
                </dl>
                {!isPlace && sum.byTruck.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {sum.byTruck.map((b) => (
                      <span key={b.truckNo} className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] font-semibold ${b.count ? 'border-success-fg/30 bg-success-bg text-success-fg' : 'border-line text-ink-muted'}`}>
                        <Truck className="h-3 w-3" />{b.truckNo}: {b.count}
                      </span>
                    ))}
                  </div>
                )}
                {recent.length > 0 && (
                  <ul className="space-y-0.5 rounded-lg bg-success-bg px-2 py-1.5 text-[11px] text-success-fg">
                    {recent.map((r, i) => (
                      <li key={`${r.no}-${i}`} className="flex items-center gap-2">
                        <CheckCircle2 className="h-3.5 w-3.5 text-success-fg" /><span className="font-mono font-black">{r.no}</span>
                        <span className="ml-auto">{r.truck ? `xe ${r.truck} · ` : ''}{formatDateTime(r.at).slice(11)}</span>
                        {r.code && <button type="button" onClick={() => onOpenDossier?.(r.code!)} className={linkCls}>{r.code}</button>}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          <Feedback error={error} onClose={() => setError(null)} />

          {!item && (
            <form onSubmit={lookup} className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
              <input value={code} onChange={(e) => { setCode(e.target.value.toUpperCase()); if (item) setItemId(''); }} placeholder={isInspect ? 'Số cont về thực tế / 7 số seri' : 'Tìm số container'}
                aria-label="Tìm số container" enterKeyHint="search" className="h-10 w-full rounded-lg border border-line-strong bg-white pl-9 pr-3 font-mono text-sm font-bold uppercase text-ink placeholder:font-sans placeholder:font-normal placeholder:normal-case" />
            </form>
          )}
          {item && (
            <div className="space-y-3 rounded-lg border-2 border-navy-900 bg-white p-3 text-xs">
              <div className="relative rounded-lg bg-navy-900 px-4 py-3 text-white">
                <button type="button" onClick={resetForm} aria-label="Bỏ chọn" className="absolute right-2 top-2 text-white/70 hover:text-white"><X className="h-4 w-4" /></button>
                <p className="text-[11px] font-black uppercase text-amber-300">Đang tác nghiệp: {t.name} • Tàu {list.vesselName}</p>
                <p className="font-mono text-3xl font-black tracking-wider">{item.containerNo}</p>
                <p className="mt-1 text-sm font-bold">
                  {item.size} / {item.type}
                  {t.mode === 'XUAT_TAU' && <> • {conditionLabel(item.conditionClass)} • {item.stuffingClass} • <ListLoc loc={item.locationAtList || ""} /></>}
                  {isPlace && <> • {conditionLabel(item.conditionClass)} • xe {item.truckNo}</>}
                </p>
              </div>

              {isPlace ? (
                <div className="space-y-1.5">
                  <span className="block text-xs font-bold text-ink">VỊ TRÍ HẠ *</span>
                  <SlotPicker state={state} value={slot} onChange={setSlot} />
                </div>
              ) : (
                <div className="space-y-1.5">
                  <span className="block text-xs font-bold text-ink">SỐ XE *</span>
                  {isInspect && item.registeredTruckNo
                    ? <p className="rounded-lg bg-canvas px-3 py-2 font-mono text-base font-black text-ink">{item.registeredTruckNo} <span className="font-sans text-[11px] font-semibold text-ink-muted">— Lái xe đã đăng ký</span></p>
                    : <ChoiceButtons options={list.truckNos} value={truckNo} onChange={setTruckNo} />}
                </div>
              )}

              {surveyMode && isEeirLine(list?.shippingLineCode) && <EeirMoveLine state={state} source="NHAP_TAU" />}
              {isInspect && (
                <InspectionFields
                  value={insp}
                  onChange={setInsp}
                  stuffingOptions={stuffingOptions(state, list?.shippingLineCode)} stuffingInfo={stuffingDescriptions(state, list?.shippingLineCode)}
                  survey={surveyMode && item ? { value: { ...survey, size: item.size }, onChange: setSurvey, fixedSize: item.size, hasDoorPhoto: false, catalog: surveyCatalogOf(state, list?.shippingLineCode) } : undefined}
                />
              )}

              <button type="button" onClick={confirm} disabled={!ready} className={`${primaryBtn} w-full py-3 text-sm`}>
                <CheckCircle2 className="h-4 w-4" />
                {t.action}
              </button>
            </div>
          )}

          {/* DANH SÁCH: Chờ làm / Đã xong / Tất cả — xếp size 20 → 40, số cont A→Z */}
          <div className="overflow-hidden rounded-lg border border-line bg-white">
            <div className="grid grid-cols-3 border-b border-line text-xs font-bold" role="tablist">
              {([
                ['TODO', `Chờ làm (${sum.todo + sum.wait})`],
                ['DONE', `Đã xong (${sum.done})`],
                ['ALL', `Tất cả (${sum.total})`],
              ] as [Tab, string][]).map(([k, lbl]) => (
                <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => { setTab(k); setPage(1); }}
                  className={`py-2.5 ${tab === k ? 'border-b-2 border-navy-900 text-navy-700' : 'text-ink-muted'}`}>
                  {lbl}
                </button>
              ))}
            </div>
            {shownRows.length === 0 ? (
              <p className="p-6 text-center text-xs text-ink-muted">
                {q ? `Không có cont khớp "${q}" trong mục này.` : tab === 'TODO' ? `Đã ${t.doneWord} hết danh sách — chờ Văn phòng duyệt.` : 'Chưa có cont nào.'}
              </p>
            ) : (
              <ul className="divide-y divide-line">
                {shownRows.slice((Math.min(page, Math.max(1, Math.ceil(shownRows.length / pageSize))) - 1) * pageSize, Math.min(page, Math.max(1, Math.ceil(shownRows.length / pageSize))) * pageSize).map(({ item: i, info }) => {
                  const mine = info.status === 'DONE' && info.by === state.currentUser.fullName;
                  return (
                    <li key={i.id}>
                      <button
                        type="button"
                        onClick={() => (info.status === 'TODO' ? pick(i) : i.dossierCode && info.status === 'DONE' ? onOpenDossier?.(i.dossierCode) : undefined)}
                        className={`flex w-full items-center gap-2.5 px-3 py-2.5 text-left text-xs ${
                          i.id === itemId ? 'bg-navy-50' : info.status === 'WAIT' ? 'bg-canvas text-ink-muted' : 'active:bg-canvas'
                        }`}
                      >
                        {/* 2026-12-06: như danh sách HẠ VỎ / CẤP VỎ — ô IN (nhập tàu) / OUT (xuất tàu), ✓ xong · đồng hồ chờ; 2 dòng */}
                        <MoveBox move={t.mode === 'XUAT_TAU' ? 'XT' : 'NT'} done={info.status === 'DONE'} />
                        <span className="min-w-0 flex-1 space-y-0.5">
                          <span className="flex items-center gap-2 whitespace-nowrap">
                            <span className="font-mono text-sm font-bold text-ink">{i.containerNo}</span>
                            <span className="rounded bg-canvas px-1.5 text-[10px] font-bold text-ink-muted">{i.size}{i.type}</span>
                            {i.conditionClass ? <ConditionBadge condition={i.conditionClass} className="ml-auto" /> : <span className={`ml-auto rounded px-1.5 py-0.5 text-[11px] font-bold ${info.status === 'WAIT' ? 'bg-canvas text-ink-muted' : 'bg-amber-50 text-amber-800'}`}>{info.status === 'WAIT' ? 'CHƯA TỚI' : t.mode === 'NHAP_TAU' ? 'CHỜ NHẬP TÀU' : 'CHỜ'}</span>}
                          </span>
                          <span className="flex items-center gap-2 whitespace-nowrap text-[11px] text-ink-muted">
                            <span className="min-w-0 truncate">{info.status === 'DONE' ? `${info.truckNo ? `Xe ${info.truckNo} · ` : ''}${mine ? 'Bạn' : info.by}` : t.mode === 'XUAT_TAU' ? (i.locationAtList ? <ListLoc loc={i.locationAtList} /> : null) : info.note}</span>
                            <span className="ml-auto shrink-0 font-mono">{info.status === 'DONE' ? formatDateTime(info.at) : i.dossierCode || ''}</span>
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            {shownRows.length > 0 && <Pager page={Math.min(page, Math.max(1, Math.ceil(shownRows.length / pageSize)))} pageCount={Math.max(1, Math.ceil(shownRows.length / pageSize))} total={shownRows.length} onPage={setPage} pageSize={pageSize} />}

          </div>
        </>
      )}
    </div>
  );
};

// Vị trí lưu trong danh sách tàu (chuỗi BLOCK-…): icon định vị thay chữ "BLOCK-" như Tồn vỏ (DEC-136)
const ListLoc: React.FC<{ loc: string }> = ({ loc }) => (
  <span className="inline-flex items-center gap-0.5 font-mono"><BlockIcon />{blockLabel(loc)}</span>
);
