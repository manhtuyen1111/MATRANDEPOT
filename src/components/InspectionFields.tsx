import React from 'react';
import type { SurveyCatalog } from '../services/damageSteps';
import {
  CLEANING_ITEM_OPTIONS,
  DAMAGE_QUICK_SUGGESTIONS,
  FieldCleaningItem,
  FieldConditionClass,
} from '../types/depot';
import { normalizeCleaningItems } from '../services/depotOperations';
import { InspectionSurvey } from '../types/depot';
import { surveyCondition, surveyRemarks } from '../services/inspectionSurvey';
import { EeirSurveyFields } from './EeirSurveyFields';

// ============================================================================
// FORM GIÁM ĐỊNH DÙNG CHUNG (UI-02): Trạng thái DAMAGE / AV → Đóng hàng (theo Danh mục hãng tàu — DEC-166) → Vệ sinh → AGE
// Dùng ở Giám định → Hạ vỏ và Giám định → Nhập tàu. Chỉ là giao diện nhập liệu —
// quy tắc bắt buộc vẫn do service kiểm tra (recordGateInFieldStep, inspectVesselImportItem).
// ============================================================================
export interface InspectionValue {
  condition: FieldConditionClass | '';
  damage: string[];      // lỗi chọn nhanh
  damageNote: string;    // ghi chú thêm (phân cách dấu phẩy)
  stuffing: string; // DEC-166: mã theo Danh mục hãng tàu, '' = chưa chọn / hãng không dùng
  cleaning: FieldCleaningItem[];
  year: string;          // AGE — 4 chữ số
}

export const EMPTY_INSPECTION: InspectionValue = { condition: '', damage: [], damageNote: '', stuffing: '', cleaning: [], year: '' };

const QUICK_YEARS = [2001, 2002, 2005, 2008, 2010, 2012, 2015, 2017, 2018, 2019, 2020, 2022];

// Danh sách hư hỏng gửi service (lỗi chọn nhanh + ghi chú thêm)
export function inspectionRemarks(v: InspectionValue): string[] {
  return [...v.damage, ...v.damageNote.split(',').map((s) => s.trim()).filter(Boolean)];
}

export function isInspectionYearValid(year: string): boolean {
  const n = Number(year);
  return /^\d{4}$/.test(year.trim()) && n >= 1980 && n <= new Date().getFullYear() + 1;
}

export function isInspectionDamageValid(v: InspectionValue): boolean {
  return v.condition !== 'DAMAGE' || inspectionRemarks(v).length > 0;
}

// Đã nhập đủ 4 mục bắt buộc (để bật nút tiếp tục) — service vẫn kiểm tra lại khi xác nhận
// DEC-147: W-SURVEY chỉ cần mục 3 Vệ sinh. DEC-166: hãng không dùng phân loại (stuffingOptions rỗng) → không cần mục 2
export function isInspectionComplete(v: InspectionValue, stuffingOptions: string[] = []): boolean {
  if (v.condition === 'W-SURVEY') return v.cleaning.length > 0;
  const stuffingOk = stuffingOptions.length === 0 || stuffingOptions.includes(v.stuffing);
  return Boolean(v.condition && isInspectionDamageValid(v) && stuffingOk && v.cleaning.length > 0 && isInspectionYearValid(v.year));
}

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <div className="space-y-1.5 rounded-lg border border-line bg-white p-3">
    <span className="block text-xs font-bold text-ink">{title}</span>
    {children}
  </div>
);

const choiceCls = (on: boolean, onCls = 'border-navy-900 bg-navy-900 text-white') =>
  `rounded-lg border py-2.5 text-sm font-bold transition ${on ? onCls : 'border-line-strong bg-white text-ink hover:bg-canvas'}`;

