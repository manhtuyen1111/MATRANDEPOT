import React, { useState } from 'react';
import { Check, Minus, Plus } from 'lucide-react';
import {
  componentsFor, composeDescription, damagesFor, dimensionText, dimensionTips, eeirTypeOf, locationKey, methodsFor, ranked,
  type StepValue, type SurveyCatalog,
} from '../services/damageSteps';

// ============================================================================
// DEC-209: NHẬP CHỖ HƯ "CHẠM TỪNG BƯỚC" (giao diện lấy từ app giám định) — mã từ CODE CEDEX của hãng.
//   Mỗi lúc CHỈ HIỆN 1 BƯỚC; chọn xong → thu gọn, sang bước kế. Thanh 1–5: xong tô xanh + mã đã chọn, chạm để sửa lại.
//   ① Bộ phận → ② Mã hư hỏng (* — tự gán loại hư eEIR) → ③ PP sửa chữa → ④ Kích thước (cm) → ⑤ Số lượng → tự ghép Mô tả.
// Chỉ là giao diện — kiểm tra khi lưu ở services/inspectionSurvey.ts.
// ============================================================================
const TOP = 6;
const STEPS = ['Bộ phận', 'Mã hư hỏng', 'PP sửa chữa', 'Kích thước (cm)', 'Số lượng'] as const;
const SHORT = ['Bộ phận', 'Mã hư', 'PP sửa', 'K.thước', 'SL'];
type Step = 0 | 1 | 2 | 3 | 4;

const chip = (on: boolean) =>
  `h-10 shrink-0 rounded-lg border px-3 text-xs font-semibold ${on ? 'border-navy-900 bg-navy-900 text-white' : 'border-line-strong bg-white text-ink active:bg-canvas'}`;
const skipBtn = 'h-10 shrink-0 rounded-lg px-3 text-xs font-semibold text-ink-muted underline-offset-2 active:underline';

export type StepPatch = StepValue & { damageType?: number; description?: string };

