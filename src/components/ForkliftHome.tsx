import { mScreenCls } from './shared';
import React from 'react';
import { ArrowLeft, Forklift, Plus, Wrench } from 'lucide-react';
import { CapVoIcon, DaoChuyenIcon, HaVoIcon, NhapTauIcon, XuatTauIcon, type OpTone } from './OpIcons';
import { OpTile } from './DeptHome';
import { fabCls } from './shared';

// ============================================================================
// MÀN NÂNG HẠ (XE NÂNG) THEO APP MNR-V3 (người dùng 2026-12-05):
//   thanh trên (icon + NÂNG HẠ) → dải thẻ số liệu (CHỜ HẠ / CHỜ CẤP / TÀU) → LƯỚI Ô VUÔNG từng việc
//   (icon to, số việc chờ đỏ ở góc, nhãn 2 dòng) → bấm ô mở đúng màn tác nghiệp (thanh "‹ Nâng hạ" để quay lại).
//   Nút + tròn: vào ĐẢO CHUYỂN, ô nhập 7 số mở sẵn (người dùng 2026-12-05). Chỉ là khung — nghiệp vụ ở các màn tác nghiệp sẵn có.
// ============================================================================
export type ForkliftTaskId = 'XN_CHO_HA_VO' | 'XN_CHO_CAP_VO' | 'XN_DAO_CHUYEN' | 'XN_NHAP_TAU' | 'XN_XUAT_TAU' | 'XN_HA_SC';
export const FORKLIFT_TASKS: { id: ForkliftTaskId; top: string; bottom: string; icon: React.ComponentType<{ className?: string }>; tone: OpTone }[] = [
  { id: 'XN_CHO_HA_VO', top: 'HẠ VỎ', bottom: 'CHỜ HẠ', icon: HaVoIcon, tone: 'HA_VO' },
  { id: 'XN_CHO_CAP_VO', top: 'CẤP VỎ', bottom: 'CHỜ CẤP', icon: CapVoIcon, tone: 'CAP_VO' },
  { id: 'XN_DAO_CHUYEN', top: 'ĐẢO CHUYỂN', bottom: 'TRONG BÃI', icon: DaoChuyenIcon, tone: 'KHAC' },
  { id: 'XN_HA_SC', top: 'MNR LIST', bottom: 'CHỜ HẠ SC', icon: Wrench, tone: 'KHAC' }, // DEC-215
  { id: 'XN_NHAP_TAU', top: 'NHẬP TÀU', bottom: 'CHỜ HẠ', icon: NhapTauIcon, tone: 'NHAP_TAU' },
  { id: 'XN_XUAT_TAU', top: 'XUẤT TÀU', bottom: 'CHỜ XUẤT', icon: XuatTauIcon, tone: 'XUAT_TAU' },
];

export const ForkliftHome: React.FC<{
  tasks: ForkliftTaskId[];                       // việc vai trò được làm (theo quyền)
  badges: Partial<Record<ForkliftTaskId, number>>;
  active: ForkliftTaskId | null;                 // đang mở màn nào (null = màn chính)
  onOpen: (id: ForkliftTaskId | null) => void;
  renderTask: (id: ForkliftTaskId) => React.ReactNode;
  renderQuick?: (onFocusChange: (busy: boolean) => void) => React.ReactNode; // 2026-12-06: ô TÌM CONT RỒI LÀM trên cùng
}> = ({ tasks, badges, active, onOpen, renderTask, renderQuick }) => {
  const [quickBusy, setQuickBusy] = React.useState(false);
  const shown = FORKLIFT_TASKS.filter((t) => tasks.includes(t.id));
  if (active) {
    const t = FORKLIFT_TASKS.find((x) => x.id === active)!;
    return (
      <div className={`mx-auto w-full max-w-lg space-y-3 [--sticky-top:94px] lg:[--sticky-top:45px] ${mScreenCls}`} data-testid="forklift-task">
        <div className="sticky top-[45px] z-20 -mx-3 -mt-3 flex items-center gap-2 border-b border-line bg-white px-2 py-1.5 text-ink sm:-mx-4 sm:-mt-4 lg:mx-0 lg:mt-0 lg:rounded-xl lg:border">
          <button type="button" onClick={() => onOpen(null)} aria-label="Về màn Nâng hạ" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg hover:bg-canvas">
            <ArrowLeft className="h-[18px] w-[18px]" />
          </button>
          <span className="text-sm font-bold tracking-tight">Nâng hạ · {t.top}{t.bottom ? ` ${t.bottom.toLowerCase()}` : ''}</span>
        </div>
        {renderTask(active)}
      </div>
    );
  }
  const n = (id: ForkliftTaskId) => badges[id] || 0;

  return (
    <div className="mx-auto w-full max-w-sm space-y-3 pb-24" data-testid="forklift-home">
      <div className="flex items-center gap-2 rounded-xl border border-line bg-white p-2.5">
        <span className="rounded-lg bg-navy-900 p-1.5 text-white"><Forklift className="h-4 w-4" /></span>
        <span className="text-sm font-bold tracking-tight text-ink">NÂNG HẠ</span>
        <span className="ml-auto font-mono text-xs text-ink-muted">{shown.reduce((s, t) => s + n(t.id), 0)} việc chờ</span>
      </div>

      {/* 2026-12-05: bỏ 3 thẻ tóm tắt CHỜ HẠ / CHỜ CẤP / TÀU — số chờ đã có trên từng ô */}

      {renderQuick?.(setQuickBusy)}

      {!quickBusy && <div className="grid grid-cols-3 gap-x-2 gap-y-4 px-1 py-1">
        {shown.map((t) => <OpTile key={t.id} task={{ id: t.id, top: t.top, bottom: t.bottom, icon: t.icon, tone: t.tone, badge: n(t.id) }} onOpen={(id) => onOpen(id as ForkliftTaskId)} />)}
      </div>}

      {!quickBusy && tasks.includes('XN_DAO_CHUYEN') && (
        <>
          <p className="pt-2 text-center text-[11px] font-bold uppercase tracking-widest text-ink-muted/70">
            Gõ số cont ở ô trên để hạ / cấp / đổi vị trí — hoặc chọn việc
          </p>
          <button type="button" onClick={() => onOpen('XN_DAO_CHUYEN')} aria-label="Đảo chuyển trong bãi"
            className={fabCls}>
            <Plus className="h-8 w-8" strokeWidth={3} />
          </button>
        </>
      )}
    </div>
  );
};
