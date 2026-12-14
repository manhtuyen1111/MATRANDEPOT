import { ContSearch, cardListCls, cardRowCls, QrGuideBox } from '../../components/shared';
import React, { useMemo, useState } from 'react';
import { ArrowUpFromLine, Boxes, Camera, ClipboardCheck, Ship } from 'lucide-react';
import type { DepotState } from '../../services/depotStore';
import { pendingRackInspections } from '../../services/depotOperations';
import { pendingReleasePhotos } from '../../services/releasePhoto';
import { openVesselLists, vesselStepInfo } from '../../services/vessel';
import { matchContainerNo, normalizeContainerQuery } from '../../services/containerSearch';
import { containerNoFromQr, qrNextStep, type QrNextStep } from '../../services/driverRoute';

// ============================================================================
// GIÁM ĐỊNH — TÌM CONT RỒI LÀM (người dùng 2026-12-06: "Giám định cũng như xe nâng — việc chính là CHỤP ẢNH giám định").
//   Ô gõ số cont ở màn Giám định → tìm trong mọi việc chờ của Giám định:
//     CHỤP ẢNH GATE OUT (cấp vỏ chờ chụp) · GIÁM ĐỊNH SAU (W-SURVEY trên kệ) · NHẬP / XUẤT TÀU (chờ làm — mở màn tàu, chọn sẵn cont)
//   → bấm → mở đúng màn chụp của cont đó. Không thấy cont → "Giám định hạ vỏ mới" với số đã gõ.
// ============================================================================
export type InspectorIntent =
  | { kind: 'OUT'; no: string; nonce: number }
  | { kind: 'RACK'; id: string; nonce: number }
  | { kind: 'NEW'; no: string; nonce: number };

type Hit = { key: string; no: string; sizeType: string; dossier: string; kind: 'OUT' | 'RACK' | 'NT' | 'XT' | 'STOCK'; label: string; id: string };
const LOOK = {
  OUT: { icon: ArrowUpFromLine, tone: 'bg-op-cap-vo/10 text-op-cap-vo', label: 'CHỤP GATE OUT' },
  RACK: { icon: ClipboardCheck, tone: 'bg-amber-50 text-amber-800', label: 'GIÁM ĐỊNH SAU' },
  NT: { icon: Ship, tone: 'bg-op-nhap-tau/10 text-op-nhap-tau', label: 'NHẬP TÀU' },
  XT: { icon: Ship, tone: 'bg-op-xuat-tau/15 text-amber-700', label: 'XUẤT TÀU' },
  STOCK: { icon: Boxes, tone: 'bg-navy-50 text-navy-700', label: 'TỒN BÃI' }, // DEC-220: giám định cont đang tồn bãi (gộp hồ sơ)
};

