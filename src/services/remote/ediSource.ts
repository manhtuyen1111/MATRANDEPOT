// ============================================================================
// EDI CODECO chạy thử (DEC-197) — dữ liệu 1 khoảng giờ. Demo: dùng dữ liệu đang có.
// Database: tải riêng lượt ra / vào trong khoảng (loadEdiState) — RemoteApp đăng ký khi đăng nhập, gỡ khi đăng xuất.
// ============================================================================
import type { DepotState } from '../depotStore';

type EdiLoader = (state: DepotState, range: { from: string; to: string }) => Promise<DepotState>;
let loader: EdiLoader | null = null;

export function setEdiLoader(fn: EdiLoader | null): void {
  loader = fn;
}

export async function ediStateFor(state: DepotState, range: { from: Date; to: Date }): Promise<DepotState> {
  return loader ? loader(state, { from: range.from.toISOString(), to: range.to.toISOString() }) : state;
}

// DEC-240: danh sách file EDI + thiết lập gửi — database tải khi mở màn EDI (Demo: dữ liệu đang có)
type EdiTransferLoader = (state: DepotState) => Promise<DepotState>;
let transferLoader: EdiTransferLoader | null = null;
export function setEdiTransferLoader(fn: EdiTransferLoader | null): void {
  transferLoader = fn;
}
export const ediTransferRemote = () => Boolean(transferLoader);
export async function loadEdiTransfer(state: DepotState): Promise<DepotState> {
  return transferLoader ? transferLoader(state) : state;
}

// 2026-12-14: chi tiết EDI TẢI KHI CẦN (database) — danh sách file chỉ có tên / giờ / trạng thái; nội dung + lượt tải riêng
import type { EdiFile, EdiFileStatus } from '../../types/depot';
export interface EdiDetailSource {
  content: (id: string) => Promise<string>;
  keys: (carrier: string, since: string) => Promise<{ id: string; fileName: string; stamp: string; status: string; eventKeys: string[] }[]>;
  failedCount: () => Promise<number>;
}
let detail: EdiDetailSource | null = null;
export function setEdiDetailSource(src: EdiDetailSource | null): void {
  detail = src;
}
// Nội dung file (Demo: có sẵn)
export async function ediFileContent(f: EdiFile): Promise<string> {
  if (f.content || !detail) return f.content;
  return detail.content(f.id);
}
// State có ĐỦ danh sách lượt của các file từ mốc `since` (để tránh gửi trùng / đối chiếu). Demo: giữ nguyên.
export async function withEdiKeys(state: DepotState, carrier: string, since: Date): Promise<DepotState> {
  if (!detail) return state;
  const rows = await detail.keys(carrier, since.toISOString());
  const byId = new Map(rows.map((r) => [r.id, r]));
  const known = new Set((state.ediFiles || []).map((f) => f.id));
  const files: EdiFile[] = [
    ...(state.ediFiles || []).map((f) => (byId.has(f.id) ? { ...f, eventKeys: byId.get(f.id)!.eventKeys } : f)),
    ...rows.filter((r) => !known.has(r.id)).map((r) => ({
      id: r.id, carrier, fileName: r.fileName, stamp: r.stamp, createdAt: r.stamp, createdBy: '', content: '', count: r.eventKeys.length,
      eventKeys: r.eventKeys, status: r.status as EdiFileStatus, attempts: [],
    })),
  ];
  return { ...state, ediFiles: files };
}
// Số file LỖI mọi hãng (database: chỉ đếm, không tải danh sách); null = Demo
export async function ediFailedRemote(): Promise<number | null> {
  return detail ? detail.failedCount() : null;
}
