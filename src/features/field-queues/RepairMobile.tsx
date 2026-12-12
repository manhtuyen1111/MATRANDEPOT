import React, { useMemo, useState } from 'react';
import { ArrowLeft, Camera, ChartColumn, Check, Clock, Plus, Send, Users, Wrench, X } from 'lucide-react';
import type { DepotState } from '../../services/depotStore';
import type { ContainerRecord } from '../../types/depot';
import { completeRepairTask } from '../../services/api';
import { REPAIR_PHOTO_MAX, REPAIR_PHOTO_MIN } from '../../services/depotOperations';
import { matchContainerNo, normalizeContainerQuery } from '../../services/containerSearch';
import { formatDateTime, parseDateTime, QUICK_RANGE_OPTIONS, quickRange, type QuickRangeKey } from '../../services/datetime';
import { PhotoCamera } from '../../components/PhotoCamera';
import { PhotoThumbs } from '../../components/EeirSurveyFields';
import { CompactSelect, fabCls, Feedback, LocationText, Pager, QUEUE_PAGE_SIZE, ContSearch, cardLeadCls, cardListCls, cardRowCls, cardLine1Cls, cardLine2Cls, mScreenCls, mScrollCls } from '../../components/shared';
import { getFieldQueue } from './FieldQueueWorkspaces';
import { OpTile } from '../../components/DeptHome';

