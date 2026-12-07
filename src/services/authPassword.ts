// ============================================================================
// ĐĂNG NHẬP — quy tắc dùng chung (DEC-143, DEC-151, DEC-153). Không gọi mạng; dùng được ở cả Demo và database.
// PHẢI khớp supabase/functions/_shared/auth.ts (PASSWORD_SUFFIX, LOGIN_EMAIL_DOMAIN, DEFAULT_PASSWORD).
// ============================================================================

// DEC-151: tên đăng nhập → email nội bộ cho Supabase Auth (không cần email thật)
export const LOGIN_EMAIL_DOMAIN = 'matrandepot.local';
// DEC-143: mật khẩu ban đầu / sau khi Admin đặt lại
export const DEFAULT_PASSWORD = '123456';
// DEC-153: luôn ghép đoạn cố định vào cuối mật khẩu trước khi gửi Supabase (Supabase đòi ≥ 6 ký tự).
// Không phải bí mật. Đổi giá trị này thì mọi mật khẩu cũ không đăng nhập được.
export const PASSWORD_SUFFIX = '::matran';

export const USERNAME_PATTERN = /^[a-z0-9._-]{3,30}$/;

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

export function usernameToEmail(username: string): string {
  return `${normalizeUsername(username)}@${LOGIN_EMAIL_DOMAIN}`;
}

export function toAuthPassword(plain: string): string {
  return `${plain}${PASSWORD_SUFFIX}`;
}

// Bỏ dấu tiếng Việt (đ → d)
export function stripVietnamese(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
}

// DEC-143: tên đăng nhập gợi ý từ họ tên = tên + "." + chữ cái đầu họ và tên đệm ("Lê Văn Tuấn" → tuan.lv); trùng → thêm số
export function suggestUsername(fullName: string, taken: string[]): string {
  const words = stripVietnamese(fullName).toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
  if (words.length === 0) return '';
  const last = words[words.length - 1];
  const initials = words.slice(0, -1).map((w) => w[0]).join('');
  const base = (initials ? `${last}.${initials}` : last).slice(0, 28);
  const used = new Set(taken.map((t) => t.toLowerCase()));
  if (!used.has(base)) return base;
  for (let n = 2; ; n++) if (!used.has(`${base}${n}`)) return `${base}${n}`;
}

// Kiểm tra ô đăng nhập trước khi gửi (thông báo tiếng Việt)
export function validateLoginInput(username: string, password: string): string | null {
  if (!normalizeUsername(username)) return 'Vui lòng nhập TÊN ĐĂNG NHẬP.';
  if (!USERNAME_PATTERN.test(normalizeUsername(username))) return 'Tên đăng nhập 3–30 ký tự: chữ thường không dấu, số, dấu . _ -';
  if (!password) return 'Vui lòng nhập MẬT KHẨU.';
  return null;
}

// DEC-222 (SEC-006, thay "bao nhiêu ký tự cũng được" của DEC-143): mật khẩu mới ≥ 6 ký tự, khác 123456,
// khác mật khẩu hiện tại, nhập lại phải khớp
export const MIN_PASSWORD_LENGTH = 6;
export function validateNewPassword(input: { current: string; next: string; confirm: string }): string | null {
  if (!input.current) return 'Vui lòng nhập MẬT KHẨU HIỆN TẠI.';
  if (!input.next) return 'Vui lòng nhập MẬT KHẨU MỚI.';
  if (input.next.length < MIN_PASSWORD_LENGTH) return `Mật khẩu mới phải có ít nhất ${MIN_PASSWORD_LENGTH} ký tự.`;
  if (input.next === DEFAULT_PASSWORD) return `Không được dùng mật khẩu mặc định ${DEFAULT_PASSWORD}.`;
  if (input.next === input.current) return 'Mật khẩu mới phải khác mật khẩu hiện tại.';
  if (input.next !== input.confirm) return 'Nhập lại mật khẩu mới không khớp.';
  return null;
}

// Nhớ tên đăng nhập trên máy riêng (không bao giờ lưu mật khẩu). Trình duyệt chặn lưu trữ → bỏ qua.
const REMEMBER_KEY = 'matran_remember_username';
export function readRememberedUsername(): string {
  try {
    return globalThis.localStorage?.getItem(REMEMBER_KEY) || '';
  } catch {
    return '';
  }
}
export function writeRememberedUsername(username: string | null): void {
  try {
    if (username) globalThis.localStorage?.setItem(REMEMBER_KEY, normalizeUsername(username));
    else globalThis.localStorage?.removeItem(REMEMBER_KEY);
  } catch {
    // bỏ qua
  }
}

// Môi trường hiển thị dưới màn đăng nhập (để không nhầm bản thử với bản chính thức)
export function environmentLabel(env: string | undefined): string {
  switch ((env || '').toLowerCase()) {
    case 'production':
    case 'prod':
      return 'Chính thức';
    case 'test':
    case 'uat':
    case 'staging':
      return 'Môi trường kiểm thử (UAT) — dữ liệu test, không dùng cho vận hành thật';
    case 'dev':
    case 'development':
      return 'Môi trường phát triển (dev) — dữ liệu test';
    default:
      return 'Môi trường nội bộ (local) — dữ liệu test';
  }
}

// Bản chính thức hay không — bản test hiện nhãn cảnh báo nổi bật
export function isProductionEnv(env: string | undefined): boolean {
  return ['production', 'prod'].includes((env || '').toLowerCase());
}
