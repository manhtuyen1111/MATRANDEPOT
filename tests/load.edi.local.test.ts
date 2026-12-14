// ============================================================================
// THỬ TẢI EDI + BÁO CÁO + ĐẢO CHUYỂN (2026-12-14, người dùng: "1 ngày 300 out, 300–500 in có chạy ổn định không").
// CHỈ chạy với Supabase LOCAL và khi bật MATRAN_LOAD=1 (giống tests/load.local.test.ts). Dọn bằng `npx supabase db reset`.
//   MATRAN_LOAD=1 MATRAN_LOCAL_SUPABASE_URL=… MATRAN_LOCAL_ANON_KEY=… MATRAN_LOCAL_SERVICE_KEY=… npx vitest run tests/load.edi.local.test.ts
// Mỗi ngày (MATRAN_EDI_DAYS ngày, mặc định 30 — đủ khoảng dò lại 30 ngày của EDI):
//   400 Hạ vỏ + 100 Nhập tàu (IN) · 300 Cấp vỏ (OUT) · 200 lượt Đảo chuyển — hãng MSK, rải đều 24 giờ.
// Đo: tạo file EDI từng giờ của ngày đông nhất (đủ tin, đúng số), dò lại 30 ngày, đối chiếu; báo cáo Hạ vỏ / Cấp vỏ / Xe nâng /
//     Nhập tàu (trang + Excel); mở app Xe nâng + danh sách Đảo chuyển + đảo chuyển thật qua RPC.
// ============================================================================
import { beforeAll, describe, expect, it } from 'vitest';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { loadStaffSession, signIn } from '../src/services/remote/session';
import { createWorkingSync, loadEdiState, loadReportAll, loadReportPage, loadWorkingState } from '../src/services/remote/loadWorking';
import { toAuthPassword, usernameToEmail } from '../src/services/authPassword';
import { formatDateTime } from '../src/services/datetime';
import { buildCodecoFile, codecoEvents } from '../src/services/carriers/standards/codeco';
import { MAERSK_CODECO } from '../src/services/carriers/maersk/config';
import { ediReconcile, stuckEdiEvents } from '../src/services/ediTransfer';
import { collectAllPages, gateInSheet, gateOutSheet, queryGateInReport, queryGateOutReport, queryVesselReport } from '../src/services/reports';
import { yardProgress } from '../src/services/yardStatus';
import type { DepotState } from '../src/services/depotStore';

const ENV = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env || {};
const URL = ENV.MATRAN_LOCAL_SUPABASE_URL;
const ANON = ENV.MATRAN_LOCAL_ANON_KEY;
const SERVICE = ENV.MATRAN_LOCAL_SERVICE_KEY;
const run = ENV.MATRAN_LOAD === '1' && Boolean(URL && ANON && SERVICE && /127\.0\.0\.1|localhost/.test(URL || ''));
const DAYS = Number(ENV.MATRAN_EDI_DAYS || 30);
const IN_HV = 400;
const IN_NT = 100;
const OUT = 300;
const SHIFT = 200;
const DAY = 86_400_000;
const HOUR = 3_600_000;
const PASSWORD = '123456';
const LINE = MAERSK_CODECO.partnerCode; // MSK

