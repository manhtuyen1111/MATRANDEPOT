import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Camera, Plus, X } from 'lucide-react';
import { EEIR_DAMAGE_SIDES, EEIR_DAMAGE_SOURCES, EEIR_DAMAGE_TYPES, EeirDamageSide, InspectionDamageItem, InspectionSurvey } from '../types/depot';
import {
  DAMAGE_NOTE_MAX,
  DAMAGE_PHOTO_MAX,
  damageItemProblem,
  damageSideLabel,
  cedexGrid,
  cedexLocation,
  ContainerLength,
  SURVEY_SIZES,
  surveyLength,
  damageTypeLabel,
  DEFAULT_DAMAGE_SOURCE,
  DEFAULT_DAMAGE_TYPE,
  fixedDamageLocation,
  NO_DAMAGE_PHOTO_MAX,
  surveyCondition,
  WEAR_TEAR_PHOTO_MAX,
} from '../services/inspectionSurvey';
import { PhotoCamera, Thumb } from './PhotoCamera';
import { PhotoViewer } from './PhotoViewer';
import { DamageSteps } from './DamageSteps';
import { hasSurveyCatalog, rememberChoice, type SurveyCatalog } from '../services/damageSteps';
import { inputCls, labelCls, primaryBtn, secondaryBtn } from './shared';

// ============================================================================
// DEC-203: TÌNH TRẠNG / HƯ HỎNG theo app eEIR Maersk (User Guide v3.3 trang 16–18) — dùng ở Giám định (cont MSK).
//   1 KHÔNG HƯ (ảnh) • 2 HAO MÒN (ảnh) • 3 HƯ DO BÊN THỨ 3 / XẾP DỠ: 7 mặt, mỗi chỗ hư = CEDEX + loại + bên gây hư + 1–5 ảnh (DEC-208).
// Chỉ là giao diện nhập — kiểm tra ở services/inspectionSurvey.ts (validateSurvey khi lưu).
// ============================================================================

// Lưới ảnh đã chụp: ảnh thu nhỏ (nhẹ RAM), bấm ảnh → xem to, vuốt xem ảnh khác, xóa để chụp lại (PhotoViewer)
export const PhotoThumbs: React.FC<{ photos: string[]; alt: string; onRemove: (i: number) => void; cols?: string }> = ({ photos, alt, onRemove, cols = 'grid-cols-5' }) => {
  const [view, setView] = useState<number | null>(null);
  return photos.length ? (
    <div className={`grid ${cols} gap-1.5`}>
      {view !== null && <PhotoViewer photos={photos} start={view} title={alt} onClose={() => setView(null)} onRemove={onRemove} />}
      {photos.map((p, i) => (
        <div key={i} className="relative aspect-square overflow-hidden rounded border border-line bg-canvas">
          <button type="button" onClick={() => setView(i)} className="block h-full w-full" aria-label={`Xem to ${alt} ${i + 1}`}>
            <Thumb src={p} alt={`${alt} ${i + 1}`} className="h-full w-full object-cover" />
          </button>
          <button type="button" onClick={() => onRemove(i)} aria-label={`Xóa ${alt} ${i + 1}`} className="absolute right-0.5 top-0.5 rounded-full bg-black/60 p-0.5 text-white">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  ) : null;
};
const Thumbs = PhotoThumbs;

// Màn CHI TIẾT HƯ phủ toàn màn hình: thanh trên + chân (nút LƯU) cố định, chỉ phần giữa cuộn; trang phía sau không cuộn theo
const DamageSheet: React.FC<{ title: string; onClose: () => void; footer: React.ReactNode; children: React.ReactNode }> = ({ title, onClose, footer, children }) => {
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);
  return (
    <div className="fixed inset-0 z-[90] flex h-[100dvh] flex-col bg-surface" role="dialog" aria-modal="true" aria-label={`Chi tiết hư ${title}`}>
      <div className="flex shrink-0 items-center gap-2 border-b border-line bg-navy-900 px-3 pb-2 text-white" style={{ paddingTop: 'max(0.5rem, env(safe-area-inset-top, 0px))' }}>
        <button type="button" onClick={onClose} aria-label="Đóng" className="inline-flex h-9 w-9 items-center justify-center rounded-lg hover:bg-white/10"><X className="h-5 w-5" /></button>
        <span className="text-base font-bold">Chi tiết hư · {title}</span>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3">
        <div className="mx-auto w-full max-w-lg">{children}</div>
      </div>
      <div className="shrink-0 border-t border-line bg-surface px-4 pt-3" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom, 0px))' }}>
        <div className="mx-auto w-full max-w-lg">{footer}</div>
      </div>
    </div>
  );
};