export const InspectionFields: React.FC<{
  value: InspectionValue;
  onChange: (v: InspectionValue) => void;
  // true: hiện lần lượt — xong mục trước mới hiện mục sau (Giám định → Hạ vỏ)
  progressive?: boolean;
  // DEC-147: Hạ vỏ có thêm lựa chọn W-SURVEY (LÊN KỆ) — chọn thì chỉ còn mục 3 Vệ sinh
  allowDeferred?: boolean;
  // DEC-147: Giám định bổ sung trên kệ — Vệ sinh đã khai lúc hạ vỏ, không hỏi lại
  hideCleaning?: boolean;
  // DEC-204: GIÁM ĐỊNH SAU — trạng thái W-SURVEY đã chọn ở màn ngoài, ẩn mục 1 (chỉ còn Vệ sinh)
  hideCondition?: boolean;
  // DEC-166: mã Đóng hàng của hãng tàu (stuffingOptions trong services/stuffing.ts); rỗng → ẩn mục 2
  stuffingOptions: string[];
  stuffingInfo?: Record<string, string>; // ý nghĩa từng mã (Danh mục Phân loại) — nút 'Ý nghĩa'
  // DEC-203: hãng MSK — mục 1 ghi tình trạng theo eEIR (Không hư / Hao mòn / Hư bên thứ 3), AV / DAMAGE tự tính
  survey?: { value: InspectionSurvey; onChange: (s: InspectionSurvey) => void; fixedSize?: string; hasDoorPhoto?: boolean; catalog?: SurveyCatalog; hideSize?: boolean; noDamageSlots?: { node: React.ReactNode; count: number } };
  // Như app giám định (2026-12-05): đã chọn GIÁM ĐỊNH TRỰC TIẾP ở màn thông tin → hiện thẳng các nhóm ảnh eEIR, không cần bấm "GIÁM ĐỊNH THEO eEIR"
  surveyDirect?: boolean;
}> = ({ value: v, onChange, progressive, allowDeferred, hideCleaning, hideCondition, stuffingOptions, stuffingInfo, survey, surveyDirect }) => {
  const [showStuffingInfo, setShowStuffingInfo] = React.useState(false);
  const set = (patch: Partial<InspectionValue>) => onChange({ ...v, ...patch });
  const deferred = v.condition === 'W-SURVEY';
  const step1 = Boolean(v.condition && isInspectionDamageValid(v));
  const usesStuffing = stuffingOptions.length > 0;
  const stuffingDone = !usesStuffing || stuffingOptions.includes(v.stuffing);
  const show2 = usesStuffing && !deferred && (!progressive || step1);
  const show3 = !hideCleaning && (deferred || !progressive || (step1 && stuffingDone));
  const show4 = !deferred && (!progressive || (step1 && stuffingDone && (hideCleaning || v.cleaning.length > 0)));
  const choices: FieldConditionClass[] = allowDeferred ? ['AV', 'DAMAGE', 'W-SURVEY'] : ['AV', 'DAMAGE'];

  // DEC-203: cập nhật tình trạng eEIR → trạng thái + remark hư tự tính
  const setSurvey = (s: InspectionSurvey) => {
    survey?.onChange(s);
    set({ condition: surveyCondition(s), damage: surveyRemarks(s), damageNote: '' });
  };

  return (
    <div className="space-y-3">
      {hideCondition ? null : survey && surveyDirect ? (
        <EeirSurveyFields value={survey.value} onChange={setSurvey} fixedSize={survey.fixedSize} hasDoorPhoto={survey.hasDoorPhoto} catalog={survey.catalog} hideSize={survey.hideSize} noDamageSlots={survey.noDamageSlots} />
      ) : survey ? (
        <Section title={allowDeferred ? '1. TÌNH TRẠNG (eEIR Maersk) / GIÁM ĐỊNH SAU *' : '1. TÌNH TRẠNG (eEIR Maersk) *'}>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              data-testid="condition-eeir"
              onClick={() => setSurvey(survey.value)}
              className={`${allowDeferred ? '' : 'col-span-2 '}${choiceCls(Boolean(v.condition) && !deferred)}`}
            >
              GIÁM ĐỊNH THEO eEIR
            </button>
            {allowDeferred && (
              <button
                type="button"
                data-testid="condition-deferred"
                onClick={() => set({ condition: 'W-SURVEY', damage: [], damageNote: '', stuffing: '', year: '' })}
                className={choiceCls(deferred, 'border-amber-500 bg-amber-500 text-ink')}
              >
                GIÁM ĐỊNH SAU (LÊN KỆ)
              </button>
            )}
          </div>
          {deferred && (
            <p className="mt-1 text-xs text-ink-muted">Chưa giám định được ngay — chỉ chọn Vệ sinh rồi gửi. Xe nâng hạ cont lên kệ; Giám định bổ sung sau.</p>
          )}
          {v.condition && !deferred && <EeirSurveyFields value={survey.value} onChange={setSurvey} fixedSize={survey.fixedSize} hasDoorPhoto={survey.hasDoorPhoto} catalog={survey.catalog} hideSize={survey.hideSize} noDamageSlots={survey.noDamageSlots} />}
        </Section>
      ) : (
      <Section title={allowDeferred ? '1. TRẠNG THÁI : DAMAGE / AV / GIÁM ĐỊNH SAU *' : '1. TRẠNG THÁI : DAMAGE / AV *'}>
        <div className="grid grid-cols-2 gap-2">
          {choices.map((cls) => (
            <button
              key={cls}
              type="button"
              data-testid={cls === 'W-SURVEY' ? 'condition-deferred' : undefined}
              onClick={() => set(cls === 'W-SURVEY' ? { condition: cls, damage: [], damageNote: '', stuffing: '', year: '' } : { condition: cls })}
              className={`${cls === 'W-SURVEY' ? 'col-span-2 ' : ''}${choiceCls(
                v.condition === cls,
                cls === 'DAMAGE' ? 'border-danger-fg bg-danger-fg text-white' : cls === 'AV' ? 'border-success-fg bg-success-fg text-white' : 'border-amber-500 bg-amber-500 text-ink'
              )}`}
            >
              {cls === 'W-SURVEY' ? 'W-SURVEY (LÊN KỆ)' : cls}
            </button>
          ))}
        </div>
        {deferred && (
          <p className="mt-1 text-xs text-ink-muted">Chưa giám định được ngay — chỉ chọn Vệ sinh rồi gửi. Xe nâng hạ cont lên kệ; Giám định bổ sung trạng thái, đóng hàng, AGE sau.</p>
        )}
        {v.condition === 'DAMAGE' && (
          <div className="mt-2 space-y-2 rounded-lg border border-danger-fg/30 bg-danger-bg p-2.5">
            <p className="text-xs font-semibold text-danger-fg">Chọn lỗi hư hỏng hoặc nhập ghi chú *:</p>
            <div className="flex flex-wrap gap-1.5">
              {DAMAGE_QUICK_SUGGESTIONS.map((d) => {
                const on = v.damage.includes(d);
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => set({ damage: on ? v.damage.filter((x) => x !== d) : [...v.damage, d] })}
                    className={`rounded border px-2 py-1 text-xs font-medium ${on ? 'border-danger-fg bg-danger-fg text-white' : 'border-line-strong bg-white text-ink'}`}
                  >
                    {d}
                  </button>
                );
              })}
            </div>
            <input
              type="text"
              value={v.damageNote}
              onChange={(e) => set({ damageNote: e.target.value })}
              placeholder="Ghi chú thêm hư hỏng..."
              className="w-full rounded border border-line-strong bg-white px-2.5 py-1.5 text-xs"
            />
          </div>
        )}
      </Section>
      )}

      {show2 && (
        <Section title="2. PHÂN LOẠI ĐÓNG HÀNG *">
          {stuffingInfo && Object.keys(stuffingInfo).length > 0 && (
            <div className="-mt-1 mb-1">
              <button type="button" onClick={() => setShowStuffingInfo((x) => !x)} aria-expanded={showStuffingInfo} className="inline-flex items-center gap-1 rounded-full border border-line-strong px-2 py-0.5 text-[11px] font-semibold text-navy-700">
                ⓘ {showStuffingInfo ? 'Ẩn ý nghĩa' : 'Ý nghĩa ' + stuffingOptions.join(' / ')}
              </button>
              {showStuffingInfo && (
                <dl className="mt-2 space-y-1.5 rounded-lg bg-canvas p-2.5 text-[11px] leading-snug" data-testid="stuffing-info">
                  {stuffingOptions.map((s) => stuffingInfo[s] ? <div key={s} className="flex gap-2"><dt className="w-5 shrink-0 font-mono font-black text-ink">{s}</dt><dd className="text-ink-muted">{stuffingInfo[s]}</dd></div> : null)}
                </dl>
              )}
            </div>
          )}
          <div className={`grid gap-2 ${stuffingOptions.length >= 5 ? 'grid-cols-5' : 'grid-cols-3'}`}>
            {stuffingOptions.map((s) => (
              <button key={s} type="button" onClick={() => set({ stuffing: s })} className={choiceCls(v.stuffing === s)}>
                {s}
              </button>
            ))}
          </div>
        </Section>
      )}

      {show3 && (
        <Section title="3. TÌNH TRẠNG VỆ SINH (chọn 1 hoặc nhiều phương án) *">
          <CleaningPicker value={v.cleaning} onChange={(cleaning) => set({ cleaning })} />
        </Section>
      )}

      {show4 && (
        <Section title="4. AGE (Năm sản xuất cont: 2001, 2002...) *">
          <input
            type="number"
            inputMode="numeric"
            min={1980}
            value={v.year}
            onChange={(e) => set({ year: e.target.value })}
            placeholder="Chọn nhanh bên dưới hoặc nhập 4 chữ số..."
            className="w-full rounded-lg border border-line-strong px-3 py-2 font-mono text-sm font-bold text-ink"
          />
          <div className="grid grid-cols-6 gap-1">
            {QUICK_YEARS.map((yr) => (
              <button
                key={yr}
                type="button"
                onClick={() => set({ year: String(yr) })}
                className={`rounded border py-1.5 font-mono text-xs font-semibold ${
                  Number(v.year) === yr ? 'border-navy-900 bg-navy-900 text-white' : 'border-line bg-canvas text-ink'
                }`}
              >
                {yr}
              </button>
            ))}
          </div>
        </Section>
      )}
    </div>
  );
};

