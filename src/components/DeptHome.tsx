import React from 'react';
import { ArrowLeft, Plus } from 'lucide-react';
import { fabCls } from './shared';
import { OP_TONE, type OpTone } from './OpIcons';

// ============================================================================
// MÀN CHÍNH BỘ PHẬN TRÊN ĐIỆN THOẠI (người dùng 2026-12-05): bộ phận nhiều tác nghiệp (Giám định, Văn phòng)
//   hiển thị giống màn Nâng hạ — mỗi tác nghiệp 1 ô vuông (icon to, số chờ đỏ góc, nhãn 2 dòng);
//   bấm ô mở màn tác nghiệp, thanh "‹ <bộ phận>" để quay lại. Chỉ là khung — nghiệp vụ ở các màn sẵn có.
// ============================================================================
export interface DeptTask {
  id: string;
  top: string;
  bottom: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
  tone?: OpTone; // màu theo tác nghiệp (OpIcons)
}

export const DeptHome: React.FC<{
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  tasks: DeptTask[];
  onOpen: (id: string) => void;
  plus?: { label: string; onClick: () => void }; // nút + nổi (vị trí chung fabCls)
  top?: React.ReactNode; // 2026-12-06: ô TÌM CONT RỒI LÀM (Giám định) — ngay dưới tiêu đề
}> = ({ title, icon: Head, tasks, onOpen, plus, top }) => (
  <div className="mx-auto w-full max-w-sm space-y-3" data-testid="dept-home">
    <div className="flex items-center gap-2 rounded-xl border border-line bg-white p-2.5">
      <span className="rounded-lg bg-navy-900 p-1.5 text-white"><Head className="h-4 w-4" /></span>
      <span className="text-sm font-bold uppercase tracking-tight text-ink">{title}</span>
      <span className="ml-auto font-mono text-xs text-ink-muted">{tasks.reduce((s, t) => s + (t.badge || 0), 0)} việc chờ</span>
    </div>
    {top}
    <div className="grid grid-cols-3 gap-x-2 gap-y-4 px-1 py-1">
      {tasks.map((t) => <OpTile key={t.id} task={t} onOpen={onOpen} />)}
    </div>
    {plus && (<>
      <p className="pt-2 text-center text-[11px] font-bold uppercase tracking-widest text-ink-muted/70">Nhấn dấu <span className="text-navy-700">+</span> để {plus.label.toLowerCase()}</p>
      <button type="button" onClick={plus.onClick} aria-label={plus.label} className={fabCls}><Plus className="h-8 w-8" strokeWidth={3} /></button>
    </>)}
  </div>
);

// Thanh quay lại màn chính bộ phận (mọi cỡ màn — như Xe nâng)
export const DeptBackBar: React.FC<{ dept: string; label: string; onBack: () => void }> = ({ dept, label, onBack }) => (
  <div className="-mx-3 -mt-3 mb-3 flex items-center gap-2 border-b border-line bg-white px-2 py-1.5 sm:-mx-4 sm:-mt-4" data-testid="dept-back">
    <button type="button" onClick={onBack} aria-label={`Về màn ${dept}`} className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-ink hover:bg-canvas">
      <ArrowLeft className="h-[18px] w-[18px]" />
    </button>
    <span className="min-w-0 flex-1 truncate text-sm font-bold text-ink">{dept} · {label}</span>
    <span id="dept-back-actions" className="flex shrink-0 items-center gap-1.5" />
  </div>
);

// Ô VUÔNG 1 TÁC NGHIỆP — dùng chung Giám định / Văn phòng / Xe nâng (cùng cỡ, nền màu theo tác nghiệp, số chờ đỏ góc)
export const OpTile: React.FC<{ task: DeptTask; onOpen: (id: string) => void }> = ({ task: t, onOpen }) => {
  const Icon = t.icon;
  const tone = OP_TONE[t.tone || 'KHAC'];
  return (
    <button type="button" onClick={() => onOpen(t.id)} aria-label={`${t.top} ${t.bottom}`}
      className="group flex flex-col items-center justify-start p-1.5 transition-transform active:scale-95">
      <span className={`relative flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl ring-1 ring-black/5 ${tone}`}>
        <Icon className="h-8 w-8" />
        {(t.badge || 0) > 0 && (
          <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-white bg-danger-fg px-1 text-[10.5px] font-black text-white shadow-sm">
            {t.badge}
          </span>
        )}
      </span>
      <span className="mt-1.5 select-none text-center text-[11px] font-bold uppercase leading-tight tracking-tight text-ink">
        {t.top}<br /><span className="text-ink-muted">{t.bottom}</span>
      </span>
    </button>
  );
};