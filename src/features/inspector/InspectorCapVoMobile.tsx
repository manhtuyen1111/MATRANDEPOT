import React, { useState } from 'react';
import { Camera, CheckCircle2, X } from 'lucide-react';
import { recordReleasePhotos } from '../../services/api';
import { DepotState } from '../../services/depotStore';
import { formatDateTime } from '../../services/datetime';
import { pendingReleasePhotos, RELEASE_PHOTO_MAX, RELEASE_PHOTO_MIN, releaseContainerOf } from '../../services/releasePhoto';
import { PhotoCamera } from '../../components/PhotoCamera';
import { PhotoThumbs } from '../../components/EeirSurveyFields';
import { ContainerNoInput, rememberPrefix } from '../../components/ContainerNoInput';
import { ContainerScanner } from '../../components/ContainerScanner';
import { EeirMoveLine } from '../../components/EeirMoveLine';
import { ContainerNo, Feedback, labelCls, linkCls, primaryBtn } from '../../components/shared';
import { QueueHeader, QueueListRow } from '../field-queues/FieldQueueWorkspaces';
import { ConfirmSheet } from '../../components/MobileSelect';

// GIÁM ĐỊNH → CẤP VỎ (DEC-198): cont MSK Xe nâng đã cấp lên xe → chụp 1–30 ảnh cấp vỏ → Văn phòng mới trả chứng từ.
export const InspectorCapVoMobile: React.FC<{
  state: DepotState;
  onUpdateState: (s: DepotState) => void;
  onOpenDossier?: (code: string) => void;
}> = ({ state, onUpdateState, onOpenDossier }) => {
  const queue = pendingReleasePhotos(state);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [photos, setPhotos] = useState<string[]>([]);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const order = queue.find((o) => o.id === selectedId);
  const container = order ? releaseContainerOf(state, order) : undefined;
  // Người dùng 2026-12-05 (theo app giám định): nhập / QUÉT số cont để tìm nhanh trong hàng chờ — đủ 11 ký tự trúng cont → mở luôn
  const [search, setSearch] = useState('');
  const [scanning, setScanning] = useState(false);
  const shown = search ? queue.filter((o) => o.containerNo.startsWith(search)) : queue;

  const select = (id: string) => {
    setSelectedId(id);
    setPhotos([]);
    setError(null);
    setSuccess(null);
  };
  const findCont = (no: string) => {
    setSearch(no);
    if (no.length < 11) return;
    const hit = queue.find((o) => o.containerNo === no);
    if (hit) {
      select(hit.id);
      rememberPrefix(no);
      setSearch('');
    } else {
      setError(`Cont ${no} không có trong danh sách chờ chụp ảnh cấp vỏ.`);
    }
  };

  const [askSave, setAskSave] = React.useState(false);
  const confirm = () => {
    if (!order) return;
    try {
      onUpdateState(recordReleasePhotos(state, { gateOutOrderId: order.id, photos }));
      setSuccess(`Đã chụp ${photos.length} ảnh cấp vỏ cont ${order.containerNo}. Lái xe về Văn phòng trả chứng từ.`);
      setSelectedId(null);
      setPhotos([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được ảnh cấp vỏ.');
    }
  };

  return (
    <div className="mx-auto w-full max-w-lg space-y-3 pb-16">
      <QueueHeader dept="Bộ phận Giám định" name="Cấp vỏ" count={queue.length} />
      <Feedback error={error} success={success} onClose={() => (setError(null), setSuccess(null))} />

      {!order && queue.length > 0 && (
        <div className="space-y-1.5 rounded-lg border border-line bg-white p-3" data-testid="release-find">
          <span className="block text-xs font-bold text-ink">TÌM CONT CẦN CHỤP</span>
          <ContainerNoInput value={search} onChange={(v) => findCont(v.toUpperCase())} learnFrom={queue.map((o) => o.containerNo)} onScan={() => setScanning(true)} />
          {scanning && <ContainerScanner onClose={() => setScanning(false)} onResult={(no) => { setScanning(false); findCont(no); }} />}
        </div>
      )}

      {order && (
        <div className="space-y-3 rounded-lg border border-line bg-white p-4" data-testid="release-photo-form">
          <div className="flex items-start justify-between gap-2">
            <ContainerNo no={order.containerNo} className="text-2xl" />
            <button type="button" onClick={() => setSelectedId(null)} aria-label="Đóng" className="rounded p-1 text-ink-muted hover:bg-canvas">
              <X className="h-5 w-5" />
            </button>
          </div>
          <dl className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-md border border-line bg-canvas px-3 py-2">
              <dt className="text-ink-muted">Size / Type</dt>
              <dd className="font-semibold">{container ? `${container.size}/${container.type}` : '-'}</dd>
            </div>
            <div className="rounded-md border border-line bg-canvas px-3 py-2">
              <dt className="text-ink-muted">Số xe</dt>
              <dd className="font-semibold">{order.truckNo || '-'}</dd>
            </div>
            <div className="rounded-md border border-line bg-canvas px-3 py-2">
              <dt className="text-ink-muted">{order.releasePurpose === 'SALE' ? 'Sale code' : 'Booking'}</dt>
              <dd className="font-mono font-semibold">{(order.releasePurpose === 'SALE' ? order.saleCode : order.bookingNo) || '-'}</dd>
            </div>
            <div className="rounded-md border border-line bg-canvas px-3 py-2">
              <dt className="text-ink-muted">Hồ sơ</dt>
              <dd>
                <button type="button" onClick={() => onOpenDossier?.(order.gateOutCode)} className={linkCls}>{order.gateOutCode}</button>
              </dd>
            </div>
          </dl>
          <EeirMoveLine state={state} source={order.releasePurpose === 'SALE' ? 'CAP_SALE' : 'CAP_VO'} />

          <span className={labelCls}>Ảnh cấp vỏ * ({photos.length}/{RELEASE_PHOTO_MAX})</span>
          <button type="button" onClick={() => setCameraOpen(true)} disabled={photos.length >= RELEASE_PHOTO_MAX} className={`${primaryBtn} w-full py-3`}>
            <Camera className="h-5 w-5" />
            CHỤP ẢNH CẤP VỎ
          </button>
          <PhotoThumbs photos={photos} alt="Ảnh cấp vỏ" cols="grid-cols-4" onRemove={(i) => setPhotos((prev) => prev.filter((_, k) => k !== i))} />
          {cameraOpen && (
            <PhotoCamera
              title="Cấp vỏ"
              count={photos.length}
              max={RELEASE_PHOTO_MAX}
              lastPhoto={photos[photos.length - 1]}
              onAdd={(ps) => setPhotos((prev) => [...prev, ...ps].slice(0, Math.max(RELEASE_PHOTO_MAX, prev.length)))}
              onClose={() => setCameraOpen(false)}
            />
          )}
          <ConfirmSheet open={askSave} title="Lưu ảnh cấp vỏ?" message={<>Lưu <b>{photos.length}</b> ảnh cấp vỏ — sau đó lái xe về Văn phòng trả chứng từ.</>} items={order ? [order.containerNo] : []} confirmLabel="Lưu ảnh" onConfirm={() => { setAskSave(false); confirm(); }} onCancel={() => setAskSave(false)} />
          <button type="button" onClick={() => setAskSave(true)} disabled={photos.length < RELEASE_PHOTO_MIN} className={`${primaryBtn} w-full py-3`}>
            <CheckCircle2 className="h-4 w-4" />
            Xác nhận đã chụp
          </button>
        </div>
      )}

      <div className="overflow-hidden rounded-lg border border-line bg-white">
        <p className="px-4 py-3 text-xs font-bold text-ink">Chờ chụp ảnh cấp vỏ ({search ? `${shown.length}/${queue.length}` : queue.length})</p>
        <ul className="divide-y divide-line border-t border-line" data-testid="release-photo-queue">
          {shown.length === 0 ? (
            <li className="p-6 text-center text-xs text-ink-muted">{queue.length ? `Không có cont bắt đầu bằng ${search}.` : 'Không có cont nào chờ chụp ảnh cấp vỏ.'}</li>
          ) : (
            shown.map((o) => {
              const c = releaseContainerOf(state, o);
              return c ? (
                <li key={o.id}>
                  <QueueListRow state={state} container={c} label="CẤP VỎ" extra={`Xe ${o.truckNo || '-'} • OUT ${formatDateTime(o.confirmedAt)}`} onClick={() => select(o.id)} />
                </li>
              ) : null;
            })
          )}
        </ul>
      </div>
    </div>
  );
};