describe.skipIf(!run)(`Thử tải EDI / báo cáo / đảo chuyển: ${DAYS} ngày × (${IN_HV + IN_NT} in, ${OUT} out, ${SHIFT} đảo chuyển)`, () => {
  const admin = run ? createClient(URL!, SERVICE!, { auth: { persistSession: false } }) : null!;
  const letters = Array.from({ length: 3 }, () => String.fromCharCode(65 + Math.floor(Math.random() * 26))).join('');
  const block = `BLOCK-E${letters}`;
  // Ngày đông nhất = 24 giờ tròn vừa qua (giờ tròn → mỗi giờ 1 file như edi-send)
  const end = Math.floor(Date.now() / HOUR) * HOUR;
  let client: SupabaseClient;
  let forklift: SupabaseClient;
  let base: DepotState;
  const seeded = { inDay: 0, outDay: 0 };

  const insert = async (table: string, rows: Record<string, unknown>[]) => {
    for (let i = 0; i < rows.length; i += 1000) {
      const { error } = await admin.from(table).insert(rows.slice(i, i + 1000));
      if (error) throw new Error(`${table}: ${error.message}`);
    }
  };
  const ensureUser = async (username: string, code: string, fullName: string, role: string): Promise<string> => {
    const found = await admin.from('staff').select('id').eq('username', username).maybeSingle();
    if (found.data) return found.data.id;
    const created = await admin.auth.admin.createUser({ email: usernameToEmail(username), password: toAuthPassword(PASSWORD), email_confirm: true });
    if (created.error) throw new Error(created.error.message);
    const id = created.data.user!.id;
    await admin.from('staff').insert({ id, staff_code: code, username, full_name: fullName, must_change_password: false });
    await admin.from('staff_roles').insert({ staff_id: id, role });
    return id;
  };
  const measure = async <T,>(label: string, fn: () => Promise<T> | T): Promise<T> => {
    const t0 = performance.now();
    const out = await fn();
    console.log(`[EDI-LOAD] ${label}: ${Math.round(performance.now() - t0)} ms`);
    return out;
  };

  beforeAll(async () => {
    const staffId = await ensureUser('admin', 'NV001', 'Quản trị hệ thống', 'ADMIN');
    await ensureUser('xn.load', 'NV002', 'Xe nâng thử tải', 'FORKLIFT');
    const by = 'Quản trị hệ thống';
    if (!(await admin.from('partners').select('code').eq('code', LINE).maybeSingle()).data) {
      await insert('partners', [{ code: LINE, name: 'MAERSK', is_shipping_line: true }]);
    }
    await insert('yard_blocks', [{ code: block, name: 'Block thử tải EDI', capacity: 1_000_000 }]);

    const t0 = performance.now();
    let seq = 0;
    for (let d = 0; d < DAYS; d++) {
      const at = (i: number, per: number) => new Date(end - d * DAY - Math.floor(((i + 0.5) * DAY) / per)).toISOString();
      const rows: Record<string, Record<string, unknown>[]> = {
        gate_in_orders: [], containers: [], vessel_lists: [], vessel_list_items: [], release_bookings: [], gate_out_orders: [], location_history: [],
      };
      const common = { condition_class: 'AV', damage_remarks: [], cleaning_items: ['KHÔNG VỆ SINH'], stuffing_class: 'E', manufacture_year: 2018 };
      const dayConts: { id: string; code: string; no: string }[] = [];
      // IN — Hạ vỏ
      for (let i = 0; i < IN_HV; i++, seq++) {
        const key = `${letters}${String(seq).padStart(7, '0')}`;
        const code = `HV-E${key}`;
        const no = `E${letters}${String(seq).padStart(7, '0')}`;
        const [gi, ci] = [crypto.randomUUID(), crypto.randomUUID()];
        rows.gate_in_orders.push({ id: gi, code, ...common, field_by: staffId, field_by_name: by, field_at: at(i, IN_HV), next_departments: [], status: 'GATE_IN_OK',
          container_no: no, size: '40', type: 'HC', shipping_line_code: LINE, customer_name: 'KHÁCH THỬ TẢI', truck_no: '15C-000.00', fee_amount: 0, created_at: at(i, IN_HV), gate_in_ok_at: at(i, IN_HV) });
        rows.containers.push({ id: ci, dossier_code: code, gate_in_id: gi, container_no: no, size: '40', type: 'HC', shipping_line_code: LINE, ...common, quotation_items: [],
          active_qr_code: `QR-${code}`, status: 'IN_YARD', current_block: block, gate_in_at: at(i, IN_HV), customer_name: 'KHÁCH THỬ TẢI' });
        rows.location_history.push({ performed_at: at(i, IN_HV), container_id: ci, dossier_code: code, container_no: no, from_location: 'CỔNG', to_location: block, action: 'INITIAL_BLOCK', reason: 'Hạ vỏ', performed_by_name: by });
        dayConts.push({ id: ci, code, no });
      }
      // IN — Nhập tàu (1 danh sách / ngày)
      const listId = crypto.randomUUID();
      rows.vessel_lists.push({ id: listId, mode: 'NHAP_TAU', vessel_name: `TAU E${letters}${d}`, shipping_line_code: LINE, planned_at: at(0, 1), truck_nos: ['15C-111.11'], status: 'APPROVED', created_by_name: by });
      for (let i = 0; i < IN_NT; i++, seq++) {
        const key = `${letters}${String(seq).padStart(7, '0')}`;
        const code = `NT-E${key}`;
        const no = `E${letters}${String(seq).padStart(7, '0')}`;
        const ci = crypto.randomUUID();
        rows.containers.push({ id: ci, dossier_code: code, container_no: no, size: '40', type: 'HC', shipping_line_code: LINE, ...common, quotation_items: [],
          active_qr_code: `QR-${code}`, status: 'IN_YARD', current_block: block, gate_in_at: at(i, IN_NT), customer_name: LINE });
        rows.vessel_list_items.push({ list_id: listId, container_no: no, size: '40', type: 'HC', status: 'DONE', dossier_code: code, container_id: ci, truck_no: '15C-111.11', ...common,
          inspected_by_name: by, inspected_at: at(i, IN_NT), done_by_name: by, done_at: at(i, IN_NT) });
        dayConts.push({ id: ci, code, no });
      }
      // OUT — Cấp vỏ: 300 cont đã vào trong ngày, nâng ra sau khi vào
      for (let i = 0; i < OUT; i++) {
        const c = dayConts[i];
        const cRow = rows.containers.find((x) => x.id === c.id)!;
        const outAt = new Date(new Date(String(cRow.gate_in_at)).getTime() + 30 * 60_000);
        if (outAt.getTime() >= end) continue; // ngoài cửa sổ đo
        cRow.status = 'GATED_OUT';
        cRow.gate_out_at = outAt.toISOString();
        cRow.current_block = null;
        const bi = crypto.randomUUID();
        rows.release_bookings.push({ id: bi, booking_no: `5630${String(seq + i).padStart(5, '0')}`, requester_name: LINE, receiver_name: 'KHÁCH THỬ TẢI', size: '40', type: 'HC', created_at: outAt.toISOString() });
        rows.gate_out_orders.push({ code: `CV-E${letters}${d}-${i}`, booking_id: bi, booking_no: `5630${String(seq + i).padStart(5, '0')}`, container_id: c.id, dossier_code: c.code, container_no: c.no,
          truck_no: '15C-999.99', receiver_name: 'KHÁCH THỬ TẢI', created_by_name: by, status: 'GATE_OUT_OK', created_at: outAt.toISOString(), confirmed_by_name: by, confirmed_at: outAt.toISOString() });
        rows.location_history.push({ performed_at: outAt.toISOString(), container_id: c.id, dossier_code: c.code, container_no: c.no, from_location: block, to_location: 'CỔNG', action: 'GATE_OUT_CLEAR', reason: 'Cấp vỏ', performed_by_name: by });
        if (d === 0) seeded.outDay++;
      }
      // Đảo chuyển (cont còn trong bãi)
      const stay = dayConts.slice(OUT);
      for (let i = 0; i < SHIFT; i++) {
        const c = stay[i % stay.length];
        rows.location_history.push({ performed_at: at(i, SHIFT), container_id: c.id, dossier_code: c.code, container_no: c.no, from_location: block, to_location: `${block}-${(i % 9) + 1}`, action: 'YARD_SHIFT', reason: 'Đảo chuyển', performed_by_name: by });
      }
      if (d === 0) seeded.inDay = IN_HV + IN_NT;
      await insert('gate_in_orders', rows.gate_in_orders);
      await insert('vessel_lists', rows.vessel_lists);
      await Promise.all([insert('containers', rows.containers), insert('release_bookings', rows.release_bookings)]);
      await Promise.all([insert('vessel_list_items', rows.vessel_list_items), insert('gate_out_orders', rows.gate_out_orders), insert('location_history', rows.location_history)]);
      if (d % 5 === 0) console.log(`[EDI-LOAD] đã nạp ${d + 1} / ${DAYS} ngày — ${Math.round((performance.now() - t0) / 1000)} giây`);
    }

    client = createClient(URL!, ANON!, { auth: { persistSession: false } });
    await signIn(client, 'admin', PASSWORD);
    forklift = createClient(URL!, ANON!, { auth: { persistSession: false } });
    await signIn(forklift, 'xn.load', PASSWORD);
    base = await createWorkingSync(client, (await loadStaffSession(client))!).full();
  }, 3_600_000);

  it('EDI: tạo file từng giờ của ngày đông nhất — đủ tin IN / OUT, không giờ nào chậm', async () => {
    let ins = 0;
    let outs = 0;
    let slowest = 0;
    const t0 = performance.now();
    for (let h = 24; h >= 1; h--) {
      const from = new Date(end - h * HOUR);
      const to = new Date(end - (h - 1) * HOUR);
      const a = performance.now();
      const st = await loadEdiState(client, base, { from: from.toISOString(), to: to.toISOString() });
      const ev = codecoEvents(st, { from, to }, MAERSK_CODECO).filter((e) => e.containerNo.startsWith(`E${letters}`));
      const file = buildCodecoFile(ev, to, MAERSK_CODECO);
      slowest = Math.max(slowest, performance.now() - a);
      ins += ev.filter((e) => e.gateIn).length;
      outs += ev.filter((e) => !e.gateIn).length;
      expect(file.skipped.filter((x) => x.event.containerNo.startsWith(`E${letters}`))).toEqual([]);
    }
    console.log(`[EDI-LOAD] 24 file giờ: ${Math.round(performance.now() - t0)} ms (giờ chậm nhất ${Math.round(slowest)} ms) — ${ins} IN, ${outs} OUT`);
    expect(ins).toBe(seeded.inDay);
    expect(outs).toBe(seeded.outDay);
    expect(slowest).toBeLessThan(15_000);
  }, 1_800_000);

  it('EDI: dò lại 30 ngày (tin bị kẹt) + Đối chiếu 1 ngày', async () => {
    const from = new Date(end - Math.min(DAYS, 30) * DAY);
    const st = await measure('Tải dữ liệu EDI 30 ngày', () => loadEdiState(client, base, { from: from.toISOString(), to: new Date(end).toISOString() }));
    const stuck = await measure('Dò tin bị kẹt (30 ngày)', () => stuckEdiEvents(st, MAERSK_CODECO, new Date(end)));
    console.log(`[EDI-LOAD]   → ${stuck.length} tin chưa vào file (chưa tạo file nào trên local nên = toàn bộ lượt cũ hơn 2 giờ)`);
    const rec = await measure('Đối chiếu 1 ngày', () => ediReconcile(st, MAERSK_CODECO, { from: new Date(end - DAY), to: new Date(end) }));
    expect(rec.filter((r) => r.event.containerNo.startsWith(`E${letters}`)).length).toBe(seeded.inDay + seeded.outDay);
  }, 1_800_000);

  it('Báo cáo Văn phòng: Hạ vỏ / Cấp vỏ (trang + Excel), Nhập tàu, Xe nâng', async () => {
    const me = (await loadStaffSession(client))!;
    for (const days of [1, 30]) {
      const f = { from: new Date(end - days * DAY).toISOString(), to: new Date(end).toISOString() };
      const hv = await measure(`Hạ vỏ ${days} ngày — trang 1`, () => loadReportPage(client, base, 'HA_VO', f, 1, 50));
      const cv = await measure(`Cấp vỏ ${days} ngày — trang 1`, () => loadReportPage(client, base, 'CAP_VO', f, 1, 50));
      const xn = await measure(`Xe nâng ${days} ngày — trang 1 (Đảo chuyển)`, () => loadReportPage(client, base, 'XE_NANG', { ...f, action: 'YARD_SHIFT' }, 1, 50));
      console.log(`[EDI-LOAD]   → tổng: Hạ vỏ ${hv.total}, Cấp vỏ ${cv.total}, Đảo chuyển ${xn.total}`);
      const screen = { dateFrom: formatDateTime(new Date(f.from)), dateTo: formatDateTime(new Date(f.to)) };
      const allHv = await measure(`Excel Hạ vỏ ${days} ngày — tải theo đợt`, () => loadReportAll(client, base, 'HA_VO', f));
      const sHv = await measure(`Excel Hạ vỏ ${days} ngày — dựng sheet`, () => gateInSheet('HẠ VỎ', collectAllPages((p, n) => queryGateInReport(allHv, 'CUSTOMER_RETURN', screen, p, n)), allHv));
      const allCv = await measure(`Excel Cấp vỏ ${days} ngày — tải theo đợt`, () => loadReportAll(client, base, 'CAP_VO', f));
      const sCv = await measure(`Excel Cấp vỏ ${days} ngày — dựng sheet`, () => gateOutSheet('CẤP VỎ', allCv, collectAllPages((p, n) => queryGateOutReport(allCv, ['EMPTY_RELEASE'], screen, p, n))));
      console.log(`[EDI-LOAD]   → Excel: Hạ vỏ ${sHv.rows.length} dòng, Cấp vỏ ${sCv.rows.length} dòng`);
      expect(sHv.rows.length).toBe(allHv.gateInOrders.length);
      if (days === 1) {
        const st = await measure('Nhập tàu 1 ngày — tải + báo cáo', async () => queryVesselReport(await loadWorkingState(client, me, f), 'NHAP_TAU', screen, 1, 50));
        console.log(`[EDI-LOAD]   → Nhập tàu ${st.total} dòng`);
      }
    }
  }, 1_800_000);

  it('Đảo chuyển: mở app Xe nâng + danh sách + đảo chuyển thật 20 cont qua RPC', async () => {
    const me = (await loadStaffSession(forklift))!;
    const st = await measure('Mở app — Xe nâng', () => createWorkingSync(forklift, me).full());
    const list = await measure('Danh sách Đảo chuyển (lọc + tiến độ + sắp xếp)', () =>
      st.containers.filter((c) => (c.status === 'IN_YARD' || c.status === 'ALLOCATED') && c.currentBlock).map((c) => ({ c, p: yardProgress(st, c) })).sort((a, b) => a.c.containerNo.localeCompare(b.c.containerNo)));
    console.log(`[EDI-LOAD]   → ${list.length} cont trong bãi`);
    const mine = list.filter((x) => x.c.containerNo.startsWith(`E${letters}`)).slice(0, 20);
    let slowest = 0;
    for (const [i, x] of mine.entries()) {
      const a = performance.now();
      const { error } = await forklift.rpc('shift_container', { p_request_id: crypto.randomUUID(), p_container_id: x.c.id, p_block: block, p_bay: String((i % 9) + 1), p_row: null, p_tier: null, p_note: null });
      if (error) throw new Error(`shift_container: ${error.message}`);
      slowest = Math.max(slowest, performance.now() - a);
    }
    console.log(`[EDI-LOAD] Đảo chuyển 20 cont qua RPC: chậm nhất ${Math.round(slowest)} ms / lần`);
    expect(mine.length).toBe(20);
  }, 1_800_000);
});
