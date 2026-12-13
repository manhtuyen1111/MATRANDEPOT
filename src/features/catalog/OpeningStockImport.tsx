import React, { useRef, useState } from 'react';
import { FileUp, Upload } from 'lucide-react';
import { importOpeningStock } from '../../services/api';
import type { DepotState } from '../../services/depotStore';
import { formatDateTime } from '../../services/datetime';
import { conditionLabel } from '../../types/depot';
import { OPENING_STOCK_COLUMNS, readOpeningStockExcel, type OpeningStockPreview } from '../../services/openingStock';
import { CellText, CELL_MAX, ExportExcelButton, primaryBtn, secondaryBtn } from '../../components/shared';

// DEC-227: Danh mục chung → Import tồn đầu kỳ (chỉ Admin). Tải file → kiểm tra → Ghi vào hệ thống khi 0 lỗi (tất cả hoặc không).
export const OpeningStockImport: React.FC<{ state: DepotState; onUpdateState: (next: DepotState) => void }> = ({ state, onUpdateState }) => {
  const [preview, setPreview] = useState<(OpeningStockPreview & { file: string }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setError(null);
    setDone(null);
    try {
      setPreview({ ...(await readOpeningStockExcel(state, await f.arrayBuffer())), file: f.name });
    } catch (err) {
      setPreview(null);
      setError(err instanceof Error ? err.message : 'Không đọc được file Excel.');
    }
  };

  const save = () => {
    if (!preview || preview.errors.length || !preview.rows.length) return;
    if (!window.confirm(`Ghi ${preview.rows.length} container TỒN ĐẦU KỲ vào hệ thống?`)) return;
    try {
      onUpdateState(importOpeningStock(state, preview.rows));
      setDone(`Đã import ${preview.rows.length} container tồn đầu kỳ. Đối chiếu số lượng ở Tồn vỏ.`);
      setPreview(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không ghi được.');
    }
  };

  const canSave = !!preview && preview.rows.length > 0 && preview.errors.length === 0;
  return (
    <div className="space-y-3" data-testid="opening-stock-import">
      <div className="rounded-lg border border-line bg-white p-3 text-sm text-ink-muted">
        File Excel mỗi container đang trong bãi <b>1 dòng</b>, cột theo thứ tự: <b>{OPENING_STOCK_COLUMNS.join(' | ')}</b>.
        Bắt buộc 6 cột đầu; ngày dạng dd/MM/yyyy HH:mm:ss; Hãng tàu / Size / Type / Phân loại đúng ký hiệu Danh mục.
        Cont vào bãi <b>chưa có vị trí</b>, không tạo phiếu thu / K80 / việc chờ. Còn 1 dòng lỗi thì không ghi.
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <ExportExcelButton fileName="MAU_TON_DAU_KY.xlsx" getSheets={() => [{ name: 'TON DAU KY', columns: [...OPENING_STOCK_COLUMNS], rows: [] }]} />
        <input ref={fileRef} type="file" accept=".xlsx" className="hidden" onChange={onFile} data-testid="opening-stock-file" />
        <button type="button" onClick={() => fileRef.current?.click()} className={secondaryBtn}>
          <FileUp className="h-4 w-4" /> Tải file Excel
        </button>
        <button type="button" onClick={save} disabled={!canSave} className={primaryBtn}>
          <Upload className="h-4 w-4" /> Ghi vào hệ thống
        </button>
      </div>
      {error && <div className="rounded-lg border border-line bg-danger-bg p-3 text-sm text-danger-fg">{error}</div>}
      {done && <div className="rounded-lg border border-line bg-success-bg p-3 text-sm text-success-fg">{done}</div>}
      {preview && (
        <div className="space-y-3">
          <div className="text-sm">
            File <b>{preview.file}</b>: <b className="text-success-fg">{preview.rows.length}</b> dòng hợp lệ,{' '}
            <b className={preview.errors.length ? 'text-danger-fg' : ''}>{preview.errors.length}</b> dòng lỗi.
          </div>
          {preview.errors.length > 0 && (
            <div className="overflow-x-auto rounded-lg border border-line bg-white">
              <table className="data-table w-full whitespace-nowrap text-left text-xs">
                <thead><tr className="bg-canvas text-left"><th className="px-3">Dòng Excel</th><th className="px-3">Lỗi</th></tr></thead>
                <tbody>
                  {preview.errors.map((e) => (
                    <tr key={e.row} className="border-t border-line"><td className="px-3">{e.row}</td><td className="px-3 text-danger-fg"><CellText text={e.message} max={CELL_MAX.LONG} /></td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {preview.rows.length > 0 && (
            <div className="overflow-x-auto rounded-lg border border-line bg-white">
              <table className="data-table w-full whitespace-nowrap text-left text-xs">
                <thead>
                  <tr className="bg-canvas text-left">
                    {['Dòng', 'Số container', 'Size', 'Type', 'Hãng tàu', 'Ngày vào bãi', 'Trạng thái', 'AGE', 'Phân loại', 'Booking', 'Ghi chú giám định'].map((h) => <th key={h} className="px-3">{h}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {preview.rows.slice(0, 100).map((r) => (
                    <tr key={r.line} className="border-t border-line">
                      <td className="px-3">{r.line}</td><td className="px-3 font-mono text-sm font-bold text-ink">{r.containerNo}</td><td className="px-3">{r.size}</td><td className="px-3">{r.type}</td>
                      <td className="px-3">{r.shippingLineCode}</td><td className="px-3">{formatDateTime(r.gateInAt)}</td><td className="px-3">{conditionLabel(r.conditionClass)}</td>
                      <td className="px-3">{r.manufactureYear ?? ''}</td><td className="px-3">{r.stuffingClass ?? ''}</td>
                      <td className="px-3"><CellText text={r.bookingNo || ''} max={CELL_MAX.SHORT} /></td><td className="px-3"><CellText text={r.inspectionNote || ''} max={CELL_MAX.MEDIUM} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {preview.rows.length > 100 && <div className="p-2 text-xs text-ink-muted">Hiện 100 / {preview.rows.length} dòng đầu.</div>}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
