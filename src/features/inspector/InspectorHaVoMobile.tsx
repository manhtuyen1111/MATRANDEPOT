import React, { useState } from 'react';
import { surveyCatalogOf } from '../../services/damageSteps';
import { completeRackInspection, deleteGateInFieldRecord, inspectVesselImportItem, recordGateInFieldStep, recordReleasePhotos, reinspectStockContainer } from '../../services/api';
import { stockContainerFor } from '../../services/stockReinspection';
import { pendingVesselImportFor } from '../../services/vessel';
import { ChoiceButtons } from '../vessel/VesselShared';
import { EMPTY_INSPECTION, InspectionFields, InspectionValue, inspectionRemarks, isInspectionComplete } from '../../components/InspectionFields';
import { fabCls, ContainerNo, LocationText, linkCls, QUEUE_PAGE_SIZE } from '../../components/shared';
import { InspectionPhotoSet } from '../../components/InspectionPhotoSet';
import { EeirMoveLine } from '../../components/EeirMoveLine';
import { eeirCurrentMove } from '../../services/carriers/maersk/eeir';
import { PhotoCamera } from '../../components/PhotoCamera';
import { ContainerNoInput, rememberPrefix } from '../../components/ContainerNoInput';
import { ContainerScanner } from '../../components/ContainerScanner';
import { PhotoThumbs } from '../../components/EeirSurveyFields';
import { InspectionHistoryList, MoveBox } from './InspectionHistoryList';
import { matchContainerNo } from '../../services/containerSearch';
import { ConditionBadge, Pager, primaryBtn, secondaryBtn, usePageSize } from '../../components/shared';
import { ReleasePhotoQueue } from './ReleasePhotoQueue';
import type { InspectorIntent } from './InspectorQuickPanel';
import { pendingReleasePhotos, RELEASE_PHOTO_MAX, RELEASE_PHOTO_MIN, releaseContainerOf } from '../../services/releasePhoto';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  Search,
  CheckCircle2,
  Clock,
  Eye,
  Plus,
  Send,
  ShieldAlert,
  X,
} from 'lucide-react';
import {
  FieldCleaningItem,
  FieldConditionClass,
  FieldStuffingClass,
  GateInOrder,
  GateOutOrder,
} from '../../types/depot';
import { DepotState } from '../../services/depotStore';
import { pendingRackInspections } from '../../services/depotOperations';
import { peekNextCode } from '../../services/codes';
import { formatDateTime } from '../../services/datetime';
import { priorityShippingLine, stuffingOptions, stuffingDescriptions } from '../../services/stuffing';
import { damageSourceLabel, damageTypeLabel, EMPTY_SURVEY, isEeirLine, SURVEY_SIZES, surveyCondition, usesInspectionSurvey } from '../../services/inspectionSurvey';
import { equipmentPrefill, EquipmentLookup, hasEquipmentSource, isContainerNoFormat, lookupEquipment, cleanContainerNo } from '../../services/carriers/equipment';
import type { InspectionSurvey } from '../../types/depot';
import { conditionLabel } from '../../types/depot';

interface Props {
  state: DepotState;
  onUpdateState: (next: DepotState) => void;
  onOpenDossier?: (masterDossierCode: string) => void;
  intent?: InspectorIntent; // ô tìm cont ở màn Giám định → mở đúng việc (chụp Gate Out / giám định sau / hạ vỏ mới)
  openNewKey?: number; // đổi giá trị → mở Giám định mới GATE IN (nút + ở màn ngoài Giám định)
  section?: 'HA_VO' | 'CAP_VO'; // 2026-12-05: Giám định tách 2 màn — Hạ vỏ (Đã giám định | Giám định sau) / Cấp vỏ
}

// DEC-147: màu ô trạng thái giám định
const conditionTone = (c: string) =>
  c === 'DAMAGE' ? 'bg-rose-100 text-rose-700' : c === 'W-SURVEY' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-700';

