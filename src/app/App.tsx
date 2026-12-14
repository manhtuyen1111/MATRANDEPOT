import { primeMobileKeyboard } from '../components/ContainerNoInput'; // bàn phím mở ngay khi bấm + (Giám định mobile)
import React, { lazy, startTransition, Suspense, useEffect, useMemo, useState } from 'react';
import {
  Boxes,
  Building2,
  ChartColumn,
  ChevronDown,
  ClipboardCheck,
  Forklift,
  Menu,
  PanelLeft,
  Settings2,
  Smartphone,
  Droplets,
  Wrench,
  X,
  LayoutDashboard,
  FileCheck2,
  ReceiptText,
  Truck,
} from 'lucide-react';
import { DeptBackBar, DeptHome } from '../components/DeptHome';
import { CapVoIcon, HaVoIcon, NhapTauIcon, XuatTauIcon, type OpTone } from '../components/OpIcons';
import { OperationsBoard } from '../features/dashboard/OperationsBoard';
import { RepairMobile } from '../features/field-queues/RepairMobile';
import { DriverVesselMobile } from '../features/driver/DriverVesselMobile';
import { driverOpenItems } from '../services/driver';
import { ediFailedCount } from '../services/ediTransfer';
import { ediFailedRemote } from '../services/remote/ediSource';
import { EdiAlertBadge } from '../components/EdiAlertBadge';
import { RepairPlacementList } from '../features/forklift/RepairPlacementList';
import { ForkliftQuickPanel } from '../features/forklift/ForkliftQuickPanel';
import { InspectorQuickPanel, type InspectorIntent } from '../features/inspector/InspectorQuickPanel';
import { pendingRepairPlacement } from '../services/repairPlacement';
import { startTableCards } from '../lib/tableCards';
import { GlobalContainerSearch } from '../components/GlobalContainerSearch';
import { K80InternalTicket, WorkspaceMenuId } from '../types/depot';
import { DepotState, loadDepotState, resetDepotState, saveDepotState } from '../services/depotStore';
import { createDemoState } from '../services/demoData';
import { canOpenMenu } from '../services/permissions';
import { dossierLoaderActive, loadDossier, mergeDossier } from '../services/remote/dossierSource';
import { dbHealthActive, fetchDbHealth } from '../services/remote/dbHealthSource';
import { evaluateDbHealth, healthAlertCount, HEALTH_REFRESH_MS } from '../services/dbHealth';
import { isSupabaseConfigured } from '../lib/env';
import { openVesselLists, VesselFieldStep, vesselStepSummary } from '../services/vessel';
import { FieldQueueMode, FieldQueueWorkspaces, getFieldQueue } from '../features/field-queues/FieldQueueWorkspaces';
import { ticketsAwaitingReturn } from '../services/driverRoute';
import { pendingRackInspections } from '../services/depotOperations';
import { pendingReleasePhotos } from '../services/releasePhoto';
import { FeedbackButton } from '../components/FeedbackButton';
import { AccountMenu } from '../components/AccountMenu';
import { MobileStatusBar, MobileSubTabs, MobileTabBar, type MobileNavItem } from '../components/MobileShell';
import { ForkliftHome, FORKLIFT_TASKS, type ForkliftTaskId } from '../components/ForkliftHome';
const isForkliftMenu = (id: string) => FORKLIFT_TASKS.some((t) => t.id === id);
import { ScreenLoading } from '../components/LoadingScreens';
import type { VesselFieldMode } from '../features/vessel/VesselFieldMobile';
import type { CatalogTab } from '../features/catalog/MasterCatalogWorkspace';
import type { ReportDept } from '../features/reports/ReportsWorkspace';

// Màn hình tải khi mở lần đầu (tách file) → mở app nhanh hơn; màn đã mở lần sau hiện ngay
// Sau khi app mở xong và rảnh → tải sẵn các màn còn lại (chạy ngầm, lần lượt) → bấm menu là mở ngay
const SCREEN_LOADERS: (() => Promise<unknown>)[] = [];
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const named = <M extends Record<K, React.ComponentType<any>>, K extends keyof M>(load: () => Promise<M>, name: K) => {
  SCREEN_LOADERS.push(load);
  return lazy(async () => ({ default: (await load())[name] })); // giữ nguyên kiểu props của màn hình
};
// Thư viện tạo mã QR (phiếu K80 / phiếu trả trước) — tải sẵn để lúc in mã hiện ngay
SCREEN_LOADERS.push(() => import('qrcode'));
function preloadScreens(): () => void {
  let stopped = false;
  // Trình duyệt không có requestIdleCallback (Safari cũ) → đợi 1,5 giây
  const idle = (fn: () => void) =>
    typeof window.requestIdleCallback === 'function' ? window.requestIdleCallback(fn, { timeout: 3000 }) : setTimeout(fn, 1500);
  const next = (i: number) => {
    if (stopped || i >= SCREEN_LOADERS.length) return;
    SCREEN_LOADERS[i]().catch(() => {}).finally(() => idle(() => next(i + 1)));
  };
  const start = window.setTimeout(() => idle(() => next(0)), 1500);
  return () => {
    stopped = true;
    window.clearTimeout(start);
  };
}
const InspectorHaVoMobile = named(() => import('../features/inspector/InspectorHaVoMobile'), 'InspectorHaVoMobile');
const OfficeHaVoWorkspace = named(() => import('../features/office/OfficeWorkspaces'), 'OfficeHaVoWorkspace');
const OfficeCapVoWorkspace = named(() => import('../features/office/OfficeWorkspaces'), 'OfficeCapVoWorkspace');
const OfficeVesselWorkspace = named(() => import('../features/vessel/OfficeVesselWorkspace'), 'OfficeVesselWorkspace');
const VesselFieldMobile = named(() => import('../features/vessel/VesselFieldMobile'), 'VesselFieldMobile');
const YardShiftWorkspace = named(() => import('../features/forklift/YardShiftWorkspace'), 'YardShiftWorkspace');
const YardFeature = named(() => import('../features/yard/YardFeature'), 'YardFeature');
const MasterCatalogWorkspace = named(() => import('../features/catalog/MasterCatalogWorkspace'), 'MasterCatalogWorkspace');
const DepartmentReportPage = named(() => import('../features/reports/ReportsWorkspace'), 'DepartmentReportPage');
const ReceiptsWorkspace = named(() => import('../features/receipts/ReceiptsWorkspace'), 'ReceiptsWorkspace');
const DocumentReturnWorkspace = named(() => import('../features/office/DocumentReturnWorkspace'), 'DocumentReturnWorkspace');
const RepairTeamCatalog = named(() => import('../features/catalog/RepairTeamCatalog'), 'RepairTeamCatalog');
const StuffingClassCatalog = named(() => import('../features/catalog/StuffingClassCatalog'), 'StuffingClassCatalog');
const UserRoleCatalog = named(() => import('../features/catalog/UserRoleCatalog'), 'UserRoleCatalog');
const CompanyCatalog = named(() => import('../features/catalog/CompanyCatalog'), 'CompanyCatalog');
const PrintFormatCatalog = named(() => import('../features/catalog/PrintFormatCatalog'), 'PrintFormatCatalog'); // DEC-242
const EdiWorkspace = named(() => import('../features/catalog/EdiWorkspace'), 'EdiWorkspace');
const EdiFilesWorkspace = named(() => import('../features/catalog/EdiWorkspace'), 'EdiFilesWorkspace'); // DEC-243
const DatabaseHealthWorkspace = named(() => import('../features/catalog/DatabaseHealthWorkspace'), 'DatabaseHealthWorkspace');
const OpeningStockImport = named(() => import('../features/catalog/OpeningStockImport'), 'OpeningStockImport');
const FeedbackReport = named(() => import('../features/reports/FeedbackReport'), 'FeedbackReport');
const MasterDossierModal = named(() => import('../components/MasterDossierModal'), 'MasterDossierModal');
const K80TicketModal = named(() => import('../components/K80TicketModal'), 'K80TicketModal');