// ============================================================================
// M&R — SỬA CHỮA (người dùng 2026-12-05: theo tab MNR của app MNR-V3)
//   Màn chính = 1 danh sách "DANH SÁCH M&R": cont CHỜ SỬA CHỮA (đồng hồ) + đã nghiệm thu hôm nay (✓).
//   Nút + → tác nghiệp CHỤP ẢNH NGHIỆM THU MNR: ① số cont (7 số seri, gợi ý trong hàng chờ, thẻ Size/Type/Giờ công/Remark)
//   → ② tổ sửa chữa + nhân viên (mặc định chọn hết — DEC-043) → ③ chụp ảnh nghiệm thu (1–30 — DEC-176) → HOÀN TẤT LƯU.
//   Nghiệp vụ không đổi: completeRepairTask (services) kiểm tra quyền / trạng thái / số ảnh.
// ============================================================================
// Khung 1 bước (đặt ngoài component để ô nhập không mất focus khi gõ)
const Step: React.FC<{ n: number; title: string; done: boolean; disabled?: boolean; children: React.ReactNode }> = ({ n, title, done, disabled, children }) => (
    <section className={`space-y-2 rounded-2xl border bg-white p-3 ${disabled ? 'pointer-events-none border-line opacity-50' : done ? 'border-success-fg/50' : 'border-navy-900 ring-2 ring-navy-900/10'}`}>
      <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
        <span className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-black ${done ? 'bg-success-fg text-white' : 'bg-navy-900 text-white'}`}>{done ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : n}</span>
        {title}
      </h3>
      {children}
    </section>
  );

type Row = { key: string; containerNo: string; sizeType: string; dossier: string; at: string; done: boolean; hours?: number | string; team?: string; container?: ContainerRecord };

export const RepairMobile: React.FC<{ state: DepotState; onUpdateState: (s: DepotState) => void; onOpenDossier?: (code: string) => void }> = ({ state, onUpdateState, onOpenDossier }) => {
  const queue = getFieldQueue(state, 'SC_CHO_SUA_CHUA');
  const woOf = (c: ContainerRecord) => state.workOrders.find((w) => w.masterDossierCode === c.masterDossierCode && w.category === 'REPAIR' && w.workStatus === 'OPEN');
  const hoursOf = (c: ContainerRecord) => woOf(c)?.laborHours ?? c.quotationLaborHours;
  const [formOpen, setFormOpen] = useState(false);
  const [q, setQ] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // ---- danh sách M&R
  // 2026-12-12 (người dùng): màn ngoài M&R như Xe nâng — ô MNR LIST (chỉ cont CHỜ SỬA CHỮA, không bộ lọc) | BÁO CÁO (đã nghiệm thu, lọc thời gian)
  const [view, setView] = useState<'HOME' | 'LIST' | 'REPORT'>('HOME');
  const [range, setRange] = useState<string>('TODAY');
  const rows: Row[] = useMemo(() => {
    const r0 = range === 'ALL' ? null : quickRange(range as Exclude<QuickRangeKey, 'CUSTOM'>);
    const from = r0 ? parseDateTime(r0.dateFrom) : new Date(0);
    const to = r0 ? parseDateTime(r0.dateTo, 'end') : new Date(8.64e15);
    const pending: Row[] = queue.map((c) => ({ key: c.id, containerNo: c.containerNo, sizeType: `${c.size}${c.type}`, dossier: c.masterDossierCode, at: c.gateInAt, done: false, hours: hoursOf(c), container: c }));
    const done: Row[] = state.workOrders
      .filter((w) => w.category === 'REPAIR' && w.workStatus === 'COMPLETED' && w.completedAt && from && to && new Date(w.completedAt) >= from && new Date(w.completedAt) <= to)
      .map((w) => ({ key: w.id, containerNo: w.containerNo, sizeType: '', dossier: w.masterDossierCode, at: w.completedAt!, done: true, hours: w.laborHours, team: w.repairTeamName }))
      .sort((a, b) => b.at.localeCompare(a.at));
    return view === 'REPORT' ? done : pending;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, view, range]);
  const doneToday = state.workOrders.filter((w) => w.category === 'REPAIR' && w.workStatus === 'COMPLETED' && w.completedAt && formatDateTime(w.completedAt).slice(0, 10) === formatDateTime(new Date()).slice(0, 10)).length;
  const term = normalizeContainerQuery(q);
  const shown = term ? rows.filter((r) => matchContainerNo(r.containerNo, term)) : rows;
  const [page, setPage] = useState(1);
  const pageSize = QUEUE_PAGE_SIZE; // danh sách chờ mobile: tối đa 20 / trang
  const pages = Math.max(1, Math.ceil(shown.length / pageSize));
  const cur = Math.min(page, pages);
  const pageRows = shown.slice((cur - 1) * pageSize, cur * pageSize);

  // ---- form nghiệm thu
  const [contQ, setContQ] = useState('');
  const [picked, setPicked] = useState<ContainerRecord | null>(null);
  const activeTeams = state.repairTeams.filter((t) => t.isActive);
  const [teamId, setTeamId] = useState('');
  const [memberIds, setMemberIds] = useState<string[]>([]);
  const [photos, setPhotos] = useState<string[]>([]);
  const [cameraOpen, setCameraOpen] = useState(false);
  const team = activeTeams.find((t) => t.id === teamId);
  const chooseTeam = (id: string) => {
    setTeamId(id);
    setMemberIds(activeTeams.find((t) => t.id === id)?.members.filter((m) => m.isActive).map((m) => m.id) || []);
  };
  const digits = contQ.replace(/[^0-9]/g, '');
  const suggestions = digits && !picked ? queue.filter((c) => c.containerNo.replace(/[^0-9]/g, '').startsWith(digits)).slice(0, 5) : [];
  const pick = (c: ContainerRecord) => { setPicked(c); setContQ(c.containerNo); };
  const typeCont = (v: string) => {
    const d = v.replace(/[^0-9]/g, '').slice(0, 7);
    setContQ(d);
    setPicked(null);
    if (d.length === 7) { const exact = queue.find((c) => c.containerNo.replace(/[^0-9]/g, '') === d); if (exact) pick(exact); }
  };
  const openForm = (c?: ContainerRecord) => {
    setError(null); setSuccess(null);
    setPicked(c || null); setContQ(c?.containerNo || '');
    setTeamId(''); setMemberIds([]); setPhotos([]);
    if (activeTeams.length === 1) chooseTeam(activeTeams[0].id);
    setFormOpen(true);
  };
  const teamOk = Boolean(team && memberIds.length);
  const ready = Boolean(picked && teamOk && photos.length >= REPAIR_PHOTO_MIN);
  const save = () => {
    if (!picked || !ready) return;
    setError(null);
    try {
      onUpdateState(completeRepairTask(state, { containerNo: picked.containerNo, teamId, memberIds, photos }));
      setSuccess(`Đã nghiệm thu sửa chữa ${picked.containerNo} → AV (${team?.name}).`);
      setFormOpen(false);
      setView('LIST');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được nghiệm thu');
    }
  };


  if (formOpen) {
    return (
      <div className="mx-auto w-full max-w-lg space-y-3 pb-28" data-testid="repair-accept-form">
        <div className="-mx-3 -mt-3 flex items-center gap-2 border-b border-line bg-white px-2 py-1.5 sm:-mx-4 sm:-mt-4">
          <button type="button" onClick={() => setFormOpen(false)} aria-label="Về danh sách M&R" className="inline-flex h-9 w-9 items-center justify-center rounded-lg hover:bg-canvas"><ArrowLeft className="h-[18px] w-[18px]" /></button>
          <span className="text-sm font-bold text-ink">Nghiệm thu sửa chữa MNR</span>
        </div>
        <Feedback error={error} success={null} onClose={() => setError(null)} />

        <Step n={1} title="Số container" done={Boolean(picked)}>
          {!picked ? (
            <>
              <ContSearch value={contQ} onChange={typeCont} ariaLabel="7 số seri container" autoFocus />
              {digits && <p className="text-[11px] font-semibold uppercase text-ink-muted">Nhập {digits.length}/7 số seri</p>}
              {suggestions.length > 0 && (
                <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line">
                  {suggestions.map((c) => (
                    <li key={c.id}>
                      <button type="button" onClick={() => pick(c)} className="flex w-full items-center gap-2 px-3 py-2.5 text-left active:bg-canvas">
                        <span className="font-mono text-sm font-bold"><span className="text-amber-600">{c.containerNo.slice(0, 4)}</span> {c.containerNo.slice(4)}</span>
                        <span className="ml-auto rounded bg-canvas px-1.5 text-[11px] font-bold text-ink">{c.size}{c.type}</span>
                        <span className="rounded bg-navy-50 px-1.5 text-[11px] font-bold text-navy-700">{hoursOf(c) ?? '-'}H</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {digits.length === 7 && !suggestions.length && <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">Cont không có trong danh sách CHỜ SỬA CHỮA.</p>}
            </>
          ) : (
            <div className="space-y-2" data-testid="repair-picked">
              <div className="flex items-center gap-2">
                <span className="font-mono text-lg font-black"><span className="text-amber-600">{picked.containerNo.slice(0, 4)}</span> {picked.containerNo.slice(4)}</span>
                <span className="rounded bg-canvas px-2 py-0.5 text-[10px] font-black">CHỜ SC</span>
                <button type="button" onClick={() => { setPicked(null); setContQ(''); }} aria-label="Đổi container khác" className="ml-auto rounded-lg p-1.5 text-ink-muted hover:bg-canvas"><X className="h-4 w-4" /></button>
              </div>
              <div className="grid grid-cols-4 gap-1.5 text-center">
                {[['Size', picked.size], ['Type', picked.type], ['Giờ công', hoursOf(picked) ?? '-'], ['Hãng', picked.shippingLineCode]].map(([k, v]) => (
                  <div key={String(k)} className="rounded-lg bg-amber-50 py-1.5"><span className="block text-[10px] font-bold uppercase text-amber-700">{k}</span><span className="font-black text-ink">{v}</span></div>
                ))}
              </div>
              <div className="rounded-lg bg-canvas px-2.5 py-2 text-xs">
                <span className="block text-[10px] font-bold uppercase text-ink-muted">Remark sửa chữa</span>
                <span className="font-semibold text-ink">{(woOf(picked)?.items || picked.quotationItems || []).join(', ') || 'Không có ghi chú'}</span>
                <span className="mt-1 block font-mono text-[11px] text-ink-muted"><LocationText loc={picked} /></span>
              </div>
            </div>
          )}
        </Step>

        <Step n={2} title="Tổ sửa chữa" done={teamOk} disabled={!picked}>
          {activeTeams.length === 0 && <p className="text-xs text-amber-700">Chưa có tổ sửa chữa — Admin cấu hình ở Danh mục chung → Sửa chữa.</p>}
          <div className="grid grid-cols-2 gap-2">
            {activeTeams.map((t) => (
              <button key={t.id} type="button" onClick={() => chooseTeam(t.id)} aria-pressed={teamId === t.id}
                className={`flex h-11 items-center justify-center gap-1.5 rounded-xl border text-sm font-bold ${teamId === t.id ? 'border-navy-900 bg-navy-900 text-white' : 'border-line-strong bg-white text-ink'}`}>
                <Users className="h-4 w-4" />{t.name}
              </button>
            ))}
          </div>
          {team && (
            <div className="flex flex-wrap gap-1.5">
              {team.members.filter((m) => m.isActive).map((m) => {
                const on = memberIds.includes(m.id);
                return (
                  <button key={m.id} type="button" onClick={() => setMemberIds((p) => (on ? p.filter((x) => x !== m.id) : [...p, m.id]))} aria-pressed={on}
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold ${on ? 'border-success-fg/40 bg-success-bg text-success-fg' : 'border-line-strong text-ink-muted'}`}>
                    {on && <Check className="h-3 w-3" strokeWidth={3} />}{m.fullName}
                  </button>
                );
              })}
            </div>
          )}
        </Step>

        <Step n={3} title={`Chụp ảnh nghiệm thu (${photos.length}/${REPAIR_PHOTO_MAX})`} done={photos.length >= REPAIR_PHOTO_MIN} disabled={!picked || !teamOk}>
          <button type="button" onClick={() => setCameraOpen(true)} disabled={photos.length >= REPAIR_PHOTO_MAX}
            className="flex h-24 w-full flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-line-strong text-navy-700 active:bg-navy-50 disabled:opacity-40">
            <Camera className="h-7 w-7" /><span className="text-xs font-bold">Chạm để chụp (chụp liên tục được)</span>
          </button>
          <PhotoThumbs photos={photos} alt="Ảnh nghiệm thu sửa chữa" cols="grid-cols-4" onRemove={(i) => setPhotos((p) => p.filter((_, k) => k !== i))} />
          {cameraOpen && (
            <PhotoCamera title="Nghiệm thu sửa chữa" count={photos.length} max={REPAIR_PHOTO_MAX} lastPhoto={photos[photos.length - 1]}
              onAdd={(ps) => setPhotos((p) => [...p, ...ps].slice(0, Math.max(REPAIR_PHOTO_MAX, p.length)))} onClose={() => setCameraOpen(false)} />
          )}
        </Step>

        <div className="sticky bottom-7 z-10 lg:bottom-2">
          <button type="button" onClick={save} disabled={!ready} data-testid="repair-save"
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-success-fg text-sm font-black uppercase tracking-wide text-white shadow-lg disabled:bg-ink-muted/40">
            HOÀN TẤT LƯU <Send className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  }

  if (view === 'HOME') {
    return (
      <div className="mx-auto w-full max-w-sm space-y-3 pb-24" data-testid="repair-home">
        <Feedback error={error} success={success} onClose={() => { setError(null); setSuccess(null); }} />
        <div className="flex items-center gap-2 rounded-xl border border-line bg-white p-2.5">
          <span className="rounded-lg bg-navy-900 p-1.5 text-white"><Wrench className="h-4 w-4" /></span>
          <span className="text-sm font-bold tracking-tight text-ink">M&R</span>
          <span className="ml-auto font-mono text-xs text-ink-muted">{queue.length} việc chờ</span>
        </div>
        {/* Tìm nhanh 7 số seri → chạm cont để nghiệm thu (như Giám định / Xe nâng) */}
        <ContSearch value={q} onChange={setQ} ariaLabel="Tìm nhanh cont chờ sửa chữa" />
        {normalizeContainerQuery(q) && (
          <ul className={cardListCls} data-testid="repair-quick-hits">
            {queue.filter((c) => matchContainerNo(c.containerNo, normalizeContainerQuery(q))).slice(0, 8).map((c) => (
              <li key={c.id}>
                <button type="button" onClick={() => { setQ(''); openForm(c); }} className={cardRowCls}>
                  <span className={`${cardLeadCls} bg-danger-bg text-danger-fg`}>SC</span>
                  <span className="min-w-0 flex-1 space-y-1">
                    <span className={cardLine1Cls}>
                      <span className="font-mono text-sm font-bold">{c.containerNo}</span>
                      <span className="rounded bg-canvas px-1.5 py-0.5 text-[11px] font-bold text-ink-muted">{c.size}{c.type}</span>
                      <span className="ml-auto rounded bg-navy-900 px-2 py-0.5 text-[11px] font-bold text-white">NGHIỆM THU</span>
                    </span>
                    <span className={cardLine2Cls}>
                      <span>{hoursOf(c) ?? '-'}H</span>
                      <LocationText loc={c} className="ml-auto shrink-0 font-mono" />
                    </span>
                  </span>
                </button>
              </li>
            ))}
            {!queue.some((c) => matchContainerNo(c.containerNo, normalizeContainerQuery(q))) && <li className="px-3 py-6 text-center text-xs text-ink-muted">Không có cont "{normalizeContainerQuery(q)}" chờ sửa chữa.</li>}
          </ul>
        )}
        {!normalizeContainerQuery(q) && <div className="grid grid-cols-3 gap-x-2 gap-y-4 px-1 py-1">
          <OpTile task={{ id: 'LIST', top: 'MNR LIST', bottom: 'CHỜ SC', icon: Wrench, tone: 'KHAC', badge: queue.length }} onOpen={() => { setView('LIST'); setPage(1); setQ(''); }} />
          <OpTile task={{ id: 'REPORT', top: 'BÁO CÁO', bottom: `${doneToday} HÔM NAY`, icon: ChartColumn, tone: 'KHAC' }} onOpen={() => { setView('REPORT'); setPage(1); }} />
        </div>}
      </div>
    );
  }

  return (
    <div className={`mx-auto w-full max-w-lg space-y-2.5 pb-24 [--sticky-top:94px] lg:[--sticky-top:45px] ${mScreenCls}`} data-testid="repair-mobile">
      <Feedback error={error} success={success} onClose={() => { setError(null); setSuccess(null); }} />
      <div className="sticky top-[45px] z-20 -mx-3 -mt-3 flex items-center gap-2 border-b border-line bg-white px-2 py-1.5 text-ink sm:-mx-4 sm:-mt-4 lg:mx-0 lg:mt-0 lg:rounded-xl lg:border">
        <button type="button" onClick={() => { setView('HOME'); setQ(''); setPage(1); }} aria-label="Về màn M&R" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg hover:bg-canvas"><ArrowLeft className="h-[18px] w-[18px]" /></button>
        <span className="text-sm font-bold tracking-tight">M&R · {view === 'REPORT' ? 'Báo cáo' : 'MNR LIST'}</span>
        <span className={`ml-auto rounded-full px-2 py-0.5 text-[11px] font-bold ${view === 'REPORT' ? 'bg-success-bg text-success-fg' : queue.length ? 'bg-amber-50 text-amber-800' : 'bg-canvas text-ink-muted'}`}>
          {view === 'REPORT' ? `${rows.length} đã nghiệm thu` : `${queue.length} chờ SC`}
        </span>
      </div>
      <div className="sticky top-[var(--sticky-top,45px)] z-10 -mx-3 flex items-center gap-2 bg-canvas px-3 py-1.5 sm:-mx-4 sm:px-4 lg:static lg:mx-0 lg:px-0 lg:py-0">
        <ContSearch value={q} onChange={(v) => { setQ(v); setPage(1); }} ariaLabel="Tìm số container M&R" className="min-w-0 flex-1" />
        {view === 'REPORT' && <CompactSelect value={range} onChange={(v) => { setRange(v); setPage(1); }} ariaLabel="Thời gian"
          options={[...QUICK_RANGE_OPTIONS.filter((o) => o.key !== 'CUSTOM').map((o) => ({ value: o.key, label: o.label })), { value: 'ALL', label: 'Tất cả' }]} />}
      </div>
      <ul className={`${cardListCls} ${mScrollCls}`}>
        {pageRows.map((r) => (
          <li key={r.key}>
            <button type="button" onClick={() => (r.done ? onOpenDossier?.(r.dossier) : openForm(r.container))} className={cardRowCls}>
              <span className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-[11px] font-extrabold ${r.done ? 'bg-success-bg text-success-fg' : 'bg-amber-50 text-ink'}`}>
                SC
                <span className={`absolute -left-1 -top-1 grid h-4 w-4 place-items-center rounded-full text-white ring-2 ring-white ${r.done ? 'bg-success-fg' : 'animate-pulse bg-amber-500'}`}>
                  {r.done ? <Check className="h-2.5 w-2.5" strokeWidth={3.5} /> : <Clock className="h-2.5 w-2.5" strokeWidth={3.5} />}
                </span>
              </span>
              <span className="min-w-0 flex-1 space-y-0.5">
                <span className={cardLine1Cls}>
                  <span className="font-mono text-sm font-bold text-ink">{r.containerNo}</span>
                  {r.sizeType && <span className="rounded bg-canvas px-1.5 text-[10px] font-bold text-ink-muted">{r.sizeType}</span>}
                  <span className={`ml-auto rounded-md px-1.5 py-0.5 text-[11px] font-bold ${r.done ? 'bg-success-bg text-success-fg' : 'bg-amber-50 text-amber-800'}`}>{r.done ? 'ĐÃ NGHIỆM THU' : 'CHỜ SC'}</span>
                </span>
                <span className={cardLine2Cls}>
                  <span className="font-mono font-semibold">{r.dossier}</span>
                  <span>· {r.hours ?? '-'}H</span>
                  <span className="ml-auto font-mono">{formatDateTime(r.at)}</span>
                </span>
              </span>
            </button>
          </li>
        ))}
        {!shown.length && <li className="px-3 py-8 text-center text-xs text-ink-muted">Không có cont. Bấm + để nghiệm thu.</li>}
      </ul>
      {shown.length > 0 && <Pager page={cur} pageCount={pages} total={shown.length} onPage={setPage} pageSize={pageSize} />}
      {view === 'LIST' && <button type="button" onClick={() => openForm()} aria-label="Chụp ảnh nghiệm thu MNR"
        className={fabCls}>
        <Plus className="h-8 w-8" strokeWidth={3} />
      </button>}
    </div>
  );
};
