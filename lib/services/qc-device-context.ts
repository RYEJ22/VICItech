export type QcOrderBucket = 'active' | 'completed' | 'cancelled';

export type QcDeviceCategory = 'desktop_laptop' | 'mobile_tablet' | 'peripheral_accessory';

export interface QcOrderStatusInput {
  readonly status?: string | null | undefined;
  readonly payment_status?: string | null | undefined;
  readonly shipping_status?: string | null | undefined;
}

export interface QcDeviceProfile {
  readonly category: QcDeviceCategory;
  readonly labelId: string;
  readonly labelEn: string;
  readonly supportsThermalBurnIn: boolean;
  readonly relevanceNoteId: string;
  readonly relevanceNoteEn: string;
}

// ── Order & Device Patterns ──

const CANCELLED_STATUS_RE = /cancel|batal|expired|kedaluwarsa|fail|gagal|refund|void/i;
const COMPLETED_STATUS_RE = /shipped|dikirim|delivered|completed|selesai|pass|lulus/i;

const DESKTOP_LAPTOP_RE =
  /\b(laptop|notebook|pc|rig|workstation|desktop|server|rtx|gtx|rx\s*\d|ryzen|core\s*i\d|ultra\s*[579]|macbook|thinkpad|vivobook|zenbook|ideapad|legion|rog\s*(?:strix|zephyrus|flow)|tuf|omen|victus|nitro|predator|nuc|mini\s*pc)\b/i;

const MOBILE_TABLET_RE =
  /\b(iphone|ipad|samsung\s*galaxy|smartphone|handphone|phone|ponsel|tablet|xiaomi|redmi|poco|pixel|oppo|vivo|realme|oneplus|handheld|steam\s*deck|rog\s*ally|nintendo\s*switch)\b/i;

const PERIPHERAL_ACCESSORY_RE =
  /\b(mouse|keyboard|keycap|monitor|headset|headphone|earphone|earbud|iem|speaker|webcam|microphone|mic|charger|adapter|kabel|cable|usb\s*hub|dock|mousepad|deskmat|controller|gamepad|joystick|router|modem|chair|kursi|meja|desk|cooling\s*pad|stand|casing|case|fan\s*kit|thermal\s*paste)\b/i;

// ── Order Status Classification ──

export function isQcRecordCancelled(record: QcOrderStatusInput | null | undefined): boolean {
  if (!record || typeof record !== 'object') return false;
  const combined = `${record.status ?? ''} ${record.shipping_status ?? ''} ${record.payment_status ?? ''}`.trim();
  return combined.length > 0 && CANCELLED_STATUS_RE.test(combined);
}

export function classifyQcOrderBucket(order: QcOrderStatusInput | null | undefined): QcOrderBucket {
  if (!order || typeof order !== 'object') return 'active';
  if (isQcRecordCancelled(order)) return 'cancelled';
  const combined = `${order.status ?? ''} ${order.shipping_status ?? ''}`.trim();
  if (combined.length > 0 && COMPLETED_STATUS_RE.test(combined)) {
    return 'completed';
  }
  return 'active';
}

// ── Device Relevance Context ──

export function detectQcDeviceProfile(deviceName: string | null | undefined): QcDeviceProfile {
  const name = typeof deviceName === 'string' ? deviceName.trim() : '';

  if (name && MOBILE_TABLET_RE.test(name)) {
    return {
      category: 'mobile_tablet',
      labelId: 'Perangkat Mobile / Handheld QC',
      labelEn: 'Mobile / Handheld Device QC',
      supportsThermalBurnIn: false,
      relevanceNoteId:
        'Unit ini termasuk kategori mobile/handheld. Suhu burn-in PC, RPM kipas desktop, dan rail PSU 12V tidak berlaku; inspeksi berfokus pada kesehatan baterai, layar/sentuh, port pengisian, dan reset bersih.',
      relevanceNoteEn:
        'This unit belongs to the mobile/handheld class. Desktop CPU/GPU burn-in, fan RPM, and 12V PSU rail metrics do not apply; inspection focuses on battery health, display/touch, charging ports, and clean reset.',
    };
  }

  if (name && PERIPHERAL_ACCESSORY_RE.test(name) && !DESKTOP_LAPTOP_RE.test(name)) {
    return {
      category: 'peripheral_accessory',
      labelId: 'Periferal & Aksesori QC',
      labelEn: 'Peripheral & Accessory QC',
      supportsThermalBurnIn: false,
      relevanceNoteId:
        'Unit ini termasuk kategori periferal/aksesori. Telemetri suhu burn-in PC, kipas chassis, dan voltase PSU tidak berlaku; verifikasi berfokus pada kelistrikan/konektivitas, switch/sensor input, kondisi fisik, dan kelengkapan segel.',
      relevanceNoteEn:
        'This item belongs to the peripheral/accessory class. Desktop burn-in thermal, chassis fan RPM, and PSU rail telemetry do not apply; QC verifies connectivity/power delivery, switches/sensors, physical grade, and warranty seal.',
    };
  }

  return {
    category: 'desktop_laptop',
    labelId: 'Bench QC PC / Laptop Penuh',
    labelEn: 'Full PC / Laptop Bench QC',
    supportsThermalBurnIn: true,
    relevanceNoteId:
      'Unit kompatibel dengan telemetri smart bench ESP32 penuh: suhu CPU/GPU di bawah beban 4 jam, kurva kipas RPM, stabilitas voltase PSU, dan kesehatan SMART storage.',
    relevanceNoteEn:
      'Unit supports full ESP32 smart bench telemetry: 4-hour load CPU/GPU thermals, fan RPM curve, PSU voltage rail stability, and SMART storage health.',
  };
}