interface MenuItem {
  id: WorkspaceMenuId;
  label: string;
  mobile?: boolean; // Tác nghiệp hiện trường dùng trên điện thoại (DEC-012)
}
interface MenuGroup {
  key: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  items: MenuItem[];
}

// Cấu trúc menu theo nghiệp vụ (CR-09). Tên mục giữ nguyên tên nghiệp vụ đã dùng.
const MENU: MenuGroup[] = [
  // DEC-243: Điều hành gồm Bảng điều hành + Trả chứng từ (chuyển từ Văn phòng) + EDI MAERSK (danh sách file gửi)
  { key: 'DH', label: 'Điều hành', icon: LayoutDashboard, items: [
    { id: 'DIEU_HANH', label: 'Bảng điều hành' },
    { id: 'VP_TRA_CHUNG_TU', label: 'Trả chứng từ' },
    { id: 'DH_EDI', label: 'EDI Maersk' },
  ] },
  { key: 'TON_VO', label: 'Tồn vỏ', icon: Boxes, items: [{ id: 'TON_VO', label: 'Danh sách tồn vỏ' }] },
  { key: 'GD', label: 'Giám định', icon: ClipboardCheck, items: [
    { id: 'GD_HA_VO', label: 'Hạ vỏ', mobile: true }, // 2026-12-05: Đã giám định | Giám định sau
    { id: 'GD_CAP_VO', label: 'Cấp vỏ', mobile: true }, // 2026-12-05: tách lại thành màn riêng (chụp ảnh cấp vỏ — DEC-198)
    { id: 'GD_NHAP_TAU', label: 'Nhập tàu', mobile: true },
    { id: 'GD_XUAT_TAU', label: 'Xuất tàu', mobile: true },
  ] },
  {
    key: 'VP',
    label: 'Văn phòng',
    icon: Building2,
    items: [
      { id: 'VP_HA_VO', label: 'Hạ vỏ' },
      { id: 'VP_CAP_VO', label: 'Cấp vỏ' },
      { id: 'VP_NHAP_TAU', label: 'Nhập tàu' },
      { id: 'VP_XUAT_TAU', label: 'Xuất tàu' },
    ],
  },
  { key: 'VS', label: 'Vệ sinh', icon: Droplets, items: [
    { id: 'VS_CHO_VE_SINH', label: 'Chờ vệ sinh', mobile: true },
  ] },
  {
    key: 'XN',
    label: 'Xe nâng',
    icon: Forklift,
    items: [
      // 2026-12-05 (theo app MNR-V3): 1 màn NÂNG HẠ gồm Chờ hạ vỏ / Chờ cấp vỏ / Đảo chuyển / Nhập tàu / Xuất tàu (ô vuông)
      { id: 'XN_CHO_HA_VO', label: 'Nâng hạ', mobile: true },
    ],
  },
  // DEC-212: M&R = Báo giá → Sửa chữa (1 luồng hư hỏng); TÀI CHÍNH = phiếu thu / trả trước / thanh toán sau / hóa đơn (thu tiền vẫn ở Hạ vỏ / Cấp vỏ)
  { key: 'SC', label: 'M&R', icon: Wrench, items: [
    { id: 'BG_CHO_BAO_GIA', label: 'Báo giá' },
    { id: 'SC_CHO_SUA_CHUA', label: 'Sửa chữa', mobile: true },
  ] },
  // DEC-236: LÁI XE — đăng ký nhận cont Nhập tàu bằng xe của mình
  { key: 'LX', label: 'Lái xe', icon: Truck, items: [{ id: 'LX_NHAP_TAU', label: 'Nhập tàu', mobile: true }] },
  { key: 'TC', label: 'Tài chính', icon: ReceiptText, items: [{ id: 'VP_PHIEU_THU', label: 'Phiếu thu & hóa đơn' }] },

  {
    key: 'BC',
    label: 'Báo cáo',
    icon: ChartColumn,
    items: [
      // DEC-179, DEC-180: menu chỉ có bộ phận — báo cáo con là tab trong trang bộ phận (DepartmentReportPage)
      { id: 'BC_BP_GIAM_DINH', label: 'Giám định' },
      { id: 'BC_BP_VAN_PHONG', label: 'Văn phòng' },
      { id: 'BC_BP_VE_SINH', label: 'Vệ sinh' },
      { id: 'BC_BP_XE_NANG', label: 'Xe nâng' },
      { id: 'BC_BP_SUA_CHUA', label: 'Sửa chữa' },
      { id: 'BC_GOP_Y', label: 'Góp ý' }, // DEC-120: chỉ Admin
    ],
  },
  {
    key: 'DM',
    label: 'Cài đặt chung', // DEC-243: đổi tên từ Danh mục chung
    icon: Settings2,
    items: [
      { id: 'DM_KHACH_HANG', label: 'Khách hàng' },
      { id: 'DM_HANG_TAU', label: 'Hãng tàu' },
      { id: 'DM_VI_TRI', label: 'Vị trí bãi' },
      { id: 'DM_CONTAINER', label: 'Container' },
      { id: 'DM_PHAN_LOAI', label: 'Phân loại' }, // DEC-166
      { id: 'DM_BIEU_GIA', label: 'Biểu giá' },
      { id: 'DM_CONG_TY', label: 'Công ty' },
      { id: 'DM_SUA_CHUA', label: 'Sửa chữa' },
      { id: 'DM_USER', label: 'User - Role' }, // DEC-144: đổi tên menu (giữ lại)
      { id: 'DM_MAU_IN', label: 'Mẫu in' }, // DEC-242: K80 / A5 / A4 cho từng phiếu (chỉ Admin)
      { id: 'DM_DATABASE', label: 'Database' }, // DEC-189: sức khỏe database (chỉ Admin)
      { id: 'DM_EDI', label: 'EDI Maersk' }, // DEC-243: cài đặt EDI — chạy thử / SFTP / tự động gửi (chỉ Admin)
      { id: 'DM_TON_DAU_KY', label: 'Import tồn đầu kỳ' }, // DEC-227: chỉ Admin
    ],
  },
];

