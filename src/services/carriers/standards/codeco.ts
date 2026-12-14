// ============================================================================
// EDI CODECO (UN/EDIFACT D.95B) — CHUẨN CHUNG cho mọi hãng, chạy theo CodecoConfig của từng hãng
// (Maersk: carriers/maersk/config.ts — ITG14). CHẠY THỬ (OPEN-009, DEC-197). Chưa gửi hãng tàu.
// Tạo đúng mẫu file app cũ (ERPVINASHIP) gửi mỗi giờ — chi tiết từng dòng: docs/EDI_MAERSK.md mục 3.
//   Gate-in (BGM 34)  : Hạ vỏ cont của hãng — RFF+BN:GRADE<hạng> + DAM+1+<2 hư / 6 tốt>
//   Gate-out (BGM 36) : Cấp vỏ theo booking (EQD ++2+4, RFF+BN:<booking>)
//                       Cấp sale (EQD ++8+4, RFF+BN:<Sale code> — DEC-194)
//                       Xuất tàu (EQD ++8+4, RFF+BN:<mã cảng đến> — DEC-196), giờ thực tế từng cont
//   DEC-232: Nhập tàu → gate-in (Q-050); đã gate-out rồi hủy lệnh / đổi cont → gate-in lại khi Xe nâng hạ cont về (Q-052);
//   giờ gate-in = GATE IN OK (Q-051); DAMAGE → GRADED + DAM 2, AV → GRADE<Phân loại> + DAM 6 (giữ theo file app cũ); không tạo file rỗng (Q-049).
//   Cont TỒN ĐẦU KỲ (DEC-227) không gửi.
// ============================================================================
import type { DepotState } from '../../depotStore';
import { containerIsoCode } from '../../depotOperations';

export type CodecoCodeSet = 'LEGACY' | 'ISO'; // DEC-195: mã size/type app cũ (chạy song song) / ISO 6346

export interface CodecoConfig {
  partnerCode: string;   // hãng trong Danh mục (MSK)
  sender: string;        // UNB người gửi (mã bãi)
  receiver: string;      // UNB người nhận (MAEU)
  location: string;      // LOC+165
  terminal: string;      // LOC … :TER
  truckCarrier: string;  // TDT
  codeSet: CodecoCodeSet;
  legacySizeType: Record<string, string>; // size + type → mã app cũ
  lineBreak: string;
}


export type CodecoSource = 'HA_VO' | 'NHAP_TAU' | 'TRA_LAI' | 'CAP_VO' | 'CAP_SALE' | 'XUAT_TAU' | 'HUY_HA_VO';
export const CODECO_SOURCE_LABELS: Record<CodecoSource, string> = {
  HA_VO: 'Hạ vỏ (gate-in)',
  NHAP_TAU: 'Nhập tàu (gate-in)', // DEC-232 (Q-050)
  TRA_LAI: 'Cont quay lại bãi (gate-in)', // DEC-232 (Q-052): hủy lệnh / đổi cont sau khi đã gate-out
  CAP_VO: 'Cấp vỏ (gate-out)',
  CAP_SALE: 'Cấp sale (gate-out)',
  XUAT_TAU: 'Xuất tàu (gate-out)',
  HUY_HA_VO: 'Hủy hồ sơ Hạ vỏ đã gửi (gate-out bù)', // DEC-244 C
};

export interface CodecoEvent {
  key: string;
  source: CodecoSource;
  gateIn: boolean;
  containerNo: string;
  size: string;
  type: string;
  isoCode: string;
  at: string;           // giờ thực tế (ISO)
  ref: string;          // RFF+BN
  eqdStatus: '' | '2' | '8';
  damage?: '2' | '6';   // chỉ gate-in
  dossierCode: string;  // mã hồ sơ MATRAN (HV- / CV- / XT-) để mở xem
  problem?: string;     // thiếu dữ liệu → không đưa vào file
  requires?: string;    // DEC-244 C: LƯỢT BÙ — chỉ gửi khi lượt gốc (key này) ĐÃ nằm trong 1 file; gốc chưa gửi thì bỏ cả hai
}

// Giờ Việt Nam (UTC+7, không đổi giờ) — EDI ghi giờ địa phương
const VN_OFFSET_MS = 7 * 3600 * 1000;
const pad = (n: number) => String(n).padStart(2, '0');
function vnParts(iso: string | Date) {
  const d = new Date(new Date(iso).getTime() + VN_OFFSET_MS);
  return { y: d.getUTCFullYear(), mo: pad(d.getUTCMonth() + 1), d: pad(d.getUTCDate()), h: pad(d.getUTCHours()), mi: pad(d.getUTCMinutes()) };
}
export const ediDateTime = (iso: string | Date) => { const p = vnParts(iso); return `${p.y}${p.mo}${p.d}${p.h}${p.mi}`; };

// Mã size/type gửi đi theo bộ mã của hãng
export function codecoSizeType(ev: Pick<CodecoEvent, 'size' | 'type' | 'isoCode'>, cfg: CodecoConfig): string {
  return cfg.codeSet === 'ISO' ? ev.isoCode : cfg.legacySizeType[`${ev.size}${ev.type}`] || '';
}

