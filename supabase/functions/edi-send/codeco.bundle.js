// TỰ SINH bởi npm run build:edge (src/services/edi/serverEntry.ts) — KHÔNG SỬA TAY

// src/services/permissions.ts
var PERMISSIONS = {
  GATE_IN_FIELD: ["INSPECTOR", "MANAGER"],
  GATE_IN_OFFICE: ["OFFICE", "MANAGER"],
  PAYMENT_CONFIRM: ["OFFICE", "MANAGER"],
  // DEC-035: Văn phòng được hoàn tất thêm Vệ sinh và Xe nâng; Báo giá / Sửa chữa chỉ bộ phận đó
  CLEANING_COMPLETE: ["CLEANING", "OFFICE"],
  FORKLIFT_OPS: ["FORKLIFT", "OFFICE", "MANAGER"],
  QUOTATION: ["QUOTATION"],
  REPAIR: ["REPAIR_STAFF"],
  YARD_LOCATION_CORRECT: ["OFFICE", "MANAGER"],
  CONTAINER_LOCK: ["OFFICE", "MANAGER"],
  OFFICE_NOTE: ["OFFICE", "MANAGER"],
  RELEASE_ORDER: ["OFFICE", "MANAGER"],
  GATE_OUT_CONFIRM: ["FORKLIFT", "OFFICE", "MANAGER"],
  // DEC-047: bỏ vai trò Kế toán — Văn phòng tạo phiếu thu TTT và xác nhận tiền mặt
  RECEIPT_VIEW: ["OFFICE", "MANAGER", "ACCOUNTANT"],
  // DEC-111: thêm lại Kế toán — cập nhật ĐÃ XHD sau khi xuất hóa đơn trên MISA
  INVOICE_ISSUE: ["ACCOUNTANT"],
  PREPAID_RECEIPT_CREATE: ["OFFICE"],
  PREPAID_CASH_CONFIRM: ["OFFICE"],
  REPORT_FINANCE: ["OFFICE", "MANAGER"],
  DEMO_BANK_SIMULATOR: ["OFFICE", "MANAGER"],
  // DEC-069: NHẬP TÀU / XUẤT TÀU
  VESSEL_LIST_MANAGE: ["OFFICE", "MANAGER"],
  VESSEL_IMPORT_INSPECT: ["INSPECTOR", "MANAGER"],
  VESSEL_EXPORT_EXECUTE: ["INSPECTOR", "FORKLIFT", "MANAGER"],
  // DEC-236: Lái xe tự đăng ký số xe cho cont Nhập tàu
  VESSEL_TRUCK_REGISTER: ["DRIVER"],
  // DEC-240 (DEC-232 Q-054): EDI — xem / tạo / gửi lại file; thiết lập SFTP + tự động gửi chỉ Admin
  EDI_MANAGE: ["OFFICE", "MANAGER"],
  CATALOG_EDIT: [],
  // DEC-120: chỉ ADMIN xem / xử lý góp ý
  FEEDBACK_MANAGE: []
};
function hasRolePermission(user, allowedRoles) {
  if (!user.isActive) return false;
  if (user.roles.includes("ADMIN")) return true;
  return user.roles.some((r) => allowedRoles.includes(r));
}
var OFFICE_BLOCK = ["OFFICE", "MANAGER"];
var MENU_ACCESS = {
  DIEU_HANH: ["OFFICE", "MANAGER"],
  // 2026-12-05: màn Điều hành (chỉ đọc) — như Tồn vỏ
  TON_VO: ["OFFICE", "MANAGER"],
  GD_HA_VO: PERMISSIONS.GATE_IN_FIELD,
  VP_HA_VO: OFFICE_BLOCK,
  VP_CAP_VO: OFFICE_BLOCK,
  VP_PHIEU_THU: PERMISSIONS.RECEIPT_VIEW,
  VP_TRA_CHUNG_TU: PERMISSIONS.GATE_IN_OFFICE,
  VP_NHAP_TAU: ["OFFICE", "MANAGER"],
  VP_XUAT_TAU: ["OFFICE", "MANAGER"],
  GD_NHAP_TAU: PERMISSIONS.VESSEL_IMPORT_INSPECT,
  GD_XUAT_TAU: ["INSPECTOR", "MANAGER"],
  GD_CAP_VO: PERMISSIONS.GATE_IN_FIELD,
  // DEC-198
  XN_NHAP_TAU: PERMISSIONS.FORKLIFT_OPS,
  XN_XUAT_TAU: ["FORKLIFT", "MANAGER"],
  VS_CHO_VE_SINH: ["CLEANING", "OFFICE", "MANAGER"],
  XN_CHO_HA_VO: PERMISSIONS.FORKLIFT_OPS,
  XN_CHO_CAP_VO: PERMISSIONS.GATE_OUT_CONFIRM,
  XN_DAO_CHUYEN: PERMISSIONS.FORKLIFT_OPS,
  BG_CHO_BAO_GIA: PERMISSIONS.QUOTATION,
  SC_CHO_SUA_CHUA: PERMISSIONS.REPAIR,
  // DEC-179: báo cáo theo bộ phận — bộ phận xem báo cáo của mình; Văn phòng / Quản lý (+ Admin) xem tất cả
  BC_GD_CHI_TIET: ["INSPECTOR", ...OFFICE_BLOCK],
  BC_HA_VO: OFFICE_BLOCK,
  BC_CAP_VO: OFFICE_BLOCK,
  BC_NHAP_TAU: OFFICE_BLOCK,
  BC_XUAT_TAU: OFFICE_BLOCK,
  BC_VS_CHI_TIET: ["CLEANING", ...OFFICE_BLOCK],
  BC_XN_CHI_TIET: ["FORKLIFT", ...OFFICE_BLOCK],
  BC_SUA_CHUA: ["REPAIR_STAFF", ...OFFICE_BLOCK],
  BC_SC_SAN_LUONG: ["REPAIR_STAFF", ...OFFICE_BLOCK],
  BC_TONG_HOP: PERMISSIONS.REPORT_FINANCE,
  // DEC-180: tab trong Văn phòng
  BC_CONG_NO: PERMISSIONS.REPORT_FINANCE,
  // DEC-230
  BC_DOI_SOAT: PERMISSIONS.REPORT_FINANCE,
  // DEC-230
  // DEC-180: mục bộ phận trong menu Báo cáo — mở được khi xem được ít nhất 1 báo cáo con của bộ phận
  BC_BP_GIAM_DINH: ["INSPECTOR", ...OFFICE_BLOCK],
  BC_BP_VAN_PHONG: OFFICE_BLOCK,
  BC_BP_VE_SINH: ["CLEANING", ...OFFICE_BLOCK],
  BC_BP_XE_NANG: ["FORKLIFT", ...OFFICE_BLOCK],
  BC_BP_SUA_CHUA: ["REPAIR_STAFF", ...OFFICE_BLOCK],
  DM_SUA_CHUA: OFFICE_BLOCK,
  DM_CONG_TY: OFFICE_BLOCK,
  DM_KHACH_HANG: OFFICE_BLOCK,
  DM_HANG_TAU: OFFICE_BLOCK,
  DM_VI_TRI: OFFICE_BLOCK,
  DM_CONTAINER: OFFICE_BLOCK,
  DM_PHAN_LOAI: OFFICE_BLOCK,
  // DEC-166
  DM_BIEU_GIA: OFFICE_BLOCK,
  DM_USER: [],
  DM_MAU_IN: [],
  // DEC-242: chỉ Admin
  DM_DATABASE: [],
  // DEC-189: chỉ Admin (Admin thấy mọi menu — DEC-045)
  DH_EDI: ["OFFICE", "MANAGER"],
  // DEC-243: Điều hành → EDI Maersk — theo dõi / gửi lại file (như DEC-232)
  DM_EDI: [],
  // DEC-243: Cài đặt chung → EDI hãng tàu (chạy thử, SFTP, tự động gửi) — chỉ Admin
  DM_TON_DAU_KY: [],
  // DEC-227: Import tồn đầu kỳ — chỉ Admin
  LX_NHAP_TAU: PERMISSIONS.VESSEL_TRUCK_REGISTER,
  // DEC-236
  BC_GOP_Y: PERMISSIONS.FEEDBACK_MANAGE
  // DEC-120: chỉ Admin
};
function canOpenMenu(user, menuId) {
  return hasRolePermission(user, MENU_ACCESS[menuId]);
}

// src/services/stuffing.ts
var DEFAULT_STUFFING_CODES = ["M", "K", "E"];
function defaultStuffingClasses(partners) {
  return partners.filter((p) => p.isShippingLine).flatMap((p) => DEFAULT_STUFFING_CODES.map((code) => ({ id: `stf-${p.code}-${code}`, shippingLineCode: p.code, code, isActive: true })));
}

// src/types/depot.ts
var SWAP_REASON_LABELS = {
  KEN_VO: "Kh\xE1ch k\xE9n v\u1ECF, y\xEAu c\u1EA7u \u0111\u1ED5i cont kh\xE1c",
  DAMAGE: "Container ph\xE1t sinh h\u01B0 h\u1ECFng, kh\xF4ng \u0111\u1EE7 \u0111i\u1EC1u ki\u1EC7n c\u1EA5p kh\xE1ch"
};
var RETURN_REASON_LABELS = { ...SWAP_REASON_LABELS, CANCEL: "H\u1EE7y l\u1EC7nh c\u1EA5p v\u1ECF" };

// src/services/carriers/maersk/config.ts
var MAERSK_CODECO = {
  partnerCode: "MSK",
  sender: "VNHPHVI",
  receiver: "MAEU",
  location: "VNHPHVI",
  terminal: "HPHVI",
  truckCarrier: "HPHTRK",
  codeSet: "LEGACY",
  legacySizeType: { "20DC": "2200", "40DC": "4200", "40HC": "4200", "45HC": "4500" },
  lineBreak: "\n"
};

// src/services/depotOperations.ts
function containerIsoCode(state, c) {
  return c.isoCode || (state.containerIsoCodes || []).find((x) => x.size === c.size && x.type === c.type)?.isoCode || "";
}

