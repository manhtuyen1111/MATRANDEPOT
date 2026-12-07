import React from 'react';
import { createPortal } from 'react-dom';
import { Copy, Maximize2, QrCode, X } from 'lucide-react';
import type { CompanyProfile } from '../types/depot';
import { accountHolderName, bankNameOf, buildVietQr, transferContent, vietQrProblem } from '../services/vietQr';
import { QrImage } from './Qr';

// ============================================================================
// DEC-210: MÀN QR CHUYỂN KHOẢN (VietQR) — khách quét bằng app ngân hàng bất kỳ → tự điền số tiền + nội dung.
//   Hiển thị kèm chữ to: Ngân hàng • Số tài khoản • Chủ tài khoản • SỐ TIỀN • NỘI DUNG (sao chép được) + PHÓNG TO cho khách quét.
//   Chỉ là yêu cầu thanh toán — chưa ghi nhận đã thu (DEC-031). Báo có tự động (SePay / API ngân hàng): làm sau.
// ============================================================================
const vnd = (n: number) => `${n.toLocaleString('vi-VN')} đ`;

const CopyRow: React.FC<{ label: string; value: string; big?: boolean; testId?: string }> = ({ label, value, big, testId }) => {
  const [copied, setCopied] = React.useState(false);
  const copy = () => {
    void navigator.clipboard?.writeText(value).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };
  return (
    <div className="flex items-center justify-between gap-2 border-b border-line py-1.5 last:border-0">
      <div className="min-w-0">
        <span className="block text-[11px] text-ink-muted">{label}</span>
        <span className={`block break-all font-mono font-bold text-ink ${big ? 'text-lg' : 'text-sm'}`} data-testid={testId}>{value}</span>
      </div>
      <button type="button" onClick={copy} aria-label={`Sao chép ${label}`} className="shrink-0 rounded-md border border-line-strong px-2 py-1 text-[11px] font-semibold text-ink-muted hover:bg-canvas">
        {copied ? 'Đã chép' : <Copy className="h-3.5 w-3.5" />}
      </button>
    </div>
  );
};

export const TransferQrCard: React.FC<{ company: CompanyProfile; amount: number; reference: string; compact?: boolean; stacked?: boolean }> = ({ company, amount, reference, compact, stacked }) => {
  const [full, setFull] = React.useState(false);
  const input = { bankBin: company.bankBin || '', accountNo: company.bankAccountNo || '', amount, content: reference };
  const problem = vietQrProblem(input);
  if (problem) {
    return (
      <div className="flex items-start gap-2 rounded-lg border border-danger-fg bg-danger-bg p-3 text-xs text-danger-fg" data-testid="transfer-qr-missing">
        <QrCode className="h-4 w-4 shrink-0" />
        <span>Chưa tạo được QR chuyển khoản: {problem}</span>
      </div>
    );
  }
  const payload = buildVietQr(input);
  const content = transferContent(reference);
  const bank = bankNameOf(company.bankBin);
  const holder = accountHolderName(company.bankAccountName || company.name);
  return (
    // stacked: QR trên, thông tin tài khoản dưới (cột phải của khung chờ chuyển khoản — 2026-12-07)
    <div className={`grid grid-cols-1 gap-3 rounded-lg border border-line bg-white p-3 ${stacked ? '' : 'sm:grid-cols-[auto_1fr]'}`} data-testid="transfer-qr">
      <div className="flex flex-col items-center gap-1.5">
        <QrImage value={payload} size={compact ? 150 : 190} className="rounded border border-line" />
        <span className="text-[11px] font-semibold text-ink-muted">VietQR • NAPAS 247</span>
        <button type="button" onClick={() => setFull(true)} className="inline-flex items-center gap-1 rounded-md border border-navy-900 px-2.5 py-1 text-xs font-bold text-navy-900 hover:bg-navy-50" data-testid="transfer-qr-full">
          <Maximize2 className="h-3.5 w-3.5" /> PHÓNG TO CHO KHÁCH QUÉT
        </button>
      </div>
      <div className="min-w-0">
        <CopyRow label="Ngân hàng" value={bank} />
        <CopyRow label="Số tài khoản" value={company.bankAccountNo || ''} />
        <CopyRow label="Chủ tài khoản" value={holder} />
        <CopyRow label="Số tiền" value={vnd(amount)} big testId="transfer-qr-amount" />
        <CopyRow label="Nội dung chuyển khoản (ghi đúng để đối chiếu)" value={content} big testId="transfer-qr-content" />
      </div>
      {full && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-3 bg-white p-4" role="dialog" aria-label="QR chuyển khoản">
          <button type="button" onClick={() => setFull(false)} aria-label="Đóng" className="absolute right-3 top-3 grid h-11 w-11 place-items-center rounded-full bg-canvas text-ink"><X className="h-6 w-6" /></button>
          <p className="text-sm font-semibold text-ink-muted">Quét bằng app ngân hàng bất kỳ</p>
          <QrImage value={payload} size={300} className="max-w-full" />
          <p className="font-mono text-3xl font-bold text-ink">{vnd(amount)}</p>
          <p className="font-mono text-xl font-bold text-navy-900">{content}</p>
          <p className="text-center text-sm text-ink-muted">{bank} • {company.bankAccountNo} • {holder}</p>
        </div>,
        document.body,
      )}
    </div>
  );
};
