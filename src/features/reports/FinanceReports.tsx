import React, { useState } from 'react';
import { Scale, Wallet } from 'lucide-react';
import type { DepotState } from '../../services/depotStore';
import { formatVnd } from '../../services/depotStore';
import { fileStamp, formatDateTime, quickRange } from '../../services/datetime';
import { DEBT_COLUMNS, debtReport, debtSheets, RECON_COLUMNS, reconciliationReport, reconSheets, type DebtReport, type ReconReport } from '../../services/finance';
import { useReportState } from '../../components/useReportState';
import { CellText, CELL_MAX, DateRangeFilter, ExportExcelButton, Feedback, inputCls, labelCls, linkCls, Pager, primaryBtn, SectionCard, usePageSize } from '../../components/shared';

// DEC-230: Báo cáo Văn phòng → CÔNG NỢ TTS (chỉ báo cáo; thu nợ ngoài app) + ĐỐI SOÁT TIỀN theo ngày / nhân viên thu
export const DebtReportView: React.FC<{ state: DepotState; onOpenDossier: (code: string) => void }> = ({ state: live, onOpenDossier }) => {
  const report = useReportState(live);
  const [range, setRange] = useState(() => quickRange('TODAY'));
  const [payer, setPayer] = useState('');
  const [line, setLine] = useState('');
  const [result, setResult] = useState<DebtReport | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = usePageSize('bc-cong-no', 50);
  const lines = live.partners.filter((p) => p.isShippingLine);

  const run = (e: React.FormEvent) => {
    e.preventDefault();
    report.run(range, (data) => { setResult(debtReport(data, { ...range, payer, shippingLineCode: line || undefined })); setPage(1); });
  };
  const pageCount = result ? Math.max(1, Math.ceil(result.rows.length / pageSize)) : 1;
  const cur = Math.min(page, pageCount);
  const shown = result ? result.rows.slice((cur - 1) * pageSize, cur * pageSize) : [];

  return (
    <div className="space-y-4" data-testid="debt-report">
      <SectionCard title="Công nợ thanh toán sau (TTS)" icon={<Wallet className="h-4 w-4 text-ink-muted" />} collapsibleOnMobile>
        <form onSubmit={run} className="grid grid-cols-1 gap-2 sm:grid-cols-[auto_1fr_auto_auto] sm:items-end">
          <DateRangeFilter value={range} onChange={setRange} required />
          <label><span className={labelCls}>Khách hàng</span><input value={payer} onChange={(e) => setPayer(e.target.value)} className={inputCls} placeholder="Tên khách" /></label>
          <label><span className={labelCls}>Hãng tàu</span>
            <select value={line} onChange={(e) => setLine(e.target.value)} className={inputCls}>
              <option value="">Tất cả</option>
              {lines.map((p) => <option key={p.code} value={p.code}>{p.code}</option>)}
            </select>
          </label>
          <button type="submit" className={primaryBtn} disabled={report.loading}>{report.loading ? 'Đang tải…' : 'Tra cứu'}</button>
        </form>
        <p className="mt-2 text-[11px] text-ink-muted">Chỉ báo cáo các lượt TTS chưa thu tiền — thu nợ xử lý ngoài app (MISA). Lượt đã hủy không tính.</p>
      </SectionCard>
      <Feedback error={report.loadError} />
      {result && (
        <SectionCard
          title={`${result.rows.length} lượt • ${formatVnd(result.total)}`}
          right={<ExportExcelButton getSheets={() => debtSheets(result)} fileName={`MATRAN_CONG_NO_TTS_${fileStamp(range.dateFrom)}_${fileStamp(range.dateTo)}.xlsx`} />}
        >
          <div className="mb-3 flex flex-wrap gap-2 text-xs">
            {result.byPayer.slice(0, 8).map((g) => (
              <span key={g.payerName} className="rounded-md border border-line bg-canvas px-2.5 py-1"><CellText text={g.payerName} max={CELL_MAX.SHORT} /> · {g.count} lượt · <b>{formatVnd(g.amount)}</b></span>
            ))}
          </div>
          <div className="overflow-x-auto">
            <table className="data-table w-full whitespace-nowrap text-left text-xs">
              <thead className="border-b border-line bg-canvas text-[11px] uppercase text-ink-muted"><tr>{DEBT_COLUMNS.map((c) => <th key={c} className={`px-3 py-2 ${c === 'Số tiền' ? 'text-right' : ''}`}>{c}</th>)}</tr></thead>
              <tbody className="divide-y divide-line">
                {shown.length === 0 ? <tr><td colSpan={8} className="px-3 py-6 text-center text-ink-muted">Không có công nợ TTS trong khoảng thời gian này.</td></tr> : shown.map((r) => (
                  <tr key={`${r.dossierCode}-${r.at}`} className="hover:bg-canvas">
                    <td className="px-3 py-2"><button type="button" onClick={() => onOpenDossier(r.dossierCode)} className={linkCls}>{r.dossierCode}</button></td>
                    <td className="px-3 py-2 font-mono text-sm font-bold text-ink">{r.containerNo}</td>
                    <td className="px-3 py-2">{r.shippingLineCode || '-'}</td>
                    <td className="px-3 py-2"><CellText text={r.payerName} max={CELL_MAX.MEDIUM} /></td>
                    <td className="px-3 py-2">{r.operation}</td>
                    <td className="px-3 py-2 text-right font-mono font-bold">{formatVnd(r.amount)}</td>
                    <td className="px-3 py-2"><CellText text={r.note} max={CELL_MAX.MEDIUM} /></td>
                    <td className="px-3 py-2 font-mono">{formatDateTime(r.at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {result.rows.length > 0 && <Pager page={cur} pageCount={pageCount} total={result.rows.length} onPage={setPage} pageSize={pageSize} onPageSize={setPageSize} />}
        </SectionCard>
      )}
    </div>
  );
};

export const ReconReportView: React.FC<{ state: DepotState }> = ({ state: live }) => {
  const report = useReportState(live);
  const [range, setRange] = useState(() => quickRange('TODAY'));
  const [result, setResult] = useState<ReconReport | null>(null);
  const run = (e: React.FormEvent) => {
    e.preventDefault();
    report.run(range, (data) => setResult(reconciliationReport(data, range)));
  };
  const money = (n: number) => <td className="px-3 py-2 text-right font-mono">{formatVnd(n)}</td>;
  const line = (r: ReconReport['total'], bold = false) => (
    <tr key={`${r.day}-${r.staff}`} className={bold ? 'bg-canvas font-bold' : 'hover:bg-canvas'}>
      <td className="px-3 py-2 font-mono">{r.day}</td>
      <td className="px-3 py-2"><CellText text={r.staff} max={CELL_MAX.MEDIUM} /></td>
      <td className="px-3 py-2 text-right">{r.receipts}</td>
      {money(r.cash)}{money(r.transfer)}
      <td className="px-3 py-2 text-right">{r.refunds}</td>
      <td className="px-3 py-2 text-right font-mono text-danger-fg">{r.refund ? `−${formatVnd(r.refund)}` : formatVnd(0)}</td>
      <td className="px-3 py-2 text-right font-mono font-bold">{formatVnd(r.net)}</td>
      {money(r.prepaidUsed)}
    </tr>
  );
  return (
    <div className="space-y-4" data-testid="recon-report">
      <SectionCard title="Đối soát tiền theo ngày / nhân viên thu" icon={<Scale className="h-4 w-4 text-ink-muted" />} collapsibleOnMobile>
        <form onSubmit={run} className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <DateRangeFilter value={range} onChange={setRange} required />
          <button type="submit" className={primaryBtn} disabled={report.loading}>{report.loading ? 'Đang tải…' : 'Tra cứu'}</button>
        </form>
        <p className="mt-2 text-[11px] text-ink-muted">Thực thu = Tiền mặt + Chuyển khoản − Hoàn tiền (PHT-). Trả trước đã dùng chỉ để đối chiếu (không phải tiền thu trong ngày).</p>
      </SectionCard>
      <Feedback error={report.loadError} />
      {result && (
        <SectionCard title={`Thực thu ${formatVnd(result.total.net)}`} right={<ExportExcelButton getSheets={() => reconSheets(result)} fileName={`MATRAN_DOI_SOAT_${fileStamp(range.dateFrom)}_${fileStamp(range.dateTo)}.xlsx`} />}>
          <div className="overflow-x-auto">
            <table className="data-table w-full whitespace-nowrap text-left text-xs">
              <thead className="border-b border-line bg-canvas text-[11px] uppercase text-ink-muted"><tr>{RECON_COLUMNS.map((c, i) => <th key={c} className={`px-3 py-2 ${i >= 2 ? 'text-right' : ''}`}>{c}</th>)}</tr></thead>
              <tbody className="divide-y divide-line">
                {result.rows.length === 0 ? <tr><td colSpan={9} className="px-3 py-6 text-center text-ink-muted">Không có phiếu thu / phiếu hoàn trong khoảng thời gian này.</td></tr> : [...result.rows.map((r) => line(r)), line(result.total, true)]}
              </tbody>
            </table>
          </div>
        </SectionCard>
      )}
    </div>
  );
};
