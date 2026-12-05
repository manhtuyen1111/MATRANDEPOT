import React from 'react';
import { ArrowDownToLine, ArrowLeft, ArrowUpFromLine, Forklift, Plus, Shuffle, Ship } from 'lucide-react';

// ============================================================================
// MÀN NÂNG HẠ (XE NÂNG) THEO APP MNR-V3 (người dùng 2026-12-05):
//   thanh trên (icon + NÂNG HẠ) → dải thẻ số liệu (CHỜ HẠ / CHỜ CẤP / TÀU) → LƯỚI Ô VUÔNG từng việc
//   (icon to, số việc chờ đỏ ở góc, nhãn 2 dòng) → bấm ô mở đúng màn tác nghiệp (thanh "‹ Nâng hạ" để quay lại).
//   Nút + tròn: vào nhanh Chờ hạ vỏ (quét QR K80). Chỉ là khung — nghiệp vụ ở các màn tác nghiệp sẵn có.
// ============================================================================
export type ForkliftTaskId = 'XN_CHO_HA_VO' | 'XN_CHO_CAP_VO' | 'XN_DAO_CHUYEN' | 'XN_NHAP_TAU' | 'XN_XUAT_TAU';
export const FORKLIFT_TASKS: { id: ForkliftTaskId; top: string; bottom: string; icon: React.ComponentType<{ className?: string }>; tone: string }[] = [
  { id: 'XN_CHO_HA_VO', top: 'HẠ VỎ', bottom: 'CHỜ HẠ', icon: ArrowDownToLine, tone: 'text-amber-600' },
  { id: 'XN_CHO_CAP_VO', top: 'CẤP VỎ', bottom: 'CHỜ CẤP', icon: ArrowUpFromLine, tone: 'text-navy-700' },
  { id: 'XN_DAO_CHUYEN', top: 'ĐẢO', bottom: 'CHUYỂN', icon: Shuffle, tone: 'text-ink-muted' },
  { id: 'XN_NHAP_TAU', top: 'NHẬP TÀU', bottom: 'CHỜ HẠ', icon: Ship, tone: 'text-success-fg' },
  { id: 'XN_XUAT_TAU', top: 'XUẤT TÀU', bottom: 'CHỜ XUẤT', icon: Ship, tone: 'text-danger-fg' },
];

export const ForkliftHome: React.FC<{
  tasks: ForkliftTaskId[];                       // việc vai trò được làm (theo quyền)
  badges: Partial<Record<ForkliftTaskId, number>>;
  active: ForkliftTaskId | null;                 // đang mở màn nào (null = màn chính)
  onOpen: (id: ForkliftTaskId | null) => void;
  renderTask: (id: ForkliftTaskId) => React.ReactNode;
}> = ({ tasks, badges, active, onOpen, renderTask }) => {
  const shown = FORKLIFT_TASKS.filter((t) => tasks.includes(t.id));
  if (active) {
    const t = FORKLIFT_TASKS.find((x) => x.id === active)!;
    return (
      <div className="mx-auto w-full max-w-lg space-y-3" data-testid="forklift-task">
        <div className="-mx-3 -mt-3 flex items-center gap-2 border-b border-line bg-white px-2 py-1.5 text-ink sm:-mx-4 sm:-mt-4 lg:mx-0 lg:mt-0 lg:rounded-xl lg:border">
          <button type="button" onClick={() => onOpen(null)} aria-label="Về màn Nâng hạ" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg hover:bg-canvas">
            <ArrowLeft className="h-[18px] w-[18px]" />
          </button>
          <span className="text-sm font-bold tracking-tight">Nâng hạ · {t.top}{t.bottom ? ` ${t.bottom.toLowerCase()}` : ''}</span>
        </div>
        {renderTask(active)}
      </div>
    );
  }
  const n = (id: ForkliftTaskId) => badges[id] || 0;
  const chips = [
    { label: 'CHỜ HẠ', value: n('XN_CHO_HA_VO'), cls: 'border-amber-200 bg-amber-50 text-amber-700', id: 'XN_CHO_HA_VO' as const },
    { label: 'CHỜ CẤP', value: n('XN_CHO_CAP_VO'), cls: 'border-line bg-white text-ink', id: 'XN_CHO_CAP_VO' as const },
    { label: 'TÀU', value: n('XN_NHAP_TAU') + n('XN_XUAT_TAU'), cls: 'border-success-fg/30 bg-success-bg text-success-fg', id: (tasks.includes('XN_NHAP_TAU') ? 'XN_NHAP_TAU' : 'XN_XUAT_TAU') as ForkliftTaskId },
  ].filter((c) => tasks.includes(c.id));
  return (
    <div className="mx-auto w-full max-w-sm space-y-3 pb-24" data-testid="forklift-home">
      <div className="flex items-center gap-2 rounded-xl border border-line bg-white p-2.5">
        <span className="rounded-lg bg-navy-900 p-1.5 text-white"><Forklift className="h-4 w-4" /></span>
        <span className="text-sm font-bold tracking-tight text-ink">NÂNG HẠ</span>
        <span className="ml-auto font-mono text-xs text-ink-muted">{shown.reduce((s, t) => s + n(t.id), 0)} việc chờ</span>
      </div>

      {chips.length > 0 && (
        <div className={`grid gap-1.5 ${chips.length === 3 ? 'grid-cols-3' : chips.length === 2 ? 'grid-cols-2' : 'grid-cols-1'}`}>
          {chips.map((c) => (
            <button key={c.label} type="button" onClick={() => onOpen(c.id)} className={`flex min-h-10 items-center justify-between rounded-lg border px-2 py-1.5 active:scale-95 ${c.cls}`}>
              <span className="truncate text-[11px] font-semibold uppercase tracking-tight">{c.label}</span>
              <span className="ml-1 font-mono text-sm font-bold">{c.value}</span>
            </button>
          ))}
        </div>
      )}

      <div className="grid grid-cols-3 gap-x-2 gap-y-4 px-1 py-1">
        {shown.map((t) => {
          const Icon = t.icon;
          return (
            <button key={t.id} type="button" onClick={() => onOpen(t.id)} aria-label={`${t.top} ${t.bottom}`}
              className="group flex flex-col items-center justify-start p-1.5 transition-transform active:scale-95">
              <span className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-line bg-white text-navy-700 group-hover:bg-navy-50">
                <Icon className="h-7 w-7" />
                {n(t.id) > 0 && (
                  <span className="absolute -right-1.5 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full border-2 border-white bg-red-600 px-1 text-[10.5px] font-black text-white shadow-sm">
                    {n(t.id)}
                  </span>
                )}
              </span>
              <span className="mt-1.5 select-none text-center text-[11px] font-semibold uppercase leading-tight tracking-tight text-ink">
                {t.top}<br /><span className={`font-black ${t.tone}`}>{t.bottom}</span>
              </span>
            </button>
          );
        })}
      </div>

      {tasks.includes('XN_CHO_HA_VO') && (
        <>
          <p className="pt-2 text-center text-[11px] font-bold uppercase tracking-widest text-ink-muted/70">
            Nhấn dấu <span className="text-navy-700">+</span> để hạ vỏ nhanh (quét QR K80)
          </p>
          <button type="button" onClick={() => onOpen('XN_CHO_HA_VO')} aria-label="Hạ vỏ nhanh"
            className="fixed bottom-24 right-4 z-30 flex h-14 w-14 items-center justify-center rounded-full bg-navy-900 text-white shadow-xl active:scale-90">
            <Plus className="h-8 w-8" strokeWidth={3} />
          </button>
        </>
      )}
    </div>
  );
};
