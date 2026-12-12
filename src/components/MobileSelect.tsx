import React from 'react';
import { AlertTriangle, Check, Minus, X } from 'lucide-react';

// ============================================================================
// MOBILE — CHỌN CONT + BƯỚC CHẶN XÁC NHẬN (người dùng 2026-12-12)
//   Danh sách dạng thẻ liền nhau (không khoảng cách). Chạm dòng = CHỌN (vòng tròn tích xanh + tô nền + vạch trái),
//   không tác nghiệp ngay. Thanh đáy "Đã chọn n/N" + nút tác nghiệp. Mọi tác nghiệp ghi dữ liệu đi qua ConfirmSheet
//   (hỏi lại, liệt kê cont) — số lượng lớn thì cảnh báo rõ.
// ============================================================================

export const SelectCircle: React.FC<{ checked: boolean; partial?: boolean; className?: string }> = ({ checked, partial, className = '' }) => (
  <span
    aria-hidden
    className={`grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 transition ${
      checked ? 'border-accent bg-accent text-white ring-4 ring-accent/20' : partial ? 'border-accent text-accent' : 'border-line-strong bg-white'
    } ${className}`}
  >
    {checked ? <Check className="h-4 w-4" strokeWidth={3.5} /> : partial ? <Minus className="h-4 w-4" strokeWidth={3.5} /> : null}
  </span>
);

// Khung danh sách thẻ liền nhau
export const CardList: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className = '' }) => (
  <ul className={`divide-y divide-line overflow-hidden rounded-xl border border-line bg-white ${className}`} data-testid="card-list">
    {children}
  </ul>
);

// Lớp dòng: đang chọn → nền accent-soft + vạch trái accent
export const selectRowCls = (selected: boolean) =>
  `flex w-full items-stretch gap-2.5 border-l-4 pl-1 pr-3 text-left transition active:bg-canvas ${selected ? 'border-accent bg-accent-soft' : 'border-transparent bg-white'}`;

// Số cont: 4 chữ tiền tố màu nhấn, 7 số đậm — dễ đọc khi đứng ngoài bãi
export const BigContNo: React.FC<{ no: string }> = ({ no }) => (
  <span className="whitespace-nowrap font-mono text-base font-black tracking-wide">
    <span className="text-op-xuat-tau">{no.slice(0, 4)}</span> <span className="text-ink">{no.slice(4)}</span>
  </span>
);

// Thanh "Chọn tất cả" đầu danh sách (chỉ màn cho phép chọn nhiều)
export const SelectAllBar: React.FC<{ total: number; selected: number; onToggle: () => void; children?: React.ReactNode }> = ({ total, selected, onToggle, children }) => (
  <div className="flex items-center gap-2 border-b border-line bg-white px-3 py-2">
    <button type="button" onClick={onToggle} disabled={!total} className="flex items-center gap-2 text-sm font-bold text-ink disabled:opacity-40" data-testid="select-all">
      <SelectCircle checked={total > 0 && selected === total} partial={selected > 0 && selected < total} />
      Chọn tất cả
    </button>
    <span className="ml-auto">{children}</span>
  </div>
);

// Thanh đáy khi đã chọn: [X] Đã chọn n/N  [nút tác nghiệp]
export const SelectionBar: React.FC<{ count: number; total: number; onClear: () => void; actionLabel: string; actionIcon?: React.ReactNode; onAction: () => void; disabled?: boolean }> = ({
  count, total, onClear, actionLabel, actionIcon, onAction, disabled,
}) =>
  count === 0 ? null : (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 px-3 pt-2.5 shadow-[0_-4px_16px_rgba(11,37,69,0.08)] backdrop-blur" style={{ paddingBottom: 'max(0.625rem, env(safe-area-inset-bottom, 0px))' }} data-testid="selection-bar">
      <div className="mx-auto flex w-full max-w-lg items-center gap-3">
        <button type="button" onClick={onClear} aria-label="Bỏ chọn" className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-line-strong text-ink active:bg-canvas">
          <X className="h-5 w-5" />
        </button>
        <span className="min-w-0 flex-1 text-sm font-bold text-ink">
          Đã chọn {count}<span className="font-semibold text-ink-muted">/{total}</span>
        </span>
        <button type="button" onClick={onAction} disabled={disabled} className="flex h-12 shrink-0 items-center gap-2 rounded-xl bg-navy-900 px-5 text-sm font-black text-white active:scale-95 disabled:opacity-40" data-testid="selection-action">
          {actionIcon}
          {actionLabel}
        </button>
      </div>
    </div>
  );