const Group: React.FC<{ title: string; count?: string; children: React.ReactNode; testId?: string }> = ({ title, count, children, testId }) => (
  <div className="space-y-2 rounded-lg border border-line bg-white p-3" data-testid={testId}>
    <div className="flex items-center justify-between">
      <span className="text-xs font-bold text-ink">{title}</span>
      {count && <span className="font-mono text-[11px] text-ink-muted">{count}</span>}
    </div>
    {children}
  </div>
);

// SƠ ĐỒ LƯỚI VỊ TRÍ (như app eEIR): chạm ô để chọn / bỏ — mã CEDEX tự tính (cedexLocation, services/inspectionSurvey.ts).
//   Vách / nóc / đáy / sàn: số ô theo SIZE CONT Giám định chọn trước (20' → 5 ô, 40' / 45' → 10 ô).
export const CedexGridPicker: React.FC<{ side: EeirDamageSide; location: string; length?: ContainerLength; onChange: (location: string, rows: string[]) => void }> = ({
  side,
  location,
  length = '40',
  onChange,
}) => {
  const [cells, setCells] = useState<string[]>([]); // "hàng:cột"
  const grid = cedexGrid(side, length);
  if (!grid) return null;
  const toggle = (row: string, col: number) => {
    const key = `${row}:${col}`;
    const next = cells.includes(key) ? cells.filter((c) => c !== key) : [...cells, key];
    setCells(next);
    const rows = [...new Set(next.map((c) => c.split(':')[0]))];
    onChange(cedexLocation(side, next.map((c) => c.split(':')[0]), next.map((c) => Number(c.split(':')[1]))) || side, rows);
  };
  const doorCols = side === 'D' || side === 'F';
  const colTemplate = doorCols ? '1fr 3fr 3fr 1fr' : `repeat(${grid.cols}, minmax(0, 1fr))`;
  return (
    <div className="space-y-1.5" data-testid="cedex-grid">
      <div className="grid gap-px border border-ink bg-ink" style={{ gridTemplateColumns: colTemplate }}>
        {grid.rows.map((r) =>
          Array.from({ length: grid.cols }, (_, i) => {
            // Mặt trước F: đứng ngoài nhìn vào → cột ngược với cửa: trái→phải 4-3-2-1 (người dùng 2026-12-01, app giám định)
            const col = side === 'F' ? grid.cols - i : i + 1;
            const on = cells.includes(`${r.code}:${col}`);
            return (
              <button
                key={`${r.code}${col}`}
                type="button"
                onClick={() => toggle(r.code, col)}
                aria-label={`Ô ${r.code}${col % 10}`}
                aria-pressed={on}
                className={`${r.thin ? 'h-5' : 'h-11'} text-[9px] font-mono ${on ? 'bg-accent text-white' : 'bg-white text-ink-muted'}`}
              >
                {r.thin ? '' : `${r.code}${col % 10}`}
              </button>
            );
          })
        )}
      </div>
      <div className="rounded-lg border border-line bg-canvas px-3 py-2">
        <span className={labelCls}>Vị trí hư *</span>
        <span className="font-mono text-sm font-bold" data-testid="cedex-location">{location.length === 4 ? location : 'Chạm ô trên sơ đồ'}</span>
      </div>
    </div>
  );
};