export const InspectorQuickPanel: React.FC<{
  state: DepotState;
  onIntent: (i: InspectorIntent) => void;
  onOpenVessel: (mode: 'NHAP_TAU' | 'XUAT_TAU', containerNo: string) => void;
}> = ({ state, onIntent, onOpenVessel }) => {
  const [q, setQ] = useState('');
  const term = normalizeContainerQuery(q);
  const [msg, setMsg] = useState<string | null>(null);
  const [guide, setGuide] = useState<QrNextStep | null>(null);
  const findHits = (term: string): Hit[] => {
    if (term.length < 3) return [];
    const out: Hit[] = [];
    for (const o of pendingReleasePhotos(state)) if (matchContainerNo(o.containerNo, term)) {
      const c = state.containers.find((x) => x.masterDossierCode === o.masterDossierCode && x.containerNo === o.containerNo);
      out.push({ key: `o-${o.id}`, no: o.containerNo, sizeType: c ? `${c.size}${c.type}` : '', dossier: o.gateOutCode, kind: 'OUT', label: LOOK.OUT.label, id: o.id });
    }
    for (const c of pendingRackInspections(state)) if (matchContainerNo(c.containerNo, term)) {
      out.push({ key: `r-${c.id}`, no: c.containerNo, sizeType: `${c.size}${c.type}`, dossier: c.masterDossierCode, kind: 'RACK', label: c.status === 'IN_YARD' ? LOOK.RACK.label : 'CHỜ HẠ KỆ', id: c.id });
    }
    for (const l of openVesselLists(state, 'NHAP_TAU')) for (const i of l.items) {
      if (!matchContainerNo(i.containerNo, term)) continue;
      if (vesselStepInfo(state, 'NT_INSPECT', i).status !== 'TODO') continue;
      out.push({ key: `n-${i.id}`, no: i.containerNo, sizeType: `${i.size}${i.type}`, dossier: l.vesselName, kind: 'NT', label: LOOK.NT.label, id: i.id });
    }
    for (const l of openVesselLists(state, 'XUAT_TAU')) for (const i of l.items) {
      if (!matchContainerNo(i.containerNo, term) || vesselStepInfo(state, 'XT_EXPORT', i).status !== 'TODO') continue;
      out.push({ key: `x-${i.id}`, no: i.containerNo, sizeType: `${i.type}`, dossier: l.vesselName, kind: 'XT', label: LOOK.XT.label, id: i.id });
    }
    // DEC-220 (người dùng 2026-12-06): cont ĐANG TỒN BÃI → bấm mở giám định, hiện đủ thông tin bãi rồi TIẾP TỤC
    const seen = new Set(out.map((h) => h.no));
    for (const c of state.containers) {
      if (c.status === 'GATED_OUT' || seen.has(c.containerNo) || !matchContainerNo(c.containerNo, term)) continue;
      out.push({ key: `s-${c.id}`, no: c.containerNo, sizeType: `${c.size}${c.type}`, dossier: c.masterDossierCode, kind: 'STOCK', label: LOOK.STOCK.label, id: c.id });
    }
    return out.slice(0, 8);
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const hits: Hit[] = useMemo(() => findHits(term), [term, state]);

  const open = (h: Hit) => {
    setQ('');
    if (h.kind === 'OUT') onIntent({ kind: 'OUT', no: h.no, nonce: Date.now() });
    else if (h.kind === 'RACK') onIntent({ kind: 'RACK', id: h.id, nonce: Date.now() });
    else if (h.kind === 'STOCK') onIntent({ kind: 'NEW', no: h.no, nonce: Date.now() });
    else onOpenVessel(h.kind === 'XT' ? 'XUAT_TAU' : 'NHAP_TAU', h.no);
  };
  // 2026-12-14: QUÉT QR phiếu tác nghiệp → đúng 1 việc chờ Giám định của cont → mở ngay; nhiều việc → hiện để chọn
  const scan = (raw: string) => {
    setMsg(null); setGuide(null);
    const no = containerNoFromQr(state, raw);
    if (!no) return setMsg(`Mã "${raw}" không phải phiếu tác nghiệp.`);
    const pending = findHits(normalizeContainerQuery(no)).filter((h) => h.no === no && h.kind !== 'STOCK');
    if (pending.length === 1) return open(pending[0]);
    if (!pending.length) {
      const g = qrNextStep(state, raw); // không phải việc Giám định → chỉ đường bộ phận kế tiếp
      return g ? setGuide(g) : (setQ(no), setMsg(`Cont ${no} không có việc chờ Giám định.`));
    }
    setQ(no);
  };

  return (
    <div className="space-y-2" data-testid="inspector-quick">
      <ContSearch value={q} onChange={(v) => { setQ(v); setMsg(null); setGuide(null); }} ariaLabel="Tìm container giám định" numeric={false} onScanQr={scan} />
      {guide && <QrGuideBox guide={guide} myDept="Giám định" onClose={() => setGuide(null)} />}
      {msg && <p className="rounded-lg bg-warn-bg px-3 py-2 text-xs font-semibold text-ink" role="status" data-testid="qr-scan-msg">{msg}</p>}
      {term.length >= 3 && (
        <ul className={cardListCls} data-testid="inspector-quick-results">
          {hits.map((h) => {
            const L = LOOK[h.kind];
            const Icon = L.icon;
            return (
              <li key={h.key}>
                <button type="button" onClick={() => open(h)} className={cardRowCls}>
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${L.tone}`}><Icon className="h-5 w-5" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="font-mono text-base font-black text-ink">{h.no}</span>
                      <span className="text-[11px] font-bold text-ink-muted">{h.sizeType}</span>
                      <span className={`ml-auto rounded-md px-1.5 py-0.5 text-[10px] font-black ${L.tone}`}>{h.label}</span>
                    </span>
                    <span className="block font-mono text-[11px] text-ink-muted">{h.dossier}</span>
                  </span>
                  <Camera className="h-4 w-4 shrink-0 text-ink-muted" />
                </button>
              </li>
            );
          })}
          {/* 2026-12-06 (người dùng): chỉ hiện danh sách gợi ý — bỏ dòng "Giám định HẠ VỎ mới" (hạ vỏ mới dùng nút +) */}
          {hits.length === 0 && <li className="px-3 py-3 text-center text-xs text-ink-muted">Không có cont chờ giám định khớp số đã gõ</li>}
        </ul>
      )}
    </div>
  );
};
