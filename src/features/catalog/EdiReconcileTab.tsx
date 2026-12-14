import React, { useState } from 'react';
import { Search } from 'lucide-react';
import type { DepotState } from '../../services/depotStore';
import { MAERSK_CODECO } from '../../services/carriers/maersk/config';
import { CODECO_SOURCE_LABELS } from '../../services/carriers/standards/codeco';
import { EDI_RECONCILE_LABELS, ediReconcile, type EdiReconcileStatus } from '../../services/ediTransfer';
import { ediStateFor, withEdiKeys } from '../../services/remote/ediSource';
import { formatDateTime, parseDateTime, quickRange } from '../../services/datetime';
import { CELL_MAX, CellText, DateRangeFilter, ExportExcelButton, Feedback, inputCls, labelCls, linkCls, Pager, primaryBtn, ScrollTable, usePageSize } from '../../components/shared';

// ============================================================================
// DEC-244 E: ĐIỀU HÀNH → EDI MAERSK → ĐỐI CHIẾU — mọi lượt ra / vào cổng của Maersk trong khoảng thời gian, kèm tình trạng gửi.
//   Maersk không trả file phản hồi → đây là cách duy nhất phát hiện lượt chưa gửi được. Mặc định chỉ hiện lượt CHƯA GỬI.
// ============================================================================
const CFG = MAERSK_CODECO;
const TONE: Record<EdiReconcileStatus, string> = {
  SENT: 'bg-success-bg text-success-fg',
  IN_FILE: 'bg-warn-bg text-ink',
  NOT_IN_FILE: 'bg-danger-bg text-danger-fg',
};
type Row = ReturnType<typeof ediReconcile>[number];

