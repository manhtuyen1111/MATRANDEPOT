import React from 'react';
import { Check, ChevronDown, ChevronRight, Clock, X } from 'lucide-react';

// ============================================================================
// DANH SÁCH CHỜ CHỌN NHIỀU (người dùng 2026-12-12) — dùng chung Xe nâng / MNR LIST và Vệ sinh.
//   Chạm dòng = chọn (chấm vàng đồng hồ trên ô mã → tích xanh, dòng tô xanh). Đầu danh sách: Chọn tất cả / Hủy chọn tất cả.
//   Nút > bên phải mở rộng ngay dưới dòng: thông tin liên quan (không mở hồ sơ). Thanh đáy: Đã chọn n/N + nút tác nghiệp.
// ============================================================================

export const PickHeader: React.FC<{ title: React.ReactNode; total: number; selected: number; onAll: () => void; onNone: () => void }> = ({ title, total, selected, onAll, onNone }) => (
  <div className="flex items-center gap-2 border-b border-line px-3 py-2 text-xs font-bold uppercase text-ink">
    {title}
    <span className="ml-auto flex items-center gap-1.5 normal-case">
      <button type="button" onClick={onAll} disabled={!total || selected === total} className="rounded-md border border-line-strong px-2 py-1 text-[11px] font-bold text-ink disabled:opacity-40" data-testid="pick-all">
        Chọn tất cả
      </button>
      <button type="button" onClick={onNone} disabled={!selected} className="rounded-md border border-line-strong px-2 py-1 text-[11px] font-bold text-ink disabled:opacity-40" data-testid="pick-none">
        Hủy chọn tất cả
      </button>
    </span>
  </div>
);

export const PickRow: React.FC<{
  code: string; // SC / VS
  codeCls: string; // màu ô mã
  selected: boolean;
  expanded: boolean;
  onToggle: () => void;
  onExpand: () => void;
  line1: React.ReactNode;
  line2: React.ReactNode;
  detail: React.ReactNode;
  testId?: string;
}> = ({ code, codeCls, selected, expanded, onToggle, onExpand, line1, line2, detail, testId }) => (
  <li className={`border-l-4 ${selected ? 'border-accent bg-accent-soft' : 'border-transparent'}`}>
    <div className="flex items-stretch">
      <button type="button" onClick={onToggle} aria-pressed={selected} className="flex min-w-0 flex-1 items-center gap-2.5 py-2.5 pl-2 pr-1 text-left active:bg-canvas" data-testid={testId}>
        <span className={`relative flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[11px] font-extrabold ${codeCls}`}>
          {code}
          <span className={`absolute -left-1 -top-1 grid h-4 w-4 place-items-center rounded-full text-white ring-2 ring-white ${selected ? 'bg-accent' : 'bg-amber-500'}`}>
            {selected ? <Check className="h-3 w-3" strokeWidth={3.5} /> : <Clock className="h-2.5 w-2.5" strokeWidth={3.5} />}
          </span>
        </span>
        <span className="min-w-0 flex-1 space-y-0.5">
          <span className="flex items-center gap-2 whitespace-nowrap">{line1}</span>
          <span className="flex items-center gap-2 whitespace-nowrap text-[11px] text-ink-muted">{line2}</span>
        </span>
      </button>
      <button type="button" onClick={onExpand} aria-expanded={expanded} aria-label="Xem thông tin" className="flex w-10 shrink-0 items-center justify-center text-ink-muted active:bg-canvas" data-testid="pick-expand">
        {expanded ? <ChevronDown className="h-5 w-5" /> : <ChevronRight className="h-5 w-5" />}
      </button>
    </div>
    {expanded && <div className="px-3 pb-3">{detail}</div>}
  </li>
);

// Ô thông tin chỉ đọc có nhãn (DEC-137)
export const InfoGrid: React.FC<{ cells: [string, React.ReactNode][] }> = ({ cells }) => (
  <div className="grid grid-cols-2 gap-1.5 text-xs" data-testid="pick-detail">
    {cells.map(([k, v]) => (
      <div key={k} className="min-w-0 rounded-md border border-line bg-white px-2.5 py-1.5">
        <span className="block text-[11px] text-ink-muted">{k}</span>
        <span className="block break-words font-semibold text-ink">{v}</span>
      </div>
    ))}
  </div>
);

export const PickBar: React.FC<{ count: number; total: number; onClear: () => void; label: React.ReactNode; onAction: () => void }> = ({ count, total, onClear, label, onAction }) =>
  count === 0 ? null : (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 px-3 pt-2.5 backdrop-blur" style={{ paddingBottom: 'max(0.625rem, env(safe-area-inset-bottom, 0px))' }} data-testid="pick-bar">
      <div className="mx-auto flex w-full max-w-lg items-center gap-3">
        <button type="button" onClick={onClear} aria-label="Bỏ chọn" className="grid h-12 w-12 place-items-center rounded-xl border border-line-strong"><X className="h-5 w-5" /></button>
        <span className="flex-1 text-sm font-bold text-ink">Đã chọn {count}<span className="text-ink-muted">/{total}</span></span>
        <button type="button" onClick={onAction} className="flex h-12 items-center gap-2 rounded-xl bg-navy-900 px-5 text-sm font-black text-white">{label}</button>
      </div>
    </div>
  );