// Màn ô vuông trên điện thoại (2026-12-05): bộ phận nhiều tác nghiệp + hình ô của từng tác nghiệp
// 2026-12-05: mobile chỉ các bộ phận HIỆN TRƯỜNG — Văn phòng / Tài chính / Báo giá / Điều hành làm trên PC
const HOME_GROUPS = ['GD'];
const DEPT_TASK_LOOK: Partial<Record<WorkspaceMenuId, { top: string; bottom: string; icon: React.ComponentType<{ className?: string }>; tone: OpTone }>> = {
  GD_HA_VO: { top: 'HẠ VỎ', bottom: 'GATE IN', icon: HaVoIcon, tone: 'HA_VO' },
  GD_CAP_VO: { top: 'CẤP VỎ', bottom: 'GATE OUT', icon: CapVoIcon, tone: 'CAP_VO' },
  GD_NHAP_TAU: { top: 'NHẬP TÀU', bottom: 'GIÁM ĐỊNH', icon: NhapTauIcon, tone: 'NHAP_TAU' },
  GD_XUAT_TAU: { top: 'XUẤT TÀU', bottom: 'GIÁM ĐỊNH', icon: XuatTauIcon, tone: 'XUAT_TAU' },
  VP_HA_VO: { top: 'HẠ VỎ', bottom: 'XÁC NHẬN', icon: HaVoIcon, tone: 'HA_VO' },
  VP_CAP_VO: { top: 'CẤP VỎ', bottom: 'LẬP LỆNH', icon: CapVoIcon, tone: 'CAP_VO' },
  VP_TRA_CHUNG_TU: { top: 'TRẢ', bottom: 'CHỨNG TỪ', icon: FileCheck2, tone: 'KHAC' },
  VP_NHAP_TAU: { top: 'NHẬP TÀU', bottom: 'DANH SÁCH', icon: NhapTauIcon, tone: 'NHAP_TAU' },
  VP_XUAT_TAU: { top: 'XUẤT TÀU', bottom: 'DANH SÁCH', icon: XuatTauIcon, tone: 'XUAT_TAU' },
};

const FIELD_QUEUE_MENUS:FieldQueueMode[] = ['VS_CHO_VE_SINH', 'XN_CHO_HA_VO', 'XN_CHO_CAP_VO', 'BG_CHO_BAO_GIA', 'SC_CHO_SUA_CHUA'];
const VESSEL_FIELD_MENUS: VesselFieldMode[] = ['GD_NHAP_TAU', 'GD_XUAT_TAU', 'XN_NHAP_TAU', 'XN_XUAT_TAU'];
const MOBILE_MENU_IDS = new Set<WorkspaceMenuId>(MENU.flatMap((g) => g.items.filter((i) => i.mobile).map((i) => i.id)));
const CATALOG_TABS: Partial<Record<WorkspaceMenuId, CatalogTab>> = {
  DM_KHACH_HANG: 'KHACH_HANG',
  DM_HANG_TAU: 'HANG_TAU',
  DM_VI_TRI: 'VI_TRI',
  DM_CONTAINER: 'CONTAINER',
  DM_BIEU_GIA: 'BIEU_GIA',
};
const REPORT_DEPT_MENUS: ReportDept[] = ['BC_BP_GIAM_DINH', 'BC_BP_VAN_PHONG', 'BC_BP_VE_SINH', 'BC_BP_XE_NANG', 'BC_BP_SUA_CHUA'];

const UI_PREFS_KEY = 'matran_depot_ui_prefs_v1';
function readPrefs(): { railMode: boolean } {
  try {
    const raw = localStorage.getItem(UI_PREFS_KEY);
    if (raw) return { railMode: Boolean(JSON.parse(raw).railMode) };
  } catch {
    // bỏ qua nếu trình duyệt chặn localStorage
  }
  return { railMode: false };
}
function writePrefs(p: { railMode: boolean }) {
  try {
    localStorage.setItem(UI_PREFS_KEY, JSON.stringify(p));
  } catch {
    // bỏ qua
  }
}

// DEC-155: chế độ database — RemoteApp truyền dữ liệu đã tải + thông tin phiên; không có thì chạy Demo như cũ
export interface RemoteSessionProps {
  fullName: string;
  username: string;
  onSignOut: () => void;
  onChangePassword: () => void;
  onReload?: () => void;
}