// src/services/depotStore.ts
var INITIAL_CONTAINER_SIZES = ["20", "40", "45"];
var INITIAL_CONTAINER_TYPES = [
  "DC",
  "HC",
  "OT",
  "FR",
  "RF"
];
var INITIAL_CONTAINER_ISO_CODES = [
  { size: "20", type: "DC", isoCode: "22G1" },
  { size: "40", type: "DC", isoCode: "42G1" },
  { size: "40", type: "HC", isoCode: "45G1" },
  { size: "45", type: "HC", isoCode: "L5G1" },
  { size: "20", type: "RF", isoCode: "22R1" },
  { size: "40", type: "RF", isoCode: "45R1" },
  { size: "20", type: "OT", isoCode: "22U1" },
  { size: "40", type: "OT", isoCode: "42U1" },
  { size: "20", type: "FR", isoCode: "22P1" },
  { size: "40", type: "FR", isoCode: "42P1" }
];
var INITIAL_STAFF = [
  {
    id: "usr-admin",
    staffCode: "NV-001",
    fullName: "Nguy\u1EC5n Qu\u1EA3n Tr\u1ECB (Admin)",
    email: "admin@matrandepot.vn",
    roles: ["ADMIN", "MANAGER"],
    isActive: true
  },
  {
    id: "usr-office",
    staffCode: "NV-002",
    fullName: "Tr\u1EA7n Th\u1ECB Minh (V\u0103n Ph\xF2ng)",
    email: "office@matrandepot.vn",
    roles: ["OFFICE"],
    isActive: true
  },
  {
    id: "usr-inspector",
    staffCode: "NV-003",
    fullName: "L\xEA Ho\xE0ng Gi\xE1m \u0110\u1ECBnh (H\u1EA1 v\u1ECF & B\xE1o gi\xE1)",
    email: "inspector@matrandepot.vn",
    roles: ["INSPECTOR"],
    isActive: true
  },
  {
    id: "usr-quotation",
    staffCode: "NV-008",
    fullName: "Ng\xF4 Th\u1ECB B\xE1o Gi\xE1",
    email: "quotation@matrandepot.vn",
    roles: ["QUOTATION"],
    isActive: true
  },
  {
    id: "usr-forklift",
    staffCode: "NV-004",
    fullName: "Ph\u1EA1m Ho\xE0ng Xe N\xE2ng",
    email: "forklift@matrandepot.vn",
    roles: ["FORKLIFT"],
    isActive: true
  },
  {
    id: "usr-cleaning",
    staffCode: "NV-005",
    fullName: "V\u0169 V\u0103n V\u1EC7 Sinh",
    email: "cleaning@matrandepot.vn",
    roles: ["CLEANING"],
    isActive: true
  },
  {
    id: "usr-repair",
    staffCode: "NV-006",
    fullName: "\u0110\u1EB7ng K\u1EF9 Thu\u1EADt S\u1EEDa Ch\u1EEFa",
    email: "repair@matrandepot.vn",
    roles: ["REPAIR_STAFF"],
    isActive: true
  },
  {
    id: "usr-acc",
    staffCode: "NV-007",
    fullName: "\u0110\u1ED7 Th\u1ECB Thu (K\u1EBF to\xE1n)",
    email: "accounting@matrandepot.vn",
    roles: ["ACCOUNTANT"],
    // DEC-111
    isActive: true
  }
];
var INITIAL_PARTNERS = [
  {
    id: "pt-maersk",
    code: "MAERSK",
    name: "Maersk Line Vietnam",
    isShippingLine: true,
    isCustomer: false,
    allowTts: true
  },
  {
    id: "pt-one",
    code: "ONE",
    name: "Ocean Network Express (ONE)",
    isShippingLine: true,
    isCustomer: false,
    allowTts: true
  },
  {
    id: "pt-cosco",
    code: "COSCO",
    name: "COSCO Shipping Lines",
    isShippingLine: true,
    isCustomer: false,
    allowTts: true
  },
  {
    id: "pt-trans-vn",
    code: "VIETLOG",
    name: "C\xF4ng ty Ti\u1EBFp V\u1EADn Vi\u1EC7t (VietLog)",
    isShippingLine: false,
    isCustomer: true,
    allowTts: true
  },
  {
    id: "pt-haiphong",
    code: "HPT-TRANS",
    name: "V\u1EADn T\u1EA3i Nam H\u1EA3i",
    isShippingLine: false,
    isCustomer: true,
    allowTts: false
  }
];
var INITIAL_YARD_BLOCKS = [
  {
    blockCode: "BLOCK-A",
    blockName: "Khu A \u2014 Container AV S\u1EB5n s\xE0ng C\u1EA5p v\u1ECF",
    maxBay: 20,
    maxRow: 6,
    maxTier: 5,
    capacity: 300,
    description: "L\u01B0u b\xE3i container r\u1ED7ng \u0111\u1EA1t chu\u1EA9n c\u1EA5p v\u1ECF (AV)"
  },
  {
    blockCode: "BLOCK-B",
    blockName: "Khu B \u2014 Container L\u01B0u b\xE3i chung (ch\u1EC9 Block)",
    // DEC-082: không cấu hình Bay / Row / Tier → cont chỉ cần chọn Block, không giới hạn số cont
    maxBay: 0,
    maxRow: 0,
    maxTier: 0,
    capacity: 0,
    description: "Khu v\u1EF1c ch\u1EC9 qu\u1EA3n l\xFD theo Block \u2014 kh\xF4ng c\u1EA7n Bay / Row / Tier"
  },
  {
    blockCode: "BLOCK-CLEAN",
    blockName: "Khu V\u1EC7 Sinh (WP / WW / CC / RM / ML)",
    maxBay: 8,
    maxRow: 4,
    maxTier: 3,
    capacity: 60,
    description: "Khu v\u1EF1c th\u1EF1c hi\u1EC7n Qu\xE9t, R\u1EEDa n\u01B0\u1EDBc, H\xF3a ch\u1EA5t, Nh\u1ED5 \u0111inh, B\xF3c tem"
  },
  {
    blockCode: "BLOCK-DAMAGE",
    blockName: "Khu K\u1EC7 Gi\xE1m \u0110\u1ECBnh & X\u01B0\u1EDFng S\u1EEDa Ch\u1EEFa M&R",
    maxBay: 10,
    maxRow: 4,
    maxTier: 3,
    capacity: 80,
    description: "Khu v\u1EF1c container DAMAGE ch\u1EDD B\xE1o gi\xE1 v\xE0 S\u1EEDa ch\u1EEFa",
    isInspectionRack: true
    // DEC-109: mặc định là Kệ giám định, Admin đổi được
  }
];
var INITIAL_FEE_CATALOG = [
  // 1. BIỂU GIÁ NÂNG HẠ (Theo từng SIZE - TYPE - HÃNG TÀU)
  {
    id: "fee-lolo-20-dc-maersk",
    code: "LOLO_20_DC_MAERSK",
    name: "N\xE2ng h\u1EA1 v\u1ECF 20' DC \u2014 H\xE3ng t\xE0u MAERSK (\u0110\xE3 g\u1ED3m VAT)",
    category: "NANG_HA",
    size: "20",
    type: "DC",
    shippingLineCode: "MAERSK",
    defaultAmountInclVat: 45e4
  },
  {
    id: "fee-lolo-40-hc-maersk",
    code: "LOLO_40_HC_MAERSK",
    name: "N\xE2ng h\u1EA1 v\u1ECF 40' HC \u2014 H\xE3ng t\xE0u MAERSK (\u0110\xE3 g\u1ED3m VAT)",
    category: "NANG_HA",
    size: "40",
    type: "HC",
    shippingLineCode: "MAERSK",
    defaultAmountInclVat: 65e4
  },
  {
    id: "fee-lolo-20-dc-one",
    code: "LOLO_20_DC_ONE",
    name: "N\xE2ng h\u1EA1 v\u1ECF 20' DC \u2014 H\xE3ng t\xE0u ONE (\u0110\xE3 g\u1ED3m VAT)",
    category: "NANG_HA",
    size: "20",
    type: "DC",
    shippingLineCode: "ONE",
    defaultAmountInclVat: 44e4
  },
  {
    id: "fee-lolo-40-hc-one",
    code: "LOLO_40_HC_ONE",
    name: "N\xE2ng h\u1EA1 v\u1ECF 40' HC \u2014 H\xE3ng t\xE0u ONE (\u0110\xE3 g\u1ED3m VAT)",
    category: "NANG_HA",
    size: "40",
    type: "HC",
    shippingLineCode: "ONE",
    defaultAmountInclVat: 64e4
  },
  {
    id: "fee-lolo-20-dc-cosco",
    code: "LOLO_20_DC_COSCO",
    name: "N\xE2ng h\u1EA1 v\u1ECF 20' DC \u2014 H\xE3ng t\xE0u COSCO (\u0110\xE3 g\u1ED3m VAT)",
    category: "NANG_HA",
    size: "20",
    type: "DC",
    shippingLineCode: "COSCO",
    defaultAmountInclVat: 46e4
  },
  {
    id: "fee-lolo-40-hc-cosco",
    code: "LOLO_40_HC_COSCO",
    name: "N\xE2ng h\u1EA1 v\u1ECF 40' HC \u2014 H\xE3ng t\xE0u COSCO (\u0110\xE3 g\u1ED3m VAT)",
    category: "NANG_HA",
    size: "40",
    type: "HC",
    shippingLineCode: "COSCO",
    defaultAmountInclVat: 66e4
  },
  {
    id: "fee-lolo-45-hc-all",
    code: "LOLO_45_HC_ALL",
    name: "N\xE2ng h\u1EA1 v\u1ECF 45' HC \u2014 T\u1EA5t c\u1EA3 h\xE3ng t\xE0u (\u0110\xE3 g\u1ED3m VAT)",
    category: "NANG_HA",
    size: "45",
    type: "HC",
    shippingLineCode: "ALL",
    defaultAmountInclVat: 75e4
  },
  // 2. BIỂU GIÁ THU GOM RÁC
  {
    id: "fee-rac-20",
    code: "RAC_20",
    name: "Ph\xED thu gom r\xE1c cont 20' (\u0110\xE3 g\u1ED3m VAT)",
    category: "THU_GOM_RAC",
    size: "20",
    defaultAmountInclVat: 1e5
  },
  {
    id: "fee-rac-40",
    code: "RAC_40",
    name: "Ph\xED thu gom r\xE1c cont 40'/45' (\u0110\xE3 g\u1ED3m VAT)",
    category: "THU_GOM_RAC",
    size: "40",
    defaultAmountInclVat: 15e4
  },
  {
    id: "fee-rac-chung",
    code: "RAC_CHUNG",
    name: "Ph\xED thu gom r\xE1c ti\xEAu chu\u1EA9n b\xE3i (\u0110\xE3 g\u1ED3m VAT)",
    category: "THU_GOM_RAC",
    defaultAmountInclVat: 12e4
  },
  // 3. BIỂU GIÁ KHÁC (VỆ SINH / DỊCH VỤ BÃI)
  {
    id: "fee-vs-wp",
    code: "VS_WP",
    name: "Ph\xED v\u1EC7 sinh WP - Qu\xE9t (\u0110\xE3 g\u1ED3m VAT)",
    category: "KHAC",
    defaultAmountInclVat: 15e4
  },
  {
    id: "fee-vs-ww",
    code: "VS_WW",
    name: "Ph\xED v\u1EC7 sinh WW - R\u1EEDa n\u01B0\u1EDBc (\u0110\xE3 g\u1ED3m VAT)",
    category: "KHAC",
    defaultAmountInclVat: 25e4
  },
  {
    id: "fee-vs-cc",
    code: "VS_CC",
    name: "Ph\xED v\u1EC7 sinh CC - H\xF3a ch\u1EA5t (\u0110\xE3 g\u1ED3m VAT)",
    category: "KHAC",
    defaultAmountInclVat: 45e4
  },
  {
    id: "fee-vs-rm",
    code: "VS_RM",
    name: "Ph\xED nh\u1ED5 \u0111inh RM (\u0110\xE3 g\u1ED3m VAT)",
    category: "KHAC",
    defaultAmountInclVat: 15e4
  },
  {
    id: "fee-vs-ml",
    code: "VS_ML",
    name: "Ph\xED b\xF3c tem ML (\u0110\xE3 g\u1ED3m VAT)",
    category: "KHAC",
    defaultAmountInclVat: 15e4
  }
];
function createInitialState() {
  return {
    currentUser: INITIAL_STAFF[0],
    staffUsers: INITIAL_STAFF,
    partners: INITIAL_PARTNERS,
    yardBlocks: INITIAL_YARD_BLOCKS,
    containerSizes: INITIAL_CONTAINER_SIZES,
    containerTypes: INITIAL_CONTAINER_TYPES,
    containerIsoCodes: INITIAL_CONTAINER_ISO_CODES,
    stuffingClasses: defaultStuffingClasses(INITIAL_PARTNERS),
    feeCatalog: INITIAL_FEE_CATALOG,
    containers: [
      {
        id: "cnt-1",
        masterDossierCode: "HV-261019-001",
        containerNo: "MSKU4089123",
        size: "40",
        type: "HC",
        manufactureYear: 2019,
        shippingLineCode: "MAERSK",
        customerRep: "C\xF4ng ty Ti\u1EBFp V\u1EADn Vi\u1EC7t (VietLog)",
        status: "IN_YARD",
        conditionClass: "AV",
        damageRemarks: [],
        stuffingClass: "E",
        cleaningItems: ["KH\xD4NG V\u1EC6 SINH"],
        activeQrCode: "QR-K80-MSKU4089123",
        isPaid: true,
        currentBlock: "BLOCK-A",
        currentBay: "04",
        currentRow: "02",
        currentTier: "01",
        needsCleaning: false,
        needsQuotation: false,
        needsRepair: false,
        forkliftShiftTask: "NONE",
        isOnHold: false,
        gateInAt: "2026-10-19T08:30:00+07:00"
      },
      {
        id: "cnt-2",
        masterDossierCode: "HV-261020-001",
        containerNo: "ONEU2291045",
        size: "20",
        type: "DC",
        manufactureYear: 2021,
        shippingLineCode: "ONE",
        customerRep: "C\xF4ng ty Ti\u1EBFp V\u1EADn Vi\u1EC7t (VietLog)",
        status: "IN_YARD",
        conditionClass: "AV",
        damageRemarks: [],
        stuffingClass: "K",
        cleaningItems: ["WP - QU\xC9T", "ML - B\xD3C TEM"],
        activeQrCode: "QR-K80-ONEU2291045",
        isPaid: true,
        currentBlock: "BLOCK-B",
        currentBay: null,
        currentRow: null,
        currentTier: null,
        needsCleaning: true,
        needsQuotation: false,
        needsRepair: false,
        forkliftShiftTask: "NONE",
        isOnHold: false,
        officeNote: "\u01AFu ti\xEAn v\u1EC7 sinh g\u1EA5p \u0111\u1EC3 c\u1EA5p cho l\xF4 VietLog chi\u1EC1u nay",
        officeNoteUpdatedBy: "Tr\u1EA7n Th\u1ECB Minh (V\u0103n Ph\xF2ng)",
        officeNoteUpdatedAt: "2026-10-20T10:30:00+07:00",
        gateInAt: "2026-10-20T10:15:00+07:00"
      },
      {
        id: "cnt-3",
        masterDossierCode: "HV-261020-002",
        containerNo: "CSNU7712309",
        size: "40",
        type: "HC",
        manufactureYear: 2016,
        shippingLineCode: "COSCO",
        customerRep: "V\u1EADn T\u1EA3i Nam H\u1EA3i",
        status: "IN_YARD",
        conditionClass: "DAMAGE",
        damageRemarks: ["M\xF3p v\xE1ch", "H\u01B0 s\xE0n/x\u01B0\u1EDBc s\xE0n"],
        stuffingClass: "M",
        cleaningItems: ["WW - R\u1EECA N\u01AF\u1EDAC", "RM - NH\u1ED4 \u0110INH"],
        activeQrCode: "QR-K80-CSNU7712309",
        isPaid: true,
        currentBlock: "BLOCK-DAMAGE",
        currentBay: "02",
        currentRow: "01",
        currentTier: "01",
        needsCleaning: true,
        needsQuotation: true,
        needsRepair: false,
        forkliftShiftTask: "HA_KE_GIAM_DINH",
        isOnHold: false,
        gateInAt: "2026-10-20T13:20:00+07:00"
      },
      {
        id: "cnt-4",
        masterDossierCode: "HV-261021-001",
        containerNo: "MSKU9102388",
        size: "40",
        type: "HC",
        manufactureYear: 2020,
        shippingLineCode: "MAERSK",
        customerRep: "C\xF4ng ty Ti\u1EBFp V\u1EADn Vi\u1EC7t (VietLog)",
        status: "WAITING_PLACEMENT",
        conditionClass: "AV",
        damageRemarks: [],
        stuffingClass: "E",
        cleaningItems: ["WW - R\u1EECA N\u01AF\u1EDAC"],
        activeQrCode: "QR-K80-MSKU9102388",
        isPaid: true,
        currentBlock: null,
        currentBay: null,
        currentRow: null,
        currentTier: null,
        needsCleaning: true,
        needsQuotation: false,
        needsRepair: false,
        forkliftShiftTask: "NONE",
        isOnHold: false,
        gateInAt: "2026-10-21T08:45:00+07:00"
      }
    ],
    locationHistory: [
      {
        id: "loc-1",
        masterDossierCode: "HV-261019-001",
        containerNo: "MSKU4089123",
        fromLocation: "GATE-IN",
        toLocation: "BLOCK-A (Ch\u01B0a x\u1EBFp Bay/Row/Tier)",
        actionType: "INITIAL_BLOCK",
        reason: "H\u1EA1 b\xE3i ban \u0111\u1EA7u c\u1EA5p Block sau GATE IN OK",
        performedBy: "Ph\u1EA1m Ho\xE0ng Xe N\xE2ng",
        performedAt: "2026-10-19T08:40:00+07:00"
      },
      {
        id: "loc-2",
        masterDossierCode: "HV-261019-001",
        containerNo: "MSKU4089123",
        fromLocation: "BLOCK-A (Ch\u01B0a x\u1EBFp Bay/Row/Tier)",
        toLocation: "BLOCK-A / Bay 04 / Row 02 / Tier 01",
        actionType: "DETAIL_SLOT_UPDATE",
        reason: "C\u1EADp nh\u1EADt v\u1ECB tr\xED chi ti\u1EBFt Bay/Row/Tier",
        performedBy: "Ph\u1EA1m Ho\xE0ng Xe N\xE2ng",
        performedAt: "2026-10-19T09:05:00+07:00"
      }
    ],
    masterReceipts: [
      {
        id: "mpr-1",
        receiptCode: "PTT-2026-001",
        qrCode: "QR-TTT-VIETLOG-001",
        customerName: "C\xF4ng ty Ti\u1EBFp V\u1EADn Vi\u1EC7t (VietLog)",
        lotDescription: "\u0110\xF3ng tr\u01B0\u1EDBc l\xF4 20 cont r\u1ED7ng th\xE1ng 10/2026",
        totalAmount: 15e6,
        remainingAmount: 138e5,
        status: "ACTIVE",
        createdBy: "\u0110\u1ED7 K\u1EBF To\xE1n",
        createdAt: "2026-10-18T09:00:00+07:00"
      },
      {
        id: "mpr-2",
        receiptCode: "PTT-2026-002",
        qrCode: "QR-TTT-NAMHAI-002",
        customerName: "V\u1EADn T\u1EA3i Nam H\u1EA3i",
        lotDescription: "Phi\u1EBFu thu tr\u1EA3 tr\u01B0\u1EDBc l\xF4 10 cont",
        totalAmount: 5e6,
        remainingAmount: 5e6,
        status: "ACTIVE",
        createdBy: "\u0110\u1ED7 K\u1EBF To\xE1n",
        createdAt: "2026-10-20T08:00:00+07:00"
      }
    ],
    receiptDeductions: [
      {
        id: "ded-1",
        receiptCode: "PTT-2026-001",
        qrCode: "QR-TTT-VIETLOG-001",
        voucherNo: "HV-261019-001",
        containerNo: "MSKU4089123",
        deductedAmount: 12e5,
        balanceBefore: 15e6,
        balanceAfter: 138e5,
        performedBy: "Tr\u1EA7n Th\u1ECB Minh (V\u0103n Ph\xF2ng)",
        performedAt: "2026-10-19T08:28:00+07:00"
      }
    ],
    vouchers: [
      {
        id: "vch-1",
        masterDossierCode: "HV-261019-001",
        voucherNo: "HV-261019-001",
        serviceType: "GATE_IN",
        referenceCode: "HV-261019-001",
        containerNo: "MSKU4089123",
        shippingLineCode: "MAERSK",
        payerName: "C\xF4ng ty Ti\u1EBFp V\u1EADn Vi\u1EC7t (VietLog)",
        amount: 12e5,
        paymentCategory: "TTT",
        scannedQrCode: "QR-TTT-VIETLOG-001",
        masterReceiptCode: "PTT-2026-001",
        status: "CONFIRMED",
        confirmedBy: "Tr\u1EA7n Th\u1ECB Minh (V\u0103n Ph\xF2ng)",
        confirmedAt: "2026-10-19T08:28:00+07:00",
        createdBy: "Tr\u1EA7n Th\u1ECB Minh (V\u0103n Ph\xF2ng)",
        createdAt: "2026-10-19T08:25:00+07:00"
      },
      {
        id: "vch-2",
        masterDossierCode: "HV-261021-002",
        voucherNo: "HV-261021-002",
        serviceType: "GATE_IN",
        referenceCode: "HV-261021-002",
        containerNo: "ONEU5581920",
        shippingLineCode: "ONE",
        payerName: "C\xF4ng ty Ti\u1EBFp V\u1EADn Vi\u1EC7t (VietLog)",
        amount: 85e4,
        status: "PENDING",
        createdBy: "Tr\u1EA7n Th\u1ECB Minh (V\u0103n Ph\xF2ng)",
        createdAt: "2026-10-21T09:10:00+07:00"
      }
    ],
    paymentTransactions: [],
    paymentReceipts: [],
    gateInOrders: [
      {
        id: "gin-1",
        masterDossierCode: "HV-261021-003",
        orderCode: "HV-261021-003",
        gateInType: "CUSTOMER_RETURN",
        doorPhotoUrl: "https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&w=800&q=80",
        conditionClass: "DAMAGE",
        damageRemarks: ["M\xF3p v\xE1ch", "H\u1ECFng c\u1EEDa/gio\u0103ng/kh\xF3a"],
        stuffingClass: "K",
        cleaningItems: ["WW - R\u1EECA N\u01AF\u1EDAC", "RM - NH\u1ED4 \u0110INH", "ML - B\xD3C TEM"],
        manufactureYear: 2017,
        fieldStaffName: "L\xEA Ho\xE0ng Gi\xE1m \u0110\u1ECBnh (H\u1EA1 v\u1ECF & B\xE1o gi\xE1)",
        fieldRecordedAt: "2026-10-21T09:15:00+07:00",
        feeAmount: 0,
        status: "FIELD_RECORDED",
        nextDepartments: []
      },
      {
        id: "gin-2",
        masterDossierCode: "HV-261021-002",
        orderCode: "HV-261021-002",
        gateInType: "CUSTOMER_RETURN",
        doorPhotoUrl: "https://images.unsplash.com/photo-1494412574643-ff11b0a5c1c3?auto=format&fit=crop&w=800&q=80",
        conditionClass: "AV",
        damageRemarks: [],
        stuffingClass: "E",
        cleaningItems: ["WP - QU\xC9T", "ML - B\xD3C TEM"],
        manufactureYear: 2021,
        fieldStaffName: "L\xEA Ho\xE0ng Gi\xE1m \u0110\u1ECBnh (H\u1EA1 v\u1ECF & B\xE1o gi\xE1)",
        fieldRecordedAt: "2026-10-21T09:00:00+07:00",
        feeAmount: 0,
        status: "FIELD_RECORDED",
        nextDepartments: []
      },
      {
        id: "gin-3",
        masterDossierCode: "HV-261021-001",
        orderCode: "HV-261021-001",
        gateInType: "CUSTOMER_RETURN",
        doorPhotoUrl: "https://images.unsplash.com/photo-1578575437130-527eed3abbec?auto=format&fit=crop&w=800&q=80",
        conditionClass: "AV",
        damageRemarks: [],
        stuffingClass: "E",
        cleaningItems: ["WW - R\u1EECA N\u01AF\u1EDAC"],
        manufactureYear: 2020,
        fieldStaffName: "L\xEA Ho\xE0ng Gi\xE1m \u0110\u1ECBnh (H\u1EA1 v\u1ECF & B\xE1o gi\xE1)",
        fieldRecordedAt: "2026-10-21T08:30:00+07:00",
        containerNo: "MSKU9102388",
        size: "40",
        type: "HC",
        truckNo: "15H-019.45",
        customerRep: "C\xF4ng ty Ti\u1EBFp V\u1EADn Vi\u1EC7t (VietLog)",
        shippingLineCode: "MAERSK",
        orderDocNo: "EIR-MSK-2026-502",
        officeStaffName: "Tr\u1EA7n Th\u1ECB Minh (V\u0103n Ph\xF2ng)",
        officeVerifiedAt: "2026-10-21T08:40:00+07:00",
        feeAmount: 11e5,
        k80QrCode: "QR-K80-MSKU9102388",
        status: "GATE_IN_OK",
        gateInOkAt: "2026-10-21T08:45:00+07:00",
        gateInOkBy: "Tr\u1EA7n Th\u1ECB Minh (V\u0103n Ph\xF2ng)",
        nextDepartments: ["XE N\xC2NG - CH\u1EDC H\u1EA0 V\u1ECE", "V\u1EC6 SINH - CH\u1EDC V\u1EC6 SINH"]
      }
    ],
    workOrders: [
      {
        id: "wo-1",
        masterDossierCode: "HV-261020-002",
        workOrderCode: "INSP-261020-001",
        containerNo: "CSNU7712309",
        category: "INSPECTION",
        items: ["M\xF3p v\xE1ch", "H\u01B0 s\xE0n/x\u01B0\u1EDBc s\xE0n"],
        estimateCost: 0,
        approvalStatus: "NOT_REQUIRED",
        workStatus: "COMPLETED",
        assignedTo: "L\xEA Ho\xE0ng Gi\xE1m \u0110\u1ECBnh (H\u1EA1 v\u1ECF & B\xE1o gi\xE1)",
        resultNotes: "\u0110\xE3 gi\xE1m \u0111\u1ECBnh v\xE0 chuy\u1EC3n h\xE0ng ch\u1EDD B\xC1O GI\xC1",
        createdAt: "2026-10-20T13:25:00+07:00",
        completedAt: "2026-10-20T14:10:00+07:00"
      },
      {
        id: "wo-2",
        masterDossierCode: "HV-261020-002",
        workOrderCode: "MNR-261020-001",
        containerNo: "CSNU7712309",
        category: "REPAIR",
        items: ["M\xF3p v\xE1ch", "H\u01B0 s\xE0n/x\u01B0\u1EDBc s\xE0n"],
        estimateCost: 245e4,
        approvalStatus: "PENDING_APPROVAL",
        workStatus: "OPEN",
        assignedTo: "\u0110\u1EB7ng K\u1EF9 Thu\u1EADt S\u1EEDa Ch\u1EEFa",
        createdAt: "2026-10-20T14:15:00+07:00"
      },
      {
        id: "wo-3",
        masterDossierCode: "HV-261021-001",
        workOrderCode: "CLN-261021-001",
        containerNo: "MSKU9102388",
        category: "CLEANING",
        sourceOrderCode: "HV-261021-001",
        items: ["WW - R\u1EECA N\u01AF\u1EDAC"],
        estimateCost: 25e4,
        approvalStatus: "NOT_REQUIRED",
        workStatus: "OPEN",
        assignedTo: "V\u0169 V\u0103n V\u1EC7 Sinh",
        createdAt: "2026-10-21T08:45:00+07:00"
      }
    ],
    bookings: [
      {
        id: "bk-1",
        bookingNo: "BK-MSK-2026-109",
        releaseType: "EMPTY_RELEASE",
        shippingLineCode: "MAERSK",
        requesterName: "C\xF4ng ty Ti\u1EBFp V\u1EADn Vi\u1EC7t (VietLog)",
        receiverName: "Nh\xE0 m\xE1y \u0110i\u1EC7n T\u1EED H\u1EA3i Ph\xF2ng",
        size: "40",
        type: "HC",
        requestedQty: 2,
        allocatedContainers: [],
        gatedOutContainers: [],
        status: "OPEN",
        createdAt: "2026-10-21T08:00:00+07:00"
      }
    ],
    gateOutOrders: [
      {
        id: "gout-1",
        masterDossierCode: "HV-261018-001",
        gateOutCode: "CV-261018-001",
        gateOutType: "EMPTY_RELEASE",
        bookingNo: "BK-MSK-2026-109",
        containerNo: "MSKU3190024",
        truckNo: "15H-686.88",
        receiverRep: "C\xF4ng ty Ti\u1EBFp V\u1EADn Vi\u1EC7t (VietLog)",
        feeAmount: 45e4,
        k80QrCode: "QR-K80-MSKU3190024",
        chkValidOrder: true,
        chkNotOnHold: true,
        chkCorrectContainer: true,
        chkPaymentSettled: true,
        chkDocumentsCompleted: true,
        status: "GATE_OUT_OK",
        confirmedBy: "Ph\u1EA1m Ho\xE0ng Xe N\xE2ng",
        confirmedAt: "2026-10-20T15:30:00+07:00",
        createdAt: "2026-10-20T15:00:00+07:00"
      }
    ],
    k80Tickets: [
      {
        ticketCode: "K80-261021-001",
        masterDossierCode: "HV-261021-001",
        qrCode: "QR-K80-MSKU9102388",
        operationMode: "HA_VO",
        isPaid: true,
        paymentLabel: "TTT (\u0110\xE3 tr\u1EEB Phi\u1EBFu thu tr\u1EA3 tr\u01B0\u1EDBc)",
        containerNo: "MSKU9102388",
        size: "40",
        type: "HC",
        conditionClass: "AV",
        damageRemarks: [],
        stuffingClass: "E",
        cleaningItems: ["WW - R\u1EECA N\u01AF\u1EDAC"],
        manufactureYear: 2020,
        truckNo: "15H-019.45",
        customerRep: "C\xF4ng ty Ti\u1EBFp V\u1EADn Vi\u1EC7t (VietLog)",
        issuedAt: "2026-10-21T08:45:00+07:00",
        issuedBy: "Tr\u1EA7n Th\u1ECB Minh (V\u0103n Ph\xF2ng)"
      }
    ],
    auditLogs: [
      {
        id: "aud-1",
        masterDossierCode: "HV-261019-001",
        actorName: "Tr\u1EA7n Th\u1ECB Minh (V\u0103n Ph\xF2ng)",
        actorRole: "OFFICE",
        actionCode: "GATE_IN_OK_TTT",
        entityType: "GATE_IN",
        entityCode: "HV-261019-001",
        summary: "[H\u1ED3 s\u01A1 HV-261019-001] X\xE1c nh\u1EADn TTT qu\xE9t m\xE3 QR-TTT-VIETLOG-001 tr\u1EEB 1,200,000\u0111 -> C\u1EADp nh\u1EADt GATE IN OK & In phi\u1EBFu K80 cho MSKU4089123",
        createdAt: "2026-10-19T08:28:00+07:00"
      }
    ],
    repairGrades: [],
    cedexCodes: [],
    repairCodes: [],
    repairOvertime: { thresholdHours: 200, hourlyRate: 3e3 },
    // DEC-175: số người dùng chốt, Admin sửa ở Danh mục
    repairTeams: [
      {
        id: "rt-1",
        code: "TO-SC-01",
        name: "T\u1ED5 s\u1EEDa ch\u1EEFa 1",
        isActive: true,
        members: [
          { id: "rtm-1", fullName: "\u0110\u1EB7ng K\u1EF9 Thu\u1EADt S\u1EEDa Ch\u1EEFa", isActive: true, staffUserId: "usr-repair" },
          { id: "rtm-2", fullName: "Nguy\u1EC5n V\u0103n H\xE0n", isActive: true }
        ]
      }
    ],
    // Dữ liệu mẫu — Admin sửa tại Danh mục chung → Công ty
    companyProfile: {
      name: "C\xD4NG TY MATRAN DEPOT",
      shortName: "MATRAN DEPOT",
      address: "",
      phone: "",
      email: "",
      taxCode: "",
      bankAccount: ""
    },
    vesselLists: [],
    codeCounters: {},
    feedbacks: []
  };
}
function createCleanState() {
  return {
    ...createInitialState(),
    containers: [],
    locationHistory: [],
    masterReceipts: [],
    receiptDeductions: [],
    vouchers: [],
    paymentTransactions: [],
    paymentReceipts: [],
    gateInOrders: [],
    workOrders: [],
    bookings: [],
    gateOutOrders: [],
    k80Tickets: [],
    auditLogs: [],
    vesselLists: [],
    codeCounters: {},
    feedbacks: []
  };
}

