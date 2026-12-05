import React, { useState } from 'react';
import { ArrowRight, Compass, Container as ContainerIcon, Eye, EyeOff, KeyRound, Loader2, Lock, LogOut, ShieldCheck, User as UserIcon } from 'lucide-react';
import { Feedback, inputCls, labelCls, primaryBtn, secondaryBtn } from '../../components/shared';
import { DEFAULT_PASSWORD, environmentLabel, isProductionEnv, readRememberedUsername, writeRememberedUsername } from '../../services/authPassword';

// ============================================================================
// MÀN ĐĂNG NHẬP + ĐỔI MẬT KHẨU (DEC-143, DEC-151, DEC-153) — chỉ dùng ở chế độ database.
// Bố cục chia đôi (máy tính): trái navy tên MATRAN DEPOT + khối container; phải ô đăng nhập. Điện thoại: chỉ ô đăng nhập.
// Giao diện chỉ gọi hàm được truyền vào (session.ts); quy tắc mật khẩu ở authPassword.ts.
// ============================================================================

// Khối container — giống ảnh bìa design system (docs/design/components/Cover)
const BrandPanel: React.FC = () => (
  <div className="relative hidden flex-1 flex-col justify-end overflow-hidden bg-navy-900 p-10 text-white lg:flex" aria-hidden="true">
    <svg viewBox="0 0 480 288" className="absolute right-0 top-10 w-[78%] max-w-[560px]">
      <rect x="40" y="24" width="180" height="64" rx="4" className="fill-navy-50/15" />
      <rect x="228" y="24" width="280" height="64" rx="4" className="fill-navy-700" />
      <rect x="0" y="96" width="340" height="64" rx="4" className="fill-navy-700/70" />
      <rect x="348" y="96" width="88" height="64" rx="4" className="fill-accent" />
      <rect x="444" y="96" width="60" height="64" rx="4" className="fill-navy-50/15" />
      <rect x="96" y="168" width="200" height="96" rx="4" className="fill-navy-700" />
      <rect x="304" y="168" width="200" height="96" rx="4" className="fill-navy-50/10" />
    </svg>
    <div className="relative max-w-md">
      <p className="text-6xl font-bold leading-[0.95] tracking-tight">MATRAN<br />DEPOT</p>
      <p className="mt-4 text-sm font-semibold tracking-wide text-white/85">Nền tảng quản lý vận hành depot container rỗng</p>
      <p className="mt-1 text-xs text-white/60">Giám định · Văn phòng · Xe nâng · Thanh toán — đồng bộ theo thời gian thực</p>
    </div>
  </div>
);

const PasswordInput: React.FC<{
  id: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete: string;
  icon?: boolean; // ô khóa ở đầu (màn đăng nhập kiểu MNR-V3)
}> = ({ id, value, onChange, autoComplete, icon }) => {
  const [show, setShow] = useState(false);
  return (
    <span className="relative block">
      {icon && <Lock className="pointer-events-none absolute left-3 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-ink-muted" />}
      <input id={id} type={show ? 'text' : 'password'} value={value} onChange={(e) => onChange(e.target.value)} autoComplete={autoComplete} placeholder={icon ? '••••••••' : undefined} className={`${inputCls} pr-10 ${icon ? 'py-3 pl-10' : ''}`} />
      <button
        type="button"
        onClick={() => setShow(!show)}
        aria-label={show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
        className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-ink-muted hover:text-ink"
      >
        {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </span>
  );
};

const Shell: React.FC<{ children: React.ReactNode; env?: string }> = ({ children, env }) => (
  <div className="flex min-h-screen bg-canvas">
    <BrandPanel />
    <div className="flex min-h-[100dvh] w-full flex-col lg:min-h-0 lg:w-[480px] lg:shrink-0">
      <div className="flex flex-1 flex-col items-center justify-center px-4 py-8 sm:px-8">
        {/* Điện thoại (theo app MNR-V3, 2026-12-05): logo khối navy + tên hệ thống ở giữa, form trong thẻ */}
        <div className="mb-6 flex flex-col items-center text-center lg:hidden" data-testid="login-brand">
          <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-navy-900 text-white shadow-[0_8px_32px_rgba(11,37,69,0.16)]">
            <ContainerIcon className="h-8 w-8" />
          </div>
          <p className="text-2xl font-extrabold tracking-tight text-ink">
            MATRAN <span className="text-navy-700">DEPOT</span>
          </p>
          <p className="mt-1 text-xs font-semibold uppercase tracking-[0.2em] text-ink-muted">Quản lý bãi container rỗng</p>
        </div>
        <div className="w-full max-w-sm rounded-xl border border-line bg-white p-5 sm:p-6 lg:border-0 lg:bg-transparent lg:p-0">{children}</div>
      </div>
      <div className="space-y-1.5 px-4 pb-4 text-center" style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom, 0px))' }}>
        {/* Bản test: nhãn vàng nổi bật để không nhầm với bản chính thức */}
        <p
          className={`text-xs ${isProductionEnv(env) ? 'text-ink-muted' : 'mx-auto inline-block rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1 font-semibold text-amber-900'}`}
          data-testid="login-env"
        >
          {environmentLabel(env)}
        </p>
        <p className="select-none text-[10px] font-semibold uppercase tracking-[0.18em] text-ink-muted/70">
          By <span className="text-navy-900">MT</span> · All rights reserved
        </p>
      </div>
    </div>
  </div>
);

