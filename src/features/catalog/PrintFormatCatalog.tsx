import React, { useState } from 'react';
import { Printer } from 'lucide-react';
import { updatePrintFormats } from '../../services/api';
import { DepotState } from '../../services/depotStore';
import { PRINT_DOC_KEYS, PRINT_DOC_LABELS, PRINT_FORMATS, PRINT_FORMAT_LABELS, printFormatOf } from '../../services/printFormats';
import type { PrintDocKey, PrintFormat } from '../../types/depot';
import { Feedback, primaryBtn, SectionCard } from '../../components/shared';

// CÀI ĐẶT CHUNG → MẪU IN (DEC-242): chọn khổ K80 / A5 / A4 cho từng loại phiếu. Chỉ Admin, chung cả depot.
export const PrintFormatCatalog: React.FC<{ state: DepotState; onUpdateState: (next: DepotState) => void }> = ({ state, onUpdateState }) => {
  const [form, setForm] = useState<Record<PrintDocKey, PrintFormat>>(
    () => Object.fromEntries(PRINT_DOC_KEYS.map((k) => [k, printFormatOf(state, k)])) as Record<PrintDocKey, PrintFormat>,
  );
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const save = () => {
    setError(null);
    setSuccess(null);
    try {
      onUpdateState(updatePrintFormats(state, form));
      setSuccess('Đã lưu mẫu in — áp dụng cho các lần in tiếp theo trên mọi máy.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi lưu mẫu in');
    }
  };
  return (
    <div className="space-y-4">
      <Feedback error={error} success={success} onClose={() => { setError(null); setSuccess(null); }} />
      <SectionCard title="Mẫu in" icon={<Printer className="h-4 w-4 text-ink-muted" />}>
        <div className="overflow-x-auto">
          <table className="data-table w-full whitespace-nowrap text-left text-xs" data-testid="print-format-table">
            <thead className="border-b border-line bg-canvas text-[11px] uppercase text-ink-muted">
              <tr>
                <th className="whitespace-nowrap px-2 py-2.5">Loại phiếu</th>
                {PRINT_FORMATS.map((f) => <th key={f} className="whitespace-nowrap px-2 py-2.5 text-center">{f}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {PRINT_DOC_KEYS.map((k) => (
                <tr key={k}>
                  <td className="px-2 py-2.5 font-semibold text-ink">{PRINT_DOC_LABELS[k]}</td>
                  {PRINT_FORMATS.map((f) => (
                    <td key={f} className="px-2 py-2.5 text-center">
                      <input
                        type="radio"
                        name={`fmt-${k}`}
                        aria-label={`${PRINT_DOC_LABELS[k]} — ${f}`}
                        checked={form[k] === f}
                        onChange={() => setForm({ ...form, [k]: f })}
                        className="h-4 w-4 accent-navy-900"
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-[11px] text-ink-muted">{PRINT_FORMATS.map((f) => PRINT_FORMAT_LABELS[f]).join(' · ')}. Chưa chọn = K80.</p>
        <div className="mt-3"><button type="button" onClick={save} className={primaryBtn}>Lưu mẫu in</button></div>
      </SectionCard>
    </div>
  );
};
