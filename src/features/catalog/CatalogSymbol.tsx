import React, { useState } from 'react';
import { Check, Pencil, Trash2, X } from 'lucide-react';
import type { DepotState } from '../../services/depotStore';
import type { CatalogSymbolKind } from '../../services/catalogCodes';
import { renameCatalogSymbol, updateCatalogInfo } from '../../services/api';
import { CELL_MAX, CellText } from '../../components/shared';

// DEC-219: MÃ tự sinh (chỉ đọc)
export const CatalogCodeText: React.FC<{ code?: string }> = ({ code }) => (
  <span className="inline-flex rounded bg-canvas px-1.5 py-0.5 font-mono text-[11px] font-bold text-ink-muted" title="Mã tự sinh — không sửa được">{code || '—'}</span>
);

const WARN: Partial<Record<CatalogSymbolKind, string>> = {
  LINE: 'Đổi tên viết tắt hãng tàu sẽ đổi trên mọi hồ sơ, biểu giá, phân loại, CEDEX và file EDI gửi hãng. Tiếp tục?',
  SIZE: 'Đổi tên viết tắt size sẽ đổi trên mọi container, biểu giá, mã ISO. Tiếp tục?',
  TYPE: 'Đổi tên viết tắt type sẽ đổi trên mọi container, biểu giá, mã ISO. Tiếp tục?',
};

export interface StandardCatalogRow {
  key: string;
  catalogCode?: string;
  symbol: string;        // Tên viết tắt (ký hiệu nghiệp vụ)
  name: string;          // Tên đầy đủ
  description: string;   // Mô tả
  shippingLineCode?: string;
  inactive?: boolean;
}

