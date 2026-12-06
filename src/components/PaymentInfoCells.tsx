import React from 'react';
import type { ContainerPaymentInfo } from '../services/payments';
import { ExternalLink } from 'lucide-react';
import { linkCls } from './shared';

// DEC-099, DEC-126: 2 ô THANH TOÁN | MÃ PHIẾU THU dùng chung — Tồn vỏ, Báo cáo Hạ vỏ, Báo cáo Cấp vỏ
export const PAYMENT_TONE: Record<string, string> = { TTTT: 'text-emerald-700', TTT: 'text-navy-700', TTS: 'text-violet-700' };

export const PaymentInfoCells: React.FC<{
  info: ContainerPaymentInfo;
  onOpenReceipt?: (key: string) => void;
  cellCls?: string; // khoảng đệm theo bảng đang dùng
}> = ({ info, onOpenReceipt, cellCls = 'px-2 py-2.5' }) => (
  <>
    <td className={`whitespace-nowrap ${cellCls} text-[11px] font-bold ${(info.category && PAYMENT_TONE[info.category]) || 'text-ink-muted'}`}>{info.label}</td>
    <td className={`whitespace-nowrap ${cellCls} font-mono text-navy-700`}>
      {info.receipt && info.receiptTarget && onOpenReceipt ? (
        <button type="button" onClick={(e) => { e.stopPropagation(); onOpenReceipt(info.receiptTarget!); }} className={linkCls} title="Mở phiếu thu">
          {info.receipt}
        </button>
      ) : (
        info.receipt
      )}
    </td>
  </>
);

// 2026-12-06 (Tồn vỏ): 1 ô PHƯƠNG THỨC THANH TOÁN + nút mở chứng từ Tài chính (phiếu thu) nếu có
export const PaymentMethodCell: React.FC<{ info: ContainerPaymentInfo; onOpenReceipt?: (key: string) => void; cellCls?: string }> = ({ info, onOpenReceipt, cellCls = 'px-2 py-2.5' }) => (
  <td className={`whitespace-nowrap ${cellCls}`}>
    <span className="inline-flex items-center gap-1.5">
      <span className={`text-[11px] font-bold ${(info.category && PAYMENT_TONE[info.category]) || 'text-ink-muted'}`}>{info.label}</span>
      {info.receipt && info.receiptTarget && onOpenReceipt && (
        <button type="button" onClick={(e) => { e.stopPropagation(); onOpenReceipt(info.receiptTarget!); }}
          title={`Mở chứng từ Tài chính ${info.receipt}`} aria-label={`Mở chứng từ ${info.receipt}`}
          className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-line-strong bg-white text-navy-700 hover:bg-navy-50">
          <ExternalLink className="h-3.5 w-3.5" />
        </button>
      )}
    </span>
  </td>
);