export const EdiReconcileTab: React.FC<{ state: DepotState; onOpenDossier?: (code: string) => void }> = ({ state, onOpenDossier }) => {
  const [range, setRange] = useState(() => quickRange('TODAY'));
  const [status, setStatus] = useState<'NOT_SENT' | 'ALL' | EdiReconcileStatus>('NOT_SENT');
  const [rows, setRows] = useState<Row[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = usePageSize('edi-reconcile', 50);

  const search = () => {
    const from = parseDateTime(range.dateFrom);
    const to = parseDateTime(range.dateTo, 'end');
    if (!from || !to) return setError('Chọn khoảng thời gian.');
    setError(null);
    setLoading(true);
    const end = new Date(to.getTime() + 1000);
    // 2026-12-14: danh sách lượt của các file tải riêng (database) — từ 1 ngày trước khoảng tra cứu
    Promise.all([ediStateFor(state, { from, to: end }), withEdiKeys(state, CFG.partnerCode, new Date(from.getTime() - 86400e3))])
      .then(([d, k]) => { setRows(ediReconcile({ ...d, ediFiles: k.ediFiles }, CFG, { from, to: end }).sort((a, b) => b.event.at.localeCompare(a.event.at))); setPage(1); })
      .catch((e) => setError(e instanceof Error ? e.message : 'Không tải được dữ liệu'))
      .finally(() => setLoading(false));
  };

  const shown = (rows || []).filter((r) => status === 'ALL' || (status === 'NOT_SENT' ? r.status !== 'SENT' : r.status === status));
  const pages = Math.max(1, Math.ceil(shown.length / pageSize));
  const cur = Math.min(page, pages);
  const counts = (rows || []).reduce((m, r) => ({ ...m, [r.status]: (m[r.status] || 0) + 1 }), {} as Partial<Record<EdiReconcileStatus, number>>);
  const COLS = ['Mã hồ sơ', 'Số container', 'Size', 'Type', 'Hãng tàu', 'Tác nghiệp', 'Thời gian ra / vào cổng', 'Tình trạng gửi', 'File', 'Ghi chú'];
  const cells = (r: Row): (string | number)[] => [
    r.event.dossierCode, r.event.containerNo, r.event.size, r.event.type, CFG.partnerCode, CODECO_SOURCE_LABELS[r.event.source],
    formatDateTime(r.event.at), EDI_RECONCILE_LABELS[r.status], r.file?.fileName || '', r.note,
  ];

  return (
    <div className="space-y-3" data-testid="edi-reconcile">
      <Feedback error={error} onClose={() => setError(null)} />
      <div className="flex flex-wrap items-end gap-2 rounded-lg border border-line bg-white p-3">
        <DateRangeFilter label="Thời gian ra / vào cổng" value={range} onChange={setRange} />
        <label>
          <span className={labelCls}>Tình trạng gửi</span>
          <select value={status} onChange={(e) => { setStatus(e.target.value as typeof status); setPage(1); }} className={inputCls}>
            <option value="NOT_SENT">Chưa gửi (mọi lý do)</option>
            <option value="NOT_IN_FILE">{EDI_RECONCILE_LABELS.NOT_IN_FILE}</option>
            <option value="IN_FILE">{EDI_RECONCILE_LABELS.IN_FILE}</option>
            <option value="SENT">{EDI_RECONCILE_LABELS.SENT}</option>
            <option value="ALL">Tất cả</option>
          </select>
        </label>
        <button type="button" onClick={search} disabled={loading} className={primaryBtn}><Search className="h-4 w-4" />{loading ? 'Đang tải…' : 'Tra cứu'}</button>
        {rows && shown.length > 0 && (
          <ExportExcelButton fileName={`EDI_DOI_CHIEU_${range.dateFrom.slice(0, 10).replace(/\//g, '')}.xlsx`} getSheets={() => [{ name: 'DOI CHIEU EDI', columns: COLS, rows: shown.map(cells) }]} />
        )}
        {rows && (
          <span className="ml-auto flex flex-wrap gap-1.5 text-[11px] font-bold">
            {(Object.keys(EDI_RECONCILE_LABELS) as EdiReconcileStatus[]).map((k) => (
              <span key={k} className={`rounded-md px-1.5 py-0.5 ${TONE[k]}`}>{EDI_RECONCILE_LABELS[k]}: {counts[k] || 0}</span>
            ))}
          </span>
        )}
      </div>
      <div className="rounded-lg border border-line bg-white">
        {!rows ? (
          <p className="p-8 text-center text-xs text-ink-muted">Chọn khoảng thời gian và bấm Tra cứu.</p>
        ) : (
          <>
            <ScrollTable bottomGap={28} deps={[shown.length, cur, pageSize]}>
              <table className="data-table w-full whitespace-nowrap text-left text-xs">
                <thead className="border-b border-line bg-canvas text-[11px] uppercase text-ink-muted">
                  <tr>{COLS.map((c) => <th key={c} className="whitespace-nowrap px-2 py-2.5">{c}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {shown.slice((cur - 1) * pageSize, cur * pageSize).map((r) => (
                    <tr key={r.event.key} data-testid="edi-reconcile-row">
                      <td className="px-2 py-2.5"><button type="button" onClick={() => onOpenDossier?.(r.event.dossierCode)} className={linkCls}>{r.event.dossierCode}</button></td>
                      <td className="px-2 py-2.5 font-mono text-sm font-bold text-ink">{r.event.containerNo}</td>
                      <td className="px-2 py-2.5 text-center">{r.event.size}</td>
                      <td className="px-2 py-2.5 text-center">{r.event.type}</td>
                      <td className="px-2 py-2.5">{CFG.partnerCode}</td>
                      <td className="px-2 py-2.5">{CODECO_SOURCE_LABELS[r.event.source]}</td>
                      <td className="px-2 py-2.5 font-mono">{formatDateTime(r.event.at)}</td>
                      <td className="px-2 py-2.5"><span className={`rounded-md px-1.5 py-0.5 text-[11px] font-bold ${TONE[r.status]}`}>{EDI_RECONCILE_LABELS[r.status]}</span></td>
                      <td className="px-2 py-2.5 font-mono">{r.file?.fileName || ''}</td>
                      <td className="px-2 py-2.5"><CellText text={r.note} max={CELL_MAX.LONG} /></td>
                    </tr>
                  ))}
                  {!shown.length && <tr><td colSpan={COLS.length} className="px-3 py-8 text-center text-ink-muted">Không có lượt nào phù hợp.</td></tr>}
                </tbody>
              </table>
            </ScrollTable>
            {shown.length > 0 && <Pager page={cur} pageCount={pages} total={shown.length} onPage={setPage} pageSize={pageSize} onPageSize={(n) => { setPageSize(n); setPage(1); }} />}
          </>
        )}
      </div>
    </div>
  );
};
