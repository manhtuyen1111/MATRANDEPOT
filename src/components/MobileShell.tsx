import React from 'react';
import { ChevronLeft, ChevronRight, WifiOff } from 'lucide-react';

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

// ----------------------------------------------------------------------------
// THANH BỘ PHẬN DẠNG DỌC SÁT TRÁI (người dùng 2026-12-05): Giám định | Xe nâng | Vệ sinh | M&R
//   mỗi bộ phận 1 nút vuông (icon + tên + số việc chờ, cam nhấp nháy khi có việc — DEC-075).
//   Nút "‹" ẩn sang trái, nút "›" hiện lại khi cần (nhớ trên máy).
// ----------------------------------------------------------------------------
const HIDE_KEY = 'matran_mobile_nav_hidden';
const readHidden = () => {
  try { return typeof localStorage !== 'undefined' && localStorage.getItem(HIDE_KEY) === '1'; } catch { return false; }
};

export const MobileTabBar: React.FC<{ items: MobileNavItem[]; active: string; onSelect: (id: string) => void }> = ({ items, active, onSelect }) => {
  const [hidden, setHidden] = React.useState(readHidden);
  const toggle = () => {
    const next = !hidden;
    setHidden(next);
    try { localStorage.setItem(HIDE_KEY, next ? '1' : '0'); } catch { /* bỏ qua */ }
  };
  // Rà soát 2026-12-06: thanh mở che cột đầu danh sách → nội dung lùi sang phải đúng bề rộng thanh (CSS html.mnav-open)
  React.useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('mnav-open', items.length > 0 && !hidden);
    return () => root.classList.remove('mnav-open');
  }, [hidden, items.length]);
  if (!items.length) return null;
  const waiting = items.some((i) => i.urgent);
  // 2026-12-06: thiết kế lại — thanh nổi bo tròn tách mép, nền kính mờ; mục đang mở nền navy; số chờ dạng chấm nhỏ
  return (
    <nav aria-label="Bộ phận" data-testid="mobile-tab-bar"
      className="pointer-events-none fixed bottom-[calc(env(safe-area-inset-bottom,0px)+84px)] left-2 z-30 lg:hidden">
      {hidden ? (
        <button type="button" onClick={toggle} aria-label="Hiện thanh bộ phận"
          className="pointer-events-auto relative -ml-2 flex h-12 w-5 items-center justify-center rounded-r-full bg-navy-900/90 text-white shadow-lg backdrop-blur">
          <ChevronRight className="h-3.5 w-3.5" strokeWidth={3} />
          {waiting && <span className="absolute -right-1 -top-1 h-2.5 w-2.5 animate-pulse rounded-full bg-amber-500 ring-2 ring-white" aria-label="Có việc đang chờ" />}
        </button>
      ) : (
        <div className="pointer-events-auto flex w-[60px] flex-col items-stretch gap-1 rounded-2xl bg-white/90 p-1 shadow-[0_8px_24px_-6px_rgba(15,23,42,0.25)] ring-1 ring-black/5 backdrop-blur-md">
          {items.map((it) => {
            const on = it.id === active;
            const Icon = it.icon;
            const n = it.badge || 0;
            return (
              <button key={it.id} type="button" onClick={() => onSelect(it.id)} aria-current={on ? 'page' : undefined} aria-label={it.bottom}
                className={`relative flex h-[52px] flex-col items-center justify-center gap-1 rounded-xl transition-colors active:scale-95 ${on ? 'bg-navy-900 text-white' : 'text-ink-muted hover:bg-canvas'}`}>
                <Icon className="h-[22px] w-[22px]" />
                <span className={`w-full truncate px-0.5 text-center text-[9px] leading-none ${on ? 'font-bold' : 'font-semibold'}`}>{it.bottom}</span>
                {n > 0 && (
                  <span className={`absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full px-1 font-mono text-[9px] font-bold leading-none text-white ring-2 ${on ? 'ring-navy-900' : 'ring-white'} ${it.urgent ? 'bg-amber-500' : 'bg-navy-700'}`}>
                    {n > 99 ? '99+' : n}
                  </span>
                )}
              </button>
            );
          })}
          <button type="button" onClick={toggle} aria-label="Ẩn thanh bộ phận" className="flex h-6 items-center justify-center rounded-lg text-ink-muted/70 hover:bg-canvas">
            <ChevronLeft className="h-3.5 w-3.5" strokeWidth={3} />
          </button>
        </div>
      )}
    </nav>
  );
};// Dải tab con của 1 bộ phận (VD Giám định: Hạ vỏ / Cấp vỏ · Nhập tàu · Xuất tàu) — dính dưới header, chỉ điện thoại
export const MobileSubTabs: React.FC<{ items: { id: string; label: string; badge?: number; urgent?: boolean }[]; active: string; onSelect: (id: string) => void }> = ({ items, active, onSelect }) => {
  if (items.length < 2) return null;
  const fit = items.length <= 3;
  return (
    <div data-testid="mobile-sub-tabs" className="sticky top-[45px] z-10 -mx-3 -mt-3 mb-3 border-b border-line bg-white px-2 py-1.5 sm:-mx-4 sm:-mt-4 lg:hidden">
      <div className={fit ? 'grid gap-1' : 'flex gap-1 overflow-x-auto [scrollbar-width:none]'} style={fit ? { gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` } : undefined}>
        {items.map((it) => {
          const on = it.id === active;
          return (
            <button key={it.id} type="button" onClick={() => onSelect(it.id)} aria-current={on ? 'page' : undefined}
              className={`inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-xs font-bold ${on ? 'bg-navy-900 text-white' : 'bg-canvas text-ink-muted'}`}>
              {it.label}
              {(it.badge || 0) > 0 && (
                <span className={`rounded-full px-1.5 font-mono text-[10px] ${it.urgent ? 'animate-pulse bg-amber-500 text-white' : on ? 'bg-white/20' : 'bg-white text-ink'}`}>{it.badge}</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};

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
      {/* 2026-12-05: chỉ "By MT · MATRAN DEPOT" — thanh mỏng 20px, nhường chỗ cho nội dung; mất mạng thì báo đỏ */}
      <div className="mx-auto flex h-5 w-full select-none items-center justify-center gap-1.5 leading-none">
        <span className="text-[8px] font-medium uppercase tracking-[0.22em] text-ink-muted/70">By</span>
        <span className="text-[11px] font-extrabold italic tracking-tight text-navy-900">MT</span>
        <span className="text-ink-muted/50">·</span>
        <span className="whitespace-nowrap text-[9px] font-bold uppercase tracking-[0.16em] text-ink">Matran <span className="text-navy-700">Depot</span></span>
        {!online && <span className="inline-flex items-center gap-0.5 text-[9px] font-bold uppercase text-danger-fg"><WifiOff className="h-3 w-3" />Offline</span>}
      </div>
    </footer>
  );
};
