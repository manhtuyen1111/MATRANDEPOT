import React, { useMemo, useState } from 'react';
import { ArrowLeft, Camera, Check, Clock, Plus, Search, Send, Users, Wrench, X } from 'lucide-react';
import type { DepotState } from '../../services/depotStore';
import type { ContainerRecord } from '../../types/depot';
import { completeRepairTask } from '../../services/api';
import { REPAIR_PHOTO_MAX, REPAIR_PHOTO_MIN } from '../../services/depotOperations';
import { matchContainerNo, normalizeContainerQuery } from '../../services/containerSearch';
import { formatDateTime, parseDateTime, QUICK_RANGE_OPTIONS, quickRange, type QuickRangeKey } from '../../services/datetime';
import { PhotoCamera } from '../../components/PhotoCamera';
import { PhotoThumbs } from '../../components/EeirSurveyFields';
import { CompactSelect, fabCls, Feedback, LocationText, Pager, QUEUE_PAGE_SIZE } from '../../components/shared';
import { getFieldQueue } from './FieldQueueWorkspaces';
import { BigContNo, CardList, ConfirmSheet, SelectCircle, SelectionBar, selectRowCls } from '../../components/MobileSelect';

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
  const [sel, setSel] = useState<ContainerRecord | null>(null); // 2026-12-12: chạm dòng = chọn, nghiệm thu ở thanh đáy
  const [ask, setAsk] = useState(false);
  const [q, setQ] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // ---- danh sách M&R
  // 2026-12-06: lọc TRẠNG THÁI (Tất cả / Chờ sửa chữa / Hoàn thành) + THỜI GIAN (mặc định Hôm nay — áp cho cont đã hoàn thành; cont chờ luôn hiện)
  const [statusF, setStatusF] = useState<'ALL' | 'TODO' | 'DONE'>('ALL');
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
    return statusF === 'TODO' ? pending : statusF === 'DONE' ? done : [...pending, ...done];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, statusF, range]);
  const doneCount = rows.filter((r) => r.done).length;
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
    setAsk(false);
    if (!picked || !ready) return;
    setError(null);
    try {
      onUpdateState(completeRepairTask(state, { containerNo: picked.containerNo, teamId, memberIds, photos }));
      setSuccess(`Đã nghiệm thu sửa chữa ${picked.containerNo} → AV (${team?.name}).`);
      setFormOpen(false);
      setSel(null);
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
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-muted" />
                <input value={contQ} onChange={(e) => typeCont(e.target.value)} type="tel" inputMode="numeric" placeholder="Nhập 7 số seri" autoFocus
                  aria-label="7 số seri container" className="input-xl h-14 w-full rounded-xl border border-line-strong bg-white pl-11 pr-3 font-mono text-2xl font-bold tracking-[0.15em] text-ink placeholder:font-sans placeholder:text-base placeholder:font-normal placeholder:tracking-normal" />
              </div>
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
          <button type="button" onClick={() => setAsk(true)} disabled={!ready} data-testid="repair-save"
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-success-fg text-sm font-black uppercase tracking-wide text-white shadow-lg disabled:bg-ink-muted/40">
            HOÀN TẤT LƯU <Send className="h-4 w-4" />
          </button>
        </div>
        <ConfirmSheet
          open={ask}
          title="Xác nhận nghiệm thu sửa chữa?"
          message={<>Cont chuyển <b>AV</b> — tổ <b>{team?.name}</b> ({memberIds.length} người), {photos.length} ảnh.</>}
          items={picked ? [picked.containerNo] : []}
          confirmLabel="Hoàn tất lưu"
          onConfirm={save}
          onCancel={() => setAsk(false)}
        />
      </div>
    );
  }

  return (
    <div className={`mx-auto w-full max-w-lg space-y-2.5 ${sel ? 'pb-28' : 'pb-24'}`} data-testid="repair-mobile">
      <Feedback error={error} success={success} onClose={() => { setError(null); setSuccess(null); }} />
      <div className="flex items-center gap-2 rounded-xl border border-line bg-white px-3 py-2.5">
        <span className="rounded-lg bg-navy-900 p-1.5 text-white"><Wrench className="h-4 w-4" /></span>
        <span className="text-sm font-bold uppercase tracking-tight text-ink">Danh sách M&R</span>
        <span className="ml-auto flex items-center gap-1.5 text-[11px] font-bold">
          <span className={`rounded-full px-2 py-0.5 ${queue.length ? 'bg-amber-50 text-amber-800' : 'bg-canvas text-ink-muted'}`}>{queue.length} chờ SC</span>
          <span className="rounded-full bg-success-bg px-2 py-0.5 text-success-fg">{doneCount} hoàn thành</span>
        </span>
      </div>
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
          <input value={q} onChange={(e) => { setQ(e.target.value.toUpperCase()); setPage(1); }} placeholder="Tìm số cont" aria-label="Tìm số container M&R"
            className="h-9 w-full rounded-lg border border-line-strong bg-white pl-9 pr-2 font-mono text-sm" />
        </div>
        <CompactSelect value={statusF} onChange={(v) => { setStatusF(v as 'ALL' | 'TODO' | 'DONE'); setPage(1); }} ariaLabel="Lọc trạng thái"
          options={[{ value: 'ALL', label: 'Tất cả' }, { value: 'TODO', label: 'Chờ SC' }, { value: 'DONE', label: 'Hoàn thành' }]} />
        <CompactSelect value={range} onChange={(v) => { setRange(v); setPage(1); }} ariaLabel="Thời gian"
          options={[...QUICK_RANGE_OPTIONS.filter((o) => o.key !== 'CUSTOM').map((o) => ({ value: o.key, label: o.label })), { value: 'ALL', label: 'Tất cả' }]} />

      </div>
      <CardList>
        {pageRows.map((r) => (
          <li key={r.key}>
            <button type="button" aria-pressed={!r.done && sel?.id === r.container?.id}
              onClick={() => (r.done ? onOpenDossier?.(r.dossier) : setSel((p) => (p?.id === r.container?.id ? null : r.container || null)))}
              className={selectRowCls(!r.done && sel?.id === r.container?.id)}>
              {!r.done && <SelectCircle checked={sel?.id === r.container?.id} />}
              <span className={`relative flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[11px] font-extrabold ${r.done ? 'bg-success-bg text-success-fg' : 'bg-amber-50 text-ink'}`}>
                SC
                <span className={`absolute -left-1 -top-1 grid h-3.5 w-3.5 place-items-center rounded-full text-white ring-2 ring-white ${r.done ? 'bg-success-fg' : 'animate-pulse bg-amber-500'}`}>
                  {r.done ? <Check className="h-2.5 w-2.5" strokeWidth={3.5} /> : <Clock className="h-2.5 w-2.5" strokeWidth={3.5} />}
                </span>
              </span>
              <span className="min-w-0 flex-1 space-y-0.5">
                <span className="flex items-center gap-2 whitespace-nowrap">
                  <BigContNo no={r.containerNo} />
                  {r.sizeType && <span className="rounded bg-canvas px-1.5 text-[10px] font-bold text-ink-muted">{r.sizeType}</span>}
                  <span className={`ml-auto rounded-md px-1.5 py-0.5 text-[11px] font-bold ${r.done ? 'bg-success-bg text-success-fg' : 'bg-amber-50 text-amber-800'}`}>{r.done ? 'ĐÃ NGHIỆM THU' : 'CHỜ SC'}</span>
                </span>
                <span className="flex items-center gap-2 whitespace-nowrap text-[11px] text-ink-muted">
                  <span className="font-mono font-semibold">{r.dossier}</span>
                  <span>· {r.hours ?? '-'}H</span>
                  <span className="ml-auto font-mono">{formatDateTime(r.at)}</span>
                </span>
              </span>
            </button>
          </li>
        ))}
        {!shown.length && <li className="px-3 py-8 text-center text-xs text-ink-muted">Không có cont. Bấm + để nghiệm thu.</li>}
      </CardList>
      {shown.length > 0 && <Pager page={cur} pageCount={pages} total={shown.length} onPage={setPage} pageSize={pageSize} />}
      <SelectionBar count={sel ? 1 : 0} total={queue.length} onClear={() => setSel(null)} actionLabel="Nghiệm thu" actionIcon={<Camera className="h-5 w-5" />} onAction={() => sel && openForm(sel)} />
      {!sel && <button type="button" onClick={() => openForm()} aria-label="Chụp ảnh nghiệm thu MNR"
        className={fabCls}>
        <Plus className="h-8 w-8" strokeWidth={3} />
      </button>}
    </div>
  );
};