const inRange = (at: string | undefined, from: Date, to: Date) => Boolean(at) && new Date(at!) >= from && new Date(at!) < to;

// Các lượt ra / vào của hãng trong khoảng [from, to) — dữ liệu thực tế (DEC-196)
export function codecoEvents(state: DepotState, range: { from: Date; to: Date }, cfg: CodecoConfig): CodecoEvent[] {
  const { from, to } = range;
  const out: CodecoEvent[] = [];
  const iso = (c: { size: string; type: string; isoCode?: string }) => containerIsoCode(state, c);
  const mine = (line?: string) => line === cfg.partnerCode;
  // 2026-12-14 (thử tải): chỉ mục trước — trước đây mỗi cont dò lại toàn bộ hồ sơ (30 ngày ~24.000 lượt mất ~4 giây, quá giới hạn CPU Edge Function)
  const cancelledVisits = new Set(state.gateInOrders.filter((g) => g.status === 'CANCELLED').map((g) => g.masterDossierCode));
  const contByVisitNo = new Map(state.containers.map((x) => [`${x.masterDossierCode}|${x.containerNo}`, x] as const));
  const contById = new Map(state.containers.map((x) => [x.id, x] as const));

  // Gate-in: Hạ vỏ (GATE IN OK — giờ vào bãi) + Nhập tàu (DEC-232); bỏ cont TỒN ĐẦU KỲ (DEC-227)
  const gateInEvent = (c: (typeof state.containers)[number], key: string, source: CodecoSource, at: string, dossierCode: string): CodecoEvent => {
    const damaged = c.conditionClass === 'DAMAGE';
    const grade = damaged ? 'D' : c.stuffingClass || '';
    return {
      key, source, gateIn: true, containerNo: c.containerNo, size: c.size, type: c.type, isoCode: iso(c),
      at, ref: `GRADE${grade}`, eqdStatus: '', damage: damaged ? '2' : '6', dossierCode,
      problem: c.conditionClass === 'W-SURVEY' ? 'Chưa giám định (GIÁM ĐỊNH SAU) — chưa có hạng vỏ' : !grade ? 'Thiếu phân loại (hạng vỏ)' : undefined,
    };
  };
  for (const c of state.containers) {
    if (c.openingStock || !mine(c.shippingLineCode) || !inRange(c.gateInAt, from, to)) continue;
    if (cancelledVisits.has(c.masterDossierCode)) continue; // hồ sơ Hạ vỏ đã hủy (DEC-229)
    const hv = c.masterDossierCode.startsWith('HV-');
    if (!hv && !c.masterDossierCode.startsWith('NT-')) continue;
    out.push(gateInEvent(c, `IN-${c.id}`, hv ? 'HA_VO' : 'NHAP_TAU', c.gateInAt, c.masterDossierCode));
  }
  // DEC-244 C: HỦY HỒ SƠ HẠ VỎ sau khi tin IN đã vào file → gửi OUT BÙ (Maersk không có tin hủy — người dùng 2026-12-13).
  //   Giờ = lúc hủy (cont rời khỏi bãi trên sổ). RFF+BN = mã hồ sơ HV- (không có booking). Chưa gửi IN thì không gửi gì.
  for (const c of state.containers) {
    if (c.openingStock || !mine(c.shippingLineCode) || !c.masterDossierCode.startsWith('HV-') || !inRange(c.gateOutAt, from, to)) continue;
    if (!cancelledVisits.has(c.masterDossierCode)) continue;
    out.push({
      key: `CXL-${c.id}`, source: 'HUY_HA_VO', gateIn: false, containerNo: c.containerNo, size: c.size, type: c.type, isoCode: iso(c),
      at: c.gateOutAt!, ref: c.masterDossierCode, eqdStatus: '2', dossierCode: c.masterDossierCode, requires: `IN-${c.id}`,
    });
  }

  // Gate-in lại: cont đã gate-out rồi quay về bãi do HỦY LỆNH (DEC-229) / ĐỔI CONT (DEC-185) — giờ Xe nâng hạ lại
  for (const h of state.locationHistory) {
    if (h.actionType !== 'SWAP_RETURN' || !inRange(h.performedAt, from, to)) continue;
    const c = contByVisitNo.get(`${h.masterDossierCode}|${h.containerNo}`);
    if (!c || !mine(c.shippingLineCode)) continue;
    out.push(gateInEvent(c, `RET-${h.id}`, 'TRA_LAI', h.performedAt, c.masterDossierCode));
  }

  // Gate-out: Cấp vỏ / Cấp sale (Xe nâng cấp — giờ ra bãi)
  // DEC-244 A: MỖI LẦN NÂNG CONT LÊN XE = 1 tin OUT, kể cả cont sau đó bị ĐỔI (swaps.gatedOutAt) hoặc lệnh bị HỦY sau khi đã nâng
  //   (confirmedAt còn) → Maersk nhận đủ chuỗi: cont cũ OUT → (hạ lại) IN → cont mới OUT.
  //   Khóa: lần nâng đầu tiên của lệnh giữ khóa cũ OUT-<lệnh> (file đã tạo trước đây không bị gửi lại); các lần sau OUT-<lệnh>-<số cont>.
  for (const o of state.gateOutOrders) {
    const lifts = [
      ...(o.swaps || []).filter((w) => w.gatedOutAt).map((w) => ({ no: w.fromContainerNo, dossier: w.fromMasterDossierCode, at: w.gatedOutAt! })),
      ...((o.status === 'GATE_OUT_OK' || o.status === 'CANCELLED') && o.confirmedAt ? [{ no: o.containerNo, dossier: o.masterDossierCode, at: o.confirmedAt }] : []),
    ];
    lifts.forEach((l, i) => {
      if (!inRange(l.at, from, to)) return;
      const c = contByVisitNo.get(`${l.dossier}|${l.no}`);
      if (!c || !mine(c.shippingLineCode)) return;
      const sale = o.releasePurpose === 'SALE';
      out.push({
        key: i === 0 ? `OUT-${o.id}` : `OUT-${o.id}-${l.no}`, source: sale ? 'CAP_SALE' : 'CAP_VO', gateIn: false, containerNo: c.containerNo, size: c.size, type: c.type, isoCode: iso(c),
        at: l.at, ref: sale ? o.saleCode || '' : o.bookingNo, eqdStatus: sale ? '8' : '2', dossierCode: o.gateOutCode,
        problem: sale && !o.saleCode ? 'Thiếu Sale code' : undefined,
      });
    });
  }

  // Gate-out: Xuất tàu — giờ thực tế từng cont (DEC-196)
  for (const l of state.vesselLists || []) {
    if (l.mode !== 'XUAT_TAU') continue;
    for (const i of l.items) {
      if (i.status !== 'DONE' || !inRange(i.doneAt, from, to)) continue;
      const c = i.containerId ? contById.get(i.containerId) : undefined;
      if (!c || !mine(c.shippingLineCode)) continue;
      out.push({
        key: `XT-${i.id}`, source: 'XUAT_TAU', gateIn: false, containerNo: i.containerNo, size: c.size, type: c.type, isoCode: iso(c),
        at: i.doneAt!, ref: l.destinationPort || '', eqdStatus: '8', dossierCode: i.dossierCode || c.masterDossierCode,
        problem: l.destinationPort ? undefined : `Danh sách tàu ${l.vesselName} chưa có mã cảng đến`,
      });
    }
  }

  // Theo giờ; cùng cont cùng giờ thì gate-in trước gate-out
  return out.sort((a, b) => a.at.localeCompare(b.at) || Number(b.gateIn) - Number(a.gateIn));
}