export const InspectorHaVoMobile: React.FC<Props> = ({
  state,
  onUpdateState,
  onOpenDossier,
  section,
  openNewKey,
  intent,
}) => {
  // Danh sách màn hình chờ của Giám định — Hạ vỏ:
  // Cont nào Văn phòng đã thực hiện tác nghiệp xác nhận rồi (GATE_IN_OK) sẽ tự động ẩn, không hiển thị ở màn hình chờ của Giám định nữa.
  // Tác nghiệp mới được xác nhận luôn ưu tiên hiển thị trên cùng.
  const recentOrders = [...state.gateInOrders]
    .filter((o) => o.status !== 'GATE_IN_OK' && o.status !== 'CANCELLED')
    .sort(
      (a, b) =>
        new Date(b.fieldRecordedAt).getTime() -
        new Date(a.fieldRecordedAt).getTime()
    );

  // Xem chi tiết khi kích vào 1 dòng trong danh sách
  const [selectedOrder, setSelectedOrder] = useState<GateInOrder | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Luồng tạo tác nghiệp mới theo từng bước:
  // - Khi mới bấm (+): CHỈ hiển thị màn chụp ảnh cửa cont (chưa có doorPhotoDataUrl)
  // - Chụp ảnh xong: Mới hiển thị các tác nghiệp chọn tiếp theo (yêu cầu nhập đủ mới được bấm NEXT)
  // - Bấm NEXT: Chuyển sang bước XÁC NHẬN TÁC NGHIỆP
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [doorPhotoDataUrl, setDoorPhotoDataUrl] = useState<string>('');
  const [cameraOpen, setCameraOpen] = useState<boolean>(false);
  const [scanning, setScanning] = useState(false); // quét số cont bằng camera (ContainerScanner)
  const knownContainerNos = React.useMemo(() => state.containers.map((c) => c.containerNo), [state.containers]); // học tiếp đầu ngữ hay gặp

  // Khởi tạo rỗng để bắt buộc Giám định phải chọn đủ từng mục trước khi Next
  const [conditionClass, setConditionClass] =
    useState<FieldConditionClass | null>(null);
  const [selectedDamageRemarks, setSelectedDamageRemarks] = useState<string[]>(
    []
  );
  const [customDamageNote, setCustomDamageNote] = useState('');
  const [stuffingClass, setStuffingClass] =
    useState<FieldStuffingClass | null>(null);
  // DEC-166: Giám định chọn HÃNG TÀU trước → bộ Phân loại đóng hàng của hãng (hãng không dùng → ẩn mục Đóng hàng)
  const [lineCode, setLineCode] = useState(() => priorityShippingLine(state)); // mặc định hãng ƯU TIÊN
  const shippingLines = state.partners.filter((p) => p.isShippingLine);
  const lineStuffing = stuffingOptions(state, lineCode);
  const [cleaningItems, setCleaningItems] = useState<FieldCleaningItem[]>([]);
  const [manufactureYear, setManufactureYear] = useState<string>('');
  // DEC-203: hãng MSK — tình trạng / hư hỏng theo eEIR Maersk
  const [survey, setSurvey] = useState<InspectionSurvey>(EMPTY_SURVEY);
  const surveyMode = usesInspectionSurvey(lineCode);
  const isDeferred = conditionClass === 'W-SURVEY'; // DEC-147: W-SURVEY (LÊN KỆ)
  // DEC-204: bước 1 nhập SỐ CONT (mọi hãng, bỏ trống được) + hỏi API hãng tàu; bước 2 chọn GIÁM ĐỊNH TRỰC TIẾP / GIÁM ĐỊNH SAU
  const [containerNo, setContainerNo] = useState('');
  const stockCont = stockContainerFor(state, containerNo); // DEC-220
  const [lookup, setLookup] = useState<EquipmentLookup | null>(null);
  const [lookingUp, setLookingUp] = useState(false);
  const [infoDone, setInfoDone] = useState(false);
  const [mode, setMode] = useState<'DIRECT' | 'DEFERRED' | null>(null);
  const contNoOk = !containerNo || isContainerNoFormat(containerNo);
  // DEC-147: tab Chờ giám định trên kệ
  const [tab, setTab] = useState<'HA_VO' | 'CAP_VO' | 'TREN_KE'>(section === 'CAP_VO' ? 'CAP_VO' : 'HA_VO');
  const rackQueue = pendingRackInspections(state);
  const [rackId, setRackId] = useState<string | null>(null);
  const [rackContinue, setRackContinue] = useState(false); // 2026-12-09: xem thông tin trước, bấm TIẾP TỤC GIÁM ĐỊNH mới hiện form
  // Giám định sau: tìm + chia trang như Đã giám định
  const [rackQ, setRackQ] = useState('');
  const [rackPage, setRackPage] = useState(1);
  const rackSize = QUEUE_PAGE_SIZE; // danh sách chờ mobile: tối đa 20 / trang
  const rackRows = rackQueue.filter((c) => matchContainerNo(c.containerNo, rackQ));
  const rackPages = Math.max(1, Math.ceil(rackRows.length / rackSize));
  const rackCur = Math.min(rackPage, rackPages);
  const rackPageRows = rackRows.slice((rackCur - 1) * rackSize, rackCur * rackSize);
  const [rackInsp, setRackInsp] = useState<InspectionValue>(EMPTY_INSPECTION);
  const [rackSurvey, setRackSurvey] = useState<InspectionSurvey>(EMPTY_SURVEY); // DEC-204: cont MSK trên kệ theo eEIR

  // Bước xác nhận cuối sau khi đã nhập đủ và bấm NEXT
  const [isReadyToConfirmStep, setIsReadyToConfirmStep] =
    useState<boolean>(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);


  // Ảnh cửa cont: dùng màn chụp chung PhotoCamera (toàn màn hình, chống rung, cảnh báo mờ, đèn, zoom) — 1 ảnh
  const stopCameraStream = () => { setCameraOpen(false); setSlotCam(null); };
  // 2026-12-05: ẢNH KHÔNG HƯ BẮT BUỘC — Mặt cửa (= ảnh cửa cont, Văn phòng đối chiếu số cont) + Trong cont + Vách trái + Vách phải
  const [slotPhotos, setSlotPhotos] = useState<{ INSIDE?: string; LEFT?: string; RIGHT?: string }>({});
  const [slotCam, setSlotCam] = useState<null | 'DOOR' | 'INSIDE' | 'LEFT' | 'RIGHT' | 'EXTRA'>(null);
  const handleStartLiveCamera = () => {
    setErrorMsg(null);
    setCameraOpen(true);
  };

  // Bấm dấu (+) góc phải dưới màn hình -> Tạo Mã Hồ Sơ Chính tự động & Chỉ hiển thị màn chụp ảnh cửa cont
  // GATE OUT (gộp Giám định Cấp vỏ — DEC-198, người dùng 2026-12-05): cont Xe nâng đã cấp → chụp ảnh cấp vỏ
  const releaseQueue = pendingReleasePhotos(state);
  const [move, setMove] = useState<'IN' | 'OUT'>('IN');
  // DEC-223 / DEC-224: cont thuộc NHẬP TÀU → giám định y hệt Hạ vỏ (hãng tàu, tiến trình, ảnh, eEIR) + SỐ XE; lưu vào danh sách Nhập tàu
  const vesselHit = move === 'IN' && !stockCont ? pendingVesselImportFor(state, containerNo) : undefined;
  const [vesselTruck, setVesselTruck] = useState('');
  const vesselKey = vesselHit?.item.id;
  React.useEffect(() => {
    if (!vesselHit) return;
    setVesselTruck('');
    if (vesselHit.list.shippingLineCode) setLineCode(vesselHit.list.shippingLineCode); // mặc định hãng của danh sách, đổi được
    setSurvey((s) => ({ ...s, size: vesselHit.item.size })); // size theo danh sách tàu
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vesselKey]);
  const [outPhotos, setOutPhotos] = useState<string[]>([]);
  const [outCamera, setOutCamera] = useState(false);
  const outOrder = move === 'OUT' ? releaseQueue.find((o) => o.containerNo === containerNo) : undefined;
  const outContainer = outOrder ? releaseContainerOf(state, outOrder) : undefined;
  const saveOut = () => {
    if (!outOrder) return;
    setErrorMsg(null);
    try {
      onUpdateState(recordReleasePhotos(state, { gateOutOrderId: outOrder.id, photos: outPhotos }));
      rememberPrefix(outOrder.containerNo);
      setActiveKey(null);
      setSuccessMsg(`Đã lưu ${outPhotos.length} ảnh GATE OUT cont ${outOrder.containerNo} (${outOrder.gateOutCode}). Lái xe về Văn phòng trả chứng từ.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không lưu được ảnh cấp vỏ.');
    }
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  React.useEffect(() => { if (openNewKey) handleCreateNewKey('IN'); }, [openNewKey]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  React.useEffect(() => {
    if (!intent || Date.now() - intent.nonce > 4000) return; // chỉ ý định vừa bấm (màn mở lại sau không tự mở lại)
    if (intent.kind === 'OUT') handleCreateNewKey('OUT', intent.no);
    else if (intent.kind === 'NEW') handleCreateNewKey('IN', intent.no);
    else { setTab('TREN_KE'); setRackId(intent.id); }
  }, [intent?.nonce]);
  const handleCreateNewKey = (m: 'IN' | 'OUT' = 'IN', cont = '') => {
    setMove(m);
    setOutPhotos([]);
    // Chỉ là mã dự kiến để hiển thị; mã thật do hệ thống cấp khi xác nhận (CR-07)
    const newKey = peekNextCode(state, 'HV');
    setSelectedOrder(null);
    setActiveKey(newKey);
    setDoorPhotoDataUrl('');
    setSlotPhotos({});
    setConditionClass(null);
    setSelectedDamageRemarks([]);
    setCustomDamageNote('');
    setStuffingClass(null);
    setLineCode(priorityShippingLine(state)); // DEC-166: hồ sơ mới chọn sẵn hãng ƯU TIÊN
    setCleaningItems([]);
    setManufactureYear('');
    setSurvey(EMPTY_SURVEY);
    setContainerNo(cont);
    setLookup(null);
    setInfoDone(false);
    setMode(null);
    setIsReadyToConfirmStep(false);
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  // DEC-204: hỏi API hãng tàu theo số cont — ô nào API trả được thì tự điền (chưa kết nối / lỗi → Giám định tự nhập)
  const handleLookup = async () => {
    setLookingUp(true);
    const res = await lookupEquipment(lineCode, containerNo);
    setLookingUp(false);
    setLookup(res);
    if (res.status !== 'OK') return;
    const pre = equipmentPrefill(state, lineCode, res.info);
    if (pre.size) setSurvey((s) => ({ ...s, size: pre.size }));
    if (pre.manufactureYear) setManufactureYear(String(pre.manufactureYear));
    if (pre.stuffingClass) setStuffingClass(pre.stuffingClass);
  };

  // GIÁM ĐỊNH SAU = W-SURVEY (lên kệ, DEC-147): chỉ chọn Vệ sinh rồi xác nhận
  const chooseMode = (m: 'DIRECT' | 'DEFERRED') => {
    setMode(m);
    setConditionClass(m === 'DEFERRED' ? 'W-SURVEY' : surveyMode ? surveyCondition(survey) : null);
    setSelectedDamageRemarks([]);
    setCustomDamageNote('');
  };


  // Kiểm tra đã nhập đủ tất cả các trường bắt buộc chưa
  const parsedYear = Number(manufactureYear);
  const isYearValid =
    manufactureYear.trim().length === 4 &&
    !Number.isNaN(parsedYear) &&
    parsedYear >= 1980 &&
    parsedYear <= 2030;
  const isDamageValid =
    conditionClass !== 'DAMAGE' ||
    selectedDamageRemarks.length > 0 ||
    customDamageNote.trim().length > 0;

  const isStuffingValid = lineStuffing.length === 0 || (stuffingClass !== null && lineStuffing.includes(stuffingClass));
  // 2026-12-06: BỎ 4 ảnh không hư bắt buộc. Ảnh mặt cửa (bắt buộc ở nghiệp vụ) = ảnh khung Mặt cửa (giám định sau)
  //   hoặc ẢNH KHÔNG HƯ ĐẦU TIÊN (giám định luôn — nhóm 1. KHÔNG HƯ chỉ còn nút THÊM ẢNH như Hao mòn).
  const directSurvey = surveyMode && !isDeferred;
  const effDoor = directSurvey ? survey.noDamagePhotos[0] || '' : doorPhotoDataUrl;
  const slotsOk = true;
  const isAllFieldsValid = Boolean(
    effDoor && slotsOk &&
      contNoOk &&
      (!vesselHit || vesselTruck) &&
      lineCode &&
      conditionClass &&
      cleaningItems.length > 0 &&
      (isDeferred || (isDamageValid && isStuffingValid && isYearValid)) &&
      (!surveyMode || isDeferred || Boolean(survey.size)) // cont MSK: chọn SIZE CONT trước khi giám định
  );

  // Nút LƯU PHIẾU (như app giám định): số ảnh + câu nhắc còn thiếu gì
  const photoCount = (directSurvey ? 0 : doorPhotoDataUrl ? 1 : 0) + (surveyMode && !isDeferred
    ? survey.noDamagePhotos.length + survey.wearTearPhotos.length + survey.damages.reduce((s, d) => s + d.photos.length, 0)
    : 0);
  const saveHint = vesselHit && !vesselTruck ? 'Chọn SỐ XE nhập tàu.' : !effDoor ? (directSurvey ? 'Chụp ít nhất 1 ảnh KHÔNG HƯ (ảnh đầu tiên là mặt cửa, rõ số cont).' : 'Chụp ảnh mặt cửa.')
    : !slotsOk ? 'Chụp đủ 4 ảnh không hư: mặt cửa, trong cont, 2 vách.'
    : !conditionClass ? 'Chọn tình trạng giám định.'
    : surveyMode && !isDeferred && !survey.size ? 'Chọn Size cont.'
    : !isDamageValid ? 'Cont DAMAGE: ghi ít nhất 1 chỗ hư.'
    : !isDeferred && !isStuffingValid ? 'Chọn Phân loại đóng hàng.'
    : cleaningItems.length === 0 ? 'Chọn Tình trạng vệ sinh.'
    : !isDeferred && !isYearValid ? 'Nhập AGE (năm sản xuất).' : '';

  const handleNextToConfirm = () => {
    setErrorMsg(null);
    if (!effDoor) {
      setErrorMsg(isDeferred ? 'Vui lòng chụp ảnh mặt cửa container.' : 'Vui lòng chụp đủ 4 ảnh không hư: mặt cửa, trong cont, vách trái, vách phải.');
      return;
    }
    if (!conditionClass) {
      setErrorMsg('Vui lòng chọn GIÁM ĐỊNH LUÔN hoặc GIÁM ĐỊNH SAU.');
      return;
    }
    if (isDeferred) {
      if (cleaningItems.length === 0) {
        setErrorMsg('Vui lòng chọn TÌNH TRẠNG VỆ SINH.');
        return;
      }
      handleConfirmOperation(); // lưu thẳng như app giám định (không còn màn xác nhận riêng)
      return;
    }
    if (!isDamageValid) {
      setErrorMsg(
        'Container DAMAGE: Vui lòng chọn ít nhất 1 lỗi hư hỏng hoặc nhập ghi chú hư hỏng.'
      );
      return;
    }
    if (!isStuffingValid) {
      setErrorMsg(`Vui lòng chọn PHÂN LOẠI ĐÓNG HÀNG (${lineStuffing.join(' / ')}).`);
      return;
    }
    if (cleaningItems.length === 0) {
      setErrorMsg('Vui lòng chọn TÌNH TRẠNG VỆ SINH.');
      return;
    }
    if (!isYearValid) {
      setErrorMsg('Vui lòng chọn hoặc nhập năm sản xuất AGE hợp lệ (4 chữ số, VD: 2018).');
      return;
    }
    handleConfirmOperation(); // lưu thẳng như app giám định
  };

  const handleConfirmOperation = () => {
    if (!isAllFieldsValid || !conditionClass) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const remarks = [...selectedDamageRemarks];
      if (customDamageNote.trim()) {
        remarks.push(customDamageNote.trim());
      }

      // DEC-220: cont đang tồn bãi → gộp vào hồ sơ đang tồn (W-SURVEY → giám định sau)
      if (stockCont) {
        if (isDeferred) throw new Error(`Cont ${stockCont.containerNo} đang tồn bãi — chọn GIÁM ĐỊNH LUÔN (không chọn giám định sau).`);
        const merged = reinspectStockContainer(state, {
          containerId: stockCont.id,
          doorPhotoUrl: effDoor || undefined,
          conditionClass,
          damageRemarks: remarks,
          stuffingClass: lineStuffing.length === 0 ? undefined : stuffingClass || undefined,
          manufactureYear: parsedYear,
          survey: surveyMode ? { ...survey, noDamagePhotos: survey.noDamagePhotos.slice(1) } : undefined,
        });
        onUpdateState(merged);
        stopCameraStream();
        setActiveKey(null);
        setIsReadyToConfirmStep(false);
        setSuccessMsg(`Đã gộp giám định vào hồ sơ đang tồn [${stockCont.masterDossierCode}] — ${stockCont.containerNo}.`);
        return;
      }

      // DEC-224: cont NHẬP TÀU → lưu vào danh sách Nhập tàu (mã NT-, không thu phí, không K80)
      if (vesselHit) {
        const nextV = inspectVesselImportItem(state, {
          listId: vesselHit.list.id,
          itemId: vesselHit.item.id,
          actualContainerNo: containerNo,
          truckNo: vesselTruck,
          shippingLineCode: lineCode,
          doorPhotoUrl: effDoor,
          conditionClass,
          damageRemarks: remarks,
          stuffingClass: isDeferred || lineStuffing.length === 0 ? undefined : stuffingClass || undefined,
          cleaningItems,
          manufactureYear: isDeferred ? undefined : parsedYear,
          size: survey.size || vesselHit.item.size, // SIZE thực tế (mặc định theo danh sách tàu, sửa được)
          survey: surveyMode && !isDeferred ? { ...survey, noDamagePhotos: survey.noDamagePhotos.slice(1) } : undefined,
        });
        onUpdateState(nextV);
        const code = nextV.vesselLists.find((l) => l.id === vesselHit.list.id)?.items.find((i) => i.id === vesselHit.item.id)?.dossierCode;
        stopCameraStream();
        setActiveKey(null);
        setIsReadyToConfirmStep(false);
        setSuccessMsg(`Đã giám định NHẬP TÀU [${code || ''}] — ${vesselHit.item.containerNo} (tàu ${vesselHit.list.vesselName}, xe ${vesselTruck}).`);
        return;
      }

      const next = recordGateInFieldStep(state, {
        gateInType: 'CUSTOMER_RETURN',
        doorPhotoUrl: effDoor,
        initialContainerHint: containerNo || undefined, // DEC-204: Văn phòng được điền sẵn, sửa được
        shippingLineCode: lineCode,
        conditionClass,
        damageRemarks: remarks,
        stuffingClass: isDeferred || lineStuffing.length === 0 ? undefined : stuffingClass || undefined,
        cleaningItems,
        manufactureYear: isDeferred ? undefined : parsedYear,
        // 4 ảnh bắt buộc: mặt cửa = doorPhotoUrl; trong cont + 2 vách đứng đầu nhóm KHÔNG HƯ
        survey: surveyMode && !isDeferred ? { ...survey, noDamagePhotos: survey.noDamagePhotos.slice(1) /* ảnh đầu = mặt cửa (doorPhotoUrl) */ } : undefined, // DEC-203
      });

      onUpdateState(next);
      const created = next.gateInOrders[0];
      stopCameraStream();
      setActiveKey(null);
      setIsReadyToConfirmStep(false);
      setSuccessMsg(
        `Đã xác nhận tác nghiệp [${created.masterDossierCode}] — Đã đưa lên đầu danh sách chờ và chuyển sang Văn phòng.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Lỗi xác nhận tác nghiệp'
      );
    }
  };

  // 2026-12-05: ẢNH KHÔNG HƯ — 1 NÚT CHỤP, camera HƯỚNG DẪN lần lượt 4 ảnh bắt buộc (Mặt cửa → Trong cont → Vách trái → Vách phải),
  //   đủ 4 thì chụp tiếp = ảnh không hư thêm. Ô nhỏ bên dưới chỉ để xem / bấm chụp lại đúng ảnh đó.
  const SLOTS = ([['DOOR', 'Mặt cửa', 'rõ số container'], ['INSIDE', 'Trong cont', 'chụp từ cửa vào'], ['LEFT', 'Vách trái', 'toàn bộ vách'], ['RIGHT', 'Vách phải', 'toàn bộ vách']] as const)
    .filter(([k]) => k === 'DOOR'); // 2026-12-06: bỏ 4 ảnh bắt buộc — khung riêng chỉ còn MẶT CỬA (giám định sau)
  type SlotKey = 'DOOR' | 'INSIDE' | 'LEFT' | 'RIGHT';
  const slotUrl = (k: SlotKey, sp = slotPhotos, door = doorPhotoDataUrl) => (k === 'DOOR' ? door : sp[k]);
  const nextSlot = (sp = slotPhotos, door = doorPhotoDataUrl) => SLOTS.find(([k]) => !slotUrl(k, sp, door));
  const guidedRef = React.useRef(true); // true = đang chụp theo hướng dẫn; false = chụp lại 1 ảnh
  const onSlotPhotos = (ps: string[]) => {
    let sp = { ...slotPhotos };
    let door = doorPhotoDataUrl;
    let target = slotCam;
    const extra: string[] = [];
    for (const p of ps) {
      if (target && target !== 'EXTRA') {
        if (target === 'DOOR') door = p; else sp = { ...sp, [target]: p };
        target = guidedRef.current ? (nextSlot(sp, door)?.[0] ?? (isDeferred ? null : 'EXTRA')) : null;
      } else if (target === 'EXTRA') extra.push(p);
    }
    setDoorPhotoDataUrl(door);
    setSlotPhotos(sp);
    if (extra.length) setSurvey((s) => ({ ...s, noDamagePhotos: [...s.noDamagePhotos, ...extra] }));
    setSlotCam(target as typeof slotCam);
  };
  const openGuided = () => { setErrorMsg(null); guidedRef.current = true; setSlotCam(nextSlot()?.[0] ?? (isDeferred ? 'DOOR' : 'EXTRA')); };
  const camTitle = slotCam === 'EXTRA' ? 'Không hư · ảnh thêm' : (() => {
    const idx = SLOTS.findIndex(([k]) => k === slotCam);
    return idx >= 0 ? `${idx + 1}/${SLOTS.length} · ${SLOTS[idx][1]} — ${SLOTS[idx][2]}` : '';
  })();
  const next = nextSlot();
  const renderSlots = () => (<>
    <div className={`grid gap-1.5 ${SLOTS.length > 1 ? 'grid-cols-4' : 'grid-cols-4'}`}>
      {SLOTS.map(([k, label]) => {
        const url = slotUrl(k);
        return (
          <button key={k} type="button" data-testid={k === 'DOOR' ? 'inspector-door-photo' : `inspector-slot-${k}`} aria-label={`${url ? 'Chụp lại' : 'Chụp'} ${label}`}
            onClick={() => { setErrorMsg(null); guidedRef.current = !url; setSlotCam(k); }}
            className={`relative aspect-square overflow-hidden rounded-lg ${url ? 'ring-2 ring-success-fg' : 'border border-dashed border-line-strong bg-canvas text-ink-muted'}`}>
            {url && <img src={url} alt={label} className="h-full w-full object-cover" />}
            <span className={url ? 'absolute inset-x-0 bottom-0 bg-black/55 py-0.5 text-center text-[10px] font-semibold text-white' : 'flex h-full items-center justify-center px-1 text-center text-[10px] font-semibold leading-tight'}>{label}</span>
            {url && <span className="absolute right-0.5 top-0.5 grid h-4 w-4 place-items-center rounded-full bg-success-fg text-white"><Check className="h-3 w-3" strokeWidth={3} /></span>}
          </button>
        );
      })}
    </div>
    {/* 2026-12-06: cùng kiểu nút THÊM ẢNH của nhóm Hao mòn; camera vẫn hướng dẫn lần lượt 4 ảnh */}
    <button type="button" onClick={openGuided} data-testid="inspector-shoot" className={` w-full`}>
      <Camera className="h-4 w-4" />THÊM ẢNH{next ? <span className="font-normal text-ink-muted">&nbsp;· tiếp: {next[1]}</span> : null}
    </button>
    {slotCam && (
      <PhotoCamera title={camTitle} count={0} max={slotCam === 'EXTRA' ? 60 : 1} onAdd={onSlotPhotos} onClose={stopCameraStream} />
    )}
    {!doorPhotoDataUrl && !slotCam && (
      <button type="button" onClick={() => {
        const demo = 'https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&w=800&q=80';
        setDoorPhotoDataUrl(demo);
        setSlotPhotos({ INSIDE: demo, LEFT: demo, RIGHT: demo });
      }} className="text-[11px] text-ink-muted underline">Dùng ảnh mẫu (khi kiểm thử trên máy tính)</button>
    )}
  </>);
  return (
    <div className="relative mx-auto w-full max-w-lg space-y-4 pb-24">
      {/* TIÊU ĐỀ MÀN HẠ VỎ (TỐI ƯU MOBILE NGOÀI HIỆN TRƯỜNG) */}
      {/* Đồng bộ tiêu đề với các màn mobile khác (Vệ sinh, Xe nâng, Sửa chữa) */}
      <div className="hidden items-center justify-between rounded-lg border border-line bg-white px-4 py-2.5 lg:flex">
        <div>
          <span className="block text-[11px] font-semibold uppercase text-ink-muted">Bộ phận Giám định</span>
          <h2 className="text-sm font-bold text-ink">{section === 'CAP_VO' ? 'Cấp vỏ' : section === 'HA_VO' ? 'Hạ vỏ' : 'Hạ vỏ / Cấp vỏ'}</h2>
        </div>
        <span className="rounded bg-navy-900 px-2.5 py-1 text-xs font-bold text-white">{section === 'CAP_VO' ? releaseQueue.length : section === 'HA_VO' ? recentOrders.length + rackQueue.length : recentOrders.length + rackQueue.length + releaseQueue.length}</span>
      </div>

      {/* DEC-147: tab Hạ vỏ | Chờ giám định trên kệ */}
      {/* 3 tab theo dõi (người dùng 2026-12-05): Hạ vỏ | Cấp vỏ | Giám định sau (W-SURVEY trên kệ) */}
      {section !== 'CAP_VO' && <div className={`grid ${section === 'HA_VO' ? 'grid-cols-2' : 'grid-cols-3'} gap-1 rounded-lg border border-line bg-white p-1`} role="tablist">
        {(section === 'HA_VO'
          ? ([['HA_VO', `Đã giám định (${recentOrders.length})`], ['TREN_KE', `Giám định sau (${rackQueue.length})`]] as const)
          : ([['HA_VO', `Hạ vỏ (${recentOrders.length})`], ['CAP_VO', `Cấp vỏ (${releaseQueue.length})`], ['TREN_KE', `Giám định sau (${rackQueue.length})`]] as const)).map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} data-testid={`inspector-tab-${k}`} onClick={() => { setTab(k); setRackId(null); }}
            className={`rounded-md py-2.5 text-xs font-bold ${tab === k ? 'bg-navy-900 text-white' : (k === 'TREN_KE' && rackQueue.length) || (k === 'CAP_VO' && releaseQueue.length) ? 'bg-amber-50 text-amber-800' : 'text-ink-muted'}`}>
            {label}
          </button>
        ))}
      </div>}

      {tab === 'TREN_KE' && (
        <div className="space-y-2" data-testid="rack-inspection-list">
          {/* 2026-12-05: hiển thị như danh sách Đã giám định — ô IN có đồng hồ (đang chờ), số cont + hãng | W-SURVEY; mã hồ sơ | giờ hạ */}
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden />
            <input value={rackQ} onChange={(e) => { setRackQ(e.target.value.toUpperCase()); setRackPage(1); }} placeholder="Tìm số container" aria-label="Tìm cont giám định sau"
              className="h-9 w-full rounded-lg border border-line-strong bg-white py-1 pl-9 pr-24 font-mono text-sm text-ink" />
            <span className="pointer-events-none absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-1">
              <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-50 px-1.5 py-px text-[11px] font-semibold text-ink"><Clock className="h-3 w-3" />{rackRows.length} chờ</span>
            </span>
          </div>
          {rackRows.length === 0 && <div className="rounded-xl border border-line bg-white p-8 text-center text-xs text-ink-muted">Không có cont nào chờ giám định sau (trên kệ).</div>}
          {rackPageRows.map((c) => {
            const open = rackId === c.id;
            const onRack = c.status === 'IN_YARD';
            return (
              <div key={c.id} className={`overflow-hidden rounded-xl border bg-white ${open ? 'border-navy-900' : 'border-line'}`}>
                <button type="button" onClick={() => { setRackId(open ? null : c.id); setRackContinue(false); setRackInsp(EMPTY_INSPECTION); setRackSurvey({ ...EMPTY_SURVEY, size: c.size }); setErrorMsg(null); }}
                  className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left active:bg-canvas" aria-label={`IN ${c.containerNo}`}>
                  <MoveBox move="IN" done={false} />
                  <span className="min-w-0 flex-1 space-y-0.5">
                    <span className="flex items-center gap-2 whitespace-nowrap">
                      <span className="font-mono text-sm font-bold tracking-wide text-ink">{c.containerNo}</span>
                      {c.shippingLineCode && <span className="rounded bg-canvas px-1.5 py-px text-[10px] font-bold text-ink-muted">{c.shippingLineCode}</span>}
                      {onRack ? <span className="ml-auto rounded bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800">CHỜ GIÁM ĐỊNH</span> : <span className="ml-auto rounded px-2 py-0.5 text-[11px] font-bold bg-canvas text-ink-muted">CHỜ HẠ KỆ</span>}
                    </span>
                    <span className="flex items-center gap-2 whitespace-nowrap text-[11px] text-ink-muted">
                      <span className="min-w-0 truncate font-mono font-semibold">{c.currentBlock ? <LocationText loc={c} /> : "Chưa hạ kệ"}</span>
                      <span className="ml-auto shrink-0 font-mono tabular-nums">{formatDateTime(c.gateInAt)}</span>
                    </span>
                  </span>
                </button>                {open && (
                  <div className="space-y-3 border-t border-line p-3">
                    {(() => {
                      // 2026-12-09: thông tin đã có của cont (ô có nhãn chỉ đọc — DEC-137)
                      const o = state.gateInOrders.find((g) => g.masterDossierCode === c.masterDossierCode);
                      const cells: [string, React.ReactNode][] = [
                        ['Mã hồ sơ', onOpenDossier ? <button type="button" className={linkCls} onClick={() => onOpenDossier(c.masterDossierCode)}>{c.masterDossierCode}</button> : c.masterDossierCode],
                        ['Vị trí', c.currentBlock ? <LocationText loc={c} /> : 'Chưa hạ kệ'],
                        ['Thời gian hạ vỏ', <span className="font-mono tabular-nums">{formatDateTime(c.gateInAt)}</span>],
                        ['Size / Type', `${c.size}${c.type}`],
                        ['Hãng tàu', c.shippingLineCode || '-'],
                        ['Khách hàng', c.customerRep || '-'],
                        ['Số xe', c.truckNo || '-'],
                        ['Nhân viên giám định', o?.fieldStaffName || '-'],
                        ['Trạng thái', 'CHỜ GIÁM ĐỊNH'],
                      ];
                      return (
                        <>
                          {o && <InspectionPhotoSet order={o} thumbs />}
                          <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-3" data-testid="rack-detail">
                            {cells.map(([k, v]) => (
                              <div key={k} className="min-w-0 rounded-md border border-line bg-canvas px-2.5 py-1.5">
                                <span className="block text-[11px] text-ink-muted">{k}</span>
                                <span className="block truncate font-semibold text-ink">{v}</span>
                              </div>
                            ))}
                            <div className="col-span-2 rounded-md border border-line bg-canvas px-2.5 py-1.5 sm:col-span-3">
                              <span className="block text-[11px] text-ink-muted">Vệ sinh</span>
                              <span className="block font-semibold text-ink">{c.cleaningItems.join(', ') || '-'}</span>
                            </div>
                          </div>
                        </>
                      );
                    })()}
                    {!rackContinue ? (
                      <button type="button" disabled={!onRack} onClick={() => setRackContinue(true)} data-testid="rack-continue"
                        className="flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-navy-900 text-sm font-bold text-white hover:bg-navy-700 disabled:opacity-45">
                        <Send className="h-4 w-4" />
                        {onRack ? 'TIẾP TỤC GIÁM ĐỊNH' : 'Chờ Xe nâng hạ lên kệ'}
                      </button>
                    ) : (<>
                    {isEeirLine(c.shippingLineCode) && <EeirMoveLine state={state} source="HA_VO" />}
                    <InspectionFields
                      value={rackInsp}
                      onChange={setRackInsp}
                      hideCleaning
                      stuffingOptions={stuffingOptions(state, c.shippingLineCode)} stuffingInfo={stuffingDescriptions(state, c.shippingLineCode)}
                      survey={usesInspectionSurvey(c.shippingLineCode) ? { value: rackSurvey, onChange: setRackSurvey, fixedSize: c.size, hasDoorPhoto: true, catalog: surveyCatalogOf(state, c.shippingLineCode) } : undefined}
                    />
                    {errorMsg && <div className="rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs text-red-800">{errorMsg}</div>}
                    <button
                      type="button"
                      disabled={!onRack || !isInspectionComplete({ ...rackInsp, cleaning: c.cleaningItems }, stuffingOptions(state, c.shippingLineCode))}
                      onClick={() => {
                        setErrorMsg(null);
                        try {
                          onUpdateState(completeRackInspection(state, {
                            containerId: c.id,
                            conditionClass: rackInsp.condition as 'AV' | 'DAMAGE',
                            damageRemarks: inspectionRemarks(rackInsp),
                            stuffingClass: rackInsp.stuffing || undefined,
                            manufactureYear: Number(rackInsp.year),
                            survey: usesInspectionSurvey(c.shippingLineCode) ? rackSurvey : undefined, // DEC-204
                          }));
                          setSuccessMsg(`Đã giám định bổ sung ${c.containerNo} (${rackInsp.condition}).`);
                          setRackId(null);
                        } catch (err) {
                          setErrorMsg(err instanceof Error ? err.message : 'Không lưu được giám định');
                        }
                      }}
                      className="flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-navy-900 text-sm font-bold text-white hover:bg-navy-700 disabled:opacity-45"
                    >
                      <Send className="h-4 w-4" />
                      {onRack ? 'XÁC NHẬN GIÁM ĐỊNH' : 'Chờ Xe nâng hạ lên kệ'}
                    </button>
                    </>)}
                  </div>
                )}
              </div>
            );
          })}
          {rackRows.length > 0 && <Pager page={rackCur} pageCount={rackPages} total={rackRows.length} onPage={setRackPage} pageSize={rackSize} />}
        </div>
      )}

      {errorMsg && !activeKey && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">{errorMsg}</div>
      )}
      {successMsg && (
        <div className="flex items-start justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span className="font-medium">{successMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessMsg(null)}
            className="text-emerald-700 hover:text-emerald-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Người dùng 2026-12-05: gộp Giám định HẠ VỎ + CẤP VỎ — danh sách y như app giám định (ô IN / OUT, lọc, tìm số cont) */}
      {/* 2026-12-05: màn CẤP VỎ — ô tìm trên cùng + DANH SÁCH CHỜ CHỤP ẢNH CẤP VỎ (thẻ, chia trang) như màn Đảo chuyển */}
      {section === 'CAP_VO' && <ReleasePhotoQueue state={state} onPick={(no) => handleCreateNewKey('OUT', no)} />}
      {(tab === 'HA_VO' || (tab === 'CAP_VO' && section !== 'CAP_VO')) && (<>
      <InspectionHistoryList
        key={tab}
        only={tab === 'HA_VO' ? 'IN' : 'OUT'}
        state={state}
        onOpenDossier={onOpenDossier}
        onOpen={(r) => {
          if (r.kind === 'IN') setSelectedOrder(selectedOrder?.id === r.id ? null : (r.order as GateInOrder));
          else if (!r.done) handleCreateNewKey('OUT', r.containerNo); // OUT đang chờ → mở Giám định mới GATE OUT cho cont này
          else onOpenDossier?.((r.order as GateOutOrder).masterDossierCode || r.dossier);
        }}
      />
      {/* PANEL XEM CHI TIẾT KHI KÍCH VÀO 1 TÁC NGHIỆP TRONG DANH SÁCH */}
      {/* 2026-12-05: chi tiết mở dạng tấm trượt từ đáy (điện thoại) / cửa sổ giữa (máy tính) — không phải kéo xuống tìm */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" role="dialog" aria-modal="true" aria-label="Chi tiết giám định" onClick={() => setSelectedOrder(null)}>
        <div className="max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-4 shadow-xl sm:max-w-2xl sm:rounded-2xl" onClick={(e) => e.stopPropagation()} data-testid="inspection-detail">
          {/* 2026-12-08: chi tiết Đã giám định — gọn, ô có nhãn chỉ đọc (DEC-137); ảnh cửa thay bằng Hồ sơ ảnh giám định */}
          <div className="mb-3 flex items-start justify-between gap-2 border-b border-line pb-2.5">
            <div className="min-w-0">
              <span className="block text-[11px] font-semibold uppercase text-ink-muted">Chi tiết giám định · Hạ vỏ</span>
              <h3 className="font-mono text-xl font-black tracking-wide text-ink">{selectedOrder.containerNo || selectedOrder.initialContainerHint || '—'}</h3>
              <span className="mt-0.5 flex flex-wrap items-center gap-1.5">
                <ConditionBadge condition={selectedOrder.conditionClass} />
                {selectedOrder.shippingLineCode && <span className="rounded bg-canvas px-1.5 py-px text-[11px] font-bold text-ink-muted">{selectedOrder.shippingLineCode}</span>}
                {selectedOrder.size && <span className="rounded bg-canvas px-1.5 py-px text-[11px] font-bold text-ink-muted">{selectedOrder.size}{selectedOrder.type || ''}</span>}
              </span>
            </div>
            <button type="button" onClick={() => setSelectedOrder(null)} aria-label="Đóng chi tiết" className="rounded-lg border border-line p-2 text-ink-muted hover:bg-canvas">
              <X className="h-4 w-4" />
            </button>
          </div>

          <InspectionPhotoSet order={selectedOrder} thumbs />

          <div className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
            {([
              ['Mã hồ sơ', onOpenDossier
                ? <button type="button" className={linkCls} onClick={() => onOpenDossier(selectedOrder.masterDossierCode || selectedOrder.orderCode)}>{selectedOrder.masterDossierCode || selectedOrder.orderCode}</button>
                : (selectedOrder.masterDossierCode || selectedOrder.orderCode)],
              ['Thời gian giám định', <span className="font-mono tabular-nums">{formatDateTime(selectedOrder.fieldRecordedAt)}</span>],
              ['Nhân viên giám định', selectedOrder.fieldStaffName || '-'],
              ['Trạng thái', conditionLabel(selectedOrder.conditionClass)],
              ['Đóng hàng', selectedOrder.stuffingClass || '-'],
              ['AGE', selectedOrder.manufactureYear || '-'],
              ['Size / Type', selectedOrder.size ? `${selectedOrder.size}${selectedOrder.type || ''}` : '-'],
              ['Hãng tàu', selectedOrder.shippingLineCode || '-'],
              ['Khách hàng', selectedOrder.customerRep || '-'],
              ['Số xe', selectedOrder.truckNo || '-'],
              ['Văn phòng', selectedOrder.officeVerifiedAt ? `${selectedOrder.officeStaffName || ''} · ${formatDateTime(selectedOrder.officeVerifiedAt)}` : 'Chờ làm thủ tục'],
              ...(selectedOrder.rackInspectedAt ? [['Giám định sau', `${selectedOrder.rackInspectedBy || ''} · ${formatDateTime(selectedOrder.rackInspectedAt)}`] as [string, React.ReactNode]] : []),
            ] as [string, React.ReactNode][]).map(([k, v]) => (
              <div key={k} className="min-w-0 rounded-md border border-line bg-canvas px-2.5 py-1.5">
                <span className="block text-[11px] text-ink-muted">{k}</span>
                <span className="block truncate font-semibold text-ink">{v}</span>
              </div>
            ))}
            <div className="col-span-2 rounded-md border border-line bg-canvas px-2.5 py-1.5 sm:col-span-3">
              <span className="block text-[11px] text-ink-muted">Vệ sinh</span>
              <span className="block font-semibold text-ink">{selectedOrder.cleaningItems.join(', ') || '-'}</span>
            </div>
            {selectedOrder.damageRemarks.length > 0 && (
              <div className="col-span-2 rounded-md border border-danger-fg/30 bg-danger-bg px-2.5 py-1.5 sm:col-span-3">
                <span className="block text-[11px] text-ink-muted">Hư hỏng</span>
                <span className="block font-semibold text-danger-fg">{selectedOrder.damageRemarks.join(', ')}</span>
              </div>
            )}
          </div>

          {/* DEC-059: Giám định xóa hồ sơ khi Văn phòng chưa thao tác — xác nhận 2 bước */}
          {selectedOrder.status === 'FIELD_RECORDED' && !selectedOrder.officeVerifiedAt && !selectedOrder.voucherId && (
            <div className="mt-3 border-t border-line pt-3">
              {confirmDeleteId === selectedOrder.id ? (
                <div className="flex flex-col gap-2 rounded-md border border-red-300 bg-red-50 p-3 text-xs text-red-800 sm:flex-row sm:items-center sm:justify-between">
                  <span>Xóa hẳn hồ sơ <strong className="font-mono">{selectedOrder.masterDossierCode}</strong>? Không lưu lịch sử, không khôi phục được.</span>
                  <span className="flex gap-2">
                    <button type="button" onClick={() => setConfirmDeleteId(null)} className="rounded border border-line-strong bg-white px-3 py-2 font-semibold text-ink">Hủy</button>
                    <button
                      type="button"
                      onClick={() => {
                        try {
                          onUpdateState(deleteGateInFieldRecord(state, { gateInId: selectedOrder.id }));
                          setSuccessMsg(`Đã xóa hồ sơ ${selectedOrder.masterDossierCode}.`);
                          setSelectedOrder(null);
                        } catch (err) {
                          setErrorMsg(err instanceof Error ? err.message : 'Không xóa được hồ sơ');
                        }
                        setConfirmDeleteId(null);
                      }}
                      className="rounded bg-red-600 px-3 py-2 font-bold text-white hover:bg-red-700"
                    >
                      Xác nhận xóa
                    </button>
                  </span>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(selectedOrder.id)}
                  className="w-full rounded-md border border-red-300 bg-white py-2.5 text-xs font-bold text-red-700 hover:bg-red-50"
                >
                  Xóa hồ sơ (Văn phòng chưa thao tác)
                </button>
              )}
            </div>
          )}
        </div>
        </div>
      )}

      </>)}

      {/* NÚT DẤU (+): 2026-12-05 — Hạ vỏ đặt ở màn ngoài Giám định (ô vuông) trên điện thoại; trong màn Hạ vỏ chỉ còn trên máy tính */}
      {/* Cấp vỏ: KHÔNG có nút + — theo quy trình, cont Xe nâng đã cấp (DEC-198) tự vào Danh sách chờ chụp ảnh cấp vỏ */}
      {section !== 'CAP_VO' && <button data-section={section}
        type="button"
        onClick={() => handleCreateNewKey('IN')}
        title="Tạo tác nghiệp mới"
        className={` ${section === 'HA_VO' ? 'max-lg:hidden' : ''}`}
      >
        <Plus className="h-8 w-8" strokeWidth={3} />
      </button>}

      {/* MODAL TẠO TÁC NGHIỆP MỚI THEO TỪNG BƯỚC (STEP-BY-STEP) */}
      {activeKey && (
        // Người dùng 2026-12-05: GIÁM ĐỊNH MỚI toàn màn hình như app giám định — Thông tin → Chụp → LƯU PHIẾU
        <div className="fixed inset-0 z-50 overflow-y-auto bg-canvas" role="dialog" aria-label={move === 'OUT' ? 'Chụp ảnh Gate Out' : 'Giám định mới'} data-testid="inspector-new">
          <div className="sticky top-0 z-10 flex items-center gap-2 bg-navy-900 px-3 pb-2 text-white" style={{ paddingTop: 'max(0.5rem, env(safe-area-inset-top, 0px))' }}>
            <button
              type="button"
              aria-label="Đóng"
              onClick={() => {
                stopCameraStream();
                setActiveKey(null);
                setIsReadyToConfirmStep(false);
              }}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg hover:bg-white/10"
            >
              <X className="h-5 w-5" />
            </button>
            <span className="flex-1 text-base font-bold">{move === 'OUT' ? 'Chụp ảnh Gate Out' : stockCont ? 'Giám định cont tồn bãi' : 'Giám định mới'}</span>
            {/* DEC-220: cont tồn bãi gộp vào hồ sơ đang tồn — hiện mã hồ sơ cũ, không cấp mã mới */}
            <span className="font-mono text-[11px] text-white/70" title={stockCont && move === 'IN' ? 'Gộp vào hồ sơ đang tồn' : 'Mã dự kiến — cấp chính thức khi lưu'}>{stockCont && move === 'IN' ? stockCont.masterDossierCode : activeKey}</span>
          </div>
          <div className="mx-auto w-full max-w-lg space-y-3 p-3 pb-28">

            {errorMsg && (
              <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs text-red-800">
                <ShieldAlert className="h-4 w-4 shrink-0 text-red-600 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}


            {/* ==============================================================
                BƯỚC 1: KHI CHƯA CHỤP ẢNH -> CHỈ HIỂN THỊ MÀN CHỤP ẢNH CỬA CONT
               ============================================================== */}
            {!infoDone ? (
              <div className="space-y-3 py-2">
                {/* DEC-204: SỐ CONT trước (bỏ trống được — Văn phòng đọc từ ảnh cửa) → API hãng tàu điền sẵn thông tin */}
                {/* Người dùng 2026-12-05 (theo app giám định): BƯỚC 1 = MÀN THÔNG TIN — số cont (4 chữ + 7 số, gợi ý, QUÉT) → hãng → phương thức → Size */}
                <div className="space-y-1.5 rounded-lg border border-line bg-white p-3">
                  {/* tiêu đề SỐ CONTAINER + nút Quét nằm trong ContainerNoInput */}
                  <ContainerNoInput
                    value={containerNo}
                    onChange={(v) => { setContainerNo(cleanContainerNo(v).slice(0, 11)); setLookup(null); }}
                    learnFrom={knownContainerNos}
                    autoFocus // bấm + → con trỏ vào ô số cont, bàn phím mở ngay
                    label="SỐ CONTAINER"
                    onScan={() => setScanning(true)}
                  />
                  {scanning && (
                    <ContainerScanner onClose={() => setScanning(false)} onResult={(no) => { setScanning(false); setContainerNo(no); setLookup(null); }} />
                  )}
                  {move === 'IN' && !containerNo && <p className="text-[11px] text-ink-muted">Bỏ trống được — chụp ảnh cửa rõ số cont ở bước sau, Văn phòng nhập sau.</p>}
                  {containerNo && !contNoOk && <p className="text-[11px] text-danger-fg">Số cont gồm 4 chữ + 7 số.</p>}
                </div>

                {/* DEC-220 + người dùng 2026-12-06: cont ĐANG TỒN BÃI → hiện đủ thông tin trong bãi, bấm TIẾP TỤC luôn
                    (không chọn HÃNG TÀU / MOVETYPE / TIẾN TRÌNH — lấy theo cont; ảnh + kết quả gộp vào hồ sơ đang tồn) */}
                {/* DEC-223: cont thuộc NHẬP TÀU chưa giám định → chuyển sang Nhập tàu (không tạo HV-, không thu phí) */}
                {vesselHit && (
                  <div className="space-y-2 rounded-lg border-2 border-navy-900 bg-white p-3" data-testid="inspector-vessel-import">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-lg font-black text-ink">{vesselHit.item.containerNo}</span>
                      <span className="ml-auto rounded bg-canvas px-1.5 py-0.5 text-[10px] font-bold uppercase text-ink-muted">Nhập tàu</span>
                    </div>
                    <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                      <dt className="text-ink-muted">Tàu</dt><dd className="font-semibold text-ink">{vesselHit.list.vesselName}</dd>
                      <dt className="text-ink-muted">Size / Type</dt><dd className="font-semibold text-ink">{vesselHit.item.size}{vesselHit.item.type}</dd>
                    </dl>
                    <p className="text-[11px] text-ink-muted">Cont có trong danh sách NHẬP TÀU — giám định như Hạ vỏ, kết quả lưu vào Nhập tàu (mã NT-, không thu phí).</p>
                    <div className="space-y-1.5">
                      <span className="block text-xs font-bold text-ink">SỐ XE *</span>
                      <ChoiceButtons options={vesselHit.list.truckNos} value={vesselTruck} onChange={setVesselTruck} />
                    </div>
                  </div>
                )}
                {move === 'IN' && stockCont && (
                  <div className="space-y-2 rounded-lg border-2 border-navy-900 bg-white p-3" data-testid="inspector-stock-merge">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-lg font-black text-ink">{stockCont.containerNo}</span>
                      <ConditionBadge condition={stockCont.conditionClass} />
                      <span className="ml-auto rounded bg-canvas px-1.5 py-0.5 text-[10px] font-bold uppercase text-ink-muted">
                        {stockCont.status === 'GATED_OUT' ? 'Vừa cấp ra' : 'Đang tồn bãi'}
                      </span>
                    </div>
                    <dl className="grid grid-cols-3 gap-1.5 text-[11px]">
                      {([
                        ['Hồ sơ', <span className="font-mono">{stockCont.masterDossierCode}</span>],
                        ['Hãng tàu', stockCont.shippingLineCode || '-'],
                        ['Size / Type', `${stockCont.size}${stockCont.type}`],
                        ['Vị trí', stockCont.currentBlock ? <LocationText loc={stockCont} /> : '-'],
                        ['AGE', stockCont.manufactureYear || '-'],
                        ['Phân loại', stockCont.stuffingClass || '-'],
                        ['Date in', <span className="font-mono">{formatDateTime(stockCont.gateInAt).slice(0, 16)}</span>],
                        ['Hư hỏng', stockCont.damageRemarks?.length ? stockCont.damageRemarks.join(', ') : '-'],
                        ['Khóa', stockCont.isOnHold ? 'ĐANG KHÓA' : '-'],
                      ] as [string, React.ReactNode][]).map(([k, v]) => (
                        <div key={k} className="min-w-0 rounded-md bg-canvas px-2 py-1.5">
                          <dt className="text-ink-muted">{k}</dt>
                          <dd className="truncate font-semibold text-ink">{v}</dd>
                        </div>
                      ))}
                    </dl>
                    {stockCont.officeNote?.trim() && <p className="rounded bg-amber-50 px-2 py-1 text-[11px] uppercase text-danger-fg">Ghi chú: {stockCont.officeNote}</p>}
                    <p className="text-[11px] text-ink-muted">
                      {stockCont.conditionClass === 'W-SURVEY'
                        ? 'Lần chụp này tính là GIÁM ĐỊNH SAU cho cont.'
                        : stockCont.status === 'GATED_OUT'
                        ? 'Ảnh + kết quả GỘP vào hồ sơ này. Nếu DAMAGE: Văn phòng không trả chứng từ, phải ĐỔI CONTAINER khác cho khách.'
                        : 'Ảnh + kết quả giám định GỘP vào hồ sơ này (không tạo hồ sơ mới).'}
                    </p>
                  </div>
                )}

                {!(move === 'IN' && stockCont) && (<>
                {/* MoveType như app giám định: GATE IN (giám định hạ vỏ) | GATE OUT (chụp ảnh cấp vỏ) */}
                <div className="space-y-1.5 rounded-lg border border-line bg-white p-3">
                  <span className="block text-xs font-bold text-ink">MOVETYPE *</span>
                  {/* 2026-12-05: màn Hạ vỏ chỉ có GATE IN (tên move theo eEIR MSK), màn Cấp vỏ chỉ GATE OUT — đã tách 2 màn */}
                  <div className={`grid gap-2 ${section ? 'grid-cols-1' : 'grid-cols-2'}`} data-testid="inspector-move">
                    {(section === 'HA_VO' ? (['IN'] as const) : section === 'CAP_VO' ? (['OUT'] as const) : (['IN', 'OUT'] as const)).map((m) => (
                      <button key={m} type="button" aria-pressed={move === m} data-testid={`inspector-move-${m}`} onClick={() => { setMove(m); setOutPhotos([]); }}
                        className={`h-10 rounded-lg border text-sm font-semibold ${move === m ? 'border-navy-900 bg-navy-900 text-white shadow-sm' : 'border-line-strong bg-white text-ink opacity-50 hover:opacity-80'}`}>
                        {section ? `GATE ${m} · ${eeirCurrentMove(m === 'IN' ? (vesselHit ? 'NHAP_TAU' : 'HA_VO') : 'CAP_VO')}` : `GATE ${m}`}{m === 'OUT' && releaseQueue.length > 0 ? ` (${releaseQueue.length} chờ)` : ''}
                      </button>
                    ))}
                  </div>
                </div>

                {move === 'OUT' && (
                  <div className="space-y-1.5 rounded-lg border border-line bg-white p-3" data-testid="inspector-out-info">
                    {outOrder ? (
                      <dl className="grid grid-cols-2 gap-2 text-xs">
                        <div className="rounded-md bg-canvas px-2.5 py-1.5"><dt className="text-ink-muted">Hãng tàu</dt><dd className="font-semibold">{outContainer?.shippingLineCode || '-'}</dd></div>
                        <div className="rounded-md bg-canvas px-2.5 py-1.5"><dt className="text-ink-muted">Size / Type</dt><dd className="font-semibold">{outContainer ? `${outContainer.size}${outContainer.type}` : '-'}</dd></div>
                        <div className="rounded-md bg-canvas px-2.5 py-1.5"><dt className="text-ink-muted">Số xe</dt><dd className="font-semibold">{outOrder.truckNo || '-'}</dd></div>
                        <div className="rounded-md bg-canvas px-2.5 py-1.5"><dt className="text-ink-muted">Lệnh cấp</dt><dd className="font-mono font-semibold">{outOrder.gateOutCode}</dd></div>
                      </dl>
                    ) : (
                      <>
                        <p className="text-xs text-ink-muted">{containerNo.length === 11 ? `Cont ${containerNo} không có trong danh sách chờ chụp ảnh cấp vỏ (Xe nâng chưa cấp / hãng không cần ảnh / đã chụp).` : 'Nhập hoặc quét số cont Xe nâng vừa cấp — hoặc chọn bên dưới:'}</p>
                        <div className="flex flex-wrap gap-1.5">
                          {releaseQueue.map((o) => (
                            <button key={o.id} type="button" onClick={() => setContainerNo(o.containerNo)} className="h-9 rounded-lg border border-line-strong bg-white px-2.5 font-mono text-xs font-bold text-ink active:bg-navy-50">{o.containerNo}</button>
                          ))}
                          {!releaseQueue.length && <span className="text-xs text-ink-muted">Không có cont nào chờ chụp ảnh cấp vỏ.</span>}
                        </div>
                      </>
                    )}
                  </div>
                )}

                {move === 'IN' && (<>
                {/* DEC-166: chọn HÃNG TÀU — quyết định bộ Phân loại đóng hàng + nguồn API */}
                <div className="space-y-1.5 rounded-lg border border-line bg-white p-3">
                  <span className="block text-xs font-bold text-ink">HÃNG TÀU *</span>
                  <select
                    data-testid="inspector-line"
                    value={lineCode}
                    onChange={(e) => { setLineCode(e.target.value); setStuffingClass(null); setConditionClass(null); setSurvey(vesselHit ? { ...EMPTY_SURVEY, size: survey.size } : EMPTY_SURVEY); setLookup(null); setMode(null); }}
                    className="w-full rounded-lg border border-line-strong bg-white px-3 py-2.5 text-sm font-bold text-ink"
                  >
                    <option value="">-- Chọn hãng tàu --</option>
                    {shippingLines.map((p) => <option key={p.code} value={p.code}>{p.code} — {p.name}{p.isPriority ? ' (ưu tiên)' : ''}</option>)}
                  </select>
                </div>

                {/* DEC-204: PHƯƠNG THỨC — GIÁM ĐỊNH TRỰC TIẾP (form eEIR / AV-DAMAGE) | GIÁM ĐỊNH SAU (W-SURVEY lên kệ — chỉ chọn Vệ sinh) */}
                <div className="space-y-1.5 rounded-lg border border-line bg-white p-3">
                  <span className="block text-xs font-bold text-ink">TIẾN TRÌNH GIÁM ĐỊNH *</span>
                  <div className="grid grid-cols-2 gap-2" data-testid="inspector-mode">
                    {([['DIRECT', 'GIÁM ĐỊNH LUÔN'], ['DEFERRED', 'GIÁM ĐỊNH SAU']] as const).map(([m, label]) => (
                      <button
                        key={m}
                        type="button"
                        data-testid={`inspector-mode-${m}`}
                        aria-pressed={mode === m}
                        onClick={() => chooseMode(m)}
                        className={`rounded-lg border py-3 text-sm font-bold ${mode === m ? (m === 'DEFERRED' ? 'border-amber-500 bg-amber-500 text-ink' : 'border-navy-900 bg-navy-900 text-white') : 'border-line-strong bg-white text-ink hover:bg-canvas'}`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  {mode === 'DEFERRED' && (
                    <p className="text-xs text-ink-muted">Lên kệ giám định: chỉ chọn Vệ sinh rồi xác nhận. Xe nâng hạ cont lên kệ; Giám định bổ sung ở tab Chờ giám định trên kệ.</p>
                  )}
                </div>

                {/* DEC-203: cont MSK giám định trực tiếp — chọn SIZE CONT ngay ở màn thông tin (số ô sơ đồ vị trí hư) */}
                {((surveyMode && mode === 'DIRECT') || vesselHit) && (
                  <div className="space-y-1.5 rounded-lg border border-line bg-white p-3" data-testid="inspector-size">
                    <span className="block text-xs font-bold text-ink">SIZE CONT *{vesselHit && <span className="ml-1 font-normal text-ink-muted">(danh sách tàu: {vesselHit.item.size}' — sửa theo thực tế)</span>}</span>
                    <div className="grid grid-cols-3 gap-2">
                      {SURVEY_SIZES.map((sz) => (
                        <button key={sz} type="button" aria-pressed={survey.size === sz} onClick={() => setSurvey((s) => ({ ...s, size: sz }))}
                          className={`rounded-lg border py-3 text-sm font-bold ${survey.size === sz ? 'border-navy-900 bg-navy-900 text-white' : 'border-line-strong bg-white text-ink hover:bg-canvas'}`}>
                          {sz}'
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                </>)}
                </>)}

                <button
                  type="button"
                  data-testid="inspector-info-next"
                  data-vessel={vesselHit ? 'NT' : undefined}
                  disabled={move === 'IN' && stockCont ? false : move === 'OUT' ? !outOrder : !lineCode || !contNoOk || !mode || (surveyMode && mode === 'DIRECT' && !survey.size) || Boolean(vesselHit && !vesselTruck)}
                  onClick={() => {
                    stopCameraStream();
                    if (move === 'IN' && stockCont) {
                      // cont tồn bãi: lấy hãng / size / AGE / phân loại / vệ sinh theo cont, giám định luôn
                      setLineCode(stockCont.shippingLineCode);
                      setMode('DIRECT');
                      setConditionClass(usesInspectionSurvey(stockCont.shippingLineCode) ? 'AV' : null);
                      setSurvey({ ...EMPTY_SURVEY, size: stockCont.size });
                      if (stockCont.manufactureYear) setManufactureYear(String(stockCont.manufactureYear));
                      if (stockCont.stuffingClass) setStuffingClass(stockCont.stuffingClass as never);
                      setCleaningItems((stockCont.cleaningItems?.length ? stockCont.cleaningItems : ['KHÔNG VỆ SINH']) as FieldCleaningItem[]);
                    }
                    setInfoDone(true);
                    if (containerNo) rememberPrefix(containerNo);
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-navy-900 px-4 py-3 text-sm font-bold text-white hover:bg-navy-700 disabled:opacity-45"
                >
                  <span>TIẾP TỤC</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            ) : (
              /* ==============================================================
                 BƯỚC 2: CHỌN GIÁM ĐỊNH TRỰC TIẾP / GIÁM ĐỊNH SAU (DEC-204)
                 YÊU CẦU NHẬP ĐỦ MỚI BẤM NEXT ĐẾN XÁC NHẬN TÁC NGHIỆP
                 ============================================================== */
              <div className="space-y-4">
                {/* TÓM TẮT BƯỚC 1 + NÚT SỬA */}
                {/* Như app giám định: ‹ quay lại bước thông tin • số cont • nhãn hãng / phương thức / size */}
                <div className="flex items-center gap-3 rounded-xl border border-line bg-white px-3 py-2">
                  <button type="button" onClick={() => setInfoDone(false)} aria-label="Quay lại bước thông tin"
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line-strong bg-white text-ink hover:bg-canvas">
                    <ArrowLeft className="h-[18px] w-[18px]" />
                  </button>
                  <div className="min-w-0 flex-1">
                    <p className="font-mono text-base font-bold text-ink" data-testid="inspector-step2-cont">{containerNo || 'Chưa nhập số cont'}</p>
                    <div className="mt-0.5 flex flex-wrap gap-1.5">
                      {(move === 'OUT'
                        ? ['GATE OUT', outContainer?.shippingLineCode, outContainer ? `${outContainer.size}${outContainer.type}` : '']
                        : ['GATE IN', lineCode, mode === 'DEFERRED' ? 'GIÁM ĐỊNH SAU' : 'GIÁM ĐỊNH LUÔN', surveyMode && survey.size ? `${survey.size}'` : '']
                      ).filter(Boolean).map((x) => (
                        <span key={x} className="inline-flex items-center rounded-md bg-navy-50 px-1.5 py-0.5 text-xs font-semibold text-navy-700">{x}</span>
                      ))}
                    </div>
                  </div>
                </div>

                {move === 'OUT' ? (
                  /* GATE OUT (như app giám định): chỉ 1 nhóm CHỤP ẢNH GATE OUT → LƯU PHIẾU */
                  <>
                    {outContainer && isEeirLine(outContainer.shippingLineCode) && <EeirMoveLine state={state} source={outOrder?.releasePurpose === 'SALE' ? 'CAP_SALE' : 'CAP_VO'} />}
                    <div className="space-y-2 rounded-xl border border-line bg-white p-3" data-testid="inspector-out-photos">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold text-ink">CHỤP ẢNH GATE OUT</span>
                        <span className="font-mono text-xs font-semibold text-ink-muted">{outPhotos.length}/{RELEASE_PHOTO_MAX} ảnh</span>
                      </div>
                      <p className="text-xs text-ink-muted">Chụp ảnh tình trạng cont khi xuất bãi (cửa, 2 vách, mặt trước, nóc, bên trong…).</p>
                      <PhotoThumbs photos={outPhotos} alt="Ảnh GATE OUT" cols="grid-cols-4" onRemove={(i) => setOutPhotos((p) => p.filter((_, k) => k !== i))} />
                      <button type="button" onClick={() => setOutCamera(true)} disabled={outPhotos.length >= RELEASE_PHOTO_MAX}
                        className="flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-line-strong bg-white text-sm font-semibold text-ink disabled:opacity-45">
                        <Camera className="h-4 w-4" /> THÊM ẢNH
                      </button>
                      {outCamera && (
                        <PhotoCamera title="OUT" count={outPhotos.length} max={RELEASE_PHOTO_MAX} lastPhoto={outPhotos[outPhotos.length - 1]}
                          onAdd={(ps) => setOutPhotos((p) => [...p, ...ps].slice(0, Math.max(RELEASE_PHOTO_MAX, p.length)))} onClose={() => setOutCamera(false)} />
                      )}
                    </div>
                    <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-canvas/95 px-3 pt-2 backdrop-blur" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom, 0px))' }}>
                      <div className="mx-auto w-full max-w-lg space-y-1">
                        {outPhotos.length < RELEASE_PHOTO_MIN && <p className="text-center text-xs text-ink-muted">Chụp ít nhất {RELEASE_PHOTO_MIN} ảnh.</p>}
                        <button type="button" data-testid="inspector-save-out" onClick={saveOut} disabled={outPhotos.length < RELEASE_PHOTO_MIN || !outOrder}
                          className="flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-navy-900 px-4 text-sm font-bold text-white hover:bg-navy-700 disabled:opacity-45">
                          <Send className="h-4 w-4" /> LƯU PHIẾU · {outPhotos.length} ảnh
                        </button>
                      </div>
                    </div>
                  </>
                ) : (<>
                {isEeirLine(lineCode) && <EeirMoveLine state={state} source={vesselHit ? 'NHAP_TAU' : 'HA_VO'} />}

                {/* 2026-12-05: bỏ khung ẢNH CỬA CONT riêng → ẢNH KHÔNG HƯ BẮT BUỘC (4 ô): Mặt cửa (Văn phòng đối chiếu số cont) · Trong cont · Vách trái · Vách phải.
                    W-SURVEY chỉ cần ảnh Mặt cửa. Ảnh không hư thêm chụp ở nhóm 1. KHÔNG HƯ bên dưới. */}
                {/* W-SURVEY (hoặc chưa vào giám định trực tiếp): khung ảnh bắt buộc riêng; trực tiếp → nằm trong nhóm 1. KHÔNG HƯ */}
                {(mode === 'DEFERRED' || !surveyMode) && (
                <div className="space-y-2 rounded-xl border border-line bg-white p-3" data-testid="inspector-door-block">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-ink">ẢNH MẶT CỬA *</span>
                    <span className="font-mono text-xs font-semibold text-ink-muted">
                      {doorPhotoDataUrl ? 1 : 0}/1 ảnh
                    </span>
                  </div>
                  {renderSlots()}
                </div>
                )}


                {/* UI-02: form Giám định dùng chung (hiện lần lượt từng mục) */}
                {mode && <InspectionFields
                  progressive
                  surveyDirect={surveyMode && mode === 'DIRECT'}
                  hideCondition={mode === 'DEFERRED'}
                  stuffingOptions={lineStuffing} stuffingInfo={stuffingDescriptions(state, lineCode)}
                  survey={surveyMode ? { value: survey, onChange: setSurvey, catalog: surveyCatalogOf(state, lineCode), hideSize: true, hasDoorPhoto: false } : undefined}
                  value={{
                    condition: conditionClass || '',
                    damage: selectedDamageRemarks,
                    damageNote: customDamageNote,
                    stuffing: stuffingClass || '',
                    cleaning: cleaningItems,
                    year: manufactureYear,
                  }}
                  onChange={(x) => {
                    setConditionClass(x.condition || null);
                    setSelectedDamageRemarks(x.condition === 'DAMAGE' ? x.damage : []);
                    setCustomDamageNote(x.condition === 'DAMAGE' ? x.damageNote : '');
                    setStuffingClass(x.stuffing || null);
                    setCleaningItems(x.cleaning);
                    setManufactureYear(x.year);
                  }}
                />}

                {/* Như app giám định: nút LƯU PHIẾU · n ảnh dính đáy màn — bấm là lưu (không còn bước xác nhận riêng) */}
                <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-canvas/95 px-3 pt-2 backdrop-blur" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom, 0px))' }}>
                  <div className="mx-auto w-full max-w-lg space-y-1">
                    {!isAllFieldsValid && <p className="text-center text-xs text-ink-muted" data-testid="inspector-save-hint">{saveHint}</p>}
                    <button
                      type="button"
                      data-testid="inspector-save"
                      onClick={handleNextToConfirm}
                      disabled={!isAllFieldsValid}
                      className="flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-navy-900 px-4 text-sm font-bold text-white transition hover:bg-navy-700 disabled:opacity-45"
                    >
                      <Send className="h-4 w-4" />
                      <span>LƯU PHIẾU · {photoCount} ảnh</span>
                    </button>
                  </div>
                </div>
                </>)}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
