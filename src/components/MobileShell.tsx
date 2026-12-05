import React from 'react';
import { ChevronLeft, ChevronRight, Clock, WifiOff } from 'lucide-react';

// ============================================================================
// KHUNG MOBILE THEO APP MNR-V3 (người dùng 2026-12-05) — chỉ hiện trên điện thoại / máy tính bảng (lg:hidden):
//   * MobileFieldNav: cột nút vuông nổi góc trái dưới — mỗi việc HIỆN TRƯỜNG vai trò được làm 1 nút (icon + 2 dòng chữ),
//     số việc chờ góc trên (cam nhấp nháy = có việc — DEC-075); nút "<" ẩn sang trái, nút ">" hiện lại (nhớ trên máy).
//   * MobileStatusBar: thanh trạng thái đáy — By MT · MATRAN DEPOT · giờ · Online / Offline.
//   Menu đầy đủ (☰) vẫn giữ cho mọi màn khác.
// ============================================================================
export interface MobileNavItem {
  id: string;
  top: string;      // dòng 1 (bộ phận viết tắt)
  bottom: string;   // dòng 2 (việc)
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
  urgent?: boolean;
}

const HIDE_KEY = 'matran_mobile_nav_hidden';
const readHidden = () => {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(HIDE_KEY) === '1';
  } catch {
    return false;
  }
};

export const MobileFieldNav: React.FC<{ items: MobileNavItem[]; active: string; onSelect: (id: string) => void }> = ({ items, active, onSelect }) => {
  const [hidden, setHidden] = React.useState(readHidden);
  const toggle = () => {
    const next = !hidden;
    setHidden(next);
    try { localStorage.setItem(HIDE_KEY, next ? '1' : '0'); } catch { /* bỏ qua */ }
  };
  if (!items.length) return null;
  const waiting = items.reduce((s, i) => s + (i.urgent ? i.badge || 0 : 0), 0);
  return (
    <nav aria-label="Việc hiện trường" data-testid="mobile-field-nav"
      className="pointer-events-none fixed bottom-[calc(env(safe-area-inset-bottom,0px)+44px)] left-0 z-30 flex items-end lg:hidden">
      {hidden ? (
        <button type="button" onClick={toggle} aria-label="Hiện menu việc hiện trường"
          className="pointer-events-auto relative flex h-12 w-6 items-center justify-center rounded-r-2xl border border-l-0 border-line bg-white text-ink-muted shadow-lg">
          <ChevronRight className="h-4 w-4" strokeWidth={3} />
          {waiting > 0 && <span className="absolute -right-1.5 -top-1.5 h-3 w-3 animate-pulse rounded-full bg-amber-500" aria-label="Có việc đang chờ" />}
        </button>
      ) : (
        <div className="pointer-events-auto ml-2 flex items-end">
          <div className="flex max-h-[70vh] flex-col items-center gap-1.5 overflow-y-auto rounded-2xl rounded-r-none border border-line bg-white p-1.5 shadow-lg">
            {items.map((it) => {
              const on = it.id === active;
              const Icon = it.icon;
              return (
                <button key={it.id} type="button" onClick={() => onSelect(it.id)} aria-current={on ? 'page' : undefined} aria-label={`${it.top} ${it.bottom}`}
                  className={`relative flex h-14 w-14 flex-col items-center justify-center rounded-xl transition-transform active:scale-90 ${on ? 'bg-navy-900 text-white shadow-sm' : 'bg-white text-ink-muted hover:bg-canvas'}`}>
                  <Icon className={`h-5 w-5 ${on ? 'stroke-[2.5]' : ''}`} />
                  <span className="mt-0.5 text-center text-[9.5px] font-bold leading-[1.05] tracking-tight">{it.top}<br />{it.bottom}</span>
                  {(it.badge || 0) > 0 && (
                    <span className={`absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full border border-white px-1 font-mono text-[10px] font-bold text-white ${it.urgent ? 'animate-pulse bg-amber-500' : 'bg-navy-700'}`}>
                      {it.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <button type="button" onClick={toggle} aria-label="Ẩn menu việc hiện trường"
            className="flex h-12 w-5 items-center justify-center rounded-r-2xl border border-l-0 border-line bg-white text-ink-muted shadow-lg">
            <ChevronLeft className="h-3.5 w-3.5" strokeWidth={3} />
          </button>
        </div>
      )}
    </nav>
  );
};

// Giờ chạy theo giây — chỉ phần giờ vẽ lại; tab ẩn thì dừng
const LiveClock: React.FC = React.memo(() => {
  const [now, setNow] = React.useState(() => new Date());
  React.useEffect(() => {
    let t: number | undefined;
    const start = () => { if (!t) { setNow(new Date()); t = window.setInterval(() => setNow(new Date()), 1000); } };
    const stop = () => { if (t) { window.clearInterval(t); t = undefined; } };
    const vis = () => (document.hidden ? stop() : start());
    if (!document.hidden) start();
    document.addEventListener('visibilitychange', vis);
    return () => { stop(); document.removeEventListener('visibilitychange', vis); };
  }, []);
  const p = (n: number) => String(n).padStart(2, '0');
  return (
    <span className="inline-flex items-center gap-1 font-mono text-[11px] tabular-nums text-ink-muted">
      <Clock className="h-3 w-3 shrink-0" />
      <span className="font-semibold text-ink">{p(now.getHours())}:{p(now.getMinutes())}:{p(now.getSeconds())}</span>
      <span className="hidden min-[380px]:inline">· {p(now.getDate())}/{p(now.getMonth() + 1)}</span>
    </span>
  );
});

export const MobileStatusBar: React.FC = () => {
  const [online, setOnline] = React.useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  React.useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);
  return (
    <footer data-testid="mobile-status-bar" className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-white lg:hidden" style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}>
      <div className="mx-auto grid h-9 w-full grid-cols-[1fr_auto_1fr] items-center gap-2 px-3">
        <span className="flex select-none items-baseline gap-1 justify-self-start leading-none">
          <span className="text-[9px] font-medium uppercase tracking-[0.22em] text-ink-muted/70">By</span>
          <span className="text-[13px] font-extrabold italic tracking-tight text-navy-900">MT</span>
        </span>
        <span className="select-none whitespace-nowrap text-[10px] font-bold uppercase tracking-[0.16em] text-ink">
          Matran <span className="text-navy-700">Depot</span>
        </span>
        <span className="flex items-center gap-2 justify-self-end">
          <LiveClock />
          <span className={`inline-flex items-center gap-1 text-[10px] font-semibold uppercase ${online ? 'text-success-fg' : 'text-danger-fg'}`} title={online ? 'Đã kết nối Internet' : 'Mất kết nối Internet'}>
            {online ? <span className="h-1.5 w-1.5 rounded-full bg-success-fg" /> : <WifiOff className="h-3 w-3" />}
            <span className="hidden sm:inline">{online ? 'Online' : 'Offline'}</span>
          </span>
        </span>
      </div>
    </footer>
  );
};
