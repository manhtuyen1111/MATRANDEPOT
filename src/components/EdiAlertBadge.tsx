import React from 'react';
import { TriangleAlert } from 'lucide-react';

// DEC-240 (người dùng 2026-12-13): EDI gửi Maersk LỖI — ô đỏ giữa thanh trên cùng (màn Điều hành + Văn phòng), bấm mở màn EDI
export const EdiAlertBadge: React.FC<{ count: number; onOpen: () => void }> = ({ count, onOpen }) =>
  count > 0 ? (
    <button type="button" onClick={onOpen} data-testid="header-edi-alert"
      className="flex min-w-0 items-center gap-1.5 rounded-lg border border-danger-fg/30 bg-danger-bg px-2.5 py-1 text-xs font-bold text-danger-fg hover:opacity-90">
      <TriangleAlert className="h-4 w-4 shrink-0 animate-pulse" />
      <span className="min-w-0 truncate"><span className="hidden sm:inline">EDI gửi Maersk </span>LỖI: {count} file<span className="hidden xl:inline"> — bấm để xem, gửi lại</span></span>
    </button>
  ) : null;
