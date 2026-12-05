import React from 'react';
import { Clock, WifiOff } from 'lucide-react';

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
// THANH TAB ĐÁY THEO BỘ PHẬN (người dùng 2026-12-05): Giám định | Văn phòng | Xe nâng | Vệ sinh | Sửa chữa
//   mỗi bộ phận vai trò được vào = 1 tab (icon + tên + số việc chờ, cam nhấp nháy khi có việc — DEC-075).
//   Bấm tab mở màn đầu của bộ phận; bộ phận nhiều màn thì có dải tab con (MobileSubTabs) ngay dưới header.
// ----------------------------------------------------------------------------
export const MobileTabBar: React.FC<{ items: MobileNavItem[]; active: string; onSelect: (id: string) => void }> = ({ items, active, onSelect }) => {
  if (!items.length) return null;
  return (
    <nav aria-label="Bộ phận" data-testid="mobile-tab-bar"
      className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom,0px)+36px)] z-30 border-t border-line bg-white/95 backdrop-blur lg:hidden">
      <div className="mx-auto grid h-14 max-w-lg" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
        {items.map((it) => {
          const on = it.id === active;
          const Icon = it.icon;
          return (
            <button key={it.id} type="button" onClick={() => onSelect(it.id)} aria-current={on ? 'page' : undefined} aria-label={it.bottom}
              className={`relative flex flex-col items-center justify-center gap-0.5 transition-colors active:scale-95 ${on ? 'text-navy-900' : 'text-ink-muted'}`}>
              {on && <span className="absolute inset-x-3 top-0 h-[3px] rounded-b-full bg-navy-900" aria-hidden />}
              <span className="relative">
                <Icon className={`h-[22px] w-[22px] ${on ? 'stroke-[2.5]' : ''}`} />
                {(it.badge || 0) > 0 && (
                  <span className={`absolute -right-3 -top-1.5 flex h-[17px] min-w-[17px] items-center justify-center rounded-full border-2 border-white px-1 font-mono text-[10px] font-bold leading-none text-white ${it.urgent ? 'animate-pulse bg-amber-500' : 'bg-navy-700'}`}>
                    {it.badge! > 99 ? '99+' : it.badge}
                  </span>
                )}
              </span>
              <span className={`w-full truncate px-0.5 text-center text-[10.5px] leading-tight ${on ? 'font-bold' : 'font-semibold'}`}>{it.bottom}</span>
            </button>
          );
        })}
      </div>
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