// Ngưỡng "số lượng lớn": từ 5 cont trở lên cảnh báo đỏ + phải tích ô "Tôi đã kiểm tra"
export const BULK_WARN_AT = 5;

// Hộp hỏi lại trước khi ghi dữ liệu (bottom sheet)
export const ConfirmSheet: React.FC<{
  open: boolean;
  title: string;
  message?: React.ReactNode;
  items?: string[]; // số cont sẽ tác nghiệp
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}> = ({ open, title, message, items = [], confirmLabel, onConfirm, onCancel }) => {
  const [ack, setAck] = React.useState(false);
  React.useEffect(() => setAck(false), [open]);
  if (!open) return null;
  const bulk = items.length >= BULK_WARN_AT;
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-ink/50 sm:items-center" role="dialog" aria-modal="true" data-testid="confirm-sheet" onClick={onCancel}>
      <div className="w-full max-w-lg space-y-3 rounded-t-2xl bg-white p-4 pb-6 shadow-2xl sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mx-auto h-1 w-10 rounded-full bg-line-strong sm:hidden" />
        <h3 className="flex items-center gap-2 text-base font-black text-ink">
          <AlertTriangle className={`h-5 w-5 ${bulk ? 'text-danger-fg' : 'text-op-xuat-tau'}`} />
          {title}
        </h3>
        {message && <div className="text-sm text-ink">{message}</div>}
        {items.length > 0 && (
          <div className="max-h-48 overflow-y-auto rounded-xl border border-line bg-canvas">
            <div className="sticky top-0 border-b border-line bg-canvas px-3 py-1.5 text-[11px] font-bold uppercase text-ink-muted">{items.length} container</div>
            <ul className="divide-y divide-line">
              {items.map((no) => (
                <li key={no} className="px-3 py-1.5"><BigContNo no={no} /></li>
              ))}
            </ul>
          </div>
        )}
        {bulk && (
          <label className="flex items-start gap-2 rounded-xl bg-danger-bg px-3 py-2.5 text-sm font-semibold text-danger-fg">
            <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} className="mt-0.5 h-5 w-5" data-testid="confirm-ack" />
            Tác nghiệp số lượng lớn ({items.length} cont). Tôi đã kiểm tra đúng danh sách.
          </label>
        )}
        <div className="grid grid-cols-2 gap-2 pt-1">
          <button type="button" onClick={onCancel} className="h-12 rounded-xl border border-line-strong text-sm font-bold text-ink active:bg-canvas">Hủy</button>
          <button type="button" onClick={onConfirm} disabled={bulk && !ack} className="h-12 rounded-xl bg-navy-900 text-sm font-black text-white active:scale-95 disabled:opacity-40" data-testid="confirm-ok">
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

// Cột đầu thẻ (người dùng 2026-12-12, bản vẽ): nửa dưới nút tròn chọn cắt ở mép trên thẻ, bên dưới là mã tác nghiệp
//   IN / OUT / NT / XT / SC — thay icon ô tác nghiệp cũ ở đầu thẻ. Trạng thái (AV / DAMAGE…) hiển thị ở dòng trên của thẻ.
export const SelectLead: React.FC<{ checked: boolean; code: string; done?: boolean }> = ({ checked, code, done }) => (
  <span className="flex w-11 shrink-0 flex-col items-center justify-between self-stretch pb-2.5" aria-hidden>
    <span
      className={`flex h-[22px] w-11 items-start justify-center rounded-b-full border-x-2 border-b-2 pt-[3px] shadow-sm transition-colors ${
        checked ? 'border-accent bg-accent text-white shadow-accent/30' : done ? 'border-success-fg/30 bg-success-bg text-success-fg' : 'border-line-strong bg-white text-transparent'
      }`}
    >
      <Check className="h-3.5 w-3.5" strokeWidth={3.5} />
    </span>
    <span
      className={`min-w-[2.25rem] rounded-md px-1 py-0.5 text-center font-mono text-[10px] font-black leading-none tracking-wide ${
        checked ? 'bg-accent text-white' : 'bg-canvas text-ink-muted'
      }`}
    >
      {code}
    </span>
  </span>
);
