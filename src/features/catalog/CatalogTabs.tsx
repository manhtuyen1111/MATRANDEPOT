import React, { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import {
  addContainerSizeCatalogItem, addContainerTypeCatalogItem, addPartnerCatalogItem, addYardBlockCatalogItem,
  deleteContainerSizeCatalogItem, deleteContainerTypeCatalogItem, deletePartnerCatalogItem, deleteYardBlockCatalogItem,
  setShippingLinePriority, setShippingLineReleasePhoto, setYardBlockInspectionRack, updateYardBlockCatalogItem,
} from '../../services/api';
import type { DepotState } from '../../services/depotStore';
import type { YardBlock } from '../../types/depot';
import { lineRequiresReleasePhoto } from '../../services/releasePhoto';
import { sizeTypeInfo } from '../../services/catalogCodes';
import { blockDimensions, SLOT_DIMENSION_LABELS } from '../../services/core';
import { CELL_MAX, CellText, DetailDrawer, Feedback, inputCls, labelCls, miniBtn, primaryBtn } from '../../components/shared';
import { StandardCatalogTable } from './CatalogSymbol';
import { ContainerIsoCodeCard } from './ContainerIsoCodeCard';
import { CatalogTableFrame, CatalogToolbar, catalogTdCls, catalogThCls, catalogTheadCls, textMatch, useCatalogPaging } from './CatalogListShell';

// ============================================================================
// CÀI ĐẶT CHUNG — Khách hàng / Hãng tàu / Vị trí bãi / Container (2026-12-14): cùng khung với Biểu giá
//   (CatalogListShell): tìm + [+] + chip lọc → bảng cuộn + phân trang → thêm / sửa trong cửa sổ bên phải.
//   Nghiệp vụ + quyền giữ nguyên ở services (chỉ Admin thêm / sửa / xóa).
// ============================================================================
interface TabProps { state: DepotState; onUpdateState: (s: DepotState) => void; isAdmin: boolean }

const useFeedback = () => {
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const run = (fn: () => DepotState, ok: string, onUpdate: (s: DepotState) => void) => {
    setError(null); setSuccess(null);
    try { onUpdate(fn()); setSuccess(ok); return true; } catch (e) { setError(e instanceof Error ? e.message : 'Không thực hiện được'); return false; }
  };
  const node = <Feedback error={error} success={success} onClose={() => { setError(null); setSuccess(null); }} />;
  return { run, node, setError, clear: () => { setError(null); setSuccess(null); } };
};
const adminNote = (isAdmin: boolean) => (isAdmin ? undefined : 'Chỉ Admin thêm / sửa / xóa');
const ttsBadge = (on: boolean) => (
  <span className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${on ? 'bg-success-bg text-success-fg' : 'bg-canvas text-ink-muted'}`}>{on ? 'Được TTS' : 'Không TTS'}</span>
);

// ---------------------------------------------------------------- KHÁCH HÀNG / HÃNG TÀU (cùng dạng đối tác)
const PartnerTab: React.FC<TabProps & { kind: 'CUSTOMER' | 'LINE' }> = ({ state, onUpdateState, isAdmin, kind }) => {
  const isLine = kind === 'LINE';
  const all = state.partners.filter((p) => (isLine ? p.isShippingLine : p.isCustomer));
  const fb = useFeedback();
  const [q, setQ] = useState('');
  const [chip, setChip] = useState('ALL');
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ code: '', name: '', allowTts: true });
  const rows = all
    .filter((p) => chip === 'ALL' || (chip === 'TTS' ? p.allowTts : !p.allowTts))
    .filter((p) => textMatch(q, p.code, p.name, p.catalogCode, p.description));
  const pg = useCatalogPaging(rows, isLine ? 'cat-line' : 'cat-customer');
  const label = isLine ? 'hãng tàu' : 'khách hàng';
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (fb.run(() => addPartnerCatalogItem(state, { code: f.code, name: f.name, partnerType: isLine ? 'SHIPPING_LINE' : 'CUSTOMER', allowTts: f.allowTts }),
      `Đã thêm ${label} [${f.code.toUpperCase()}] ${f.name}.`, onUpdateState)) { setOpen(false); setF({ code: '', name: '', allowTts: true }); }
  };
  return (
    <div className="space-y-3" data-testid={isLine ? 'cat-line' : 'cat-customer'}>
      {fb.node}
      <CatalogToolbar search={q} onSearch={(v) => { setQ(v); pg.resetPage(); }} placeholder={`Tìm mã / tên ${label}…`}
        onAdd={isAdmin ? () => { fb.clear(); setOpen(true); } : undefined} addLabel={`Thêm ${label}`}
        chips={[{ key: 'ALL', label: 'Tất cả', count: all.length }, { key: 'TTS', label: 'Được TTS', count: all.filter((p) => p.allowTts).length }, { key: 'NO', label: 'Không TTS', count: all.filter((p) => !p.allowTts).length }]}
        chip={chip} onChip={(k) => { setChip(k); pg.resetPage(); }} note={adminNote(isAdmin)} />
      <CatalogTableFrame deps={pg.deps} pager={pg.pager}>
        <StandardCatalogTable
          bare state={state} kind={isLine ? 'LINE' : 'CUSTOMER'} isAdmin={isAdmin} onError={fb.setError}
          onUpdateState={(s) => { fb.clear(); onUpdateState(s); }}
          rows={pg.pageRows.map((p) => ({ key: p.id, id: p.id, catalogCode: p.catalogCode, symbol: p.code, name: p.name, description: p.description || '', allowTts: p.allowTts, isPriority: Boolean(p.isPriority) }))}
          extraHeads={isLine
            ? [{ label: 'Thanh toán sau' }, { label: 'Ưu tiên', className: 'text-center' }, { label: 'Ảnh cấp vỏ', className: 'text-center', title: 'Giám định phải chụp ảnh cấp vỏ trước khi Văn phòng trả chứng từ (DEC-216)' }]
            : [{ label: 'Thanh toán sau' }]}
          renderExtra={(r) => (
            <>
              <td className={catalogTdCls}>{ttsBadge(r.allowTts)}</td>
              {isLine && (
                <>
                  <td className={`${catalogTdCls} text-center`}>
                    {/* DEC-166: hãng ưu tiên — Giám định Hạ vỏ chọn sẵn; chỉ 1 hãng */}
                    <input type="checkbox" aria-label={`Ưu tiên ${r.symbol}`} checked={r.isPriority} disabled={!isAdmin}
                      onChange={(e) => fb.run(() => setShippingLinePriority(state, { code: r.symbol, isPriority: e.target.checked }), `Đã cập nhật hãng ưu tiên.`, onUpdateState)} className="h-4 w-4 accent-navy-900" />
                  </td>
                  <td className={`${catalogTdCls} text-center`}>
                    {/* DEC-216: bắt buộc chụp ảnh cấp vỏ trước Trả chứng từ */}
                    <input type="checkbox" aria-label={`Bắt buộc ảnh cấp vỏ ${r.symbol}`} checked={lineRequiresReleasePhoto(state, r.symbol)} disabled={!isAdmin}
                      onChange={(e) => fb.run(() => setShippingLineReleasePhoto(state, { code: r.symbol, required: e.target.checked }), `Đã cập nhật ảnh cấp vỏ.`, onUpdateState)} className="h-4 w-4 accent-navy-900" />
                  </td>
                </>
              )}
            </>
          )}
          onDelete={(r) => { if (window.confirm(`Xóa ${label} ${r.symbol}?`)) fb.run(() => deletePartnerCatalogItem(state, r.id), `Đã xóa ${label} ${r.symbol}.`, onUpdateState); }}
          emptyText={all.length ? 'Không có dòng khớp bộ lọc.' : isAdmin ? `Chưa có ${label} — bấm + để thêm.` : `Chưa có ${label}.`}
        />
      </CatalogTableFrame>
      <DetailDrawer open={open} title={`Thêm ${label}`} onClose={() => setOpen(false)}
        actions={<button type="submit" form="partner-form" className={primaryBtn}><Plus className="h-4 w-4" />Lưu</button>}>
        <form id="partner-form" onSubmit={save} className="space-y-3 text-xs">
          <label className="block"><span className={labelCls}>Tên viết tắt * (mã {isLine ? 'HTxx' : 'KHxx'} tự cấp)</span>
            <input value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })} placeholder={isLine ? 'VD: MSC, SITC' : 'VD: VIETLOG'} className={`${inputCls} font-mono font-bold uppercase`} required /></label>
          <label className="block"><span className={labelCls}>Tên đầy đủ *</span>
            <input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className={inputCls} required /></label>
          <label className="flex items-center gap-2 text-sm text-ink">
            <input type="checkbox" checked={f.allowTts} onChange={(e) => setF({ ...f, allowTts: e.target.checked })} className="h-4 w-4 accent-navy-900" />
            Cho phép Thanh toán sau (TTS)
          </label>
        </form>
      </DetailDrawer>
    </div>
  );
};
export const CustomerCatalogTab: React.FC<TabProps> = (p) => <PartnerTab {...p} kind="CUSTOMER" />;
export const ShippingLineCatalogTab: React.FC<TabProps> = (p) => <PartnerTab {...p} kind="LINE" />;

// ---------------------------------------------------------------- VỊ TRÍ BÃI (DEC-238: Khu → Dãy)
export const YardBlockCatalogTab: React.FC<TabProps> = ({ state, onUpdateState, isAdmin }) => {
  const all = state.yardBlocks;
  const fb = useFeedback();
  const [q, setQ] = useState('');
  const [chip, setChip] = useState('ALL');
  const [editing, setEditing] = useState<string | null>(null); // null = đóng; '' = thêm mới; mã = sửa
  const blank = { code: '', name: '', desc: '', maxBay: '', rack: false };
  const [f, setF] = useState(blank);
  const rows = all
    .filter((b) => chip === 'ALL' || (chip === 'RACK' ? b.isInspectionRack : !b.isInspectionRack))
    .filter((b) => textMatch(q, b.blockCode, b.blockName, b.catalogCode, b.description));
  const pg = useCatalogPaging(rows, 'cat-block');
  const openEdit = (b?: YardBlock) => {
    fb.clear();
    setEditing(b ? b.blockCode : '');
    setF(b ? { code: b.blockCode.replace(/^BLOCK-/, ''), name: b.blockName, desc: b.description || '', maxBay: b.maxBay ? String(b.maxBay) : '', rack: Boolean(b.isInspectionRack) } : blank);
  };
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const input = { blockCode: editing || f.code, newBlockCode: editing ? f.code : undefined, blockName: f.name, maxBay: f.maxBay ? Number(f.maxBay) : null, description: f.desc, isInspectionRack: f.rack };
    if (fb.run(() => (editing ? updateYardBlockCatalogItem(state, input) : addYardBlockCatalogItem(state, input)),
      editing ? `Đã lưu vị trí BLOCK-${f.code.toUpperCase()}.` : `Đã thêm vị trí BLOCK-${f.code.toUpperCase()}.`, onUpdateState)) setEditing(null);
  };
  const dims = (b: YardBlock) => (blockDimensions(b).length === 0 ? 'Không chia dãy' : blockDimensions(b).map((d) => `${SLOT_DIMENSION_LABELS[d.key]} 01–${String(d.max).padStart(2, '0')}`).join(' · '));
  return (
    <div className="space-y-3" data-testid="cat-block">
      {fb.node}
      <CatalogToolbar search={q} onSearch={(v) => { setQ(v); pg.resetPage(); }} placeholder="Tìm mã / tên khu vực…"
        onAdd={isAdmin ? () => openEdit() : undefined} addLabel="Thêm vị trí"
        chips={[{ key: 'ALL', label: 'Tất cả', count: all.length }, { key: 'YARD', label: 'Khu bãi', count: all.filter((b) => !b.isInspectionRack).length }, { key: 'RACK', label: 'Kệ giám định', count: all.filter((b) => b.isInspectionRack).length }]}
        chip={chip} onChip={(k) => { setChip(k); pg.resetPage(); }} note={adminNote(isAdmin) || 'Xe nâng chỉ chọn được vị trí trong danh sách này'} />
      <CatalogTableFrame deps={pg.deps} pager={pg.pager}>
        <table className="data-table w-full whitespace-nowrap text-left text-xs">
          <thead className={catalogTheadCls}>
            <tr>
              <th className={`${catalogThCls} w-20`}>Mã</th>
              <th className={`${catalogThCls} w-32`}>Mã vị trí</th>
              <th className={catalogThCls}>Tên khu vực</th>
              <th className={catalogThCls}>Mô tả</th>
              <th className={`${catalogThCls} w-40`}>Số dãy</th>
              <th className={`${catalogThCls} w-28 text-center`}>Kệ giám định</th>
              {isAdmin && <th className={`${catalogThCls} w-20 text-right`}>Thao tác</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {pg.pageRows.map((b) => (
              <tr key={b.blockCode} className="hover:bg-canvas" data-testid="catalog-row">
                <td className={catalogTdCls}><span className="rounded bg-canvas px-1.5 py-0.5 font-mono text-[11px] font-bold text-ink-muted">{b.catalogCode || '—'}</span></td>
                <td className={`${catalogTdCls} font-mono text-sm font-bold text-navy-700`}>{b.blockCode}</td>
                <td className={`${catalogTdCls} font-semibold text-ink`}><CellText text={b.blockName} max={CELL_MAX.MEDIUM} /></td>
                <td className={`${catalogTdCls} text-ink-muted`}>{b.description ? <CellText text={b.description} max={CELL_MAX.MEDIUM} /> : '—'}</td>
                <td className={`${catalogTdCls} font-mono`}>{dims(b)}</td>
                <td className={`${catalogTdCls} text-center`}>
                  <input type="checkbox" aria-label={`Kệ giám định ${b.blockCode}`} checked={Boolean(b.isInspectionRack)} disabled={!isAdmin}
                    onChange={(e) => fb.run(() => setYardBlockInspectionRack(state, b.blockCode, e.target.checked), `Đã cập nhật kệ giám định ${b.blockCode}.`, onUpdateState)} className="h-4 w-4 accent-navy-900" />
                </td>
                {isAdmin && (
                  <td className={`${catalogTdCls} text-right`}>
                    <span className="inline-flex gap-1">
                      <button type="button" onClick={() => openEdit(b)} title="Sửa" aria-label={`Sửa ${b.blockCode}`} className={`${miniBtn.plain} !h-7 w-7 !px-0`}><Pencil className="h-3.5 w-3.5" /></button>
                      <button type="button" onClick={() => { if (window.confirm(`Xóa vị trí ${b.blockCode}?`)) fb.run(() => deleteYardBlockCatalogItem(state, b.blockCode), `Đã xóa vị trí ${b.blockCode}.`, onUpdateState); }}
                        title="Xóa" aria-label={`Xóa ${b.blockCode}`} className={`${miniBtn.danger} !h-7 w-7 !px-0`}><Trash2 className="h-3.5 w-3.5" /></button>
                    </span>
                  </td>
                )}
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={isAdmin ? 7 : 6} className="px-3 py-10 text-center text-ink-muted">{all.length ? 'Không có vị trí khớp bộ lọc.' : isAdmin ? 'Chưa có vị trí — bấm + để thêm.' : 'Chưa có vị trí.'}</td></tr>}
          </tbody>
        </table>
      </CatalogTableFrame>
      <DetailDrawer open={editing !== null} title={editing ? `Sửa vị trí ${editing}` : 'Thêm vị trí'} onClose={() => setEditing(null)}
        actions={<button type="submit" form="block-form" className={primaryBtn}>{editing ? <Pencil className="h-4 w-4" /> : <Plus className="h-4 w-4" />}Lưu</button>}>
        <form id="block-form" onSubmit={save} className="space-y-3 text-xs">
          <label className="block"><span className={labelCls}>Mã vị trí *</span>
            <span className="flex items-stretch overflow-hidden rounded-lg border border-line-strong">
              <span className="flex items-center bg-canvas px-3 font-mono font-bold text-ink-muted">BLOCK-</span>
              <input value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase().replace(/^BLOCK[-\s]*/, '') })} placeholder="A, B, KEGD…" className="w-full px-3 py-2 font-mono font-bold uppercase outline-none" required />
            </span>
          </label>
          <label className="block"><span className={labelCls}>Tên khu vực (để trống → Khu + mã)</span>
            <input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className={inputCls} /></label>
          <label className="block"><span className={labelCls}>Mô tả</span>
            <textarea value={f.desc} onChange={(e) => setF({ ...f, desc: e.target.value })} rows={2} className={inputCls} /></label>
          <label className="block"><span className={labelCls}>Số dãy tối đa (DEC-238 — để trống = không chia dãy)</span>
            <input value={f.maxBay} inputMode="numeric" onChange={(e) => setF({ ...f, maxBay: e.target.value.replace(/\D/g, '') })} placeholder="Không chia dãy" className={`${inputCls} font-mono`} /></label>
          <label className="flex items-start gap-2 rounded-lg border border-line p-2.5">
            <input type="checkbox" checked={f.rack} onChange={(e) => setF({ ...f, rack: e.target.checked })} className="mt-0.5 h-4 w-4 accent-navy-900" />
            <span><span className="block font-semibold text-ink">Đây là KỆ GIÁM ĐỊNH</span>
              <span className="block text-[11px] text-ink-muted">Cont "Giám định sau" chỉ được Xe nâng hạ vào các khu này.</span></span>
          </label>
        </form>
      </DetailDrawer>
    </div>
  );
};

// ---------------------------------------------------------------- CONTAINER: SIZE / TYPE / MÃ ISO
export const ContainerCatalogTab: React.FC<TabProps & { containerSizes: string[]; containerTypes: string[] }> = ({ state, onUpdateState, isAdmin, containerSizes, containerTypes }) => {
  const fb = useFeedback();
  const [q, setQ] = useState('');
  const [view, setView] = useState<'SIZE' | 'TYPE' | 'ISO'>('SIZE');
  const [open, setOpen] = useState(false);
  const [val, setVal] = useState('');
  const list = view === 'TYPE' ? containerTypes : containerSizes;
  const rows = list.map((v) => ({ key: v, ...sizeTypeInfo(state, view === 'TYPE' ? 'TYPE' : 'SIZE', v) })).filter((r) => textMatch(q, r.symbol, r.name, r.catalogCode, r.description));
  const pg = useCatalogPaging(rows, 'cat-sizetype');
  const word = view === 'TYPE' ? 'type' : 'size';
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (fb.run(() => (view === 'TYPE' ? addContainerTypeCatalogItem(state, val) : addContainerSizeCatalogItem(state, val)), `Đã thêm ${word} ${val.toUpperCase()}.`, onUpdateState)) { setOpen(false); setVal(''); }
  };
  return (
    <div className="space-y-3" data-testid="cat-container">
      {fb.node}
      <CatalogToolbar search={q} onSearch={(v) => { setQ(v); pg.resetPage(); }} placeholder={view === 'ISO' ? 'Chọn tab Size / Type để tìm' : `Tìm ${word}…`}
        onAdd={isAdmin && view !== 'ISO' ? () => { fb.clear(); setVal(''); setOpen(true); } : undefined} addLabel={`Thêm ${word}`}
        chips={[{ key: 'SIZE', label: 'Size', count: containerSizes.length }, { key: 'TYPE', label: 'Type', count: containerTypes.length }, { key: 'ISO', label: 'Mã ISO', count: (state.containerIsoCodes || []).length }]}
        chip={view} onChip={(k) => { setView(k as typeof view); setQ(''); pg.resetPage(); }} note={adminNote(isAdmin) || 'Các ô chọn Size / Type trong app chỉ lấy theo danh sách này'} />
      {view === 'ISO' ? (
        // DEC-195: mã ISO 6346 theo Size - Type
        <ContainerIsoCodeCard state={state} isAdmin={isAdmin} onUpdateState={onUpdateState} />
      ) : (
        <CatalogTableFrame deps={pg.deps} pager={pg.pager}>
          <StandardCatalogTable bare state={state} kind={view} isAdmin={isAdmin} onError={fb.setError}
            onUpdateState={(s) => { fb.clear(); onUpdateState(s); }}
            rows={pg.pageRows}
            onDelete={(r) => { if (window.confirm(`Xóa ${word} ${r.symbol}?`)) fb.run(() => (view === 'TYPE' ? deleteContainerTypeCatalogItem(state, r.symbol) : deleteContainerSizeCatalogItem(state, r.symbol)), `Đã xóa ${word} ${r.symbol}.`, onUpdateState); }}
            emptyText={list.length ? 'Không có dòng khớp tìm kiếm.' : `Chưa có ${word}.`} />
        </CatalogTableFrame>
      )}
      <DetailDrawer open={open} title={`Thêm ${word}`} onClose={() => setOpen(false)}
        actions={<button type="submit" form="sizetype-form" className={primaryBtn}><Plus className="h-4 w-4" />Lưu</button>}>
        <form id="sizetype-form" onSubmit={save} className="space-y-3 text-xs">
          <label className="block"><span className={labelCls}>Tên viết tắt {word} * (mã {view === 'TYPE' ? 'TYxx' : 'SZxx'} tự cấp)</span>
            <input value={val} onChange={(e) => setVal(e.target.value.toUpperCase())} placeholder={view === 'TYPE' ? 'VD: DC, HC, RF' : 'VD: 20, 40, 45'} className={`${inputCls} font-mono font-bold uppercase`} required /></label>
        </form>
      </DetailDrawer>
    </div>
  );
};