// CHUẨN DANH MỤC (người dùng 2026-12-06): Mã | Tên viết tắt | Tên đầy đủ | Mô tả | [cột riêng] | Thao tác
//   Mã tự sinh không sửa; Sửa = sửa cả dòng tại chỗ (tên viết tắt không trùng → service cập nhật dữ liệu liên quan).
export function StandardCatalogTable<R extends StandardCatalogRow>({
  state, kind, rows, isAdmin, extraHeads = [], renderExtra, renderActions, onDelete, deleteLabel = 'Xóa', onUpdateState, onError, emptyText = 'Chưa có dữ liệu.', bare,
}: {
  state: DepotState;
  kind: CatalogSymbolKind;
  rows: R[];
  isAdmin: boolean;
  extraHeads?: { label: string; className?: string; title?: string }[];
  renderExtra?: (row: R) => React.ReactNode;
  renderActions?: (row: R) => React.ReactNode;
  onDelete?: (row: R) => void;
  deleteLabel?: string | ((row: R) => string);
  onUpdateState: (s: DepotState) => void;
  onError: (msg: string) => void;
  emptyText?: string;
  bare?: boolean; // 2026-12-14: chỉ <table> — đặt trong CatalogTableFrame (khung cuộn + phân trang chung)
}) {
  const [editKey, setEditKey] = useState<string | null>(null);
  const [draft, setDraft] = useState({ symbol: '', name: '', description: '' });
  const start = (r: R) => { setEditKey(r.key); setDraft({ symbol: r.symbol, name: r.name, description: r.description }); };
  const save = (r: R) => {
    const symbol = draft.symbol.trim().toUpperCase();
    if (symbol !== r.symbol && WARN[kind] && !window.confirm(WARN[kind])) return;
    try {
      let s = state;
      if (symbol !== r.symbol) s = renameCatalogSymbol(s, { kind, oldSymbol: r.symbol, newSymbol: symbol, shippingLineCode: r.shippingLineCode });
      if (draft.name.trim() !== r.name || draft.description.trim() !== r.description) {
        s = updateCatalogInfo(s, { kind, symbol, name: draft.name, description: draft.description, shippingLineCode: r.shippingLineCode });
      }
      onUpdateState(s);
      setEditKey(null);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Lỗi cập nhật danh mục');
    }
  };
  const cell = 'px-2 py-2.5'; // 2026-12-14: cùng chuẩn bảng Tồn vỏ
  const inp = 'w-full rounded border border-line-strong bg-white px-1.5 py-0.5 text-xs';
  const table = (
      <table className="data-table w-full whitespace-nowrap text-left text-xs">
        <thead className="border-b border-line bg-canvas text-[11px] uppercase text-ink-muted">
          <tr>
            <th className={`${cell} w-20`}>Mã</th>
            <th className={`${cell} w-28`}>Tên viết tắt</th>
            <th className={cell}>Tên đầy đủ</th>
            <th className={cell}>Mô tả</th>
            {extraHeads.map((h) => <th key={h.label} className={`${cell} ${h.className || ''}`} title={h.title}>{h.label}</th>)}
            {isAdmin && <th className={`${cell} text-right`}>Thao tác</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.length === 0 && (
            <tr><td colSpan={(isAdmin ? 5 : 4) + extraHeads.length} className="px-3 py-6 text-center text-ink-muted">{emptyText}</td></tr>
          )}
          {rows.map((r) => {
            const editing = editKey === r.key;
            return (
              <tr key={r.key} className={`hover:bg-canvas ${r.inactive ? 'text-ink-muted' : ''}`} data-testid="catalog-row">
                <td className={cell}><CatalogCodeText code={r.catalogCode} /></td>
                <td className={cell}>
                  {editing
                    ? <input value={draft.symbol} onChange={(e) => setDraft({ ...draft, symbol: e.target.value.toUpperCase() })} className={`${inp} w-24 font-mono font-bold uppercase`} aria-label="Tên viết tắt" />
                    : <span className="font-mono text-sm font-black text-navy-700">{r.symbol}</span>}
                </td>
                <td className={cell}>
                  {editing
                    ? <input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} className={inp} aria-label="Tên đầy đủ" />
                    : r.name ? <span className="font-semibold text-ink"><CellText text={r.name} max={CELL_MAX.LONG} /></span> : <span className="text-ink-muted">-</span>}
                </td>
                <td className={cell}>
                  {editing
                    ? <input value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} className={inp} aria-label="Mô tả" />
                    : r.description ? <CellText text={r.description} max={CELL_MAX.MEDIUM} /> : <span className="text-ink-muted">-</span>}
                </td>
                {renderExtra?.(r)}
                {isAdmin && (
                  <td className={`${cell} text-right`}>
                    {editing ? (
                      <span className="inline-flex gap-1">
                        <button type="button" onClick={() => save(r)} className="inline-flex items-center gap-1 rounded bg-navy-900 px-2 py-0.5 text-[11px] font-bold text-white hover:bg-navy-700" aria-label="Lưu"><Check className="h-3 w-3" />Lưu</button>
                        <button type="button" onClick={() => setEditKey(null)} className="rounded border border-line-strong px-1.5 py-0.5 text-ink-muted hover:bg-canvas" aria-label="Hủy"><X className="h-3 w-3" /></button>
                      </span>
                    ) : (
                      <span className="inline-flex gap-1">
                        {renderActions?.(r)}
                        <button type="button" onClick={() => start(r)} className="inline-flex items-center gap-1 rounded border border-line-strong bg-white px-2 py-0.5 text-[11px] font-bold text-ink hover:bg-canvas" aria-label={`Sửa ${r.symbol}`}><Pencil className="h-3 w-3" />Sửa</button>
                        {onDelete && (
                          <button type="button" onClick={() => onDelete(r)} className="inline-flex items-center gap-1 rounded border border-danger-fg/30 bg-danger-bg px-2 py-0.5 text-[11px] font-bold text-danger-fg hover:opacity-80" aria-label={`Xóa ${r.symbol}`}>
                            <Trash2 className="h-3 w-3" />{typeof deleteLabel === 'function' ? deleteLabel(r) : deleteLabel}
                          </button>
                        )}
                      </span>
                    )}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
  );
  return bare ? table : <div className="overflow-x-auto rounded-lg border border-line">{table}</div>;
}
