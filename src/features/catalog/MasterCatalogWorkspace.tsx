import React, { useState } from 'react';
import { Box, Lock, MapPin, Receipt, Ship, Users } from 'lucide-react';
import { DepotState, INITIAL_CONTAINER_SIZES, INITIAL_CONTAINER_TYPES } from '../../services/depotStore';
import { Feedback } from '../../components/shared';
import { FeeCatalogTab } from './FeeCatalogTab';
import { ContainerCatalogTab, CustomerCatalogTab, ShippingLineCatalogTab, YardBlockCatalogTab } from './CatalogTabs';

// ============================================================================
// CÀI ĐẶT CHUNG — Khách hàng / Vị trí bãi / Hãng tàu / Container / Biểu giá.
// 2026-12-14 (người dùng): 5 màn CÙNG 1 CẤU TRÚC (CatalogListShell): tìm + [+] + chip lọc → bảng cuộn + phân trang
//   → thêm / sửa trong cửa sổ bên phải. Chỉ Admin thêm / sửa / xóa (kiểm tra ở services).
// ============================================================================
export type CatalogTab =
  | 'KHACH_HANG'
  | 'VI_TRI'
  | 'HANG_TAU'
  | 'CONTAINER'
  | 'BIEU_GIA';

interface Props {
  state: DepotState;
  onUpdateState: (next: DepotState) => void;
  // Mục con được chọn từ menu CÀI ĐẶT CHUNG (CR-06); khi có thì ẩn thanh tab nội bộ
  tab?: CatalogTab;
}

export const MasterCatalogWorkspace: React.FC<Props> = ({ state, onUpdateState, tab }) => {
  const isAdmin = state.currentUser.roles.includes('ADMIN');
  const [activeTabState, setActiveTab] = useState<CatalogTab>('BIEU_GIA');
  const activeTab = tab || activeTabState;
  const [notice, setNotice] = useState<string | null>(null);
  const containerSizes = state.containerSizes?.length ? state.containerSizes : INITIAL_CONTAINER_SIZES;
  const containerTypes = state.containerTypes?.length ? state.containerTypes : INITIAL_CONTAINER_TYPES;
  const shippingLines = state.partners.filter((p) => p.isShippingLine);

  // Demo: người không phải Admin chỉ xem — có nút chuyển sang tài khoản Admin (giữ như cũ)
  const switchToAdmin = () => {
    const adminUser = state.staffUsers.find((u) => u.roles.includes('ADMIN'));
    if (adminUser) { onUpdateState({ ...state, currentUser: adminUser }); setNotice(`Đã chuyển sang tài khoản Quản trị hệ thống: ${adminUser.fullName}.`); }
  };
  const common = { state, onUpdateState, isAdmin };

  return (
    <div className="space-y-3">
      {!isAdmin && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-warn-bg px-3 py-2 text-xs text-ink">
          <Lock className="h-4 w-4 text-ink-muted" />
          <span className="font-semibold">Chế độ chỉ xem — chỉ Admin được thêm / sửa / xóa.</span>
          {state.staffUsers.some((u) => u.roles.includes('ADMIN')) && (
            <button type="button" onClick={switchToAdmin} className="ml-auto rounded-md bg-navy-900 px-2.5 py-1 font-semibold text-white hover:bg-navy-700">Chuyển sang tài khoản Admin</button>
          )}
        </div>
      )}
      <Feedback success={notice} onClose={() => setNotice(null)} />

      {/* Thanh tab nội bộ — chỉ khi không mở từ menu */}
      {!tab && (
        <div className="flex flex-wrap gap-1.5 border-b border-line pb-2 text-xs">
          {([
            { id: 'KHACH_HANG', label: 'Khách hàng', icon: Users },
            { id: 'VI_TRI', label: 'Vị trí bãi', icon: MapPin },
            { id: 'HANG_TAU', label: 'Hãng tàu', icon: Ship },
            { id: 'CONTAINER', label: 'Container', icon: Box },
            { id: 'BIEU_GIA', label: 'Biểu giá', icon: Receipt },
          ] as const).map((item) => {
            const Icon = item.icon;
            return (
              <button key={item.id} type="button" onClick={() => setActiveTab(item.id)}
                className={`inline-flex h-9 items-center gap-2 rounded-lg border px-3 font-semibold ${activeTab === item.id ? 'border-navy-900 bg-navy-900 text-white' : 'border-line bg-white text-ink hover:border-line-strong'}`}>
                <Icon className="h-4 w-4" />{item.label}
              </button>
            );
          })}
        </div>
      )}

      {activeTab === 'KHACH_HANG' && <CustomerCatalogTab {...common} />}
      {activeTab === 'HANG_TAU' && <ShippingLineCatalogTab {...common} />}
      {activeTab === 'VI_TRI' && <YardBlockCatalogTab {...common} />}
      {activeTab === 'CONTAINER' && <ContainerCatalogTab {...common} containerSizes={containerSizes} containerTypes={containerTypes} />}
      {activeTab === 'BIEU_GIA' && (
        <FeeCatalogTab {...common} containerSizes={containerSizes} containerTypes={containerTypes} shippingLineCodes={shippingLines.map((l) => l.code)} />
      )}
    </div>
  );
};
