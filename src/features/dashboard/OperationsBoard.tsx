import React from 'react';
import { ArrowRight, TriangleAlert, ArrowDownToLine, ArrowUpFromLine, Calculator, ClipboardCheck, FileCheck2, Forklift, Droplets, Wrench } from 'lucide-react';
import type { DepotState } from '../../services/depotStore';
import type { WorkspaceMenuId } from '../../types/depot';
import { canOpenMenu } from '../../services/permissions';
import { getFieldQueue } from '../field-queues/FieldQueueWorkspaces';
import { pendingRackInspections } from '../../services/depotOperations';
import { pendingReleasePhotos } from '../../services/releasePhoto';
import { ticketsAwaitingReturn } from '../../services/driverRoute';
import { ediFailedCount } from '../../services/ediTransfer';
import { ediTransferRemote, loadEdiTransfer } from '../../services/remote/ediSource';

// ============================================================================
// ĐIỀU HÀNH (người dùng 2026-12-05): 1 màn nhìn toàn bộ lượt đang mở theo TỪNG BƯỚC CHỜ của luồng bãi —
//   bấm bước → mở màn tác nghiệp của bước đó; bấm cont → mở hồ sơ. Chỉ ĐỌC dữ liệu (các hàm hàng chờ sẵn có),
//   không có quy tắc mới. PC: bảng cột (kanban) có danh sách cont; điện thoại: ô bước gọn 2 cột (không phải kéo).
// ============================================================================
interface StageItem { key: string; no: string; dossier: string; note?: string }
interface Stage {
  menu: WorkspaceMenuId;
  phase: 'HIỆN TRƯỜNG' | 'SỬA CHỮA' | 'VĂN PHÒNG';
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  items: StageItem[];
}

export function operationStages(state: DepotState): Stage[] {
  const q = (m: Parameters<typeof getFieldQueue>[1]) =>
    getFieldQueue(state, m).map((c) => ({ key: c.id, no: c.containerNo, dossier: c.outDossierCode || c.masterDossierCode, note: c.size ? `${c.size}/${c.type}` : undefined }));
  return [
    { menu: 'GD_HA_VO', phase: 'HIỆN TRƯỜNG', label: 'Chờ giám định', icon: ClipboardCheck, items: [
      ...pendingRackInspections(state).filter((c) => c.status === 'IN_YARD').map((c) => ({ key: c.id, no: c.containerNo, dossier: c.masterDossierCode, note: 'GIÁM ĐỊNH SAU' })),
      ...pendingReleasePhotos(state).map((o) => ({ key: o.id, no: o.containerNo, dossier: o.gateOutCode, note: 'Ảnh cấp vỏ' })),
    ] },
    { menu: 'VS_CHO_VE_SINH', phase: 'HIỆN TRƯỜNG', label: 'Chờ vệ sinh', icon: Droplets, items: q('VS_CHO_VE_SINH') },
    { menu: 'XN_CHO_HA_VO', phase: 'HIỆN TRƯỜNG', label: 'Chờ nâng hạ', icon: Forklift, items: [
      ...q('XN_CHO_HA_VO').map((i) => ({ ...i, note: 'Hạ' })),
      ...q('XN_CHO_CAP_VO').map((i) => ({ ...i, note: 'Cấp' })),
    ] },
    { menu: 'BG_CHO_BAO_GIA', phase: 'SỬA CHỮA', label: 'Chờ báo giá', icon: Calculator, items: q('BG_CHO_BAO_GIA') },
    { menu: 'SC_CHO_SUA_CHUA', phase: 'SỬA CHỮA', label: 'Chờ sửa chữa', icon: Wrench, items: q('SC_CHO_SUA_CHUA') },
    { menu: 'VP_HA_VO', phase: 'VĂN PHÒNG', label: 'Chờ xác nhận hạ vỏ', icon: ArrowDownToLine, items: state.gateInOrders
      .filter((o) => o.status !== 'GATE_IN_OK' && o.status !== 'CANCELLED')
      .map((o) => ({ key: o.id, no: o.containerNo || o.initialContainerHint || '—', dossier: o.masterDossierCode })) },
    { menu: 'VP_CAP_VO', phase: 'VĂN PHÒNG', label: 'Chờ thanh toán cấp vỏ', icon: ArrowUpFromLine, items: state.gateOutOrders
      .filter((o) => o.status === 'PAYMENT_PENDING')
      .map((o) => ({ key: o.id, no: o.containerNo || '—', dossier: o.gateOutCode })) },
    { menu: 'VP_TRA_CHUNG_TU', phase: 'VĂN PHÒNG', label: 'Chờ trả chứng từ', icon: FileCheck2, items: ticketsAwaitingReturn(state)
      .map((t) => ({ key: `-`, no: t.containerNo, dossier: t.outDossierCode || t.masterDossierCode, note: t.operationMode === 'CAP_VO' ? 'Cấp' : 'Hạ' })) },
  ];
}

const PHASE_TONE: Record<Stage['phase'], string> = {
  'HIỆN TRƯỜNG': 'text-amber-700',
  'SỬA CHỮA': 'text-danger-fg',
  'VĂN PHÒNG': 'text-navy-700',
};
const LIST_MAX = 6;

