import React from 'react';

// ============================================================================
// BỘ ICON TÁC NGHIỆP DÙNG CHUNG (người dùng 2026-12-05: "Hạ vỏ + Cấp vỏ … cần đồng bộ icon"):
//   container / tàu + mũi tên — cùng nét, cùng cỡ ở Giám định, Văn phòng, Xe nâng.
//   Màu theo tác nghiệp lấy từ token op-* (index.css): Hạ vỏ xanh, Cấp vỏ tím, Nhập tàu xanh lá, Xuất tàu vàng (OP_TONE).
// ============================================================================
type P = { className?: string };
const Svg: React.FC<P & { children: React.ReactNode }> = ({ className, children }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
    {children}
  </svg>
);
const Box = () => (
  <>
    <rect x="3" y="12.5" width="18" height="8.5" rx="1.2" />
    <path d="M7.5 14.5v4.5M12 14.5v4.5M16.5 14.5v4.5" />
  </>
);
// TÀU CONTAINER: thân tàu + cabin lái + 3 thùng container xếp trên boong
const Hull = () => (
  <>
    <path d="M2 16h20l-2.6 5H4.6z" />
    <rect x="3.5" y="12" width="4" height="4" />
    <rect x="7.5" y="12" width="4" height="4" />
    <rect x="5.5" y="8" width="4" height="4" />
    <path d="M13 16V9.5h3V16M13 12h3" />
  </>
)

export const HaVoIcon: React.FC<P> = ({ className }) => (
  <Svg className={className}><Box /><path d="M12 2.5v7M8.8 6.6 12 9.8l3.2-3.2" /></Svg>
);
export const CapVoIcon: React.FC<P> = ({ className }) => (
  <Svg className={className}><Box /><path d="M12 9.8v-7M8.8 5.7 12 2.5l3.2 3.2" /></Svg>
);
export const NhapTauIcon: React.FC<P> = ({ className }) => (
  <Svg className={className}><Hull /><path d="M19.5 2.5v8M17 8l2.5 2.5L22 8" /></Svg>
);
export const XuatTauIcon: React.FC<P> = ({ className }) => (
  <Svg className={className}><Hull /><path d="M19.5 10.5v-8M17 5l2.5-2.5L22 5" /></Svg>
);
export const DaoChuyenIcon: React.FC<P> = ({ className }) => (
  <Svg className={className}><Box /><path d="M4 6.5h13M14 3.5l3 3-3 3M20 6.5" /></Svg>
);

// Nền + màu chữ ô vuông theo tác nghiệp (token op-*)
export const OP_TONE = {
  HA_VO: 'bg-op-ha-vo/10 text-op-ha-vo',
  CAP_VO: 'bg-op-cap-vo/10 text-op-cap-vo',
  NHAP_TAU: 'bg-op-nhap-tau/10 text-op-nhap-tau',
  XUAT_TAU: 'bg-op-xuat-tau/15 text-amber-700',
  KHAC: 'bg-navy-50 text-navy-700',
} as const;
export type OpTone = keyof typeof OP_TONE;