// Tạo file CODECO của 1 giờ. stamp = giờ tạo file (tên file + mã tham chiếu yyyyMMddHHmm). Tin thiếu dữ liệu / thiếu mã size-type bị bỏ ra.
export function buildCodecoFile(events: CodecoEvent[], stamp: Date, cfg: CodecoConfig) {
  const ref = ediDateTime(stamp);
  const p = vnParts(stamp);
  const skipped: { event: CodecoEvent; reason: string }[] = [];
  const lines: string[] = [`UNB+UNOA:1+${cfg.sender}+${cfg.receiver}+${String(p.y).slice(2)}${p.mo}${p.d}:${p.h}${p.mi}+${ref}'`];
  let n = 0;
  for (const ev of events) {
    const st = codecoSizeType(ev, cfg);
    const reason = ev.problem || (!st ? `Chưa có mã ${cfg.codeSet === 'ISO' ? 'ISO' : 'EDI'} cho ${ev.size}${ev.type}` : !ev.ref ? 'Thiếu RFF+BN' : '');
    if (reason) {
      skipped.push({ event: ev, reason });
      continue;
    }
    n += 1;
    const msg = [
      `UNH+${n}+CODECO:D:95B:UN:ITG14'`,
      `BGM+${ev.gateIn ? '34' : '36'}+${ref}-${n}'`,
      `NAD+CF+${cfg.partnerCode}'`,
      `GID+1'`,
      ev.gateIn ? `EQD+CN+${ev.containerNo}+${st}:102:5+++4'` : `EQD+CN+${ev.containerNo}+${st}:102:5++${ev.eqdStatus}+4'`,
      `RFF+BN:${ev.ref}'`,
      `DTM+7:${ediDateTime(ev.at)}:203'`,
      `LOC+165+${cfg.location}:139:6+${cfg.terminal}:TER:ZZZ'`,
      ...(ev.gateIn ? [`DAM+1+${ev.damage}'`] : []),
      `TDT+1++3++${cfg.truckCarrier}:172:20'`,
      `CNT+16:1'`,
    ];
    lines.push(...msg, `UNT+${msg.length + 1}+${n}'`);
  }
  lines.push(`UNZ+${n}+${ref}'`);
  // DEC-232 (Q-049): giờ không có tin hợp lệ → không tạo / không gửi file (empty)
  return { fileName: `${ref}.txt`, content: lines.join(cfg.lineBreak) + cfg.lineBreak, count: n, skipped, empty: n === 0 };
}
