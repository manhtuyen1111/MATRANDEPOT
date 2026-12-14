import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, ScanLine, X } from 'lucide-react';
import { ocrWorker } from '../services/containerOcr';

// ============================================================================
// Ô NHẬP SỐ CONTAINER (lấy từ app giám định giamdinhMTD — người dùng 2026-12-05):
//   4 chữ tiếp đầu ngữ (bàn phím chữ + gợi ý) → tự chuyển sang 7 số (bàn phím số). Dấu x xóa để nhập lại.
//   Gợi ý: dùng gần đây trên máy này → hay gặp ở depot (đếm từ số cont đang có trong hệ thống — learnFrom) → danh sách hay gặp.
//   Nút QUÉT (onScan): mở camera đọc số cont (ContainerScanner) — chỉ nhận số đúng chữ số kiểm tra ISO 6346.
// ============================================================================
const COMMON_PREFIXES = [
  'MSKU', 'MRKU', 'MRSU', 'MAEU', 'MSAU', 'MCAU', 'MCRU', 'MNBU', 'MSDU', 'MSFU', 'MSWU', 'MWCU',
  'MMAU', 'MIEU', 'MVIU', 'MWMU', 'SUDU', 'TCLU', 'TGHU', 'TCNU', 'TRHU', 'TEMU', 'TLLU', 'TGBU',
  'GESU', 'CAIU', 'CRXU', 'DFSU', 'FCIU', 'FSCU', 'SEGU', 'BMOU', 'HASU', 'PONU', 'CXRU', 'UETU',
];
const RECENT_KEY = 'matran_recent_prefixes'; // cùng khóa app giám định

const readRecent = (): string[] => {
  try {
    return typeof localStorage === 'undefined' ? [] : JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
  } catch {
    return [];
  }
};

// Gọi sau khi lưu thành công → tiếp đầu ngữ lên đầu gợi ý
export function rememberPrefix(containerNo: string) {
  const p = (containerNo || '').slice(0, 4);
  if (!/^[A-Z]{4}$/.test(p)) return;
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify([p, ...readRecent().filter((x) => x !== p)].slice(0, 12)));
  } catch {
    /* không lưu được → bỏ qua */
  }
}

/** Tiếp đầu ngữ hay gặp: nhiều nhất lên trước */
export function rankPrefixes(containerNos: string[]): string[] {
  const n = new Map<string, number>();
  for (const c of containerNos) {
    const p = (c || '').slice(0, 4);
    if (/^[A-Z]{4}$/.test(p)) n.set(p, (n.get(p) || 0) + 1);
  }
  return [...n.entries()].sort((a, b) => b[1] - a[1]).map(([p]) => p);
}

const uniq = (l: string[]) => [...new Set(l)];
// Chưa gõ → 6 tiếp đầu ngữ hay dùng nhất; gõ 1–3 chữ → tối đa 8 tiếp đầu ngữ khớp
export function suggestPrefixes(typed: string, recent: string[] = [], learned: string[] = []): string[] {
  if (typed.length >= 4) return [];
  const all = uniq([...recent, ...learned, ...COMMON_PREFIXES]);
  return typed ? all.filter((p) => p.startsWith(typed)).slice(0, 8) : uniq([...recent, ...learned, ...COMMON_PREFIXES]).slice(0, 8);
}

// 2026-12-14 (người dùng — Giám định mobile): bấm + → bàn phím CHỮ hiện ngay; đủ 4 chữ → nhảy ô số, bàn phím SỐ hiện ngay.
// Điện thoại (nhất là iPhone) chỉ mở bàn phím khi focus() chạy NGAY TRONG lần chạm. Cửa sổ nhập mở SAU lần chạm
// → nút + gọi primeMobileKeyboard() (focus 1 ô ẩn ngay lúc chạm để bàn phím lên), ô 4 chữ vừa hiện thì nhận focus thay
// (đổi focus giữa 2 ô khi bàn phím đang mở thì trình duyệt giữ bàn phím).
const PROXY_ID = 'kb-proxy-input';
export function primeMobileKeyboard(): void {
  if (typeof document === 'undefined') return;
  let el = document.getElementById(PROXY_ID) as HTMLInputElement | null;
  if (!el) {
    el = document.createElement('input');
    el.id = PROXY_ID;
    el.setAttribute('aria-hidden', 'true');
    el.setAttribute('autocapitalize', 'characters');
    el.tabIndex = -1;
    el.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;font-size:16px;';
    document.body.appendChild(el);
  }
  el.focus({ preventScroll: true });
  setTimeout(() => document.getElementById(PROXY_ID)?.remove(), 8000); // không ô nào nhận (màn tải chậm) → tự dọn
}
const dropProxy = () => { if (typeof document !== 'undefined') document.getElementById(PROXY_ID)?.remove(); };

// Chữ 28px (class input-xl: không bị quy tắc chữ 16px trên điện thoại đè — DEC-116)
const base = 'input-xl h-16 w-full min-w-0 rounded-xl border-2 px-2 text-center font-mono text-[28px] font-bold leading-none tracking-[0.12em] text-ink placeholder:text-ink-muted/30 focus:outline-hidden focus:ring-4 transition-colors';
const cls = (done: boolean) =>
  `${base} ${done ? 'border-success-fg bg-success-bg ring-4 ring-success-fg/20' : 'border-line-strong bg-white focus:border-navy-900 focus:ring-navy-900/15'}`;