// src/services/remote/session.ts
var STAFF_PROFILE_COLUMNS = "department, gender, id_number, birth_year, hometown, vehicles";
var mapStaffProfile = (s) => ({
  department: s.department || void 0,
  gender: s.gender || void 0,
  idNumber: s.id_number || void 0,
  birthYear: s.birth_year || void 0,
  hometown: s.hometown || void 0,
  vehicles: s.vehicles?.length ? s.vehicles : void 0
});

// src/services/remote/loadState.ts
async function rows(query) {
  const { data, error } = await query;
  if (error) throw new Error(`Kh\xF4ng t\u1EA3i \u0111\u01B0\u1EE3c d\u1EEF li\u1EC7u: ${error.message}`);
  return data || [];
}
async function allRows(page) {
  const out = [];
  for (let from = 0; ; from += 1e3) {
    const part = await rows(page(from, from + 999));
    out.push(...part);
    if (part.length < 1e3) return out;
  }
}
async function loadCatalogState(client, me) {
  const meUser = { id: me.id, staffCode: me.staffCode, fullName: me.fullName, email: me.email, roles: me.roles, isActive: me.isActive };
  const seesCedex = canOpenMenu(meUser, "DM_SUA_CHUA");
  const surveyCedex = !seesCedex && (canOpenMenu(meUser, "GD_HA_VO") || canOpenMenu(meUser, "GD_NHAP_TAU"));
  const none = Promise.resolve([]);
  const cedexCols = "id, shipping_line_code, kind, code, name, note, is_active, side_codes, row_codes, col_codes, damage_codes, methods, eeir_type";
  const cedexP = Promise.all([
    seesCedex ? allRows((from, to) => client.from("cedex_codes").select(cedexCols).order("id").range(from, to)) : surveyCedex ? allRows((from, to) => client.from("cedex_codes").select(cedexCols).in("kind", ["COMPONENT", "DAMAGE", "METHOD"]).eq("is_active", true).order("id").range(from, to)) : none,
    seesCedex ? allRows(
      (from, to) => client.from("repair_codes").select("id, shipping_line_code, item_name, repair_mode, repair_name, max_qty, man_hour, repair_code, material_rate, is_active").order("id").range(from, to)
    ) : none
  ]);
  const restP = Promise.all([
    rows(
      client.from("partners").select("id, code, catalog_code, name, description, is_shipping_line, is_customer, allow_tts, is_priority, release_photo_required").eq("is_active", true).order("code")
    ),
    rows(client.from("container_sizes").select("code, catalog_code, name, description").eq("is_active", true).order("sort_order")),
    rows(client.from("container_types").select("code, catalog_code, name, description").eq("is_active", true).order("sort_order")),
    rows(
      client.from("yard_blocks").select("code, name, max_bay, max_row, max_tier, capacity, description, is_inspection_rack, catalog_code").eq("is_active", true).order("code")
    ),
    rows(
      client.from("fee_catalog").select("id, code, name, category, size, type, shipping_line_code, amount, is_active, valid_from, valid_to").order("code")
      /* DEC-248: tải cả biểu giá đã dừng để quản lý */
    ),
    rows(
      client.from("repair_teams").select("id, code, name, is_active, repair_team_members(id, full_name, is_active, staff_id, grade_id)").order("code")
    ),
    rows(
      client.from("company_profile").select("name, short_name, address, phone, email, tax_code, bank_account, bank_bin, bank_account_no, bank_account_name, print_formats")
    ),
    // Admin đọc được toàn bộ nhân viên (RLS); người khác chỉ thấy chính mình
    // DEC-191: + thông tin chi tiết (RLS: Admin đọc mọi người, nhân viên chỉ đọc của mình)
    rows(
      client.from("staff").select(`id, staff_code, username, full_name, email, is_active, staff_roles(role), ${STAFF_PROFILE_COLUMNS}`).order("staff_code")
    ),
    // DEC-166: Phân loại đóng hàng theo hãng tàu (cả mã ngừng dùng — màn Danh mục hiện để mở lại)
    rows(
      client.from("stuffing_classes").select("id, shipping_line_code, code, catalog_code, name, description, is_active").order("shipping_line_code").order("sort_order")
    ),
    // DEC-173: bậc thợ sửa chữa (cả bậc ngưng — Danh mục hiện để mở lại)
    rows(
      client.from("repair_grades").select("id, code, name, hourly_rate, is_active").order("code")
    ),
    // DEC-175: vượt giờ sửa chữa (1 dòng)
    rows(client.from("repair_overtime_settings").select("threshold_hours, hourly_rate")),
    // DEC-195: mã ISO 6346 theo Size + Type
    rows(client.from("container_iso_codes").select("size, type, iso_code"))
  ]);
  const [[cedex, repairCodes], [partners, sizes, types, blocks, fees, teams, company, staff, stuffing, grades, overtime, isoCodes]] = await Promise.all([cedexP, restP]);
  const currentUser = { id: me.id, staffCode: me.staffCode, fullName: me.fullName, email: me.email, roles: me.roles, isActive: me.isActive };
  const base = createCleanState();
  return {
    ...base,
    currentUser,
    staffUsers: staff.length ? staff.map((s) => ({ id: s.id, staffCode: s.staff_code, fullName: s.full_name, email: s.email || `${s.username}@matrandepot.local`, roles: (s.staff_roles || []).map((r) => r.role), isActive: s.is_active, ...mapStaffProfile(s) })) : [currentUser],
    partners: partners.map((p) => ({ id: p.id, code: p.code, catalogCode: p.catalog_code || void 0, name: p.name, description: p.description || void 0, isShippingLine: p.is_shipping_line, isCustomer: p.is_customer, allowTts: p.allow_tts, isPriority: p.is_priority, releasePhotoRequired: p.release_photo_required ?? void 0 })),
    containerSizes: sizes.map((s) => s.code),
    containerTypes: types.map((t) => t.code),
    sizeCatalogCodes: Object.fromEntries(sizes.filter((s) => s.catalog_code).map((s) => [s.code, s.catalog_code])),
    // DEC-219
    typeCatalogCodes: Object.fromEntries(types.filter((t) => t.catalog_code).map((t) => [t.code, t.catalog_code])),
    sizeDetails: Object.fromEntries(sizes.map((s) => [s.code, { name: s.name || "", description: s.description || "" }])),
    typeDetails: Object.fromEntries(types.map((t) => [t.code, { name: t.name || "", description: t.description || "" }])),
    containerIsoCodes: isoCodes.map((r) => ({ size: r.size, type: r.type, isoCode: r.iso_code })),
    cedexCodes: cedex.map((c) => ({
      id: c.id,
      shippingLineCode: c.shipping_line_code,
      kind: c.kind,
      code: c.code,
      name: c.name,
      note: c.note || void 0,
      isActive: c.is_active,
      ...c.kind === "COMPONENT" ? { sides: c.side_codes || [], rows: c.row_codes || [], cols: c.col_codes || [], damageCodes: c.damage_codes || [], methods: c.methods || [] } : {},
      ...c.kind === "DAMAGE" && c.eeir_type != null ? { eeirType: c.eeir_type } : {}
    })),
    repairCodes: repairCodes.map((c) => ({
      id: c.id,
      shippingLineCode: c.shipping_line_code,
      itemName: c.item_name,
      repairMode: c.repair_mode,
      repairName: c.repair_name,
      maxQty: c.max_qty ?? void 0,
      manHour: Number(c.man_hour),
      repairCode: c.repair_code,
      materialRate: Number(c.material_rate),
      isActive: c.is_active
    })),
    stuffingClasses: stuffing.map((s) => ({ id: s.id, shippingLineCode: s.shipping_line_code, code: s.code, catalogCode: s.catalog_code || void 0, name: s.name || void 0, description: s.description || void 0, isActive: s.is_active })),
    yardBlocks: blocks.map((b) => ({
      blockCode: b.code,
      blockName: b.name,
      maxBay: b.max_bay,
      maxRow: b.max_row,
      maxTier: b.max_tier,
      capacity: b.capacity,
      description: b.description,
      isInspectionRack: b.is_inspection_rack,
      catalogCode: b.catalog_code || void 0
    })),
    feeCatalog: fees.map((f) => ({
      id: f.id,
      code: f.code,
      name: f.name,
      category: f.category,
      size: f.size || void 0,
      type: f.type || void 0,
      shippingLineCode: f.shipping_line_code || "ALL",
      defaultAmountInclVat: Number(f.amount),
      active: f.is_active,
      validFrom: f.valid_from || void 0,
      validTo: f.valid_to || void 0
    })),
    repairTeams: teams.map((t) => ({
      id: t.id,
      code: t.code,
      name: t.name,
      isActive: t.is_active,
      members: (t.repair_team_members || []).map((m) => ({ id: m.id, fullName: m.full_name, isActive: m.is_active, staffUserId: m.staff_id || void 0, gradeId: m.grade_id || void 0 }))
    })),
    repairGrades: grades.map((g) => ({ id: g.id, code: g.code, name: g.name, hourlyRate: Number(g.hourly_rate), isActive: g.is_active })),
    repairOvertime: overtime[0] ? { thresholdHours: Number(overtime[0].threshold_hours), hourlyRate: Number(overtime[0].hourly_rate) } : base.repairOvertime,
    companyProfile: company[0] ? {
      name: company[0].name,
      shortName: company[0].short_name,
      address: company[0].address,
      phone: company[0].phone,
      email: company[0].email,
      taxCode: company[0].tax_code,
      bankAccount: company[0].bank_account,
      bankBin: company[0].bank_bin || void 0,
      bankAccountNo: company[0].bank_account_no || void 0,
      bankAccountName: company[0].bank_account_name || void 0,
      printFormats: company[0].print_formats || void 0
    } : base.companyProfile
  };
}

