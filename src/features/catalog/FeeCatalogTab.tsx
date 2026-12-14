import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { CatalogToolbar, catalogTheadCls } from './CatalogListShell';
import { addDepotFeeCatalogItem, deleteDepotFeeCatalogItem } from '../../services/api';
import { DepotState, formatVnd } from '../../services/depotStore';
import type { FeeTariffCategory } from '../../types/depot';
import { CELL_MAX, CellText, DetailDrawer, Feedback, inputCls, labelCls, miniBtn, Pager, primaryBtn, ScrollTable, usePageSize } from '../../components/shared';

// ============================================================================
// CÀI ĐẶT CHUNG → BIỂU GIÁ (2026-12-14, thiết kế lại theo UI_DATA_LIST_STANDARD):
//   1 thanh: ô tìm + nút [+] (Admin) | chip nhóm (Tất cả / Nâng hạ / Thu gom rác / Khác) | số biểu giá.
//   Bảng gọn data-table: Nhóm | Size | Type | Hãng tàu | Tên biểu giá | Đơn giá (gồm VAT) | Xóa — ScrollTable + Pager.
//   Thêm mới trong DetailDrawer bên phải. Không hiện biểu giá mặc định khi danh mục trống (không dữ liệu giả).
//   Nghiệp vụ / quyền: addDepotFeeCatalogItem / deleteDepotFeeCatalogItem (chỉ Admin).
// ============================================================================
const CAT_LABEL: Record<FeeTariffCategory, string> = { NANG_HA: 'Nâng hạ', THU_GOM_RAC: 'Thu gom rác', KHAC: 'Khác / Dịch vụ' };
const CAT_TONE: Record<FeeTariffCategory, string> = {
  NANG_HA: 'bg-navy-50 text-navy-900',
  THU_GOM_RAC: 'bg-success-bg text-success-fg',
  KHAC: 'bg-canvas text-ink',
};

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
  const [cat, setCat] = useState<'ALL' | FeeTariffCategory>('ALL');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = usePageSize('fee-catalog', 50);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const blank = () => ({ category: 'NANG_HA' as FeeTariffCategory, size: containerSizes[0] || '', type: containerTypes[0] || '', line: shippingLineCodes[0] || 'ALL', name: '', amount: '' });
  const [f, setF] = useState(blank);

  const key = q.trim().toUpperCase();
  const shown = fees
    .filter((x) => cat === 'ALL' || (x.category || 'KHAC') === cat)
    .filter((x) => !key || [x.name, x.size, x.type, x.shippingLineCode, x.code].some((v) => (v || '').toUpperCase().includes(key)));
  const pages = Math.max(1, Math.ceil(shown.length / pageSize));
  const cur = Math.min(page, pages);
  const countOf = (c: FeeTariffCategory) => fees.filter((x) => (x.category || 'KHAC') === c).length;

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null); setSuccess(null);
    try {
      const amount = Number(f.amount.replace(/\D/g, ''));
      if (!f.amount.trim()) throw new Error('Vui lòng nhập đơn giá (đã bao gồm VAT).');
      onUpdateState(addDepotFeeCatalogItem(state, {
        category: f.category,
        size: f.category !== 'KHAC' ? f.size || undefined : undefined,
        type: f.category === 'NANG_HA' ? f.type : undefined,
        shippingLineCode: f.category === 'NANG_HA' ? f.line : undefined,
        name: f.name,
        defaultAmountInclVat: amount,
      }));
      setSuccess('Đã thêm biểu giá.');
      setF(blank());
      setAdding(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi thêm biểu giá');
    }
  };
  const remove = (id: string, name: string) => {
    if (!window.confirm(`Xóa biểu giá "${name}"?`)) return;
    setError(null); setSuccess(null);
    try { onUpdateState(deleteDepotFeeCatalogItem(state, id)); setSuccess('Đã xóa biểu giá.'); } catch (err) { setError(err instanceof Error ? err.message : 'Lỗi xóa biểu giá'); }
  };

  return (
    <div className="space-y-3" data-testid="fee-catalog">
      <Feedback error={error} success={success} onClose={() => { setError(null); setSuccess(null); }} />
      {/* 2026-12-14: khung chung Cài đặt chung (CatalogListShell) — tìm + [+] | chip nhóm | ghi chú */}
      <CatalogToolbar search={q} onSearch={(v) => { setQ(v); setPage(1); }} placeholder="Tìm tên / size / type / hãng tàu…"
        onAdd={isAdmin ? () => { setF(blank()); setAdding(true); } : undefined} addLabel="Thêm biểu giá"
        chips={[{ key: 'ALL', label: 'Tất cả', count: fees.length }, ...(['NANG_HA', 'THU_GOM_RAC', 'KHAC'] as FeeTariffCategory[]).map((c) => ({ key: c, label: CAT_LABEL[c], count: countOf(c) }))]}
        chip={cat} onChip={(k) => { setCat(k as typeof cat); setPage(1); }} note={`Đơn giá đã bao gồm VAT${isAdmin ? '' : ' · chỉ Admin thêm / xóa'}`} />

      <div className="rounded-lg border border-line bg-white">
        <ScrollTable bottomGap={28} deps={[shown.length, cur, pageSize]}>
          <table className="data-table w-full whitespace-nowrap text-left text-xs">
            <thead className={catalogTheadCls}>
              <tr>
                <th className="w-32 whitespace-nowrap px-2 py-2.5">Nhóm</th>
                <th className="w-16 whitespace-nowrap px-2 py-2.5 text-center">Size</th>
                <th className="w-16 whitespace-nowrap px-2 py-2.5 text-center">Type</th>
                <th className="w-24 whitespace-nowrap px-2 py-2.5">Hãng tàu</th>
                <th className="whitespace-nowrap px-2 py-2.5">Tên biểu giá</th>
                <th className="w-40 whitespace-nowrap px-2 py-2.5 text-right">Đơn giá (gồm VAT)</th>
                {isAdmin && <th className="w-14 whitespace-nowrap px-2 py-2.5 text-center">Xóa</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {shown.slice((cur - 1) * pageSize, cur * pageSize).map((x) => {
                const c = x.category || 'KHAC';
                return (
                  <tr key={x.id} className="hover:bg-canvas" data-testid="fee-row">
                    <td className="px-2 py-2.5"><span className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${CAT_TONE[c]}`}>{CAT_LABEL[c]}</span></td>
                    <td className="px-2 py-2.5 text-center font-mono">{x.size || '—'}</td>
                    <td className="px-2 py-2.5 text-center font-mono">{x.type || '—'}</td>
                    <td className="px-2 py-2.5 font-mono">{c === 'NANG_HA' ? (!x.shippingLineCode || x.shippingLineCode === 'ALL' ? 'Tất cả' : x.shippingLineCode) : '—'}</td>
                    <td className="px-2 py-2.5 text-ink"><CellText text={x.name} max={CELL_MAX.LONG} /></td>
                    <td className="px-2 py-2.5 text-right font-mono text-sm font-bold text-ink">{formatVnd(x.defaultAmountInclVat)}</td>
                    {isAdmin && (
                      <td className="px-2 py-2.5 text-center">
                        <button type="button" onClick={() => remove(x.id, x.name)} title="Xóa biểu giá" aria-label={`Xóa ${x.name}`} className={`${miniBtn.danger} !h-7 w-7 !px-0`}><Trash2 className="h-3.5 w-3.5" /></button>
                      </td>
                    )}
                  </tr>
                );
              })}
              {!shown.length && (
                <tr><td colSpan={isAdmin ? 7 : 6} className="px-3 py-10 text-center text-ink-muted">
                  {fees.length ? 'Không có biểu giá khớp bộ lọc.' : isAdmin ? 'Chưa có biểu giá — bấm + để thêm.' : 'Chưa có biểu giá.'}
                </td></tr>
              )}
            </tbody>
          </table>
        </ScrollTable>
        {shown.length > 0 && <Pager page={cur} pageCount={pages} total={shown.length} onPage={setPage} pageSize={pageSize} onPageSize={(n) => { setPageSize(n); setPage(1); }} />}
      </div>

      {/* THÊM BIỂU GIÁ — cửa sổ trượt bên phải */}
      <DetailDrawer open={adding} title="Thêm biểu giá" onClose={() => setAdding(false)}
        actions={<button type="submit" form="fee-add-form" className={primaryBtn}><Plus className="h-4 w-4" />Lưu biểu giá</button>}>
        <form id="fee-add-form" onSubmit={save} className="space-y-3 text-xs" data-testid="fee-add-form">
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
          <label className="block">
            <span className={labelCls}>Tên biểu giá (để trống: tự đặt theo nhóm / size / type / hãng)</span>
            <input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className={inputCls} />
          </label>
          <label className="block">
            <span className={labelCls}>Đơn giá đã gồm VAT (VNĐ) *</span>
            <input value={f.amount} inputMode="numeric" onChange={(e) => setF({ ...f, amount: e.target.value.replace(/\D/g, '') })} className={`${inputCls} font-mono text-sm font-bold`} />
            {f.amount && <span className="mt-1 block text-[11px] text-ink-muted">{formatVnd(Number(f.amount))}</span>}
          </label>
        </form>
      </DetailDrawer>
    </div>
  );
};