export const LoginScreen: React.FC<{
  onSignIn: (username: string, password: string) => Promise<void>;
  env?: string;
  initialError?: string | null;
}> = ({ onSignIn, env, initialError = null }) => {
  const remembered = readRememberedUsername();
  const [username, setUsername] = useState(remembered);
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(Boolean(remembered));
  const [error, setError] = useState<string | null>(initialError);
  const [busy, setBusy] = useState(false);
  return (
    <Shell env={env}>
      <form
        data-testid="login-screen"
        className="space-y-5"
        onSubmit={async (e) => {
          e.preventDefault();
          setError(null);
          setBusy(true);
          try {
            await onSignIn(username, password);
            writeRememberedUsername(remember ? username : null);
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Đăng nhập thất bại.');
            setPassword('');
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="border-b border-line pb-3">
          <h1 className="flex items-center gap-2 text-base font-bold tracking-tight text-ink">
            <Compass className="h-4 w-4 text-accent" />
            Đăng nhập tài khoản
          </h1>
          <p className="mt-0.5 text-xs text-ink-muted">Dùng tài khoản Admin đã cấp cho bạn.</p>
        </div>
        {error && (
          <div role="alert" className="flex items-center gap-2 rounded-lg bg-danger-bg p-3 text-xs font-semibold text-danger-fg">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span className="flex-1">{error}</span>
          </div>
        )}
        <label className="block" htmlFor="login-username">
          <span className={labelCls}>Tài khoản</span>
          <span className="relative block">
            <UserIcon className="pointer-events-none absolute left-3 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-ink-muted" />
            <input
              id="login-username"
              value={username}
              onChange={(e) => setUsername(e.target.value.replace(/\s/g, '').toLowerCase())}
              autoCapitalize="none"
              autoCorrect="off"
              autoComplete="username"
              placeholder="Nhập tên đăng nhập (VD: tuan.lv)"
              className={`${inputCls} py-3 pl-10 font-mono font-semibold`}
            />
          </span>
        </label>
        <label className="block" htmlFor="login-password">
          <span className={labelCls}>Mật khẩu</span>
          <PasswordInput id="login-password" value={password} onChange={setPassword} autoComplete="current-password" icon />
        </label>
        <label className="flex items-center gap-2 text-sm text-ink">
          <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="h-4 w-4 accent-navy-900" data-testid="remember-username" />
          Nhớ tên đăng nhập trên máy này
        </label>
        <button type="submit" disabled={busy} className={`${primaryBtn} h-12 w-full text-base`}>
          {busy ? <Loader2 className="h-5 w-5 animate-spin" aria-label="Đang đăng nhập…" /> : <>Đăng nhập <ArrowRight className="h-4 w-4" /></>}
        </button>
        <p className="text-center text-xs text-ink-muted">Quên mật khẩu? Liên hệ Admin để được đặt lại.</p>
      </form>
    </Shell>
  );
};

// Bắt buộc ở lần đăng nhập đầu / sau khi Admin đặt lại (forced), hoặc tự đổi từ header
export const ChangePasswordScreen: React.FC<{
  fullName: string;
  username: string;
  forced?: boolean;
  env?: string;
  onSubmit: (input: { current: string; next: string; confirm: string }) => Promise<void>;
  onCancel?: () => void;
  onSignOut?: () => void;
}> = ({ fullName, username, forced, env, onSubmit, onCancel, onSignOut }) => {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const form = (
    <form
      data-testid="change-password-screen"
      className="space-y-5"
      onSubmit={async (e) => {
        e.preventDefault();
        setError(null);
        setBusy(true);
        try {
          await onSubmit({ current, next, confirm });
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Đổi mật khẩu thất bại.');
        } finally {
          setBusy(false);
        }
      }}
    >
      <div>
        <p className="text-sm text-ink-muted">{fullName} · <span className="font-mono">{username}</span></p>
        <h1 className="text-2xl font-semibold text-ink">Đổi mật khẩu</h1>
        {forced && (
          <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
            Lần đăng nhập đầu tiên (hoặc Admin vừa đặt lại): bạn cần đổi mật khẩu trước khi làm việc.
          </p>
        )}
      </div>
      <Feedback error={error} success={null} onClose={() => setError(null)} />
      <label className="block" htmlFor="pw-current">
        <span className={labelCls}>Mật khẩu hiện tại{forced ? ` (mặc định ${DEFAULT_PASSWORD})` : ''}</span>
        <PasswordInput id="pw-current" value={current} onChange={setCurrent} autoComplete="current-password" />
      </label>
      <label className="block" htmlFor="pw-next">
        <span className={labelCls}>Mật khẩu mới</span>
        <PasswordInput id="pw-next" value={next} onChange={setNext} autoComplete="new-password" />
      </label>
      <label className="block" htmlFor="pw-confirm">
        <span className={labelCls}>Nhập lại mật khẩu mới</span>
        <PasswordInput id="pw-confirm" value={confirm} onChange={setConfirm} autoComplete="new-password" />
      </label>
      <p className="text-xs text-ink-muted">Bao nhiêu ký tự cũng được, nhưng không dùng {DEFAULT_PASSWORD}.</p>
      <button type="submit" disabled={busy} className={`${primaryBtn} h-12 w-full text-base`}>
        <KeyRound className="h-4 w-4" />
        {busy ? 'Đang lưu…' : 'Lưu mật khẩu mới'}
      </button>
      {forced ? (
        <button type="button" onClick={onSignOut} className={`${secondaryBtn} w-full`}>
          <LogOut className="h-4 w-4" />
          Đăng xuất
        </button>
      ) : (
        <button type="button" onClick={onCancel} className={`${secondaryBtn} w-full`}>Hủy</button>
      )}
    </form>
  );
  if (forced) return <Shell env={env}>{form}</Shell>;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-900/40 p-4" role="dialog" aria-modal="true">
      <div className="w-full max-w-sm rounded-xl border border-line bg-surface p-6 shadow-[0_8px_32px_rgba(11,37,69,0.16)]">{form}</div>
    </div>
  );
};