// src/services/remote/loadWorking.ts
var PAGE = 1e3;
var CHUNK = 150;
var PARALLEL = 16;
async function all(build, ahead = 1) {
  const out = [];
  for (let from = 0; ; from += PAGE * ahead) {
    const pages = await Promise.all(Array.from({ length: ahead }, (_, k) => build(from + k * PAGE, from + (k + 1) * PAGE - 1)));
    for (const { data, error } of pages) {
      if (error) throw new Error(`Kh\xF4ng t\u1EA3i \u0111\u01B0\u1EE3c d\u1EEF li\u1EC7u: ${error.message}`);
      out.push(...data || []);
      if (!data || data.length < PAGE) return out;
    }
  }
}
async function byIds(client, table, column, ids, select = "*") {
  const uniq = Array.from(new Set(ids.filter(Boolean)));
  const parts = [];
  for (let i = 0; i < uniq.length; i += CHUNK) parts.push(uniq.slice(i, i + CHUNK));
  const out = [];
  for (let i = 0; i < parts.length; i += PARALLEL) {
    const batch = await Promise.all(parts.slice(i, i + PARALLEL).map((part) => all((a, b) => client.from(table).select(select).in(column, part).range(a, b))));
    for (const rows2 of batch) out.push(...rows2);
  }
  return out;
}
var missingIds = (ids, have, key = "id") => {
  const got = new Set(have.map((x) => x[key]));
  return ids.filter((id) => Boolean(id) && !got.has(id));
};
var merge = (...lists) => {
  const map = /* @__PURE__ */ new Map();
  for (const l of lists) for (const r of l) map.set(r.id, r);
  return Array.from(map.values());
};
var opt = (v) => v === null || v === void 0 ? void 0 : v;
var num = (v) => Number(v || 0);
var groupBy = (rows2, key) => {
  const map = /* @__PURE__ */ new Map();
  for (const r of rows2) {
    const k = r[key];
    if (k === null || k === void 0) continue;
    const list = map.get(k);
    if (list) list.push(r);
    else map.set(k, [r]);
  }
  return map;
};
var desc = (key) => (a, b) => String(b[key] || "").localeCompare(String(a[key] || ""));
var feeLine = (f) => ({
  id: f.id,
  catalogCode: f.catalog_code,
  name: f.name,
  amountInclVat: num(f.amount),
  quantity: f.quantity,
  unitAmountInclVat: num(f.unit_amount)
});
var OPEN_GATE_IN = ["FIELD_RECORDED", "PAYMENT_PENDING"];
var OPEN_GATE_OUT = ["PAYMENT_PENDING", "PENDING_FORKLIFT"];
var NONE = Promise.resolve([]);
var isActiveContainer = (since) => (c) => c.status !== "IN_YARD" || c.needs_cleaning || c.needs_quotation || c.needs_repair || c.condition_class === "W-SURVEY" || c.forklift_task && c.forklift_task !== "NONE" || c.allocated_gate_out_id || c.vessel_export_item_id || c.swap_return || c.release_damage || String(c.gate_in_at || "") >= since;
async function expand(client, r, payments, activeSince) {
  const missing = missingIds;
  const { gateOuts, prepaids, lists } = r;
  const indepP = Promise.all([
    byIds(client, "release_bookings", "id", missing(gateOuts.map((o) => o.booking_id), r.bookings)),
    payments ? byIds(client, "payment_transactions", "prepaid_id", prepaids.map((p) => p.id)) : NONE,
    payments ? byIds(client, "prepaid_deductions", "prepaid_id", prepaids.map((p) => p.id)) : NONE,
    byIds(client, "vessel_list_items", "list_id", lists.map((l) => l.id))
  ]);
  indepP.catch(() => void 0);
  const containers = merge(r.containers, await byIds(client, "containers", "id", missing(gateOuts.map((o) => o.container_id), r.containers)));
  const deep = activeSince ? containers.filter(isActiveContainer(activeSince)) : containers;
  const codes = missing(deep.map((c) => c.dossier_code), r.tickets, "dossier_code");
  const [[giById, tkByDossier, works, history, vcByCode, txByCode, rcByCode], [bkById, txByPrepaid, ddByPrepaid, items]] = await Promise.all([
    Promise.all([
      byIds(client, "gate_in_orders", "id", missing(deep.map((c) => c.gate_in_id), r.gateIns)),
      byIds(client, "k80_tickets", "dossier_code", codes),
      byIds(client, "work_orders", "container_id", deep.map((c) => c.id)),
      byIds(client, "location_history", "container_id", deep.map((c) => c.id)),
      payments ? byIds(client, "vouchers", "dossier_code", missing(deep.map((c) => c.dossier_code), r.vouchers, "dossier_code")) : NONE,
      payments ? byIds(client, "payment_transactions", "dossier_code", missing(deep.map((c) => c.dossier_code), r.txs, "dossier_code")) : NONE,
      payments ? byIds(client, "payment_receipts", "dossier_code", missing(deep.map((c) => c.dossier_code), r.receipts, "dossier_code")) : NONE
    ]),
    indepP
  ]);
  const gateIns = merge(r.gateIns, giById);
  const bookings = merge(r.bookings, bkById);
  r = { ...r, vouchers: merge(r.vouchers, vcByCode), receipts: merge(r.receipts, rcByCode) };
  const txs = merge(r.txs, txByPrepaid, txByCode);
  const deductions = merge(r.deductions, ddByPrepaid);
  const tickets = merge(r.tickets, tkByDossier);
  const voucherOf = payments ? [...gateIns.map((g) => g.voucher_id), ...gateOuts.map((o) => o.voucher_id)] : [
    ...gateIns.filter((g) => OPEN_GATE_IN.includes(g.status)).map((g) => g.voucher_id),
    ...gateOuts.filter((o) => OPEN_GATE_OUT.includes(o.status)).map((o) => o.voucher_id)
  ];
  const [vcById, members] = await Promise.all([
    byIds(client, "vouchers", "id", missing(voucherOf, r.vouchers)),
    byIds(client, "work_order_members", "work_order_id", works.map((w) => w.id), "work_order_id, member_name, grade_name, hourly_rate")
  ]);
  const vouchers = merge(r.vouchers, vcById);
  const txByVoucher = payments ? await byIds(client, "payment_transactions", "voucher_id", missing(vouchers.map((v) => v.id), txs, "voucher_id")) : [];
  const allTxs = merge(txs, txByVoucher);
  const rcByTx = payments ? await byIds(client, "payment_receipts", "transaction_id", missing(allTxs.map((t) => t.id), r.receipts, "transaction_id")) : [];
  const receipts = merge(r.receipts, rcByTx);
  const [fees, prints, groups] = await Promise.all([
    byIds(client, "fee_lines", "owner_id", [...vouchers.map((v) => v.id), ...prepaids.map((p) => p.id)]),
    byIds(client, "receipt_prints", "receipt_id", receipts.map((x) => x.id)),
    byIds(client, "invoice_groups", "receipt_id", receipts.map((x) => x.id))
  ]);
  const groupItems = await byIds(client, "invoice_group_items", "group_id", groups.map((g) => g.id), "group_id, deduction_id");
  return {
    containers,
    gateIns,
    gateOuts,
    bookings,
    prepaids,
    vouchers,
    txs: allTxs,
    receipts,
    deductions,
    prints,
    groups,
    groupItems,
    fees,
    tickets,
    works,
    members,
    history,
    lists,
    items,
    feedbacks: r.feedbacks
  };
}
async function loadEdiState(client, base, range) {
  const [contIn, outs, cancelledOuts, swappedOuts, returns, contGone, items] = await Promise.all([
    all((a, b) => client.from("containers").select("*").gte("gate_in_at", range.from).lt("gate_in_at", range.to).range(a, b)),
    all((a, b) => client.from("gate_out_orders").select("*").eq("status", "GATE_OUT_OK").gte("confirmed_at", range.from).lt("confirmed_at", range.to).range(a, b)),
    all((a, b) => client.from("gate_out_orders").select("*").eq("status", "CANCELLED").gte("confirmed_at", range.from).lt("confirmed_at", range.to).range(a, b)),
    all((a, b) => client.from("gate_out_orders").select("*").neq("swaps", "[]").gte("created_at", new Date(new Date(range.from).getTime() - 7 * 864e5).toISOString()).range(a, b)),
    all((a, b) => client.from("location_history").select("container_id").eq("action", "SWAP_RETURN").gte("performed_at", range.from).lt("performed_at", range.to).range(a, b)),
    all((a, b) => client.from("containers").select("*").like("dossier_code", "HV-%").gte("gate_out_at", range.from).lt("gate_out_at", range.to).range(a, b)),
    all((a, b) => client.from("vessel_list_items").select("*").eq("status", "DONE").gte("done_at", range.from).lt("done_at", range.to).range(a, b))
  ]);
  const orders = merge(outs, cancelledOuts, swappedOuts);
  const swapFrom = orders.flatMap((o) => (o.swaps || []).map((w) => w.fromContainerId));
  const [contOut, lists] = await Promise.all([
    byIds(client, "containers", "id", [...orders.map((o) => o.container_id), ...swapFrom, ...returns.map((h) => h.container_id), ...items.map((i) => i.container_id)]),
    byIds(client, "vessel_lists", "id", items.map((i) => i.list_id))
  ]);
  const raw = await expand(
    client,
    { containers: merge(contIn, contGone, contOut), gateIns: [], gateOuts: orders, bookings: [], prepaids: [], vouchers: [], txs: [], receipts: [], deductions: [], tickets: [], lists, feedbacks: [] },
    false
  );
  return buildState(base, raw);
}
var photo = (p) => p || "";
function buildState(base, raw) {
  const { containers, gateIns, gateOuts, bookings, prepaids, vouchers, txs, receipts, deductions, prints, groups, groupItems, fees, tickets, works, members, history, lists, items, feedbacks } = raw;
  const feesByOwner = groupBy(fees, "owner_id");
  const gateOutsByBooking = groupBy(gateOuts, "booking_id");
  const gateOutByVoucher = new Map(gateOuts.filter((o) => o.voucher_id).map((o) => [o.voucher_id, o]));
  const receiptByTx = new Map(receipts.map((r) => [r.transaction_id, r]));
  const printsByReceipt = groupBy(prints, "receipt_id");
  const groupsByReceipt = groupBy(groups, "receipt_id");
  const itemsByGroup = groupBy(groupItems, "group_id");
  const membersByWork = groupBy(members, "work_order_id");
  const itemsByList = groupBy(items, "list_id");
  const feeOf = (ownerId) => (feesByOwner.get(ownerId) || []).sort((a, b) => a.sort_order - b.sort_order).map(feeLine);
  const voucherNoById = new Map(vouchers.map((v) => [v.id, v.voucher_no]));
  const prepaidById = new Map(prepaids.map((p) => [p.id, p]));
  const gateOutByContainer = new Map(gateOuts.filter((o) => ["PAYMENT_PENDING", "PENDING_FORKLIFT"].includes(o.status)).map((o) => [o.container_id, o]));
  const mapContainer = (c) => {
    const go = gateOutByContainer.get(c.id);
    return {
      id: c.id,
      masterDossierCode: c.dossier_code,
      containerNo: c.container_no,
      size: c.size,
      type: c.type,
      manufactureYear: opt(c.manufacture_year),
      shippingLineCode: c.shipping_line_code,
      customerRep: c.customer_name,
      truckNo: opt(c.truck_no),
      driverPhone: opt(c.driver_phone),
      status: c.status,
      conditionClass: c.condition_class,
      damageRemarks: c.damage_remarks || [],
      stuffingClass: opt(c.stuffing_class),
      cleaningItems: c.cleaning_items || [],
      activeQrCode: c.active_qr_code,
      isPaid: c.is_paid,
      currentBlock: c.current_block,
      currentBay: c.current_bay,
      currentRow: c.current_row,
      currentTier: c.current_tier,
      needsCleaning: c.needs_cleaning,
      needsQuotation: c.needs_quotation,
      needsRepair: c.needs_repair,
      forkliftShiftTask: c.forklift_task,
      holdSource: opt(c.hold_source),
      quotationItems: c.quotation_items?.length ? c.quotation_items : void 0,
      quotationLaborHours: c.quotation_labor_hours === null ? void 0 : num(c.quotation_labor_hours),
      quotationUpdatedBy: opt(c.quotation_by_name),
      quotationUpdatedAt: opt(c.quotation_at),
      aemsQuote: c.aems_quote || void 0,
      // DEC-207: phiếu AEMS (database tính, cùng cấu trúc AemsQuote)
      quotationAmount: c.aems_quote ? num(c.aems_quote.totalExclVat) : void 0,
      isOnHold: c.is_on_hold,
      holdReason: opt(c.hold_reason),
      holdBy: opt(c.hold_by_name),
      holdAt: opt(c.hold_at),
      allocatedBookingNo: go?.booking_no,
      allocatedTruckNo: go?.truck_no,
      allocatedDriverPhone: opt(go?.driver_phone),
      allocatedAt: go?.created_at,
      outDossierCode: opt(c.out_dossier_code),
      officeNote: opt(c.office_note),
      officeNoteUpdatedBy: opt(c.office_note_by_name),
      officeNoteUpdatedAt: opt(c.office_note_at),
      vesselExportItemId: opt(c.vessel_export_item_id),
      gateInAt: c.gate_in_at,
      gateOutAt: opt(c.gate_out_at),
      swapReturn: opt(c.swap_return),
      releaseDamage: c.release_damage || void 0,
      // DEC-185
      isoCode: opt(c.iso_code),
      // DEC-195
      openingStock: c.opening_stock || void 0,
      inspectionNote: opt(c.inspection_note)
      // DEC-227
    };
  };
  const mapGateIn = (g) => ({
    id: g.id,
    masterDossierCode: g.code,
    orderCode: g.code,
    gateInType: g.gate_in_type,
    doorPhotoUrl: photo(g.door_photo_path),
    survey: g.survey || void 0,
    // DEC-203: đường dẫn ảnh kho — xem bằng PhotoGallery
    initialContainerHint: opt(g.initial_container_hint),
    conditionClass: g.condition_class,
    damageRemarks: g.damage_remarks || [],
    stuffingClass: opt(g.stuffing_class),
    cleaningItems: g.cleaning_items || [],
    manufactureYear: opt(g.manufacture_year),
    toInspectionRack: g.to_inspection_rack,
    rackInspectedBy: opt(g.rack_inspected_by_name),
    rackInspectedAt: opt(g.rack_inspected_at),
    fieldStaffName: g.field_by_name,
    fieldRecordedAt: g.field_at,
    containerNo: opt(g.container_no),
    size: opt(g.size),
    type: opt(g.type),
    truckNo: opt(g.truck_no),
    driverPhone: opt(g.driver_phone),
    customerRep: opt(g.customer_name),
    shippingLineCode: opt(g.shipping_line_code),
    orderDocNo: opt(g.order_doc_no),
    officeStaffName: opt(g.office_by_name),
    officeVerifiedAt: opt(g.office_at),
    feeLines: g.voucher_id ? feeOf(g.voucher_id) : void 0,
    feeAmount: num(g.fee_amount),
    voucherId: opt(g.voucher_id),
    voucherNo: g.voucher_id ? voucherNoById.get(g.voucher_id) : void 0,
    status: g.status,
    gateInOkAt: opt(g.gate_in_ok_at),
    gateInOkBy: opt(g.gate_in_ok_by_name),
    nextDepartments: g.next_departments || [],
    documentsReturnedAt: opt(g.documents_returned_at),
    documentsReturnedBy: opt(g.documents_returned_by_name),
    cancelReason: opt(g.cancel_reason),
    openingStock: g.opening_stock || void 0
    // DEC-227
  });
  const mapGateOut = (o) => ({
    id: o.id,
    masterDossierCode: o.dossier_code,
    gateOutCode: o.code,
    gateOutType: o.gate_out_type,
    bookingNo: o.booking_no,
    containerNo: o.container_no,
    truckNo: o.truck_no,
    driverPhone: opt(o.driver_phone),
    receiverRep: o.receiver_name,
    feeLines: o.voucher_id ? feeOf(o.voucher_id) : void 0,
    feeAmount: num(o.fee_amount),
    voucherId: opt(o.voucher_id),
    voucherNo: o.voucher_id ? voucherNoById.get(o.voucher_id) : void 0,
    k80QrCode: o.k80_qr_code || "",
    chkValidOrder: o.chk_valid_order,
    chkNotOnHold: o.chk_not_on_hold,
    chkCorrectContainer: o.chk_correct_container,
    chkPaymentSettled: o.chk_payment_settled,
    chkDocumentsCompleted: o.chk_documents_completed,
    status: o.status,
    createdBy: opt(o.created_by_name),
    confirmedBy: opt(o.confirmed_by_name),
    confirmedAt: opt(o.confirmed_at),
    cancelReason: opt(o.cancel_reason),
    cancelledAt: opt(o.cancelled_at),
    documentsReturnedAt: opt(o.documents_returned_at),
    documentsReturnedBy: opt(o.documents_returned_by_name),
    createdAt: o.created_at,
    releasePhotos: o.release_photo_paths?.length ? o.release_photo_paths : void 0,
    releasePhotoContainerNo: opt(o.release_photo_container_no),
    // DEC-198
    releasePhotosAt: opt(o.release_photos_at),
    releasePhotosBy: opt(o.release_photos_by_name),
    swaps: o.swaps?.length ? o.swaps : void 0,
    // DEC-185
    releasePurpose: o.release_purpose === "SALE" ? "SALE" : void 0,
    saleCode: opt(o.sale_code)
    // DEC-194
  });
  const mapBooking = (b) => {
    const orders = gateOutsByBooking.get(b.id) || [];
    return {
      id: b.id,
      bookingNo: b.booking_no,
      releaseType: b.release_type,
      shippingLineCode: b.shipping_line_code,
      requesterName: b.requester_name,
      receiverName: b.receiver_name,
      size: b.size,
      type: b.type,
      requestedQty: opt(b.requested_qty),
      allocatedContainers: orders.filter((o) => ["PAYMENT_PENDING", "PENDING_FORKLIFT"].includes(o.status)).map((o) => o.container_no),
      gatedOutContainers: orders.filter((o) => o.status === "GATE_OUT_OK").map((o) => o.container_no),
      releasedContainers: [
        ...orders.filter((o) => o.status === "CANCELLED").map((o) => ({
          containerNo: o.container_no,
          outDossierCode: o.code,
          reason: o.cancel_reason || "",
          releasedBy: o.cancelled_by_name || "",
          releasedAt: o.cancelled_at || o.created_at
        })),
        // DEC-185: cont bị ĐỔI CONTAINER khỏi lệnh
        ...orders.flatMap((o) => (o.swaps || []).map((s) => ({
          containerNo: s.fromContainerNo,
          outDossierCode: o.code,
          reason: `\u0110\u1ED4I CONTAINER: ${SWAP_REASON_LABELS[s.reason] || s.reason}`,
          releasedBy: s.swappedBy,
          releasedAt: s.swappedAt
        })))
      ],
      status: b.status,
      createdAt: b.created_at
    };
  };
  const mapVoucher = (v) => ({
    id: v.id,
    masterDossierCode: v.service_type === "GATE_OUT" ? gateOutByVoucher.get(v.id)?.dossier_code || v.dossier_code : v.dossier_code,
    voucherNo: v.voucher_no,
    serviceType: v.service_type,
    referenceCode: v.dossier_code,
    containerNo: v.container_no,
    shippingLineCode: v.shipping_line_code,
    payerName: v.payer_name,
    amount: num(v.amount),
    feeLines: feeOf(v.id),
    paymentCategory: opt(v.payment_category),
    directMethod: opt(v.direct_method),
    scannedQrCode: opt(v.scanned_qr_code),
    masterReceiptCode: opt(v.prepaid_code),
    ttsNote: opt(v.tts_note),
    providerTxRef: opt(v.provider_tx_ref),
    status: v.status,
    confirmedBy: opt(v.confirmed_by_name),
    confirmedAt: opt(v.confirmed_at),
    createdBy: v.created_by_name,
    createdAt: v.created_at
  });
  const mapTx = (t) => ({
    id: t.id,
    paymentRef: t.payment_ref,
    purpose: t.purpose,
    voucherId: opt(t.voucher_id),
    masterReceiptId: opt(t.prepaid_id),
    dossierCode: opt(t.dossier_code),
    containerNo: opt(t.container_no),
    payerName: t.payer_name,
    method: t.method,
    paymentCategory: t.payment_category,
    amount: num(t.amount),
    status: t.status,
    qrPayload: opt(t.qr_payload),
    providerTxRef: opt(t.provider_tx_ref),
    createdBy: t.created_by_name,
    createdAt: t.created_at,
    confirmedBy: opt(t.confirmed_by_name),
    confirmedAt: opt(t.confirmed_at),
    cancelReason: opt(t.cancel_reason),
    receiptId: receiptByTx.get(t.id)?.id
  });
  const mapReceipt = (r) => ({
    id: r.id,
    receiptNo: r.receipt_no,
    transactionId: r.transaction_id,
    purpose: r.purpose,
    operation: r.operation,
    amount: num(r.amount),
    method: r.method,
    paymentCategory: r.payment_category,
    voucherId: opt(r.voucher_id),
    voucherNo: opt(r.voucher_no),
    masterReceiptId: opt(r.prepaid_id),
    masterReceiptCode: opt(r.prepaid_code),
    dossierCode: opt(r.dossier_code),
    containerNo: opt(r.container_no),
    payerName: r.payer_name,
    providerTxRef: opt(r.provider_tx_ref),
    issuedAt: r.issued_at,
    issuedBy: r.issued_by_name,
    refundNo: opt(r.refund_no),
    refundedAt: opt(r.refunded_at),
    // DEC-229
    printLog: (printsByReceipt.get(r.id) || []).sort((a, b) => a.printed_at.localeCompare(b.printed_at)).map((p) => ({ at: p.printed_at, by: p.printed_by_name })),
    invoiceSecret: r.invoice_secret,
    invoiceStatus: r.invoice_status,
    invoiceRequest: r.invoice_tax_code ? { taxCode: r.invoice_tax_code, email: r.invoice_email, companyName: r.invoice_company, address: r.invoice_address, note: opt(r.invoice_note), requestedAt: r.invoice_requested_at, updatedAt: r.invoice_updated_at } : void 0,
    invoiceIssued: r.invoice_issued_at ? { invoiceNo: opt(r.invoice_no), issuedAt: r.invoice_issued_at, issuedBy: r.invoice_issued_by_name } : void 0,
    invoiceGroups: (groupsByReceipt.get(r.id) || []).map((g) => ({
      id: g.id,
      deductionIds: (itemsByGroup.get(g.id) || []).map((i) => i.deduction_id),
      amount: num(g.amount),
      taxCode: g.tax_code,
      email: g.email,
      companyName: g.company_name,
      address: g.address,
      note: opt(g.note),
      status: g.status,
      requestedAt: g.requested_at,
      updatedAt: g.updated_at,
      invoiceNo: opt(g.invoice_no),
      issuedAt: opt(g.issued_at),
      issuedBy: opt(g.issued_by_name)
    }))
  });
  const mapPrepaid = (p) => ({
    id: p.id,
    receiptCode: p.code,
    qrCode: p.qr_code,
    customerCode: p.customer_code,
    customerName: p.customer_name,
    lotDescription: p.lot_description,
    totalAmount: num(p.total_amount),
    remainingAmount: num(p.remaining_amount),
    status: p.status,
    paymentMethod: p.payment_method,
    feeLines: feeOf(p.id),
    createdBy: p.created_by_name,
    createdAt: p.created_at,
    activatedAt: opt(p.activated_at)
  });
  const mapDeduction = (d) => {
    const p = prepaidById.get(d.prepaid_id);
    return {
      id: d.id,
      receiptCode: p?.code || "",
      qrCode: p?.qr_code || "",
      voucherNo: voucherNoById.get(d.voucher_id) || "",
      containerNo: d.container_no,
      deductedAmount: num(d.amount),
      balanceBefore: num(d.balance_before),
      balanceAfter: num(d.balance_after),
      performedBy: d.performed_by_name,
      performedAt: d.performed_at
    };
  };
  const mapTicket = (t) => ({
    ticketCode: t.code,
    masterDossierCode: t.dossier_code,
    outDossierCode: opt(t.out_dossier_code),
    qrCode: t.qr_code,
    operationMode: t.operation_mode,
    isPaid: t.is_paid,
    paymentLabel: t.payment_label,
    containerNo: t.container_no,
    size: t.size,
    type: t.type,
    conditionClass: t.condition_class,
    damageRemarks: t.damage_remarks || [],
    stuffingClass: opt(t.stuffing_class),
    cleaningItems: t.cleaning_items || [],
    manufactureYear: opt(t.manufacture_year),
    truckNo: opt(t.truck_no),
    driverPhone: opt(t.driver_phone),
    customerRep: opt(t.customer_name),
    targetBlock: opt(t.target_block),
    issuedAt: t.issued_at,
    issuedBy: t.issued_by_name
  });
  const mapWork = (w) => ({
    id: w.id,
    masterDossierCode: w.dossier_code,
    workOrderCode: w.code,
    containerNo: w.container_no,
    category: w.category,
    sourceOrderCode: w.dossier_code,
    items: w.items || [],
    estimateCost: 0,
    approvalStatus: w.approval_status,
    approvedBy: opt(w.approved_by_name),
    workStatus: w.work_status,
    assignedTo: w.assigned_to,
    resultNotes: opt(w.result_notes),
    createdAt: w.created_at,
    completedAt: opt(w.completed_at),
    completedBy: opt(w.completed_by_name),
    laborHours: w.labor_hours === null ? void 0 : num(w.labor_hours),
    repairTeamCode: opt(w.repair_team_code),
    repairTeamName: opt(w.repair_team_name),
    repairMembers: (membersByWork.get(w.id) || []).map((m) => m.member_name),
    repairMemberRates: (membersByWork.get(w.id) || []).map((m) => ({
      name: m.member_name,
      gradeName: opt(m.grade_name),
      hourlyRate: m.hourly_rate === null || m.hourly_rate === void 0 ? void 0 : num(m.hourly_rate)
    })),
    // DEC-174
    repairPhotos: w.photo_paths?.length ? w.photo_paths.map((p) => photo(p)) : void 0
    // DEC-176
  });
  const mapHistory = (h) => ({
    id: h.id,
    masterDossierCode: h.dossier_code,
    containerNo: h.container_no,
    fromLocation: h.from_location,
    toLocation: h.to_location,
    actionType: h.action,
    reason: h.reason,
    performedBy: h.performed_by_name,
    performedAt: h.performed_at
  });
  const mapItem = (i) => ({
    id: i.id,
    containerNo: i.container_no,
    size: i.size,
    type: i.type,
    status: i.status,
    dossierCode: opt(i.dossier_code),
    containerId: opt(i.container_id),
    truckNo: opt(i.truck_no),
    conditionClass: opt(i.condition_class),
    stuffingClass: opt(i.stuffing_class),
    locationAtList: opt(i.location_at_list),
    manufactureYear: opt(i.manufacture_year),
    cleaningItems: i.cleaning_items || void 0,
    damageRemarks: i.damage_remarks?.length ? i.damage_remarks : void 0,
    doorPhotoUrl: i.door_photo_path ? photo(i.door_photo_path) : void 0,
    survey: i.survey || void 0,
    // DEC-203
    inspectedBy: opt(i.inspected_by_name),
    inspectedAt: opt(i.inspected_at),
    doneBy: opt(i.done_by_name),
    doneAt: opt(i.done_at),
    registeredTruckNo: opt(i.registered_truck_no),
    registeredBy: opt(i.registered_by_name),
    registeredAt: opt(i.registered_at)
    // DEC-236
  });
  const mapList = (l) => ({
    id: l.id,
    mode: l.mode,
    vesselName: l.vessel_name,
    shippingLineCode: opt(l.shipping_line_code),
    destinationPort: opt(l.destination_port),
    plannedAt: l.planned_at,
    truckNos: l.truck_nos || [],
    items: (itemsByList.get(l.id) || []).map(mapItem),
    status: l.status,
    createdBy: l.created_by_name,
    createdAt: l.created_at,
    approvedBy: opt(l.approved_by_name),
    approvedAt: opt(l.approved_at),
    approveNote: opt(l.approve_note)
  });
  const mapFeedback = (f) => ({
    id: f.id,
    code: f.code,
    menuId: f.menu_id,
    menuLabel: f.menu_label,
    content: f.content,
    status: f.status,
    createdAt: f.created_at,
    createdById: f.created_by,
    createdBy: f.created_by_name,
    response: opt(f.response),
    respondedAt: opt(f.responded_at),
    respondedBy: opt(f.responded_by_name)
  });
  return {
    ...base,
    containers: containers.sort(desc("gate_in_at")).map(mapContainer),
    gateInOrders: gateIns.sort(desc("field_at")).map(mapGateIn),
    gateOutOrders: gateOuts.sort(desc("created_at")).map(mapGateOut),
    bookings: bookings.sort(desc("created_at")).map(mapBooking),
    vouchers: vouchers.sort(desc("created_at")).map(mapVoucher),
    paymentTransactions: txs.sort(desc("created_at")).map(mapTx),
    paymentReceipts: receipts.sort(desc("issued_at")).map(mapReceipt),
    masterReceipts: prepaids.sort(desc("created_at")).map(mapPrepaid),
    // DEC-229: dòng trừ đã hoàn → thêm 1 dòng CỘNG LẠI (số âm) như Demo
    receiptDeductions: [
      ...deductions.filter((d) => d.reversed_at).map((d) => ({ ...mapDeduction(d), id: `${d.id}-rv`, deductedAmount: -num(d.amount), balanceBefore: num(d.reversed_balance_after) - num(d.amount), balanceAfter: num(d.reversed_balance_after), performedBy: d.reversed_by_name, performedAt: d.reversed_at })),
      ...deductions.map(mapDeduction)
    ].sort((a, b) => b.performedAt.localeCompare(a.performedAt)),
    refunds: (raw.refunds || []).sort(desc("issued_at")).map((x) => ({
      id: x.id,
      refundNo: x.refund_no,
      receiptId: opt(x.receipt_id),
      receiptNo: opt(x.receipt_no),
      voucherId: x.voucher_id,
      voucherNo: x.voucher_no,
      dossierCode: x.dossier_code,
      containerNo: x.container_no,
      payerName: x.payer_name,
      amount: num(x.amount),
      method: opt(x.method),
      reason: x.reason,
      issuedBy: x.issued_by_name,
      issuedAt: x.issued_at
    })),
    k80Tickets: tickets.sort(desc("issued_at")).map(mapTicket),
    workOrders: works.sort(desc("created_at")).map(mapWork),
    locationHistory: history.sort(desc("performed_at")).map(mapHistory),
    vesselLists: lists.sort(desc("created_at")).map(mapList),
    feedbacks: feedbacks.sort(desc("created_at")).map(mapFeedback),
    auditLogs: []
  };
}

