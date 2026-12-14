import React, { useState } from 'react';
import { Copy, Pause, Pencil, Play, Plus, Trash2 } from 'lucide-react';
import { CatalogToolbar, catalogTheadCls } from './CatalogListShell';
import { addDepotFeeCatalogItem, deleteDepotFeeCatalogItem, setFeeCatalogActive, updateFeeCatalogItem } from '../../services/api';
import { DepotState, formatVnd } from '../../services/depotStore';
import { formatDateTime, parseDateTime } from '../../services/datetime';
import { FEE_STATUS_LABEL, feeStatus, isFeeUsed, nextFeeCode, type FeeStatus } from '../../services/feeCatalog';
import type { DepotFeeCatalogItem, FeeTariffCategory } from '../../types/depot';
import { CELL_MAX, CellText, DateTimeField, DetailDrawer, Feedback, inputCls, labelCls, miniBtn, Pager, primaryBtn, ScrollTable, usePageSize } from '../../components/shared';

// ============================================================================
// CÀI ĐẶT CHUNG → BIỂU GIÁ (DEC-248, thiết kế theo UI_DATA_LIST_STANDARD):
//   Thanh: tìm + [+ Thêm] (Admin) | chip trạng thái (Tất cả / Đang dùng / Chưa đến hạn / Hết hạn / Đã dừng).
//   Bảng: Mã | Nhóm | Size | Type | Hãng tàu | Tên biểu giá | Đơn giá | Từ | Đến | Trạng thái | Thao tác.
//   Thêm / sửa trong DetailDrawer bên phải. Không sửa đơn giá — "Tạo biểu giá thay thế" mở form thêm cùng phạm vi.
//   Nghiệp vụ / quyền / chặn trùng thời gian / chặn xóa: services/feeCatalog.ts (chỉ Admin).
// ============================================================================
const CAT_LABEL: Record<FeeTariffCategory, string> = { NANG_HA: 'Nâng hạ', THU_GOM_RAC: 'Thu gom rác', KHAC: 'Khác / Dịch vụ' };
const CAT_TONE: Record<FeeTariffCategory, string> = {
  NANG_HA: 'bg-navy-50 text-navy-900',
  THU_GOM_RAC: 'bg-success-bg text-success-fg',
  KHAC: 'bg-canvas text-ink',
};
const STATUS_TONE: Record<FeeStatus, string> = {
  ACTIVE: 'bg-success-bg text-success-fg',
  UPCOMING: 'bg-warn-bg text-ink',
  EXPIRED: 'bg-canvas text-ink-muted',
  STOPPED: 'bg-canvas text-ink-muted line-through',
};
const STATUS_ORDER: FeeStatus[] = ['ACTIVE', 'UPCOMING', 'EXPIRED', 'STOPPED'];

type Form = { category: FeeTariffCategory; size: string; type: string; line: string; name: string; amount: string; from: string; to: string };