export const OperationsBoard: React.FC<{
  state: DepotState;
  onOpenMenu: (id: WorkspaceMenuId) => void;
  onOpenDossier?: (code: string) => void;
  onUpdateState?: (s: DepotState) => void;
}> = ({ state, onOpenMenu, onOpenDossier, onUpdateState }) => {
  // Database: danh sách file EDI chỉ tải khi cần → mở Điều hành thì tải 1 lần để biết có file LỖI không
  React.useEffect(() => {
    if (!onUpdateState || !ediTransferRemote() || !canOpenMenu(state.currentUser, 'DM_EDI')) return;
    loadEdiTransfer(state).then(onUpdateState).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const stages = operationStages(state).filter((s) => canOpenMenu(state.currentUser, s.menu));
  const total = stages.reduce((s, x) => s + x.items.length, 0);
  const inYard = state.containers.filter((c) => c.status !== 'GATED_OUT').length;
  // DEC-240 (người dùng 2026-12-13): EDI tự động gửi bị LỖI → cảnh báo trên thanh Điều hành (người mở được màn EDI)
  const ediFailed = canOpenMenu(state.currentUser, 'DM_EDI') ? ediFailedCount(state) : 0;
  return (
    <div className="space-y-3" data-testid="operations-board">
      {/* Dải tổng: tồn bãi · tổng việc chờ */}
      <div className="flex items-center gap-3 rounded-xl border border-line bg-white px-3 py-2.5">
        <div className="leading-tight">
          <p className="text-sm font-bold text-ink">Điều hành bãi</p>
          <p className="text-[11px] text-ink-muted">Các lượt đang mở theo bước chờ</p>
        </div>
        {ediFailed > 0 && (
          <button type="button" onClick={() => onOpenMenu('DM_EDI')} data-testid="board-edi-alert"
            className="ml-auto flex min-w-0 items-center gap-1.5 rounded-lg border border-danger-fg/30 bg-danger-bg px-2.5 py-1.5 text-left text-xs font-bold text-danger-fg hover:opacity-90">
            <TriangleAlert className="h-4 w-4 shrink-0 animate-pulse" />
            <span className="min-w-0 truncate">EDI gửi Maersk LỖI: {ediFailed} file — bấm để xem, gửi lại</span>
            <ArrowRight className="h-3.5 w-3.5 shrink-0" />
          </button>
        )}
        <div className={`${ediFailed > 0 ? '' : 'ml-auto '}flex gap-2`}>
          <span className="rounded-lg bg-canvas px-2.5 py-1 text-center leading-tight"><span className="block font-mono text-base font-black text-ink">{inYard}</span><span className="text-[10px] font-semibold uppercase text-ink-muted">Tồn bãi</span></span>
          <span className={`rounded-lg px-2.5 py-1 text-center leading-tight ${total ? 'bg-amber-50' : 'bg-canvas'}`}><span className={`block font-mono text-base font-black ${total ? 'text-amber-700' : 'text-ink'}`}>{total}</span><span className="text-[10px] font-semibold uppercase text-ink-muted">Việc chờ</span></span>
        </div>
      </div>

      {/* Ô bước: điện thoại 2 cột gọn; PC 4 cột kèm danh sách cont */}
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4 lg:gap-3">
        {stages.map((s) => {
          const Icon = s.icon;
          const n = s.items.length;
          return (
            <section key={s.menu} className={`flex flex-col rounded-xl border bg-white ${n ? 'border-amber-300' : 'border-line'}`} data-testid={`stage-${s.menu}`}>
              <button type="button" onClick={() => onOpenMenu(s.menu)} className="flex items-center gap-2 p-2.5 text-left active:bg-canvas lg:border-b lg:border-line">
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${n ? 'bg-amber-50 text-amber-700' : 'bg-canvas text-ink-muted'}`}><Icon className="h-5 w-5" /></span>
                <span className="min-w-0 flex-1 leading-tight">
                  <span className={`block text-[9.5px] font-bold uppercase tracking-wide ${PHASE_TONE[s.phase]}`}>{s.phase}</span>
                  <span className="block text-xs font-bold leading-tight text-ink lg:truncate">{s.label}</span>
                </span>
                <span className={`font-mono text-lg font-black ${n ? 'text-amber-700' : 'text-ink-muted/60'}`}>{n}</span>
              </button>
              {/* PC: danh sách cont của bước (tối đa 6) — bấm mở hồ sơ */}
              <ul className="hidden flex-1 divide-y divide-line lg:block">
                {s.items.slice(0, LIST_MAX).map((i) => (
                  <li key={i.key}>
                    <button type="button" onClick={() => onOpenDossier?.(i.dossier)} className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-xs hover:bg-canvas">
                      <span className="w-[6.8rem] shrink-0 font-mono font-bold text-ink">{i.no}</span>
                      <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-ink-muted">{i.dossier}</span>
                      {i.note && <span className="shrink-0 rounded bg-canvas px-1.5 text-[10px] font-semibold text-ink-muted">{i.note}</span>}
                    </button>
                  </li>
                ))}
                {!n && <li className="px-2.5 py-3 text-center text-[11px] text-ink-muted">Không có việc chờ</li>}
              </ul>
              {n > LIST_MAX && (
                <button type="button" onClick={() => onOpenMenu(s.menu)} className="hidden items-center justify-center gap-1 border-t border-line py-1.5 text-[11px] font-semibold text-navy-700 hover:bg-canvas lg:flex">
                  Xem tất cả {n} <ArrowRight className="h-3 w-3" />
                </button>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
};