// src/services/carriers/standards/codeco.ts
var VN_OFFSET_MS = 7 * 3600 * 1e3;
var pad = (n) => String(n).padStart(2, "0");
function vnParts(iso) {
  const d = new Date(new Date(iso).getTime() + VN_OFFSET_MS);
  return { y: d.getUTCFullYear(), mo: pad(d.getUTCMonth() + 1), d: pad(d.getUTCDate()), h: pad(d.getUTCHours()), mi: pad(d.getUTCMinutes()) };
}
var ediDateTime = (iso) => {
  const p = vnParts(iso);
  return `${p.y}${p.mo}${p.d}${p.h}${p.mi}`;
};
function codecoSizeType(ev, cfg) {
  return cfg.codeSet === "ISO" ? ev.isoCode : cfg.legacySizeType[`${ev.size}${ev.type}`] || "";
}
var inRange = (at, from, to) => Boolean(at) && new Date(at) >= from && new Date(at) < to;
function codecoEvents(state, range, cfg) {
  const { from, to } = range;
  const out = [];
  const iso = (c) => containerIsoCode(state, c);
  const mine = (line) => line === cfg.partnerCode;
  const cancelledVisits = new Set(state.gateInOrders.filter((g) => g.status === "CANCELLED").map((g) => g.masterDossierCode));
  const contByVisitNo = new Map(state.containers.map((x) => [`${x.masterDossierCode}|${x.containerNo}`, x]));
  const contById = new Map(state.containers.map((x) => [x.id, x]));
  const gateInEvent = (c, key, source, at, dossierCode) => {
    const damaged = c.conditionClass === "DAMAGE";
    const grade = damaged ? "D" : c.stuffingClass || "";
    return {
      key,
      source,
      gateIn: true,
      containerNo: c.containerNo,
      size: c.size,
      type: c.type,
      isoCode: iso(c),
      at,
      ref: `GRADE${grade}`,
      eqdStatus: "",
      damage: damaged ? "2" : "6",
      dossierCode,
      problem: c.conditionClass === "W-SURVEY" ? "Ch\u01B0a gi\xE1m \u0111\u1ECBnh (GI\xC1M \u0110\u1ECANH SAU) \u2014 ch\u01B0a c\xF3 h\u1EA1ng v\u1ECF" : !grade ? "Thi\u1EBFu ph\xE2n lo\u1EA1i (h\u1EA1ng v\u1ECF)" : void 0
    };
  };
  for (const c of state.containers) {
    if (c.openingStock || !mine(c.shippingLineCode) || !inRange(c.gateInAt, from, to)) continue;
    if (cancelledVisits.has(c.masterDossierCode)) continue;
    const hv = c.masterDossierCode.startsWith("HV-");
    if (!hv && !c.masterDossierCode.startsWith("NT-")) continue;
    out.push(gateInEvent(c, `IN-${c.id}`, hv ? "HA_VO" : "NHAP_TAU", c.gateInAt, c.masterDossierCode));
  }
  for (const c of state.containers) {
    if (c.openingStock || !mine(c.shippingLineCode) || !c.masterDossierCode.startsWith("HV-") || !inRange(c.gateOutAt, from, to)) continue;
    if (!cancelledVisits.has(c.masterDossierCode)) continue;
    out.push({
      key: `CXL-${c.id}`,
      source: "HUY_HA_VO",
      gateIn: false,
      containerNo: c.containerNo,
      size: c.size,
      type: c.type,
      isoCode: iso(c),
      at: c.gateOutAt,
      ref: c.masterDossierCode,
      eqdStatus: "2",
      dossierCode: c.masterDossierCode,
      requires: `IN-${c.id}`
    });
  }
  for (const h of state.locationHistory) {
    if (h.actionType !== "SWAP_RETURN" || !inRange(h.performedAt, from, to)) continue;
    const c = contByVisitNo.get(`${h.masterDossierCode}|${h.containerNo}`);
    if (!c || !mine(c.shippingLineCode)) continue;
    out.push(gateInEvent(c, `RET-${h.id}`, "TRA_LAI", h.performedAt, c.masterDossierCode));
  }
  for (const o of state.gateOutOrders) {
    const lifts = [
      ...(o.swaps || []).filter((w) => w.gatedOutAt).map((w) => ({ no: w.fromContainerNo, dossier: w.fromMasterDossierCode, at: w.gatedOutAt })),
      ...(o.status === "GATE_OUT_OK" || o.status === "CANCELLED") && o.confirmedAt ? [{ no: o.containerNo, dossier: o.masterDossierCode, at: o.confirmedAt }] : []
    ];
    lifts.forEach((l, i) => {
      if (!inRange(l.at, from, to)) return;
      const c = contByVisitNo.get(`${l.dossier}|${l.no}`);
      if (!c || !mine(c.shippingLineCode)) return;
      const sale = o.releasePurpose === "SALE";
      out.push({
        key: i === 0 ? `OUT-${o.id}` : `OUT-${o.id}-${l.no}`,
        source: sale ? "CAP_SALE" : "CAP_VO",
        gateIn: false,
        containerNo: c.containerNo,
        size: c.size,
        type: c.type,
        isoCode: iso(c),
        at: l.at,
        ref: sale ? o.saleCode || "" : o.bookingNo,
        eqdStatus: sale ? "8" : "2",
        dossierCode: o.gateOutCode,
        problem: sale && !o.saleCode ? "Thi\u1EBFu Sale code" : void 0
      });
    });
  }
  for (const l of state.vesselLists || []) {
    if (l.mode !== "XUAT_TAU") continue;
    for (const i of l.items) {
      if (i.status !== "DONE" || !inRange(i.doneAt, from, to)) continue;
      const c = i.containerId ? contById.get(i.containerId) : void 0;
      if (!c || !mine(c.shippingLineCode)) continue;
      out.push({
        key: `XT-${i.id}`,
        source: "XUAT_TAU",
        gateIn: false,
        containerNo: i.containerNo,
        size: c.size,
        type: c.type,
        isoCode: iso(c),
        at: i.doneAt,
        ref: l.destinationPort || "",
        eqdStatus: "8",
        dossierCode: i.dossierCode || c.masterDossierCode,
        problem: l.destinationPort ? void 0 : `Danh s\xE1ch t\xE0u ${l.vesselName} ch\u01B0a c\xF3 m\xE3 c\u1EA3ng \u0111\u1EBFn`
      });
    }
  }
  return out.sort((a, b) => a.at.localeCompare(b.at) || Number(b.gateIn) - Number(a.gateIn));
}
function buildCodecoFile(events, stamp, cfg) {
  const ref = ediDateTime(stamp);
  const p = vnParts(stamp);
  const skipped = [];
  const lines = [`UNB+UNOA:1+${cfg.sender}+${cfg.receiver}+${String(p.y).slice(2)}${p.mo}${p.d}:${p.h}${p.mi}+${ref}'`];
  let n = 0;
  for (const ev of events) {
    const st = codecoSizeType(ev, cfg);
    const reason = ev.problem || (!st ? `Ch\u01B0a c\xF3 m\xE3 ${cfg.codeSet === "ISO" ? "ISO" : "EDI"} cho ${ev.size}${ev.type}` : !ev.ref ? "Thi\u1EBFu RFF+BN" : "");
    if (reason) {
      skipped.push({ event: ev, reason });
      continue;
    }
    n += 1;
    const msg = [
      `UNH+${n}+CODECO:D:95B:UN:ITG14'`,
      `BGM+${ev.gateIn ? "34" : "36"}+${ref}-${n}'`,
      `NAD+CF+${cfg.partnerCode}'`,
      `GID+1'`,
      ev.gateIn ? `EQD+CN+${ev.containerNo}+${st}:102:5+++4'` : `EQD+CN+${ev.containerNo}+${st}:102:5++${ev.eqdStatus}+4'`,
      `RFF+BN:${ev.ref}'`,
      `DTM+7:${ediDateTime(ev.at)}:203'`,
      `LOC+165+${cfg.location}:139:6+${cfg.terminal}:TER:ZZZ'`,
      ...ev.gateIn ? [`DAM+1+${ev.damage}'`] : [],
      `TDT+1++3++${cfg.truckCarrier}:172:20'`,
      `CNT+16:1'`
    ];
    lines.push(...msg, `UNT+${msg.length + 1}+${n}'`);
  }
  lines.push(`UNZ+${n}+${ref}'`);
  return { fileName: `${ref}.txt`, content: lines.join(cfg.lineBreak) + cfg.lineBreak, count: n, skipped, empty: n === 0 };
}

