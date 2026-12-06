import React, { useState } from 'react';
import { Check, Pencil, X } from 'lucide-react';
import type { DepotState } from '../../services/depotStore';
import type { CatalogSymbolKind } from '../../services/catalogCodes';
import { renameCatalogSymbol } from '../../services/api';

// DEC-219: MÃ tự sinh (chỉ đọc) — ô riêng, chữ xám
export const CatalogCodeText: React.FC<{ code?: string }> = ({ code }) => (
  <span className="font-mono text-[11px] font-bold text-ink-muted" title="Mã tự sinh — không sửa được">{code || '—'}</span>
);

const WARN: Partial<Record<CatalogSymbolKind, string>> = {
  LINE: 'Đổi ký hiệu hãng tàu sẽ đổi mã hãng trên mọi hồ sơ, biểu giá, phân loại, CEDEX và file EDI gửi hãng. Tiếp tục?',
  SIZE: 'Đổi ký hiệu size sẽ đổi trên mọi container, biểu giá, mã ISO. Tiếp tục?',
  TYPE: 'Đổi ký hiệu type sẽ đổi trên mọi container, biểu giá, mã ISO. Tiếp tục?',
};

// DEC-219: KÝ HIỆU sửa được (Admin) — bút chì → ô nhập → lưu (không trùng; cập nhật dữ liệu liên quan ở service)
export const CatalogSymbolCell: React.FC<{
  state: DepotState;
  kind: CatalogSymbolKind;
  symbol: string;
  shippingLineCode?: string;
  isAdmin: boolean;
  className?: string;
  suffix?: string;
  onUpdateState: (s: DepotState) => void;
  onError: (msg: string) => void;
}> = ({ state, kind, symbol, shippingLineCode, isAdmin, className, suffix, onUpdateState, onError }) => {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(symbol);
  const save = () => {
    const next = value.trim().toUpperCase();
    if (next === symbol) { setEditing(false); return; }
    if (WARN[kind] && !window.confirm(WARN[kind])) return;
    try {
      onUpdateState(renameCatalogSymbol(state, { kind, oldSymbol: symbol, newSymbol: next, shippingLineCode }));
      setEditing(false);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Lỗi đổi ký hiệu');
    }
  };
  if (editing) {
    return (
      <span className="inline-flex items-center gap-1">
        <input value={value} onChange={(e) => setValue(e.target.value.toUpperCase())} autoFocus aria-label="Ký hiệu mới"
          onKeyDown={(e) => { if (e.key === 'Enter') save(); if (e.key === 'Escape') setEditing(false); }}
          className="w-24 rounded border border-line-strong px-1.5 py-0.5 font-mono text-xs font-bold uppercase" />
        <button type="button" onClick={save} className="rounded p-0.5 text-success-fg hover:bg-success-bg" aria-label="Lưu ký hiệu"><Check className="h-3.5 w-3.5" /></button>
        <button type="button" onClick={() => setEditing(false)} className="rounded p-0.5 text-ink-muted hover:bg-canvas" aria-label="Hủy"><X className="h-3.5 w-3.5" /></button>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={className || 'font-mono font-bold text-ink'}>{symbol}{suffix}</span>
      {isAdmin && (
        <button type="button" onClick={() => { setValue(symbol); setEditing(true); }} className="rounded p-0.5 text-ink-muted hover:bg-canvas hover:text-ink"
          aria-label={`Sửa ký hiệu ${symbol}`} title="Sửa ký hiệu (mã tự sinh giữ nguyên)">
          <Pencil className="h-3 w-3" />
        </button>
      )}
    </span>
  );
};
