import React from 'react';
import { Plus, Search } from 'lucide-react';
import { inputCls, Pager, ScrollTable, usePageSize } from '../../components/shared';

// ============================================================================
// KHUNG DANH SÁCH CÀI ĐẶT CHUNG (2026-12-14 — người dùng: các màn Khách hàng / Hãng tàu / Vị trí bãi / Container / Biểu giá
//   cùng 1 cấu trúc để vào trang là biết dùng):
//   [🔍 tìm] [+]  [chip lọc + số] …………… ghi chú
//   bảng data-table trong ScrollTable (tiêu đề đứng yên, chỉ danh sách cuộn) + Pager 20 / 50 / 100
//   Thêm / sửa: DetailDrawer bên phải (mỗi màn tự làm form).
// ============================================================================
export interface CatalogChip { key: string; label: string; count: number }

export const CatalogToolbar: React.FC<{
  search: string;
  onSearch: (v: string) => void;
  placeholder: string;
  onAdd?: () => void; // chỉ truyền khi được thêm (Admin)
  addLabel?: string;
  chips?: CatalogChip[];
  chip?: string;
  onChip?: (k: string) => void;
  note?: React.ReactNode;
}> = ({ search, onSearch, placeholder, onAdd, addLabel = 'Thêm mới', chips, chip, onChip, note }) => (
  <div className="flex flex-wrap items-center gap-2" data-testid="catalog-toolbar">
    <div className="flex items-center gap-1.5">
      <div className="relative w-72 max-w-full">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
        <input value={search} onChange={(e) => onSearch(e.target.value)} placeholder={placeholder} aria-label="Tìm" className={`${inputCls} pl-8`} />
      </div>
      {onAdd && (
        <button type="button" onClick={onAdd} title={addLabel} aria-label={addLabel} data-testid="catalog-add"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-navy-900 text-white hover:bg-navy-700">
          <Plus className="h-5 w-5" />
        </button>
      )}
    </div>
    {chips && chips.length > 0 && (
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Lọc">
        {chips.map((c) => (
          <button key={c.key} type="button" onClick={() => onChip?.(c.key)} aria-pressed={chip === c.key}
            className={`inline-flex h-10 items-center gap-2 rounded-lg border px-3 text-xs font-semibold ${chip === c.key ? 'border-navy-900 bg-navy-900 text-white' : 'border-line bg-white text-ink hover:border-line-strong'}`}>
            {c.label}
            <span className={`min-w-6 rounded-full px-1.5 text-center font-mono text-[11px] font-bold ${chip === c.key ? 'bg-white/20' : 'bg-canvas'}`}>{c.count}</span>
          </button>
        ))}
      </div>
    )}
    {note && <span className="ml-auto text-[11px] text-ink-muted">{note}</span>}
  </div>
);

// Phân trang cho danh sách đã lọc (giữ trang hợp lệ khi lọc lại)
export function useCatalogPaging<T>(rows: T[], screenKey: string) {
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = usePageSize(screenKey, 50);
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const cur = Math.min(page, pages);
  return {
    pageRows: rows.slice((cur - 1) * pageSize, cur * pageSize),
    pager: rows.length > 0 ? <Pager page={cur} pageCount={pages} total={rows.length} onPage={setPage} pageSize={pageSize} onPageSize={(n) => { setPageSize(n); setPage(1); }} /> : null,
    resetPage: () => setPage(1),
    deps: [rows.length, cur, pageSize] as unknown[],
  };
}

// Khung bảng: viền + chỉ danh sách cuộn + phân trang ngay dưới
export const CatalogTableFrame: React.FC<{ deps: unknown[]; pager: React.ReactNode; children: React.ReactNode }> = ({ deps, pager, children }) => (
  <div className="rounded-lg border border-line bg-white">
    <ScrollTable bottomGap={28} deps={deps}>{children}</ScrollTable>
    {pager}
  </div>
);

// Tiêu đề cột chuẩn (giống Tồn vỏ)
export const catalogTheadCls = 'border-b border-line bg-canvas text-[11px] uppercase text-ink-muted';
export const catalogThCls = 'whitespace-nowrap px-2 py-2.5';
export const catalogTdCls = 'px-2 py-2.5';

// Lọc chữ không dấu / không phân biệt hoa thường trên nhiều trường
export const textMatch = (q: string, ...fields: (string | undefined | null)[]) => {
  const key = q.trim().toUpperCase();
  return !key || fields.some((f) => (f || '').toUpperCase().includes(key));
};