// src/services/ediTransfer.ts
var EDI_LOOKBACK_HOURS = 30 * 24;
var HOUR = 3600 * 1e3;
var hourStart = (d) => new Date(Math.floor(d.getTime() / HOUR) * HOUR);
function buildEdiFileForHour(state, cfg, stamp, usedKeys) {
  const used = new Set(usedKeys);
  const events = codecoEvents(state, { from: new Date(stamp.getTime() - EDI_LOOKBACK_HOURS * HOUR), to: stamp }, cfg).filter((e) => !used.has(e.key)).filter((e) => !e.requires || used.has(e.requires)).sort((a, b) => a.at.localeCompare(b.at));
  const file = buildCodecoFile(events, stamp, cfg);
  const skippedKeys = new Set(file.skipped.map((x) => x.event.key));
  return { ...file, eventKeys: events.filter((e) => !skippedKeys.has(e.key)).map((e) => e.key) };
}

// src/services/edi/serverEntry.ts
var SYSTEM = {
  id: "00000000-0000-0000-0000-000000000000",
  staffCode: "SYS",
  username: "system",
  fullName: "T\u1EF1 \u0111\u1ED9ng",
  email: "",
  roles: ["ADMIN"],
  isActive: true,
  mustChangePassword: false
};
async function buildHourlyFile(client, stamp, usedKeys) {
  const at = hourStart(stamp);
  const base = await loadCatalogState(client, SYSTEM);
  const data = await loadEdiState(client, base, { from: new Date(at.getTime() - EDI_LOOKBACK_HOURS * 36e5).toISOString(), to: at.toISOString() });
  return buildEdiFileForHour(data, MAERSK_CODECO, at, usedKeys);
}
export {
  MAERSK_CODECO,
  buildHourlyFile,
  hourStart
};
