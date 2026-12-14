// ============================================================================
// CHẾ ĐỘ DATABASE — tải "dữ liệu đang làm việc" thành DepotState để giao diện dùng như bản Demo (DEC-155).
// N1: danh mục + nhân viên + công ty. Dữ liệu tác nghiệp (container, hồ sơ, phiếu thu…) nối dần từ N3.
// ============================================================================
import type { SupabaseClient } from '@supabase/supabase-js';
import type { PrintDocKey, PrintFormat, AppRole, CedexCode, DepotFeeCatalogItem, Partner, RepairCode, RepairTeam, StaffUser, StuffingClassItem, YardBlock } from '../../types/depot';
import { canOpenMenu } from '../permissions';
import { createCleanState, type DepotState } from '../depotStore';
import type { StaffSession } from './session';
import { mapStaffProfile, STAFF_PROFILE_COLUMNS, type StaffProfileRow } from './session';

async function rows<T>(query: PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const { data, error } = await query;
  if (error) throw new Error(`Không tải được dữ liệu: ${error.message}`);
  return data || [];
}

// Đọc hết theo trang 1000 dòng (Supabase giới hạn số dòng mỗi lần đọc)
async function allRows<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const part = await rows(page(from, from + 999));
    out.push(...part);
    if (part.length < 1000) return out;
  }
}

