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
  if (!items.length) return null;
  const waiting = items.some((i) => i.urgent);
  return (
    <nav aria-label="Bộ phận" data-testid="mobile-tab-bar"
      className="pointer-events-none fixed bottom-[calc(env(safe-area-inset-bottom,0px)+40px)] left-0 z-30 flex items-end lg:hidden">
      {hidden ? (
        <button type="button" onClick={toggle} aria-label="Hiện thanh bộ phận"
          className="pointer-events-auto relative flex h-14 w-6 items-center justify-center rounded-r-2xl border border-l-0 border-line bg-white text-ink-muted shadow-lg">
          <ChevronRight className="h-4 w-4" strokeWidth={3} />
          {waiting && <span className="absolute -right-1.5 -top-1.5 h-3 w-3 animate-pulse rounded-full bg-amber-500" aria-label="Có việc đang chờ" />}
        </button>
      ) : (
        <div className="pointer-events-auto flex items-end">
          <div className="flex flex-col items-center gap-1 rounded-r-2xl border border-l-0 border-line bg-white/95 p-1.5 shadow-lg backdrop-blur">
            {items.map((it) => {
              const on = it.id === active;
              const Icon = it.icon;
              return (
                <button key={it.id} type="button" onClick={() => onSelect(it.id)} aria-current={on ? 'page' : undefined} aria-label={it.bottom}
                  className={`relative flex h-14 w-14 flex-col items-center justify-center gap-0.5 rounded-xl transition active:scale-90 ${on ? 'bg-navy-900 text-white shadow-sm' : 'text-ink-muted hover:bg-canvas'}`}>
                  <Icon className={`h-5 w-5 ${on ? 'stroke-[2.5]' : ''}`} />
                  <span className="w-full truncate px-0.5 text-center text-[9.5px] font-bold leading-tight">{it.bottom}</span>
                  {(it.badge || 0) > 0 && (
                    <span className={`absolute -right-1 -top-1 flex h-[17px] min-w-[17px] items-center justify-center rounded-full border-2 border-white px-1 font-mono text-[10px] font-bold leading-none text-white ${it.urgent ? 'animate-pulse bg-amber-500' : 'bg-navy-700'}`}>
                      {it.badge! > 99 ? '99+' : it.badge}
                    </span>
                  )}
                </button>
              );
            })}
            <button type="button" onClick={toggle} aria-label="Ẩn thanh bộ phận" className="flex h-7 w-14 items-center justify-center rounded-lg text-ink-muted hover:bg-canvas">
              <ChevronLeft className="h-4 w-4" strokeWidth={3} />
            </button>
          </div>
        </div>
      )}
    </nav>
  );
};
// Dải tab con của 1 bộ phận (VD Giám định: Hạ vỏ / Cấp vỏ · Nhập tàu · Xuất tàu) — dính dưới header, chỉ điện thoại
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