export const DamageSteps: React.FC<{
  catalog: SurveyCatalog;
  location: string;
  rows?: string[]; // các hàng đã chạm trên lưới (vị trí hàng X)
  value: StepValue;
  onChange: (patch: StepPatch) => void;
}> = ({ catalog, location, rows = [], value: v, onChange }) => {
  const started = Boolean(v.damageCode);
  const [done, setDone] = useState<boolean[]>(() => (started ? [true, true, true, true, true] : [false, false, false, false, false]));
  const [step, setStep] = useState<Step | null>(() => (started ? null : 0));
  const [all, setAll] = useState(false);
  const [dim, setDim] = useState(() => { const [a = '', b = ''] = (v.dimension || '').split('X'); return { a, b }; });
  const { side, row } = locationKey(location);

  const write = (patch: Partial<StepValue> & { damageType?: number }) => {
    const next = { ...v, ...patch };
    onChange({ ...patch, description: composeDescription(next) });
  };
  const finish = (s: Step) => {
    const d = done.map((x, i) => x || i === s);
    setDone(d);
    setAll(false);
    const next = ([0, 1, 2, 3, 4] as Step[]).find((i) => i > s && !d[i]) ?? ([0, 1, 2, 3, 4] as Step[]).find((i) => !d[i]);
    setStep(next ?? null);
  };
  const open = (s: Step) => { setStep(step === s ? null : s); setAll(false); };

  const ctx = [v.component, side, '*'].filter((c, i, a): c is string => Boolean(c) && a.indexOf(c) === i);
  const partList = ranked(componentsFor(catalog.components, location, rows), (x) => x.code, 'part', [side + row, side]);
  const dmgList = ranked(damagesFor(catalog, v.component), (x) => x.code, 'dmg', ctx);
  const methodList = ranked(methodsFor(catalog, v.component), (x) => x.code, 'repair', ctx);
  const sizes = dimensionTips(v.component, side);
  const qty = v.qty || 0;
  const cut = <T,>(items: T[], sel: (t: T) => boolean) => (all ? items : items.filter((t, i) => i < TOP || sel(t)));
  const More = ({ n, shown }: { n: number; shown: number }) =>
    !all && n > shown ? <button type="button" onClick={() => setAll(true)} className="h-10 shrink-0 rounded-lg border border-dashed border-line-strong px-3 text-sm font-bold text-ink-muted" aria-label="Xem thêm">⋯</button> : null;
  const setDims = (a: string, b: string) => {
    const x = a.replace(/\D/g, '').slice(0, 4);
    const y = b.replace(/\D/g, '').slice(0, 4);
    setDim({ a: x, b: y });
    write({ dimension: dimensionText(x, y) || undefined });
  };
  const summary = [v.component, v.damageCode, v.method, v.dimension, v.qty ? String(v.qty) : ''];
  const codeChip = (c: { code: string; name: string }, on: boolean, onClick: () => void) => (
    <button key={c.code} type="button" aria-pressed={on} className={chip(on)} onClick={onClick}>
      <b className="font-mono">{c.code}</b>{c.name && <span className="ml-1 font-normal opacity-80">{c.name}</span>}
    </button>
  );

  let body: React.ReactNode = null;
  if (step === 0) {
    const shown = cut(partList, (x) => x.code === v.component);
    body = !catalog.components.length ? <p className="text-xs text-ink-muted">Hãng chưa có MÃ BỘ PHẬN — Admin nhập ở Danh mục chung → Sửa chữa → CODE CEDEX.</p>
      : !partList.length ? <p className="text-xs text-ink-muted">{location.length < 4 ? 'Chạm ô vị trí trước.' : `Chưa có mã bộ phận cho mặt ${side}.`}</p>
      : <>
          {shown.map((x) => codeChip(x, v.component === x.code, () => {
            // Mã hư / PP đang chọn không thuộc bộ phận này → bỏ
            const okDmg = !x.damageCodes?.length || !v.damageCode || x.damageCodes.includes(v.damageCode);
            const okMethod = !x.methods?.length || !v.method || x.methods.includes(v.method);
            write({ component: x.code, qty: v.qty || 1, ...(okDmg ? {} : { damageCode: undefined }), ...(okMethod ? {} : { method: undefined }) });
            finish(0);
          }))}
          <More n={partList.length} shown={shown.length} />
        </>;
  } else if (step === 1) {
    const shown = cut(dmgList, (x) => x.code === v.damageCode);
    body = !catalog.damages.length ? <p className="text-xs text-ink-muted">Hãng chưa có MÃ HƯ HỎNG trong CODE CEDEX.</p>
      : <>
          {shown.map((x) => codeChip(x, v.damageCode === x.code, () => { write({ damageCode: x.code, damageType: eeirTypeOf(catalog, x.code) }); finish(1); }))}
          <More n={dmgList.length} shown={shown.length} />
        </>;
  } else if (step === 2) {
    const shown = cut(methodList, (x) => x.code === v.method);
    body = !catalog.methods.length ? <p className="text-xs text-ink-muted">Hãng chưa có MÃ PP SỬA CHỮA trong CODE CEDEX.</p>
      : <>
          {shown.map((x) => codeChip(x, v.method === x.code, () => { write({ method: x.code }); finish(2); }))}
          <More n={methodList.length} shown={shown.length} />
        </>;
  } else if (step === 3) {
    body = <>
      {sizes.map((s) => (
        <button key={s} type="button" aria-pressed={v.dimension === s} className={`${chip(v.dimension === s)} font-mono`}
          onClick={() => { const [a = '', b = ''] = s.split('X'); setDims(a, b); finish(3); }}>{s}</button>
      ))}
      <span className="flex items-center gap-1">
        <input autoFocus value={dim.a} onChange={(e) => setDims(e.target.value, dim.b)} inputMode="numeric" pattern="[0-9]*" placeholder="Dài" aria-label="Dài (cm)" className="h-10 w-16 rounded-lg border border-line-strong bg-white px-2 text-center font-mono" />
        <span className="text-xs font-bold text-ink-muted">x</span>
        <input value={dim.b} onChange={(e) => setDims(dim.a, e.target.value)} inputMode="numeric" pattern="[0-9]*" onKeyDown={(e) => e.key === 'Enter' && finish(3)} placeholder="Rộng" aria-label="Rộng (cm)" className="h-10 w-16 rounded-lg border border-line-strong bg-white px-2 text-center font-mono" />
      </span>
      <button type="button" onClick={() => finish(3)} className={`${chip(false)} ${v.dimension ? 'border-navy-900' : ''}`}>{v.dimension ? 'Xong' : 'Bỏ qua'}</button>
    </>;
  } else if (step === 4) {
    body = <>
      <span className="flex items-center gap-1">
        <button type="button" onClick={() => write({ qty: qty > 1 ? qty - 1 : undefined })} disabled={!qty} aria-label="Giảm" className="grid h-10 w-11 place-items-center rounded-lg border border-line-strong bg-white disabled:opacity-40"><Minus className="h-4 w-4" /></button>
        <span className="w-10 text-center font-mono text-base font-bold" aria-label="Số lượng">{qty || '—'}</span>
        <button type="button" onClick={() => write({ qty: Math.min(qty + 1, 999) })} aria-label="Tăng" className="grid h-10 w-11 place-items-center rounded-lg border border-line-strong bg-white"><Plus className="h-4 w-4" /></button>
      </span>
      <button type="button" onClick={() => finish(4)} className={`${chip(false)} border-navy-900`}>Xong</button>
    </>;
  }

  return (
    <div className="space-y-2" data-testid="damage-steps">
      <div className="grid grid-cols-5 gap-1">
        {STEPS.map((label, i) => {
          const s = i as Step;
          const on = step === s;
          return (
            <button key={label} type="button" onClick={() => open(s)} aria-pressed={on} title={label}
              className={`flex h-9 min-w-0 items-center justify-center gap-1 rounded-lg border px-1 text-[11px] font-bold ${on ? 'border-navy-900 bg-navy-900 text-white' : done[i] ? 'border-success-fg/30 bg-success-bg text-success-fg' : 'border-line bg-white text-ink-muted'}`}>
              {done[i] && !on ? <Check className="h-3 w-3 shrink-0" strokeWidth={3} /> : <span className="shrink-0">{i + 1}</span>}
              <span className={`truncate ${done[i] && summary[i] ? 'font-mono' : ''}`}>{done[i] && summary[i] ? summary[i] : SHORT[i]}</span>
            </button>
          );
        })}
      </div>
      {step !== null && (
        <div className="rounded-xl border border-line bg-canvas/60 p-2.5">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-xs font-bold text-ink">{step + 1}. {STEPS[step]}{step === 1 ? ' *' : ''}</span>
            {(step === 0 || step === 2) && <button type="button" onClick={() => finish(step)} className={skipBtn}>Bỏ qua</button>}
          </div>
          <div className="flex flex-wrap gap-1.5">{body}</div>
        </div>
      )}
    </div>
  );
};