export async function loadCatalogState(client: SupabaseClient, me: StaffSession): Promise<DepotState> {
  // DEC-206: CODE CEDEX / MÃ SỬA CHỮA (có thể hàng nghìn dòng) — chỉ tải cho người xem được Danh mục Sửa chữa, máy hiện trường không tải
  const meUser = { id: me.id, staffCode: me.staffCode, fullName: me.fullName, email: me.email, roles: me.roles, isActive: me.isActive };
  const seesCedex = canOpenMenu(meUser, 'DM_SUA_CHUA');
  // DEC-209: máy Giám định tải phần nhỏ — MÃ BỘ PHẬN / MÃ HƯ HỎNG / MÃ PP SỬA CHỮA đang dùng (nhập chỗ hư 5 bước); không tải MÃ SỬA CHỮA
  const surveyCedex = !seesCedex && (canOpenMenu(meUser, 'GD_HA_VO') || canOpenMenu(meUser, 'GD_NHAP_TAU'));
  const none = Promise.resolve([] as never[]);
  const cedexCols = 'id, shipping_line_code, kind, code, name, note, is_active, side_codes, row_codes, col_codes, damage_codes, methods, eeir_type';
  type CedexRow = {
    id: string; shipping_line_code: string; kind: CedexCode['kind']; code: string; name: string; note: string | null; is_active: boolean;
    side_codes: string[] | null; row_codes: string[] | null; col_codes: string[] | null; damage_codes: string[] | null; methods: string[] | null; eeir_type: number | null;
  };
  // 2026-12-06: CEDEX chạy song song với các danh mục khác (trước: 2 lượt nối tiếp)
  const cedexP = Promise.all([
    seesCedex
      ? allRows<CedexRow>((from, to) => client.from('cedex_codes').select(cedexCols).order('id').range(from, to))
      : surveyCedex
        ? allRows<CedexRow>((from, to) => client.from('cedex_codes').select(cedexCols).in('kind', ['COMPONENT', 'DAMAGE', 'METHOD']).eq('is_active', true).order('id').range(from, to))
        : none,
    seesCedex
      ? allRows<{ id: string; shipping_line_code: string; item_name: string; repair_mode: string; repair_name: string; max_qty: number | null; man_hour: number; repair_code: string; material_rate: number; is_active: boolean }>(
          (from, to) => client.from('repair_codes').select('id, shipping_line_code, item_name, repair_mode, repair_name, max_qty, man_hour, repair_code, material_rate, is_active').order('id').range(from, to)
        )
      : none,
  ]);
  const restP = Promise.all([
    rows<{ id: string; code: string; catalog_code: string | null; name: string; description: string | null; is_shipping_line: boolean; is_customer: boolean; allow_tts: boolean; is_priority: boolean; release_photo_required: boolean | null }>(
      client.from('partners').select('id, code, catalog_code, name, description, is_shipping_line, is_customer, allow_tts, is_priority, release_photo_required').eq('is_active', true).order('code')
    ),
    rows<{ code: string; catalog_code: string | null; name: string | null; description: string | null }>(client.from('container_sizes').select('code, catalog_code, name, description').eq('is_active', true).order('sort_order')),
    rows<{ code: string; catalog_code: string | null; name: string | null; description: string | null }>(client.from('container_types').select('code, catalog_code, name, description').eq('is_active', true).order('sort_order')),
    rows<{ code: string; name: string; max_bay: number; max_row: number; max_tier: number; capacity: number; description: string; is_inspection_rack: boolean; catalog_code: string | null }>(
      client.from('yard_blocks').select('code, name, max_bay, max_row, max_tier, capacity, description, is_inspection_rack, catalog_code').eq('is_active', true).order('code')
    ),
    rows<{ id: string; code: string; name: string; category: DepotFeeCatalogItem['category']; size: string | null; type: string | null; shipping_line_code: string | null; amount: number; is_active: boolean; valid_from: string | null; valid_to: string | null }>(
      client.from('fee_catalog').select('id, code, name, category, size, type, shipping_line_code, amount, is_active, valid_from, valid_to').order('code') /* DEC-248: tải cả biểu giá đã dừng để quản lý */
    ),
    rows<{ id: string; code: string; name: string; is_active: boolean; repair_team_members: { id: string; full_name: string; is_active: boolean; staff_id: string | null; grade_id: string | null }[] }>(
      client.from('repair_teams').select('id, code, name, is_active, repair_team_members(id, full_name, is_active, staff_id, grade_id)').order('code')
    ),
    rows<{ name: string; short_name: string; address: string; phone: string; email: string; tax_code: string; bank_account: string; bank_bin: string; bank_account_no: string; bank_account_name: string; print_formats?: Partial<Record<PrintDocKey, PrintFormat>> }>(
      client.from('company_profile').select('name, short_name, address, phone, email, tax_code, bank_account, bank_bin, bank_account_no, bank_account_name, print_formats')
    ),
    // Admin đọc được toàn bộ nhân viên (RLS); người khác chỉ thấy chính mình
    // DEC-191: + thông tin chi tiết (RLS: Admin đọc mọi người, nhân viên chỉ đọc của mình)
    rows<{ id: string; staff_code: string; username: string; full_name: string; email: string | null; is_active: boolean; staff_roles: { role: AppRole }[] } & StaffProfileRow>(
      client.from('staff').select(`id, staff_code, username, full_name, email, is_active, staff_roles(role), ${STAFF_PROFILE_COLUMNS}`).order('staff_code')
    ),
    // DEC-166: Phân loại đóng hàng theo hãng tàu (cả mã ngừng dùng — màn Danh mục hiện để mở lại)
    rows<{ id: string; shipping_line_code: string; code: string; catalog_code: string | null; name: string | null; description: string | null; is_active: boolean }>(
      client.from('stuffing_classes').select('id, shipping_line_code, code, catalog_code, name, description, is_active').order('shipping_line_code').order('sort_order')
    ),
    // DEC-173: bậc thợ sửa chữa (cả bậc ngưng — Danh mục hiện để mở lại)
    rows<{ id: string; code: string; name: string; hourly_rate: number; is_active: boolean }>(
      client.from('repair_grades').select('id, code, name, hourly_rate, is_active').order('code')
    ),
    // DEC-175: vượt giờ sửa chữa (1 dòng)
    rows<{ threshold_hours: number; hourly_rate: number }>(client.from('repair_overtime_settings').select('threshold_hours, hourly_rate')),
    // DEC-195: mã ISO 6346 theo Size + Type
    rows<{ size: string; type: string; iso_code: string }>(client.from('container_iso_codes').select('size, type, iso_code')),
  ]);
  const [[cedex, repairCodes], [partners, sizes, types, blocks, fees, teams, company, staff, stuffing, grades, overtime, isoCodes]] = await Promise.all([cedexP, restP]);

  const currentUser: StaffUser = { id: me.id, staffCode: me.staffCode, fullName: me.fullName, email: me.email, roles: me.roles, isActive: me.isActive };
  const base = createCleanState();
  return {
    ...base,
    currentUser,
    staffUsers: staff.length
      ? staff.map((s) => ({ id: s.id, staffCode: s.staff_code, fullName: s.full_name, email: s.email || `${s.username}@matrandepot.local`, roles: (s.staff_roles || []).map((r) => r.role), isActive: s.is_active, ...mapStaffProfile(s) }))
      : [currentUser],
    partners: partners.map((p): Partner => ({ id: p.id, code: p.code, catalogCode: p.catalog_code || undefined, name: p.name, description: p.description || undefined, isShippingLine: p.is_shipping_line, isCustomer: p.is_customer, allowTts: p.allow_tts, isPriority: p.is_priority, releasePhotoRequired: p.release_photo_required ?? undefined })),
    containerSizes: sizes.map((s) => s.code),
    containerTypes: types.map((t) => t.code),
    sizeCatalogCodes: Object.fromEntries(sizes.filter((s) => s.catalog_code).map((s) => [s.code, s.catalog_code as string])), // DEC-219
    typeCatalogCodes: Object.fromEntries(types.filter((t) => t.catalog_code).map((t) => [t.code, t.catalog_code as string])),
    sizeDetails: Object.fromEntries(sizes.map((s) => [s.code, { name: s.name || '', description: s.description || '' }])),
    typeDetails: Object.fromEntries(types.map((t) => [t.code, { name: t.name || '', description: t.description || '' }])),
    containerIsoCodes: isoCodes.map((r) => ({ size: r.size, type: r.type, isoCode: r.iso_code })),
    cedexCodes: cedex.map((c): CedexCode => ({
      id: c.id, shippingLineCode: c.shipping_line_code, kind: c.kind, code: c.code, name: c.name, note: c.note || undefined, isActive: c.is_active,
      ...(c.kind === 'COMPONENT' ? { sides: c.side_codes || [], rows: c.row_codes || [], cols: c.col_codes || [], damageCodes: c.damage_codes || [], methods: c.methods || [] } : {}),
      ...(c.kind === 'DAMAGE' && c.eeir_type != null ? { eeirType: c.eeir_type } : {}),
    })),
    repairCodes: repairCodes.map((c): RepairCode => ({
      id: c.id, shippingLineCode: c.shipping_line_code, itemName: c.item_name, repairMode: c.repair_mode, repairName: c.repair_name,
      maxQty: c.max_qty ?? undefined, manHour: Number(c.man_hour), repairCode: c.repair_code, materialRate: Number(c.material_rate), isActive: c.is_active,
    })),
    stuffingClasses: stuffing.map((s): StuffingClassItem => ({ id: s.id, shippingLineCode: s.shipping_line_code, code: s.code, catalogCode: s.catalog_code || undefined, name: s.name || undefined, description: s.description || undefined, isActive: s.is_active })),
    yardBlocks: blocks.map((b): YardBlock => ({
      blockCode: b.code, blockName: b.name, maxBay: b.max_bay, maxRow: b.max_row, maxTier: b.max_tier, capacity: b.capacity,
      description: b.description, isInspectionRack: b.is_inspection_rack, catalogCode: b.catalog_code || undefined,
    })),
    feeCatalog: fees.map((f): DepotFeeCatalogItem => ({
      id: f.id, code: f.code, name: f.name, category: f.category, size: f.size || undefined, type: f.type || undefined,
      shippingLineCode: f.shipping_line_code || 'ALL', defaultAmountInclVat: Number(f.amount),
      active: f.is_active, validFrom: f.valid_from || undefined, validTo: f.valid_to || undefined,
    })),
    repairTeams: teams.map((t): RepairTeam => ({
      id: t.id, code: t.code, name: t.name, isActive: t.is_active,
      members: (t.repair_team_members || []).map((m) => ({ id: m.id, fullName: m.full_name, isActive: m.is_active, staffUserId: m.staff_id || undefined, gradeId: m.grade_id || undefined })),
    })),
    repairGrades: grades.map((g) => ({ id: g.id, code: g.code, name: g.name, hourlyRate: Number(g.hourly_rate), isActive: g.is_active })),
    repairOvertime: overtime[0] ? { thresholdHours: Number(overtime[0].threshold_hours), hourlyRate: Number(overtime[0].hourly_rate) } : base.repairOvertime,
    companyProfile: company[0]
      ? { name: company[0].name, shortName: company[0].short_name, address: company[0].address, phone: company[0].phone, email: company[0].email, taxCode: company[0].tax_code, bankAccount: company[0].bank_account,
          bankBin: company[0].bank_bin || undefined, bankAccountNo: company[0].bank_account_no || undefined, bankAccountName: company[0].bank_account_name || undefined, printFormats: company[0].print_formats || undefined }
      : base.companyProfile,
  };
}