export const ContainerNoInput: React.FC<{
  value: string;
  onChange: (v: string) => void;
  autoFocus?: boolean;
  learnFrom?: string[]; // số cont trong hệ thống → học tiếp đầu ngữ hay gặp
  onScan?: () => void;  // có → hiện nút QUÉT SỐ CONT
  label?: string;       // tiêu đề dòng (VD "SỐ CONTAINER") — nút Quét nằm cùng dòng bên phải
}> = ({ value, onChange, autoFocus, learnFrom, onScan, label }) => {
  const prefix = value.slice(0, 4).replace(/[^A-Z]/g, '');
  const digits = value.slice(prefix.length).replace(/\D/g, '');
  const numRef = useRef<HTMLInputElement>(null);
  const preRef = useRef<HTMLInputElement>(null);
  const [recent] = useState(readRecent);
  const learned = useMemo(() => rankPrefixes(learnFrom || []).slice(0, 60), [learnFrom]);
  useEffect(() => {
    // mở bàn phím ngay: đã có 4 chữ → ô 7 số (bàn phím số), chưa có → ô tiếp đầu ngữ
    if (autoFocus) {
      (prefix.length === 4 ? numRef : preRef).current?.focus({ preventScroll: true });
      dropProxy();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoFocus]);
  // Tải sẵn bộ nhận diện khi rảnh → bấm Quét là đọc ngay
  useEffect(() => {
    if (!onScan) return;
    const t = setTimeout(() => void ocrWorker().catch(() => undefined), 1500);
    return () => clearTimeout(t);
  }, [onScan]);

  const setPrefix = (raw: string) => {
    const p = raw.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
    onChange(p + (p.length === 4 ? digits : ''));
    // focus NGAY trong lần gõ / chạm (không setTimeout) → bàn phím số hiện ngay
    if (p.length === 4) numRef.current?.focus({ preventScroll: true });
  };
  const setDigits = (raw: string) => {
    if (prefix.length < 4) { preRef.current?.focus(); return; } // chưa đủ 4 chữ → quay lại ô chữ
    onChange(prefix + raw.replace(/\D/g, '').slice(0, 7));
  };
  const hints = suggestPrefixes(prefix, recent, learned);
  const done = prefix.length === 4 && digits.length === 7;

  return (
    <div className="space-y-2" data-testid="container-no-input">
      {/* 2026-12-06: dòng tiêu đề "SỐ CONTAINER" + nút QUÉT nhỏ bên phải — 2 ô chữ / số giữ nguyên cỡ chữ, chiếm hết chiều ngang */}
      {(label || onScan) && (
        <div className="flex items-center justify-between gap-2">
          {label ? <span className="text-xs font-bold text-ink">{label}</span> : <span />}
          {onScan && (
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={onScan} data-testid="inspector-scan" aria-label="Quét số cont bằng camera" title="Quét số cont bằng camera"
              className="inline-flex h-7 items-center gap-1 rounded-full border border-navy-900 bg-white px-2.5 text-[11px] font-bold text-navy-900 active:bg-navy-50">
              <ScanLine className="h-3.5 w-3.5" /> Quét
            </button>
          )}
        </div>
      )}
      <div className="grid grid-cols-[4fr_6fr] gap-2">
        <input ref={preRef} value={prefix} onChange={(e) => setPrefix(e.target.value)} placeholder="ABCU" data-testid="inspector-cont-no"
          autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false} maxLength={4} inputMode="text" enterKeyHint="next"
          aria-label="4 chữ tiếp đầu ngữ" className={cls(done)} />
        <div className="relative">
          <input ref={numRef} value={digits} onChange={(e) => setDigits(e.target.value)} placeholder="1234567"
            inputMode="numeric" pattern="[0-9]*" autoComplete="off" maxLength={7} enterKeyHint="done" onFocus={() => { if (prefix.length < 4) preRef.current?.focus(); }}
            onKeyDown={(e) => { if (e.key === 'Backspace' && !digits) { e.preventDefault(); onChange(prefix.slice(0, 3)); preRef.current?.focus(); } }}
            aria-label="7 chữ số" className={`${cls(done)} ${prefix.length < 4 ? 'opacity-40' : ''}`} />
          {value && (
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { onChange(''); preRef.current?.focus(); }}
              aria-label="Xóa số container" title="Xóa để nhập lại"
              className="absolute -right-1.5 -top-1.5 grid h-6 w-6 place-items-center rounded-full bg-ink-muted text-white shadow active:bg-ink">
              <X className="h-3.5 w-3.5" strokeWidth={3} />
            </button>
          )}
        </div>
      </div>
      {done && (
        <p className="flex items-center gap-1 text-sm font-semibold text-success-fg">
          <CheckCircle2 className="h-4 w-4" aria-hidden /> Đã nhập đủ số container
        </p>
      )}
      {hints.length > 0 && (
        <div className="grid grid-cols-4 gap-1.5" aria-label="Gợi ý tiếp đầu ngữ">
          {hints.map((p) => (
            <button key={p} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => setPrefix(p)}
              className="h-11 rounded-lg border border-line-strong bg-white font-mono text-base font-bold tracking-wider text-ink active:bg-navy-900 active:text-white">
              {p}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