// TÌNH TRẠNG VỆ SINH (chọn 1 hoặc nhiều; KHÔNG VỆ SINH loại trừ mục khác) — dùng chung form giám định + GIÁM ĐỊNH SAU (DEC-235)
export const CleaningPicker: React.FC<{ value: FieldCleaningItem[]; onChange: (v: FieldCleaningItem[]) => void }> = ({ value, onChange }) => {
  const toggle = (item: FieldCleaningItem) => {
    if (item === 'KHÔNG VỆ SINH') return onChange(['KHÔNG VỆ SINH']);
    const rest = value.filter((x) => x !== 'KHÔNG VỆ SINH');
    onChange(rest.includes(item) ? rest.filter((x) => x !== item) : (normalizeCleaningItems([...rest, item]) as FieldCleaningItem[]));
  };
  return (
    <div className="grid grid-cols-2 gap-1.5" data-testid="cleaning-picker">
      {CLEANING_ITEM_OPTIONS.map((item) => {
        const on = value.includes(item);
        return (
          <button
            key={item}
            type="button"
            onClick={() => toggle(item)}
            className={`flex items-center justify-between rounded-lg border px-2.5 py-2 text-left text-xs font-semibold transition ${
              on ? 'border-navy-900 bg-navy-50 text-navy-900' : 'border-line-strong bg-white text-ink hover:bg-canvas'
            }`}
          >
            <span>{item}</span>
            {on && <span className="font-bold text-navy-700">✓</span>}
          </button>
        );
      })}
    </div>
  );
};