export const FeeCatalogTab: React.FC<{
  state: DepotState;
  onUpdateState: (next: DepotState) => void;
  isAdmin: boolean;
  containerSizes: string[];
  containerTypes: string[];
  shippingLineCodes: string[];
}> = ({ state, onUpdateState, isAdmin, containerSizes, containerTypes, shippingLineCodes }) => {
  const fees = state.feeCatalog || [];
  const [q, setQ] = useState('');
  const [chip, setChip] = useState<'ALL' | FeeStatus>('ALL');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = usePageSize('fee-catalog', 50);
  const [mode, setMode] = useState<null | 'add' | { edit: DepotFeeCatalogItem }>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const blank = (): Form => ({
    category: 'NANG_HA', size: containerSizes[0] || '', type: containerTypes[0] || '', line: shippingLineCodes[0] || 'ALL',
    name: '', amount: '', from: formatDateTime(new Date()), to: '',
  });
  const [f, setF] = useState<Form>(blank);

  const now = new Date();
  const key = q.trim().toUpperCase();
  const shown = fees
    .filter((x) => chip === 'ALL' || feeStatus(x, now) === chip)
    .filter((x) => !key || [x.code, x.name, x.size, x.type, x.shippingLineCode].some((v) => (v || '').toUpperCase().includes(key)))
    .sort((a, b) => STATUS_ORDER.indexOf(feeStatus(a, now)) - STATUS_ORDER.indexOf(feeStatus(b, now)) || a.code.localeCompare(b.code));
  const pages = Math.max(1, Math.ceil(shown.length / pageSize));
  const cur = Math.min(page, pages);
  const countOf = (s: FeeStatus) => fees.filter((x) => feeStatus(x, now) === s).length;

  const run = (fn: () => DepotState, ok: string) => {
    setError(null); setSuccess(null);
    try { onUpdateState(fn()); setSuccess(ok); return true; } catch (err) { setError(err instanceof Error ? err.message : 'Lỗi biểu giá'); return false; }
  };
  const period = () => {
    const from = parseDateTime(f.from, 'start');
    if (!from) throw new Error('Vui lòng nhập thời gian bắt đầu sử dụng (Từ) dạng dd/MM/yyyy HH:mm:ss.');
    const to = f.to.trim() ? parseDateTime(f.to, 'end') : null;
    if (f.to.trim() && !to) throw new Error('Thời gian kết thúc (Đến) không hợp lệ.');
    return { validFrom: from.toISOString(), validTo: to ? to.toISOString() : undefined };
  };
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'add') {
      const done = run(() => {
        if (!f.amount.trim()) throw new Error('Vui lòng nhập đơn giá (đã bao gồm VAT).');
        return addDepotFeeCatalogItem(state, {
          category: f.category,
          size: f.category !== 'KHAC' ? f.size || undefined : undefined,
          type: f.category === 'NANG_HA' ? f.type : undefined,
          shippingLineCode: f.category === 'NANG_HA' ? f.line : undefined,
          name: f.name,
          defaultAmountInclVat: Number(f.amount.replace(/\D/g, '')),
          ...period(),
        });
      }, 'Đã thêm biểu giá.');
      if (done) setMode(null);
    } else if (mode) {
      const done = run(() => updateFeeCatalogItem(state, mode.edit.id, { name: f.name, ...period() }), 'Đã lưu biểu giá.');
      if (done) setMode(null);
    }
  };
  const openEdit = (x: DepotFeeCatalogItem) => {
    setF({ ...blank(), name: x.name, from: x.validFrom ? formatDateTime(x.validFrom) : '', to: x.validTo ? formatDateTime(x.validTo) : '' });
    setMode({ edit: x });
  };
  // Đổi giá: form thêm cùng phạm vi, Từ = bây giờ (nhớ dừng / đặt Đến cho biểu giá cũ)
  const openReplace = (x: DepotFeeCatalogItem) => {
    setF({ ...blank(), category: x.category || 'KHAC', size: x.size || '', type: x.type || '', line: x.shippingLineCode || 'ALL', name: x.category === 'KHAC' ? x.name : '' });
    setMode('add');
  };
  const toggle = (x: DepotFeeCatalogItem) => {
    const stop = x.active !== false;
    if (stop && !window.confirm(`Dừng sử dụng biểu giá ${x.code} — ${x.name}?`)) return;
    run(() => setFeeCatalogActive(state, x.id, !stop), stop ? 'Đã dừng sử dụng biểu giá.' : 'Đã dùng lại biểu giá.');
  };
  const remove = (x: DepotFeeCatalogItem) => {
    if (!window.confirm(`Xóa biểu giá ${x.code} — ${x.name}?`)) return;
    run(() => deleteDepotFeeCatalogItem(state, x.id), 'Đã xóa biểu giá.');
  };
  const editing = mode && mode !== 'add' ? mode.edit : null;
  const iconBtn = '!h-7 w-7 !px-0';

  return (
    <div className="space-y-3" data-testid="fee-catalog">
      <Feedback error={error} success={success} onClose={() => { setError(null); setSuccess(null); }} />
      <CatalogToolbar search={q} onSearch={(v) => { setQ(v); setPage(1); }} placeholder="Tìm mã / tên / size / type / hãng tàu…"
        onAdd={isAdmin ? () => { setF(blank()); setMode('add'); } : undefined} addLabel="Thêm biểu giá"
        chips={[{ key: 'ALL', label: 'Tất cả', count: fees.length }, ...STATUS_ORDER.map((s) => ({ key: s, label: FEE_STATUS_LABEL[s], count: countOf(s) }))]}
        chip={chip} onChip={(k) => { setChip(k as typeof chip); setPage(1); }}
        note={`Đơn giá đã gồm VAT · đổi giá = tạo biểu giá mới${isAdmin ? '' : ' · chỉ Admin thêm / sửa'}`} />

      <div className="rounded-lg border border-line bg-white">
        <ScrollTable bottomGap={28} deps={[shown.length, cur, pageSize]}>
          <table className="data-table w-full whitespace-nowrap text-left text-xs">
            <thead className={catalogTheadCls}>
              <tr>
                <th className="w-20 whitespace-nowrap px-2 py-2.5">Mã</th>
                <th className="w-28 whitespace-nowrap px-2 py-2.5">Nhóm</th>
                <th className="w-14 whitespace-nowrap px-2 py-2.5 text-center">Size</th>
                <th className="w-14 whitespace-nowrap px-2 py-2.5 text-center">Type</th>
                <th className="w-20 whitespace-nowrap px-2 py-2.5">Hãng tàu</th>
                <th className="whitespace-nowrap px-2 py-2.5">Tên biểu giá</th>
                <th className="w-32 whitespace-nowrap px-2 py-2.5 text-right">Đơn giá (gồm VAT)</th>
                <th className="w-36 whitespace-nowrap px-2 py-2.5">Sử dụng từ</th>
                <th className="w-36 whitespace-nowrap px-2 py-2.5">Đến</th>
                <th className="w-28 whitespace-nowrap px-2 py-2.5">Trạng thái</th>
                {isAdmin && <th className="w-36 whitespace-nowrap px-2 py-2.5 text-center">Thao tác</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {shown.slice((cur - 1) * pageSize, cur * pageSize).map((x) => {
                const c = x.category || 'KHAC';
                const st = feeStatus(x, now);
                const used = isFeeUsed(state, x.code);
                return (
                  <tr key={x.id} className={`hover:bg-canvas ${st === 'ACTIVE' ? '' : 'text-ink-muted'}`} data-testid="fee-row">
                    <td className="px-2 py-2.5 font-mono font-semibold text-ink">{x.code}</td>
                    <td className="px-2 py-2.5"><span className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${CAT_TONE[c]}`}>{CAT_LABEL[c]}</span></td>
                    <td className="px-2 py-2.5 text-center font-mono">{x.size || '—'}</td>
                    <td className="px-2 py-2.5 text-center font-mono">{x.type || '—'}</td>
                    <td className="px-2 py-2.5 font-mono">{c === 'NANG_HA' ? (!x.shippingLineCode || x.shippingLineCode === 'ALL' ? 'Tất cả' : x.shippingLineCode) : '—'}</td>
                    <td className="px-2 py-2.5"><CellText text={x.name} max={CELL_MAX.LONG} /></td>
                    <td className="px-2 py-2.5 text-right font-mono text-sm font-bold text-ink">{formatVnd(x.defaultAmountInclVat)}</td>
                    <td className="px-2 py-2.5 font-mono">{x.validFrom ? formatDateTime(x.validFrom) : '—'}</td>
                    <td className="px-2 py-2.5 font-mono">{x.validTo ? formatDateTime(x.validTo) : 'Không thời hạn'}</td>
                    <td className="px-2 py-2.5"><span className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${STATUS_TONE[st]}`} data-testid="fee-status">{FEE_STATUS_LABEL[st]}</span></td>
                    {isAdmin && (
                      <td className="px-2 py-2.5">
                        <div className="flex items-center justify-center gap-1">
                          <button type="button" onClick={() => openEdit(x)} title="Sửa tên / thời gian sử dụng" aria-label={`Sửa ${x.code}`} className={`${miniBtn.plain} ${iconBtn}`}><Pencil className="h-3.5 w-3.5" /></button>
                          <button type="button" onClick={() => openReplace(x)} title="Tạo biểu giá thay thế (đổi giá)" aria-label={`Thay thế ${x.code}`} className={`${miniBtn.plain} ${iconBtn}`}><Copy className="h-3.5 w-3.5" /></button>
                          <button type="button" onClick={() => toggle(x)} title={x.active === false ? 'Dùng lại' : 'Dừng sử dụng'} aria-label={`${x.active === false ? 'Dùng lại' : 'Dừng'} ${x.code}`} data-testid="fee-toggle" className={`${miniBtn.plain} ${iconBtn}`}>
                            {x.active === false ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                          </button>
                          <button type="button" onClick={() => remove(x)} disabled={used} title={used ? 'Đã dùng trong chứng từ — chỉ Dừng sử dụng được' : 'Xóa biểu giá'} aria-label={`Xóa ${x.code}`} className={`${miniBtn.danger} ${iconBtn}`}><Trash2 className="h-3.5 w-3.5" /></button>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
              {!shown.length && (
                <tr><td colSpan={isAdmin ? 11 : 10} className="px-3 py-10 text-center text-ink-muted">
                  {fees.length ? 'Không có biểu giá khớp bộ lọc.' : isAdmin ? 'Chưa có biểu giá — bấm Thêm để thêm.' : 'Chưa có biểu giá.'}
                </td></tr>
              )}
            </tbody>
          </table>
        </ScrollTable>
        {shown.length > 0 && <Pager page={cur} pageCount={pages} total={shown.length} onPage={setPage} pageSize={pageSize} onPageSize={(n) => { setPageSize(n); setPage(1); }} />}
      </div>

      {/* THÊM / SỬA BIỂU GIÁ — cửa sổ trượt bên phải */}
      <DetailDrawer open={Boolean(mode)} title={editing ? `Sửa biểu giá ${editing.code}` : `Thêm biểu giá ${nextFeeCode(state).code}`} onClose={() => setMode(null)}
        actions={<button type="submit" form="fee-form" className={primaryBtn}><Plus className="h-4 w-4" />{editing ? 'Lưu thay đổi' : 'Lưu biểu giá'}</button>}>
        <form id="fee-form" onSubmit={save} className="space-y-3 text-xs" data-testid="fee-add-form">
          {editing ? (
            <div className="grid grid-cols-2 gap-2">
              {([
                ['Nhóm', CAT_LABEL[editing.category || 'KHAC']],
                ['Đơn giá (gồm VAT)', formatVnd(editing.defaultAmountInclVat)],
                ['Size / Type', `${editing.size || '—'} / ${editing.type || '—'}`],
                ['Hãng tàu', editing.category === 'NANG_HA' ? (editing.shippingLineCode === 'ALL' || !editing.shippingLineCode ? 'Tất cả' : editing.shippingLineCode) : '—'],
              ] as const).map(([l, v]) => (
                <div key={l}><span className={labelCls}>{l}</span><div className="rounded-lg border border-line bg-canvas px-3 py-2 font-mono text-ink">{v}</div></div>
              ))}
              <p className="col-span-2 text-[11px] text-ink-muted">Không sửa đơn giá. Đổi giá: bấm nút Tạo biểu giá thay thế ở dòng biểu giá, rồi dừng hoặc đặt Đến cho biểu giá này.</p>
            </div>
          ) : (
            <>
              <label className="block">
                <span className={labelCls}>Nhóm *</span>
                <select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value as FeeTariffCategory })} className={inputCls}>
                  {(['NANG_HA', 'THU_GOM_RAC', 'KHAC'] as FeeTariffCategory[]).map((c) => <option key={c} value={c}>{CAT_LABEL[c]}</option>)}
                </select>
              </label>
              {f.category !== 'KHAC' && (
                <div className="grid grid-cols-3 gap-2">
                  <label className="block">
                    <span className={labelCls}>Size{f.category === 'NANG_HA' ? ' *' : ''}</span>
                    <select value={f.size} onChange={(e) => setF({ ...f, size: e.target.value })} className={`${inputCls} font-mono`}>
                      {f.category === 'THU_GOM_RAC' && <option value="">Mọi size</option>}
                      {containerSizes.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </label>
                  {f.category === 'NANG_HA' && (
                    <>
                      <label className="block">
                        <span className={labelCls}>Type *</span>
                        <select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })} className={`${inputCls} font-mono`}>
                          {containerTypes.map((t) => <option key={t} value={t}>{t}</option>)}
                        </select>
                      </label>
                      <label className="block">
                        <span className={labelCls}>Hãng tàu *</span>
                        <select value={f.line} onChange={(e) => setF({ ...f, line: e.target.value })} className={`${inputCls} font-mono`}>
                          {shippingLineCodes.map((l) => <option key={l} value={l}>{l}</option>)}
                          <option value="ALL">Tất cả</option>
                        </select>
                      </label>
                    </>
                  )}
                </div>
              )}
            </>
          )}
          <label className="block">
            <span className={labelCls}>{editing ? 'Tên biểu giá *' : 'Tên biểu giá (để trống: tự đặt theo nhóm / size / type / hãng)'}</span>
            <input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className={inputCls} />
          </label>
          {!editing && (
            <label className="block">
              <span className={labelCls}>Đơn giá đã gồm VAT (VNĐ) *</span>
              <input value={f.amount} inputMode="numeric" onChange={(e) => setF({ ...f, amount: e.target.value.replace(/\D/g, '') })} className={`${inputCls} font-mono text-sm font-bold`} />
              {f.amount && <span className="mt-1 block text-[11px] text-ink-muted">{formatVnd(Number(f.amount))}</span>}
            </label>
          )}
          <div className="grid grid-cols-2 gap-2">
            <DateTimeField label="Sử dụng từ *" value={f.from} onChange={(v) => setF({ ...f, from: v })} />
            <DateTimeField label="Đến (trống = không thời hạn)" value={f.to} onChange={(v) => setF({ ...f, to: v })} fallback="end" />
          </div>
          <p className="text-[11px] text-ink-muted">Cùng nhóm + size + type + hãng tàu không được có 2 biểu giá đang dùng trùng thời gian. Ngoài thời gian / đã dừng thì không chọn được khi lập chi phí.</p>
        </form>
      </DetailDrawer>
    </div>
  );
};