type CameraTarget = 'NO_DAMAGE' | 'WEAR_TEAR' | 'DAMAGE' | null;
// Như app eEIR: mặc định Bẩn (Dirty) + Khách hàng; mặt E / I / N / X vị trí cố định <mặt>XXX
const emptyDamage = (side: EeirDamageSide): InspectionDamageItem => ({
  id: '', side, location: fixedDamageLocation(side) || side, damageType: DEFAULT_DAMAGE_TYPE, source: DEFAULT_DAMAGE_SOURCE, description: '', photos: [],
});

export const EeirSurveyFields: React.FC<{
  value: InspectionSurvey;
  onChange: (s: InspectionSurvey) => void;
  hasDoorPhoto?: boolean; // ảnh cửa cont đã chụp ở bước 1 → tính vào nhóm KHÔNG HƯ (Nhập tàu: không có — DEC-156)
  fixedSize?: string;     // Nhập tàu: size theo danh sách tàu — không cho chọn
  hideSize?: boolean;     // Size đã chọn ở màn thông tin (Giám định Hạ vỏ) → không hiện lại
  catalog?: SurveyCatalog; // DEC-209: CODE CEDEX của hãng (surveyCatalogOf) — có MÃ HƯ HỎNG → nhập chỗ hư 5 bước
  noDamageSlots?: { node: React.ReactNode; count: number }; // DEC-214: 4 ô ảnh bắt buộc (Hạ vỏ) đặt đầu nhóm 1. KHÔNG HƯ
}> = ({ value: v, onChange, hasDoorPhoto = true, fixedSize, catalog, hideSize, noDamageSlots }) => {
  const [camera, setCamera] = useState<CameraTarget>(null);
  const [draft, setDraft] = useState<InspectionDamageItem | null>(null);
  const [viewDamage, setViewDamage] = useState<number | null>(null);
  const noDamageMax = NO_DAMAGE_PHOTO_MAX - (hasDoorPhoto ? 1 : 0);
  const [pickRows, setPickRows] = useState<string[]>([]); // các hàng đã chạm trên lưới (vị trí X) → lọc bộ phận
  const useSteps = hasSurveyCatalog(catalog); // DEC-209: hãng có danh mục CODE CEDEX → nhập 5 bước
  const problem = draft ? damageItemProblem(draft) || (useSteps && !draft.damageCode ? 'Chọn MÃ HƯ HỎNG (bước 2).' : null) : null;
  const condition = surveyCondition(v);

  const saveDraft = () => {
    if (!draft || problem) return;
    const item = { ...draft, location: draft.location.toUpperCase(), id: draft.id || `dmg-${Date.now()}` };
    if (useSteps) rememberChoice(item.location, item);
    onChange({ ...v, damages: draft.id ? v.damages.map((d) => (d.id === draft.id ? item : d)) : [...v.damages, item] });
    setDraft(null);
  };

  return (
    <div className="space-y-2.5" data-testid="eeir-survey">
      <p className="rounded-md border border-line bg-canvas px-2.5 py-1.5 text-[11px] text-ink-muted">
        Chụp ảnh thực tế theo từng nhóm. Trạng thái tự tính:{' '}
        <strong className={condition === 'DAMAGE' ? 'text-danger-fg' : 'text-success-fg'} data-testid="eeir-condition">{condition}</strong>
        {condition === 'AV' ? ' (không có hư do bên thứ 3)' : ' (có hư do bên thứ 3 → Báo giá)'}
      </p>

      {/* Người dùng 2026-11-01: chọn SIZE CONT trước khi giám định — quyết định số ô sơ đồ (20' 5 ô, 40' / 45' 10 ô) */}
      {!(hideSize && v.size) && (
      <Group title="SIZE CONT *" testId="eeir-size">
        {fixedSize ? (
          <p className="font-mono text-sm font-bold text-ink" data-testid="eeir-fixed-size">{fixedSize}' <span className="font-sans text-[11px] font-normal text-ink-muted">(theo danh sách tàu)</span></p>
        ) : (
        <div className="grid grid-cols-3 gap-2">
          {SURVEY_SIZES.map((size) => (
            <button
              key={size}
              type="button"
              onClick={() => onChange({ ...v, size })}
              aria-pressed={v.size === size}
              className={`rounded-lg border py-2.5 text-sm font-bold ${v.size === size ? 'border-navy-900 bg-navy-900 text-white' : 'border-line-strong bg-white text-ink hover:bg-canvas'}`}
            >
              {size}'
            </button>
          ))}
        </div>
        )}
        {!v.size && <p className="text-[11px] text-ink-muted">Chọn size cont trước để giám định.</p>}
      </Group>
      )}

      {v.size && (
      <>
      <Group title={noDamageSlots ? '1. KHÔNG HƯ *' : '1. KHÔNG HƯ'} count={`${(noDamageSlots ? noDamageSlots.count : hasDoorPhoto ? 1 : 0) + v.noDamagePhotos.length}/${NO_DAMAGE_PHOTO_MAX} ảnh`} testId="eeir-no-damage">
        {noDamageSlots && <><p className="text-[11px] text-ink-muted">Bắt buộc 4 ảnh — bấm CHỤP ẢNH, camera hướng dẫn lần lượt: mặt cửa (rõ số cont) → trong cont → vách trái → vách phải.</p>{noDamageSlots.node}</>}
        {!noDamageSlots && <p className="text-[11px] text-ink-muted">{hasDoorPhoto ? 'Ảnh cửa cont đã chụp được tính vào mục này. ' : ''}Chụp ảnh cont tốt (VD cửa, bên trong) làm bằng chứng.</p>}
        <Thumbs photos={v.noDamagePhotos} alt="Ảnh không hư" onRemove={(i) => onChange({ ...v, noDamagePhotos: v.noDamagePhotos.filter((_, k) => k !== i) })} />
        {!noDamageSlots && (
          <button type="button" onClick={() => setCamera('NO_DAMAGE')} disabled={v.noDamagePhotos.length >= noDamageMax} className={`${secondaryBtn} w-full`}>
            <Camera className="h-4 w-4" />THÊM ẢNH
          </button>
        )}
      </Group>

      <Group title="2. HAO MÒN (Wear & Tear)" count={`${v.wearTearPhotos.length}/${WEAR_TEAR_PHOTO_MAX} ảnh`} testId="eeir-wear-tear">
        <p className="text-[11px] text-ink-muted">Hư do hao mòn tự nhiên — chỉ cần chụp ảnh, không ghi chi tiết.</p>
        <Thumbs photos={v.wearTearPhotos} alt="Ảnh hao mòn" onRemove={(i) => onChange({ ...v, wearTearPhotos: v.wearTearPhotos.filter((_, k) => k !== i) })} />
        <button type="button" onClick={() => setCamera('WEAR_TEAR')} disabled={v.wearTearPhotos.length >= WEAR_TEAR_PHOTO_MAX} className={`${secondaryBtn} w-full`}>
          <Camera className="h-4 w-4" />THÊM ẢNH
        </button>
      </Group>

      <Group title="3. HƯ DO BÊN THỨ 3 / XẾP DỠ" count={`${v.damages.length} chỗ hư`} testId="eeir-third-party">
        <ul className="divide-y divide-line rounded-md border border-line">
          {EEIR_DAMAGE_SIDES.map((s) => {
            const list = v.damages.filter((d) => d.side === s.code);
            return (
              <li key={s.code} className="px-2.5 py-1.5">
                <button type="button" onClick={() => setDraft(emptyDamage(s.code))} className="flex w-full items-center justify-between py-1 text-left text-xs font-semibold text-ink" aria-label={`Thêm hư ${s.label}`}>
                  <span className="inline-flex items-center gap-1.5"><Plus className="h-4 w-4 text-navy-700" />{s.label}</span>
                  <span className="font-mono text-ink-muted">{list.length}</span>
                </button>
                {list.map((d) => (
                  <div key={d.id} className="mt-1 flex items-center justify-between gap-2 rounded bg-danger-bg px-2 py-1 text-[11px]" data-testid="eeir-damage-item">
                    <button type="button" onClick={() => setDraft(d)} className="min-w-0 text-left">
                      <span className="font-mono font-bold text-danger-fg">{d.location}</span> {damageTypeLabel(d.damageType)} • {d.photos.length} ảnh
                    </button>
                    <button type="button" onClick={() => onChange({ ...v, damages: v.damages.filter((x) => x.id !== d.id) })} aria-label={`Xóa hư ${d.location}`} className="text-danger-fg">
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </li>
            );
          })}
        </ul>
      </Group>
      </>
      )}

      {/* Màn CHI TIẾT HƯ (User Guide trang 17) — mỗi lần lưu 1 chỗ hư; toàn màn hình, nút LƯU cố định dưới */}
      {draft && createPortal(
        <DamageSheet title={damageSideLabel(draft.side)} onClose={() => setDraft(null)}
          footer={<>
            {problem && <p className="mb-2 text-[11px] text-danger-fg">{problem}</p>}
            <button type="button" onClick={saveDraft} disabled={Boolean(problem)} className={`${primaryBtn} h-12 w-full`}>LƯU CHỖ HƯ</button>
          </>}>
          <div className="space-y-3" data-testid="eeir-damage-editor">
            {fixedDamageLocation(draft.side) ? (
              <div className="rounded-lg border border-line bg-canvas px-3 py-2">
                <span className={labelCls}>Vị trí hư</span>
                <span className="font-mono text-sm font-bold" data-testid="eeir-fixed-location">{draft.location}</span>
              </div>
            ) : (
              <CedexGridPicker side={draft.side} location={draft.location} length={surveyLength(v.size)} onChange={(location, rows) => { setDraft({ ...draft, location }); setPickRows(rows); }} />
            )}
            {useSteps ? (
              /* DEC-209: 5 bước theo CODE CEDEX — chỉ hiện khi đã có vị trí (4 ký tự); loại hư eEIR tự suy theo MÃ HƯ HỎNG */
              draft.location.length === 4 ? (
                <>
                  <DamageSteps key={draft.id || 'new'} catalog={catalog!} location={draft.location} rows={pickRows}
                    value={{ component: draft.component, damageCode: draft.damageCode, method: draft.method, dimension: draft.dimension, qty: draft.qty }}
                    onChange={(p) => setDraft((d) => (d ? { ...d, ...p } : d))} />
                  {draft.damageCode && (
                    <p className="text-[11px] text-ink-muted" data-testid="eeir-derived-type">Loại hư eEIR: <b className="text-ink">{damageTypeLabel(draft.damageType)}</b></p>
                  )}
                </>
              ) : null
            ) : (
            <label className="block">
              <span className={labelCls}>Loại hư *</span>
              <select value={draft.damageType || ''} onChange={(e) => setDraft({ ...draft, damageType: Number(e.target.value) })} className={inputCls}>
                <option value="">-- Chọn loại hư --</option>
                {EEIR_DAMAGE_TYPES.map((t) => <option key={t.code} value={t.code}>{t.code} — {t.label}</option>)}
              </select>
            </label>
            )}
            <label className="block">
              <span className={labelCls}>Bên gây hư *</span>
              <select value={draft.source || ''} onChange={(e) => setDraft({ ...draft, source: Number(e.target.value) })} className={inputCls}>
                <option value="">-- Chọn bên gây hư --</option>
                {EEIR_DAMAGE_SOURCES.map((t) => <option key={t.code} value={t.code}>{t.label}</option>)}
              </select>
            </label>
            <label className="block">
              <span className={labelCls}>{useSteps ? 'Mô tả · tự ghép khi chọn các bước (sửa tay được)' : 'Mô tả'}</span>
              <textarea value={draft.description || ''} onChange={(e) => setDraft({ ...draft, description: useSteps ? e.target.value.toUpperCase() : e.target.value })} maxLength={DAMAGE_NOTE_MAX} rows={3} className={inputCls} />
              <span className="block text-right font-mono text-[11px] text-ink-muted">{(draft.description || '').length}/{DAMAGE_NOTE_MAX}</span>
            </label>
            {/* Ảnh đã chụp (bấm xem to) + 1 ô "Chụp" — không bày sẵn ô trống */}
            <div className="space-y-1.5">
              <span className={labelCls}>Ảnh chỗ hư * ({draft.photos.length}/{DAMAGE_PHOTO_MAX})</span>
              {viewDamage !== null && (
                <PhotoViewer photos={draft.photos} start={viewDamage} title="Ảnh chỗ hư" onClose={() => setViewDamage(null)}
                  onRemove={(k) => setDraft((d) => (d ? { ...d, photos: d.photos.filter((_, j) => j !== k) } : d))} />
              )}
              <div className="grid grid-cols-3 gap-1.5" data-testid="eeir-damage-photos">
                {draft.photos.map((ph, i) => (
                  <div key={i} className="relative aspect-square overflow-hidden rounded-lg border border-line bg-canvas">
                    <button type="button" onClick={() => setViewDamage(i)} className="block h-full w-full" aria-label={`Xem to ảnh chỗ hư ${i + 1}`}>
                      <Thumb src={ph} alt={`Ảnh chỗ hư ${i + 1}`} className="h-full w-full object-cover" />
                    </button>
                    <button type="button" onClick={() => setDraft({ ...draft, photos: draft.photos.filter((_, k) => k !== i) })} aria-label={`Xóa ảnh chỗ hư ${i + 1}`} className="absolute right-0.5 top-0.5 rounded-full bg-black/60 p-0.5 text-white">
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
                {draft.photos.length < DAMAGE_PHOTO_MAX && (
                  <button type="button" onClick={() => setCamera('DAMAGE')} aria-label="Chụp ảnh chỗ hư" className="flex aspect-square flex-col items-center justify-center gap-0.5 rounded-lg border-2 border-dashed border-line-strong bg-white text-navy-700 active:bg-navy-50">
                    <Camera className="h-6 w-6" />
                    <span className="text-xs font-semibold">Chụp</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </DamageSheet>,
        document.body,
      )}

      {camera && (
        <PhotoCamera
          title={camera === 'NO_DAMAGE' ? 'Không hư' : camera === 'WEAR_TEAR' ? 'Hao mòn' : `Chỗ hư ${draft?.location || ''}`}
          count={camera === 'NO_DAMAGE' ? v.noDamagePhotos.length : camera === 'WEAR_TEAR' ? v.wearTearPhotos.length : draft?.photos.length || 0}
          max={camera === 'NO_DAMAGE' ? noDamageMax : camera === 'WEAR_TEAR' ? WEAR_TEAR_PHOTO_MAX : DAMAGE_PHOTO_MAX}
          onAdd={(ps) => {
            // Ảnh gom theo lượt (PhotoCamera) → cắt theo giới hạn trong services/inspectionSurvey.ts
            if (camera === 'NO_DAMAGE') onChange({ ...v, noDamagePhotos: [...v.noDamagePhotos, ...ps].slice(0, Math.max(noDamageMax, v.noDamagePhotos.length)) });
            else if (camera === 'WEAR_TEAR') onChange({ ...v, wearTearPhotos: [...v.wearTearPhotos, ...ps].slice(0, Math.max(WEAR_TEAR_PHOTO_MAX, v.wearTearPhotos.length)) });
            else setDraft((d) => (d ? { ...d, photos: [...d.photos, ...ps].slice(0, Math.max(DAMAGE_PHOTO_MAX, d.photos.length)) } : d));
          }}
          onClose={() => setCamera(null)}
        />
      )}
    </div>
  );
};