// DEC-246: ô biểu tượng menu chính — ô vuông bo góc; nhóm đang mở = nền navy
const NavIconTile: React.FC<{ icon: React.ComponentType<{ className?: string }>; active: boolean }> = ({ icon: Icon, active }) => (
  <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md ${active ? 'bg-navy-900 text-white shadow-sm' : 'bg-white text-navy-700 ring-1 ring-line'}`}>
    <Icon className="h-4 w-4" />
  </span>
);
export const App: React.FC<{ initialState?: DepotState; remote?: RemoteSessionProps }> = ({ initialState, remote }) => {
  const [state, setState] = useState<DepotState>(() => initialState || loadDepotState(createDemoState));
  // Chế độ database: dữ liệu thật vừa tải lại → thay dữ liệu đang hiển thị (giữ menu / bộ lọc đang mở)
  const isRemote = Boolean(remote);
  useEffect(() => {
    // Chỉ chạy khi có dữ liệu mới từ database (không chạy lại mỗi lần RemoteApp vẽ lại)
    if (isRemote && initialState) setState(initialState);
  }, [initialState, isRemote]);
  useEffect(() => preloadScreens(), []);
  useEffect(() => startTableCards(), []); // DEC-212: bảng → thẻ trên điện thoại (gắn nhãn cột)
  const [activeMenu, setActiveMenu] = useState<WorkspaceMenuId>('GD_HA_VO');
  const [activeK80Ticket, setActiveK80Ticket] = useState<K80InternalTicket | null>(null);
  const [activeDossierCode, setActiveDossierCode] = useState<string | null>(null);
  // DEC-178: chế độ database — hồ sơ tải đủ khi bấm mở rồi ghép vào dữ liệu đang có
  const [dossierExtra, setDossierExtra] = useState<{ code: string; data: DepotState | null; base?: DepotState; error?: string } | null>(null);
  useEffect(() => {
    if (!activeDossierCode || !dossierLoaderActive()) {
      setDossierExtra(null);
      return;
    }
    let alive = true;
    setDossierExtra({ code: activeDossierCode, data: null });
    const base = state; // dữ liệu lúc tải — để biết dòng nào đổi sau đó
    loadDossier(state, activeDossierCode)
      .then((data) => alive && setDossierExtra({ code: activeDossierCode, data, base }))
      .catch((err) => alive && setDossierExtra({ code: activeDossierCode, data: null, error: err instanceof Error ? err.message : 'Không tải được hồ sơ.' }));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ tải lại khi đổi hồ sơ
  }, [activeDossierCode]);
  const dossierState = useMemo(() => mergeDossier(state, dossierExtra?.data ?? null, dossierExtra?.base), [state, dossierExtra]);
  const [simulatedQr, setSimulatedQr] = useState('');
  const [receiptFocus, setReceiptFocus] = useState<{ key: string; nonce: number } | null>(null);
  // DEC-051, DEC-105: mở thẳng Văn phòng → Phiếu thu (chỉ khi user được vào menu Phiếu thu)
  const openReceipt = canOpenMenu(state.currentUser, 'VP_PHIEU_THU')
    ? (key: string) => {
        setActiveDossierCode(null);
        setReceiptFocus({ key, nonce: Date.now() });
        setActiveMenu('VP_PHIEU_THU');
      }
    : undefined;
  // DEC-189: cảnh báo sức khỏe database trên menu (chỉ Admin, chế độ database) — kiểm tra khi mở app + mỗi 15 phút
  const [dbAlerts, setDbAlerts] = useState<number | undefined>(undefined);
  const seesDbHealth = canOpenMenu(state.currentUser, 'DM_DATABASE');
  useEffect(() => {
    if (!seesDbHealth) {
      setDbAlerts(undefined);
      return;
    }
    let stopped = false;
    const check = () => {
      if (!dbHealthActive()) return; // Demo: không có database
      fetchDbHealth()
        .then((r) => !stopped && setDbAlerts(healthAlertCount(evaluateDbHealth(r.snapshot, r.latencyMs))))
        .catch(() => {}); // lỗi mạng: giữ số cũ, màn Database báo lỗi chi tiết
    };
    const first = window.setTimeout(check, 3000); // đợi tải dữ liệu làm việc xong
    const timer = window.setInterval(check, HEALTH_REFRESH_MS);
    return () => {
      stopped = true;
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, [seesDbHealth]);
  const [prefs, setPrefs] = useState(readPrefs);
  // DEC-190: nhóm menu đang mở (chỉ 1) — mặc định nhóm chứa màn đang mở; đổi màn (kể cả mở từ link) thì mở đúng nhóm đó
  const [openGroup, setOpenGroup] = useState<string | null>(() => MENU.find((g) => g.items.some((i) => i.id === activeMenu))?.key ?? null);
  useEffect(() => {
    const key = MENU.find((g) => g.items.some((i) => i.id === activeMenu))?.key;
    if (key) setOpenGroup(key);
  }, [activeMenu]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  // 2026-12-05: máy tính xem thử MÀN MOBILE (khung điện thoại 390×844 = iframe cùng app → giao diện mobile thật, khỏi test trên đt)
  const inFrame = typeof window !== 'undefined' && window.self !== window.top;
  const [phonePreview, setPhonePreview] = useState(false);
  // Điện thoại: đang ở màn ô vuông của bộ phận nào (Giám định / Văn phòng); mở app vào Giám định → màn ô vuông
  const [homeGroup, setHomeGroup] = useState<string | null>('GD');
  const [gdIntent, setGdIntent] = useState<InspectorIntent | undefined>(undefined); // ô tìm cont màn Giám định
  const [gdNewKey, setGdNewKey] = useState(0);
  const [vesselFocus, setVesselFocus] = useState(''); // ô tìm cont → mở màn tàu chọn sẵn cont // + ở màn Giám định → mở Giám định mới GATE IN
  // Màn Nâng hạ (MNR-V3): đang mở việc nào (null = màn chính). Mở từ link / K80 vào thẳng 1 việc xe nâng → mở đúng việc đó
  const [xnSub, setXnSub] = useState<ForkliftTaskId | null>(null);
  useEffect(() => {
    if (isForkliftMenu(activeMenu) && activeMenu !== 'XN_CHO_HA_VO') setXnSub(activeMenu as ForkliftTaskId);
  }, [activeMenu]);

  // DEC-120: danh sách MENU / TÍNH NĂNG để chọn khi góp ý (menu người dùng được thấy) và để Admin lọc báo cáo (mọi menu)
  const toOptions = (groups: MenuGroup[]) => groups.flatMap((g) => g.items.map((i) => ({ id: i.id, label: `${g.label} → ${i.label}`, group: g.label, item: i.label })));
  const allMenuOptions = toOptions(MENU);

  const handleUpdateState = (next: DepotState) => {
    setState(next);
    // Chế độ database: thao tác đã xếp hàng chờ ghi (services/api.ts); không ghi localStorage để không lẫn với Demo
    if (!remote) saveDepotState(next);
  };

  const visibleMenu = useMemo(
    () =>
      MENU.map((g) => ({ ...g, items: g.items.filter((i) => canOpenMenu(state.currentUser, i.id)) })).filter(
        (g) => g.items.length > 0
      ),
    [state.currentUser]
  );
  const feedbackMenuOptions = toOptions(visibleMenu);

  // Đổi người dùng → nếu không còn quyền với màn hình hiện tại thì chuyển sang mục đầu tiên được phép
  useEffect(() => {
    if (!canOpenMenu(state.currentUser, activeMenu)) {
      const first = visibleMenu[0]?.items[0]?.id;
      if (first) setActiveMenu(first);
    }
  }, [state.currentUser, activeMenu, visibleMenu]);

  // 2026-12-14: số file EDI LỖI — đã mở màn EDI (có danh sách) thì đếm từ danh sách, chưa thì database đếm riêng
  const [ediFailedDb, setEdiFailedDb] = useState<number | null>(null);
  const ediFailedNow = (state.ediFiles || []).length || ediFailedDb === null ? ediFailedCount(state) : ediFailedDb;
  const badges: Partial<Record<WorkspaceMenuId, number>> = {
    TON_VO: state.containers.filter((c) => c.status !== 'GATED_OUT').length,
    // DEC-147: + phiếu chờ giám định trên kệ (cont đã hạ lên kệ)
    GD_HA_VO: state.gateInOrders.filter((o) => o.status === 'FIELD_RECORDED').length + pendingRackInspections(state).filter((c) => c.status === 'IN_YARD').length,
    GD_CAP_VO: pendingReleasePhotos(state).length, // chờ chụp ảnh cấp vỏ (GATE OUT — DEC-198)
    VP_HA_VO: state.gateInOrders.filter((o) => o.status !== 'GATE_IN_OK' && o.status !== 'CANCELLED').length,
    VP_CAP_VO: state.gateOutOrders.filter((o) => o.status === 'PAYMENT_PENDING').length,
    VP_PHIEU_THU: state.paymentTransactions.filter((t) => t.status === 'PENDING').length,
    VP_TRA_CHUNG_TU: ticketsAwaitingReturn(state).length,
  };
  for (const m of FIELD_QUEUE_MENUS) badges[m] = getFieldQueue(state, m).length;
  // DEC-075: số cont chờ làm của từng bước Nhập tàu / Xuất tàu (cộng các tàu đang mở)
  const vesselTodo = (mode: "NHAP_TAU" | "XUAT_TAU", step: VesselFieldStep) =>
    openVesselLists(state, mode).reduce((s, l) => s + vesselStepSummary(state, step, l).todo, 0);
  badges.GD_NHAP_TAU = vesselTodo("NHAP_TAU", "NT_INSPECT");
  badges.XN_NHAP_TAU = vesselTodo("NHAP_TAU", "NT_PLACE");
  badges.GD_XUAT_TAU = badges.XN_XUAT_TAU = vesselTodo("XUAT_TAU", "XT_EXPORT");
  badges.VP_NHAP_TAU = openVesselLists(state, "NHAP_TAU").length;
  badges.LX_NHAP_TAU = driverOpenItems(state).length; // DEC-236
  badges.DH_EDI = ediFailedNow || undefined; // DEC-240: số file gửi LỖI (database: đếm riêng — 2026-12-14)
  badges.VP_XUAT_TAU = openVesselLists(state, "XUAT_TAU").length;
  if (dbAlerts !== undefined) badges.DM_DATABASE = dbAlerts; // DEC-189
  // Màn Nâng hạ cần số chờ TỪNG việc; menu / nút nổi hiện TỔNG các việc xe nâng ở mục Nâng hạ
  const forkliftBadges: Partial<Record<ForkliftTaskId, number>> = { ...badges, XN_HA_SC: pendingRepairPlacement(state).length }; // DEC-215
  badges.XN_CHO_HA_VO = FORKLIFT_TASKS.reduce((s, t) => s + (forkliftBadges[t.id] || 0), 0);
  // Việc hiện trường (mục mobile) đang chờ → nổi bật màu cam để bộ phận thấy ngay
  const urgent = (id: WorkspaceMenuId) => Boolean(MOBILE_MENU_IDS.has(id) && (badges[id] || 0) > 0);

  // DEC-190: menu chỉ mở 1 bộ phận một lúc — mở bộ phận khác thì bộ phận trước tự thu gọn; bấm lại thì thu gọn
  const toggleGroup = (key: string) => setOpenGroup((cur) => (cur === key ? null : key));
  const toggleRail = () => {
    const next = { ...prefs, railMode: !prefs.railMode };
    setPrefs(next);
    writePrefs(next);
  };
  // Chuyển màn mượt: đóng menu ngay, đổi màn trong startTransition → màn chưa tải xong thì giữ màn cũ (không nháy khung trống)
  const selectMenu = (id: WorkspaceMenuId) => {
    setDrawerOpen(false);
    startTransition(() => setActiveMenu(id));
  };

  // Khung mobile theo MNR-V3 (2026-12-05): nút nổi cho các việc HIỆN TRƯỜNG vai trò được làm
  // 2026-12-05: thanh tab đáy theo BỘ PHẬN — Giám định | Văn phòng | Xe nâng | Vệ sinh | Sửa chữa (theo quyền)
  const MOBILE_TABS: Record<string, string> = { GD: 'Giám định', VP: 'Văn phòng', XN: 'Xe nâng', VS: 'Vệ sinh', SC: 'M&R', TC: 'Tài chính' };
  const activeGroup = MENU.find((g) => g.items.some((i) => i.id === activeMenu));
  // DEC-240 (người dùng 2026-12-13): EDI gửi LỖI → cảnh báo giữa thanh trên cùng ở mọi màn Điều hành + Văn phòng
  const ediAlertScreen = (activeGroup?.key === 'DH' || activeGroup?.key === 'VP') && canOpenMenu(state.currentUser, 'DH_EDI');
  // 2026-12-14: database — ô cảnh báo chỉ ĐẾM file LỖI (không tải danh sách); đã mở màn EDI (có danh sách) thì đếm từ danh sách
  const ediFailed = ediAlertScreen ? ediFailedNow : 0;
  useEffect(() => {
    if (!ediAlertScreen) return;
    ediFailedRemote().then(setEdiFailedDb).catch(() => undefined);
  }, [ediAlertScreen]);
  const activeItem = activeGroup?.items.find((i) => i.id === activeMenu);
  const mobileItems: MobileNavItem[] = ['GD', 'XN', 'VS', 'SC'].flatMap((key) => {
    const g = visibleMenu.find((x) => x.key === key);
    if (!g) return [];
    return [{
      id: g.key === activeGroup?.key ? activeMenu : (g.items.find((i) => i.mobile) || g.items[0]).id,
      top: g.key,
      bottom: MOBILE_TABS[key],
      icon: g.icon,
      badge: g.items.reduce((s, i) => s + (badges[i.id] || 0), 0),
      urgent: g.items.some((i) => urgent(i.id)),
    }];
  });
  const vg = visibleMenu.find((g) => g.key === activeGroup?.key && HOME_GROUPS.includes(g.key) && g.items.length > 1);
  const mobileHomeGroup = vg && mobileItems.some((m) => m.top === vg.key) ? vg : undefined;
  const subTabs = (visibleMenu.find((g) => g.key === activeGroup?.key)?.items || []).filter((i) => i.mobile).map((i) => ({ id: i.id, label: i.label, badge: badges[i.id], urgent: urgent(i.id) }));

  const renderNav = (rail: boolean) => (
    <nav aria-label="Menu tác nghiệp" className="space-y-1 text-xs">{/* DEC-246: nền nav, menu dạng cây */}
      {visibleMenu.map((g) => {
        const Icon = g.icon;
        const containsActive = g.items.some((i) => i.id === activeMenu);
        const single = g.key === 'TON_VO'; // DEC-243: Điều hành nay có 3 mục con
        const collapsed = openGroup !== g.key && g.key !== 'DH'; // DEC-243: Điều hành luôn mở các mục con
        const groupBadge = g.items.reduce((s, i) => s + (badges[i.id] || 0), 0);
        const groupUrgent = g.items.some((i) => urgent(i.id));

        if (rail) {
          return (
            <button
              key={g.key}
              type="button"
              title={g.label}
              aria-label={g.label}
              onClick={() => selectMenu(g.items[0].id)}
              className={`relative flex h-10 w-10 items-center justify-center rounded-md ${
                containsActive ? 'bg-navy-900 text-white shadow-sm' : 'text-ink-muted hover:bg-white/80 hover:text-ink'
              }`}
            >
              <Icon className="h-[18px] w-[18px]" />
              {groupBadge > 0 && !single && (
                <span className={`absolute -right-0.5 -top-0.5 rounded-full px-1 text-[9px] font-bold text-white ${groupUrgent ? "animate-pulse bg-amber-500" : "bg-navy-900"}`}>{groupBadge}</span>
              )}
            </button>
          );
        }

        if (single) {
          const item = g.items[0];
          return (
            <button
              key={g.key}
              type="button"
              onClick={() => selectMenu(item.id)}
              aria-current={activeMenu === item.id ? 'page' : undefined}
              className={`flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 font-semibold ${
                activeMenu === item.id ? 'bg-white text-navy-900 shadow-sm ring-1 ring-line' : 'text-ink hover:bg-white/70'
              }`}
            >
              <NavIconTile icon={Icon} active={activeMenu === item.id} />
              <span className="flex-1 text-left">{g.label}</span>
              {badges[item.id] !== undefined && <span className="font-mono text-[11px] opacity-70">{badges[item.id]}</span>}
            </button>
          );
        }

        return (
          <div key={g.key}>
            <button
              type="button"
              onClick={() => {
                toggleGroup(g.key);
                // Giám định: bấm bộ phận → màn ô vuông tác nghiệp (như Xe nâng — mọi cỡ màn)
                if (HOME_GROUPS.includes(g.key)) { setHomeGroup(g.key); if (!containsActive) selectMenu(g.items[0].id); setDrawerOpen(false); }
              }}
              aria-expanded={!collapsed}
              className={`flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 font-semibold ${
                containsActive ? 'text-navy-900' : 'text-ink'
              } hover:bg-white/70`}
            >
              <NavIconTile icon={Icon} active={containsActive} />
              <span className="flex-1 text-left">{g.label}</span>
              {collapsed && groupBadge > 0 && <span className={`font-mono text-[11px] ${groupUrgent ? "rounded bg-amber-500 px-1.5 font-bold text-white" : "text-ink-muted"}`}>{groupBadge}</span>}
              <ChevronDown className={`h-3.5 w-3.5 text-ink-muted transition-transform ${collapsed ? '-rotate-90' : ''}`} />
            </button>
            {/* DEC-190: nhóm thu gọn vẫn giữ trong trang nhưng ẩn (hidden) — chỉ 1 nhóm hiện */}
              <ul hidden={collapsed} className="nav-tree space-y-0.5">{/* DEC-246: nhánh cây ├ / └ (CSS .nav-tree) */}
                {g.items.map((item) => {
                  const active = activeMenu === item.id;
                  return (
                    <li key={item.id} data-active={active || undefined}>
                      <button
                        type="button"
                        onClick={() => { setHomeGroup(null); selectMenu(item.id); }}
                        aria-current={active ? 'page' : undefined}
                        className={`flex w-full items-center gap-1.5 rounded-md px-2.5 py-1.5 text-left ${
                          active ? 'bg-white font-semibold text-navy-900 shadow-sm ring-1 ring-line' : 'text-ink-muted hover:bg-white/70 hover:text-ink'
                        }`}
                      >
                        {/* DEC-078: 3 cột cố định — tên | biểu tượng mobile | số đếm — để biểu tượng mobile thẳng hàng */}
                        <span className="min-w-0 flex-1 truncate">{item.label}</span>
                        <span className="flex w-6 shrink-0 justify-center">
                          {item.mobile && (
                            <span
                              title="Tác nghiệp mobile"
                              aria-label="Tác nghiệp mobile"
                              className={`inline-flex items-center rounded px-1 py-0.5 bg-success-bg text-success-fg`}
                            >
                              <Smartphone className="h-3 w-3" />
                            </span>
                          )}
                        </span>
                        <span className="flex w-9 shrink-0 justify-end">
                          {badges[item.id] !== undefined && (badges[item.id]! > 0 || active) && (
                            <span
                              title={urgent(item.id) ? "Có việc đang chờ" : undefined}
                              className={`inline-flex items-center gap-1 rounded px-1.5 font-mono text-[10px] font-bold ${
                                item.id === "DM_DATABASE" && badges[item.id]! > 0
                                  ? "bg-danger-fg text-white" // DEC-189: database có cảnh báo
                                  : urgent(item.id) ? "bg-amber-500 text-white" : active ? "bg-navy-900 text-white" : "bg-white/80 text-ink"
                              }`}
                            >
                              {urgent(item.id) && !active && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" aria-label="Có việc đang chờ" />}
                              {badges[item.id]}
                            </span>
                          )}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
          </div>
        );
      })}
    </nav>
  );

  const brand = (
    <div className="flex items-center gap-2">
      <div className="flex h-8 w-8 items-center justify-center rounded-md bg-navy-900 text-[11px] font-black text-white">MD</div>
      <div className="leading-tight">
        <p className="text-sm font-bold text-ink">MATRAN DEPOT</p>
        <p className="text-[10px] text-ink-muted">Quản lý bãi container rỗng</p>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-canvas text-ink">
      {/* Menu máy tính */}
      <aside className={`sticky top-0 hidden h-screen shrink-0 flex-col border-r border-line-strong/60 bg-nav lg:flex ${prefs.railMode ? 'w-16 items-center' : 'w-60'}`}>
        <div className={`flex items-center border-b border-line py-3 ${prefs.railMode ? 'justify-center' : 'justify-between px-3'}`}>
          {!prefs.railMode && brand}
          <button type="button" onClick={toggleRail} aria-label={prefs.railMode ? 'Mở rộng menu' : 'Thu gọn menu'} className="rounded-md p-1.5 text-ink-muted hover:bg-white/70">
            <PanelLeft className="h-4 w-4" />
          </button>
        </div>
        <div className={`flex-1 overflow-y-auto py-3 ${prefs.railMode ? 'space-y-1 px-2' : 'px-2'}`}>{renderNav(prefs.railMode)}</div>
      </aside>

      {/* Menu điện thoại */}
      {drawerOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button type="button" aria-label="Đóng menu" className="absolute inset-0 bg-black/40" onClick={() => setDrawerOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-nav shadow-xl">
            <div className="flex items-center justify-between border-b border-line px-3 py-3">
              {brand}
              <button type="button" onClick={() => setDrawerOpen(false)} aria-label="Đóng menu" className="rounded-md p-1.5 text-ink-muted hover:bg-white/70">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-2 py-3">{renderNav(false)}</div>
          </aside>
        </div>
      )}

      {/* 2026-12-12 (người dùng): điện thoại — khung cao đúng 1 màn; header / tìm kiếm / phân trang đứng yên, chỉ DANH SÁCH cuộn (mScrollCls) */}
      <div className="flex min-w-0 flex-1 flex-col max-lg:h-dvh max-lg:overflow-hidden">
        {/* Header 1 dòng: tên màn + Góp ý + icon QUẢN TRỊ HỆ THỐNG (gộp thông tin nhân viên, Tải lại, Đổi mật khẩu, Đăng xuất) */}
        <header className="sticky top-0 z-20 flex items-center justify-between gap-2 border-b border-line bg-white px-3 py-2 sm:px-4">
          <div className="flex min-w-0 items-center gap-2">
            {/* 2026-12-06 (người dùng): mobile không có nút ☰ — chỉ thao tác bằng bottomnav (còn ☰ khi vai trò không có màn mobile) */}
            <button type="button" onClick={() => setDrawerOpen(true)} aria-label="Mở menu" className={`shrink-0 rounded-md border border-line p-1.5 text-ink-muted lg:hidden`}>
              <Menu className="h-4 w-4" />
            </button>
            <p className={`truncate text-xs text-ink-muted ${(mobileHomeGroup && homeGroup !== mobileHomeGroup.key) || (isForkliftMenu(activeMenu) && xnSub) ? 'hidden lg:block' : ''}`}>
              {activeGroup && activeGroup.items.length > 1 && <span className={mobileHomeGroup && homeGroup === mobileHomeGroup.key ? 'hidden' : undefined}>{activeGroup.label} / </span>}
              {/* điện thoại đang ở màn ô vuông bộ phận → chỉ tên bộ phận */}
              <span className="font-bold text-ink">{mobileHomeGroup && homeGroup === mobileHomeGroup.key ? mobileHomeGroup.label : activeItem?.label}</span>
            </p>
            {activeItem?.mobile && (
              <span className="hidden shrink-0 items-center gap-1 rounded bg-success-bg px-1.5 py-0.5 text-[10px] font-bold text-success-fg lg:inline-flex">
                <Smartphone className="h-3 w-3" />
                <span className="hidden sm:inline">Mobile</span>
              </span>
            )}
          </div>
          {/* Cảnh báo EDI: căn giữa khoảng trống, bên trái nút Web / Mobile */}
          <div className="flex min-w-0 flex-1 justify-center">
            <EdiAlertBadge count={ediFailed} onOpen={() => selectMenu('DH_EDI')} />
          </div>
          <div className="flex shrink-0 items-center gap-1.5 text-xs">
            {!inFrame && (
              <div className="hidden items-center rounded-lg border border-line p-0.5 lg:flex" role="group" aria-label="Chế độ xem">
                <button type="button" onClick={() => setPhonePreview(false)} aria-pressed={!phonePreview} className={`rounded-md px-2 py-1 text-[11px] font-bold ${!phonePreview ? 'bg-navy-900 text-white' : 'text-ink-muted'}`}>Web</button>
                <button type="button" onClick={() => setPhonePreview(true)} aria-pressed={phonePreview} className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-bold ${phonePreview ? 'bg-navy-900 text-white' : 'text-ink-muted'}`}><Smartphone className="h-3 w-3" />Mobile</button>
              </div>
            )}
            {!isSupabaseConfigured && <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">DEMO</span>}
            {/* 2026-12-05: tìm số cont từ mọi màn → mở hồ sơ */}
            <GlobalContainerSearch state={state} onOpenDossier={setActiveDossierCode} />
            {/* DEC-120: Góp ý — mọi người dùng */}
            <FeedbackButton state={state} onUpdateState={handleUpdateState} menuOptions={feedbackMenuOptions} />
            <AccountMenu
              currentUser={state.currentUser}
              remote={remote}
              demo={
                remote
                  ? undefined
                  : {
                      users: state.staffUsers,
                      onSelectUser: (id) => {
                        const found = state.staffUsers.find((u) => u.id === id);
                        if (found) handleUpdateState({ ...state, currentUser: found });
                      },
                      onClearData: () => {
                        if (window.confirm('Xóa toàn bộ dữ liệu tác nghiệp (container, lệnh, phiếu thu…)? Danh mục và góp ý được giữ lại.')) handleUpdateState({ ...resetDepotState(), feedbacks: state.feedbacks || [] });
                      },
                      onLoadTestData: () => {
                        if (window.confirm('Thay toàn bộ dữ liệu hiện tại bằng DỮ LIỆU TEST (đủ các trường hợp)?')) setState(resetDepotState(createDemoState));
                      },
                    }
              }
            />
          </div>
        </header>

        {/* pb-14: chừa thanh trạng thái đáy trên điện thoại */}
        <main className="flex-1 p-3 pb-6 sm:p-4 sm:pb-6 lg:pb-4 max-lg:flex max-lg:min-h-0 max-lg:flex-col max-lg:overflow-hidden">
          {/* Điện thoại: bộ phận nhiều màn → dải tab con dính dưới header */}
          {/* Điện thoại — Giám định / Văn phòng: màn chính ô vuông mỗi tác nghiệp (như Nâng hạ); mở 1 tác nghiệp → thanh "‹ bộ phận" */}
          {mobileHomeGroup && homeGroup === mobileHomeGroup.key && (
            <div className="max-lg:min-h-0 max-lg:flex-1 max-lg:overflow-y-auto">
              <DeptHome title={mobileHomeGroup.label} icon={mobileHomeGroup.icon}
                top={mobileHomeGroup.key === 'GD' ? <InspectorQuickPanel state={state} onOpenVessel={(m, no) => { setHomeGroup(null); if (m === 'NHAP_TAU') { setGdIntent({ kind: 'NEW', no, nonce: Date.now() }); selectMenu('GD_HA_VO'); return; } setVesselFocus(no); selectMenu('GD_XUAT_TAU'); }}
                  onIntent={(i) => { setGdIntent(i); selectMenu(i.kind === 'OUT' ? 'GD_CAP_VO' : 'GD_HA_VO'); setHomeGroup(null); }} /> : undefined}
                plus={mobileHomeGroup.key === 'GD' && canOpenMenu(state.currentUser, 'GD_HA_VO') ? { label: 'Giám định hạ vỏ mới', onClick: () => { primeMobileKeyboard(); selectMenu('GD_HA_VO'); setHomeGroup(null); setGdNewKey(Date.now()); } } : undefined}
                onOpen={(id) => { setVesselFocus(''); selectMenu(id as WorkspaceMenuId); setHomeGroup(null); }}
                tasks={[
                  // DEC-212: Văn phòng điện thoại có ô ĐIỀU HÀNH đầu tiên
                  ...(mobileHomeGroup.key === 'VP' && canOpenMenu(state.currentUser, 'DIEU_HANH') ? [{ id: 'DIEU_HANH', top: 'ĐIỀU HÀNH', bottom: 'BẢNG', icon: LayoutDashboard, tone: 'KHAC' as const }] : []),
                  ...mobileHomeGroup.items.map((i) => ({ id: i.id, ...(DEPT_TASK_LOOK[i.id] || { top: i.label, bottom: '', icon: mobileHomeGroup.icon }), badge: badges[i.id] })),
                ]} />
            </div>
          )}
          {mobileHomeGroup && homeGroup !== mobileHomeGroup.key && (
            <DeptBackBar dept={mobileHomeGroup.label} label={activeItem?.label || ''} onBack={() => setHomeGroup(mobileHomeGroup.key)} />
          )}
          {!mobileHomeGroup && mobileItems.some((m) => m.top === activeGroup?.key) && <MobileSubTabs items={subTabs} active={activeMenu} onSelect={(id) => selectMenu(id as WorkspaceMenuId)} />}
          <div className={mobileHomeGroup && homeGroup === mobileHomeGroup.key ? 'hidden' : 'max-lg:flex max-lg:min-h-0 max-lg:flex-1 max-lg:flex-col'}>
          <Suspense fallback={<ScreenLoading />}>
          <div key={activeMenu} className="screen-enter max-lg:flex max-lg:min-h-0 max-lg:flex-1 max-lg:flex-col max-lg:overflow-y-auto">
          {activeMenu === 'DIEU_HANH' && <OperationsBoard state={state} onOpenMenu={(id) => { if (HOME_GROUPS.some((k) => MENU.find((g) => g.key === k)?.items.some((i) => i.id === id))) setHomeGroup(null); selectMenu(id); }} onOpenDossier={setActiveDossierCode} />}
          {activeMenu === 'TON_VO' && (
            <YardFeature state={state} onUpdateState={handleUpdateState} onOpenDossier={setActiveDossierCode} onOpenK80Ticket={setActiveK80Ticket} onOpenReceipt={openReceipt} />
          )}
          {(activeMenu === 'GD_HA_VO' || activeMenu === 'GD_CAP_VO') && <InspectorHaVoMobile key={activeMenu} intent={gdIntent} openNewKey={activeMenu === 'GD_HA_VO' ? gdNewKey : undefined} section={activeMenu === 'GD_CAP_VO' ? 'CAP_VO' : 'HA_VO'} state={state} onUpdateState={handleUpdateState} onOpenDossier={setActiveDossierCode} />}
          {activeMenu === 'VP_HA_VO' && (
            <OfficeHaVoWorkspace state={state} onUpdateState={handleUpdateState} onOpenK80Ticket={setActiveK80Ticket} onOpenDossier={setActiveDossierCode} />
          )}
          {activeMenu === 'VP_CAP_VO' && (
            <OfficeCapVoWorkspace state={state} onUpdateState={handleUpdateState} onOpenK80Ticket={setActiveK80Ticket} onOpenDossier={setActiveDossierCode} />
          )}
          {activeMenu === 'VP_TRA_CHUNG_TU' && <DocumentReturnWorkspace state={state} onUpdateState={handleUpdateState} onOpenDossier={setActiveDossierCode} />}
          {activeMenu === 'VP_PHIEU_THU' && <ReceiptsWorkspace state={state} onUpdateState={handleUpdateState} onOpenDossier={setActiveDossierCode} focus={receiptFocus} />}
          {activeMenu === 'VP_NHAP_TAU' && <OfficeVesselWorkspace mode="NHAP_TAU" state={state} onUpdateState={handleUpdateState} onOpenDossier={setActiveDossierCode} />}
          {activeMenu === 'VP_XUAT_TAU' && <OfficeVesselWorkspace mode="XUAT_TAU" state={state} onUpdateState={handleUpdateState} onOpenDossier={setActiveDossierCode} />}
          {/* XE NÂNG theo app MNR-V3 (2026-12-05): 1 màn Nâng hạ — lưới ô vuông, bấm ô mở màn tác nghiệp sẵn có */}
          {isForkliftMenu(activeMenu) && (
            <ForkliftHome
              tasks={FORKLIFT_TASKS.map((t) => t.id).filter((id) => canOpenMenu(state.currentUser, id === 'XN_HA_SC' ? 'XN_DAO_CHUYEN' : id))}
              badges={forkliftBadges}
              active={xnSub}
              onOpen={(id) => { setVesselFocus(''); setXnSub(id); }}
              renderQuick={(onFocusChange) => <ForkliftQuickPanel state={state} onUpdateState={handleUpdateState} onOpenTask={(id, no) => { setVesselFocus(no || ''); setXnSub(id); }} onFocusChange={onFocusChange} />}
              renderTask={(id) =>
                id === 'XN_HA_SC' ? <RepairPlacementList state={state} onUpdateState={handleUpdateState} onOpenDossier={setActiveDossierCode} />
                : id === 'XN_DAO_CHUYEN' ? <YardShiftWorkspace state={state} onUpdateState={handleUpdateState} onOpenDossier={setActiveDossierCode} />
                : id === 'XN_NHAP_TAU' || id === 'XN_XUAT_TAU' ? <VesselFieldMobile key={id} kind={id} focusNo={vesselFocus} state={state} onUpdateState={handleUpdateState} onOpenDossier={setActiveDossierCode} />
                : <FieldQueueWorkspaces key={id} mode={id} state={state} onUpdateState={handleUpdateState} initialScannedQr={simulatedQr} onOpenDossier={setActiveDossierCode} />
              }
            />
          )}
          {VESSEL_FIELD_MENUS.includes(activeMenu as VesselFieldMode) && !isForkliftMenu(activeMenu) && (
            <VesselFieldMobile key={activeMenu} kind={activeMenu as VesselFieldMode} focusNo={vesselFocus} onInspect={activeMenu === 'GD_NHAP_TAU' ? (no) => { setGdIntent({ kind: 'NEW', no, nonce: Date.now() }); selectMenu('GD_HA_VO'); } : undefined} state={state} onUpdateState={handleUpdateState} onOpenDossier={setActiveDossierCode} />
          )}
          {/* M&R Sửa chữa (2026-12-05, theo tab MNR app MNR-V3): Danh sách M&R + nút + nghiệm thu */}
          {activeMenu === 'LX_NHAP_TAU' && <DriverVesselMobile state={state} onUpdateState={handleUpdateState} />}
          {activeMenu === 'SC_CHO_SUA_CHUA' && <RepairMobile state={state} onUpdateState={handleUpdateState} onOpenDossier={setActiveDossierCode} />}
          {FIELD_QUEUE_MENUS.includes(activeMenu as FieldQueueMode) && !isForkliftMenu(activeMenu) && activeMenu !== 'SC_CHO_SUA_CHUA' && (
            <FieldQueueWorkspaces
              mode={activeMenu as FieldQueueMode}
              state={state}
              onUpdateState={handleUpdateState}
              initialScannedQr={simulatedQr}
              onOpenDossier={setActiveDossierCode}
            />
          )}
          {REPORT_DEPT_MENUS.includes(activeMenu as ReportDept) && (
            <DepartmentReportPage key={activeMenu} dept={activeMenu as ReportDept} state={state} onOpenDossier={setActiveDossierCode} onOpenReceipt={openReceipt} />
          )}
          {activeMenu === 'BC_GOP_Y' && <FeedbackReport state={state} onUpdateState={handleUpdateState} menuOptions={allMenuOptions} />}
          {activeMenu === 'DM_SUA_CHUA' && <RepairTeamCatalog state={state} onUpdateState={handleUpdateState} />}
          {activeMenu === 'DM_PHAN_LOAI' && <StuffingClassCatalog state={state} onUpdateState={handleUpdateState} />}
          {activeMenu === 'DM_USER' && <UserRoleCatalog state={state} onUpdateState={handleUpdateState} onChangeOwnPassword={remote?.onChangePassword} />}
          {activeMenu === 'DM_CONG_TY' && <CompanyCatalog state={state} onUpdateState={handleUpdateState} />}
          {activeMenu === 'DM_MAU_IN' && <PrintFormatCatalog state={state} onUpdateState={handleUpdateState} />}
          {activeMenu === 'DM_DATABASE' && <DatabaseHealthWorkspace onAlertCount={setDbAlerts} />}
          {activeMenu === 'DH_EDI' && <EdiFilesWorkspace state={state} onUpdateState={handleUpdateState} onOpenDossier={setActiveDossierCode} />}
          {activeMenu === 'DM_EDI' && <EdiWorkspace state={state} onUpdateState={handleUpdateState} onOpenDossier={setActiveDossierCode} />}
          {activeMenu === 'DM_TON_DAU_KY' && <OpeningStockImport state={state} onUpdateState={handleUpdateState} />}
          {CATALOG_TABS[activeMenu] &&<MasterCatalogWorkspace state={state} onUpdateState={handleUpdateState} tab={CATALOG_TABS[activeMenu]} />}
          </div>
          </Suspense>
          </div>
        </main>
        <MobileStatusBar />
      </div>
      {phonePreview && !inFrame && (
        <div className="fixed inset-x-0 bottom-0 top-[45px] z-40 hidden items-center justify-center gap-6 bg-canvas/95 backdrop-blur lg:flex" data-testid="phone-preview">
          <div className="rounded-[2.5rem] border-[10px] border-ink bg-ink shadow-2xl">
            <iframe title="Xem màn mobile" src={window.location.href} className="block h-[min(844px,calc(100vh-90px))] w-[390px] rounded-[1.8rem] bg-white" />
          </div>
          <div className="max-w-[14rem] space-y-2 text-xs text-ink-muted">
            <p className="font-bold text-ink">Xem màn mobile (390 × 844)</p>
            <p>Dùng chung dữ liệu và phiên đăng nhập với bản Web. Thao tác trong khung như trên điện thoại.</p>
            <button type="button" onClick={() => setPhonePreview(false)} className="rounded-lg bg-navy-900 px-3 py-2 font-bold text-white">Về bản Web</button>
          </div>
        </div>
      )}
      <MobileTabBar items={mobileItems} active={activeMenu} onSelect={(id) => {
        const g = MENU.find((x) => x.items.some((i) => i.id === id));
        // bấm tab Giám định / Văn phòng → về màn ô vuông của bộ phận
        setHomeGroup(g && HOME_GROUPS.includes(g.key) ? g.key : null);
        selectMenu(id as WorkspaceMenuId);
      }} />

      {/* Hồ sơ / phiếu K80 chỉ tải khi mở lần đầu */}
      <Suspense fallback={null}>
      {activeDossierCode && dossierExtra && !dossierExtra.data && (
        <div className="fixed bottom-4 left-1/2 z-[90] -translate-x-1/2 rounded-md bg-navy-900 px-3 py-2 text-xs font-semibold text-white shadow-lg" role="status" data-testid="dossier-loading">
          {dossierExtra.error ? `Không tải đủ hồ sơ: ${dossierExtra.error}` : 'Đang tải hồ sơ…'}
        </div>
      )}
      {activeDossierCode && <MasterDossierModal
        masterDossierCode={activeDossierCode}
        state={dossierState}
        onClose={() => setActiveDossierCode(null)}
        onOpenK80Ticket={setActiveK80Ticket}
        onUpdateState={handleUpdateState}
        onOpenReceipt={openReceipt}
      />}

      {activeK80Ticket && <K80TicketModal
        ticket={activeK80Ticket}
        state={state}
        onClose={() => setActiveK80Ticket(null)}
        onSimulateScanQr={(qr) => {
          setSimulatedQr(qr);
          setActiveMenu(activeK80Ticket?.operationMode === 'CAP_VO' ? 'XN_CHO_CAP_VO' : 'XN_CHO_HA_VO');
          setXnSub(activeK80Ticket?.operationMode === 'CAP_VO' ? 'XN_CHO_CAP_VO' : 'XN_CHO_HA_VO');
        }}
      />}
      </Suspense>
    </div>
  );
};
