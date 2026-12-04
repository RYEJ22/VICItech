import {
  formatIdr,
  parsePresetComponents,
  parseProductSpecs,
  PRODUCT_CATEGORIES,
  PRODUCT_CATEGORY_LABELS,
  resolveProductImages,
  SELLER_TYPE_LABELS,
  STOCK_STATUS_LABELS,
} from '@/lib/admin/products-validation';
import type {
  PresetComponentEntry,
  ProductCategory,
  ProductRow,
  ProductStockStatus,
} from '@/lib/admin/products-validation';
import { extractPartnerAttribution } from '@/lib/partners/partner-commerce';

export {
  formatIdr,
  parsePresetComponents,
  PRODUCT_CATEGORIES,
  PRODUCT_CATEGORY_LABELS,
  SELLER_TYPE_LABELS,
  STOCK_STATUS_LABELS,
};

export type { PresetComponentEntry, ProductCategory, ProductRow, ProductStockStatus };

export interface MarketSpecItem {
  readonly id: string;
  readonly key: string;
  readonly label: string;
  readonly value: string;
}

export type MarketBadgeTone = 'live' | 'simulated' | 'sample' | 'neutral';

export interface MarketTrustBadge {
  readonly label: string;
  readonly tone: MarketBadgeTone;
  readonly hasVerifiedQc: boolean;
}

export function getTrustBadgeClassName(tone: MarketBadgeTone): string {
  switch (tone) {
    case 'live':
      return 'vt-badge-live';
    case 'simulated':
      return 'vt-badge-simulated';
    case 'sample':
      return 'vt-badge-sample';
    case 'neutral':
      return 'inline-flex items-center gap-1.5 rounded-md border border-default bg-surface px-2 py-0.5 text-xs font-semibold text-primary';
  }
}

export interface MarketStockMeta {
  readonly label: string;
  readonly shortLabel: string;
  readonly badgeClass: string;
  readonly isAvailable: boolean;
}

export interface MarketCheckoutItem {
  readonly id: string;
  readonly label: string;
  readonly name: string;
  readonly spec: string;
  readonly unitPrice: number;
  readonly sellerType?: 'vicitech' | 'partner';
  readonly partnerId?: string;
  readonly partnerName?: string;
}

export interface MarketCheckoutPayload {
  readonly id: string;
  readonly title: string;
  readonly price: number;
  readonly type: 'direct_buy' | 'preset_builder';
  readonly specs: { readonly [key: string]: string };
  readonly items: readonly MarketCheckoutItem[];
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const SPEC_LABEL_MAP: Readonly<Record<string, string>> = {
  cpu: 'Prosesor (CPU)',
  gpu: 'Kartu Grafis (GPU)',
  ram: 'Memori (RAM)',
  storage: 'Penyimpanan',
  psu: 'Power Supply (PSU)',
  tdp_watts: 'Estimasi Daya (TDP)',
  qc_protocol: 'Protokol IoT QC',
  battery_health: 'Kesehatan Baterai',
  grade: 'Grade Kondisi',
  target_segment: 'Segmen Pengguna',
  target_fps: 'Target Performa',
  motherboard: 'Motherboard',
  display: 'Layar',
  cooling: 'Sistem Pendingin',
  case: 'Casing',
  chassis: 'Casing / Sasis',
  warranty: 'Garansi',
  weight: 'Bobot',
  chipset: 'Chipset',
  camera: 'Kamera',
  charging: 'Pengisian Daya',
  connectivity: 'Konektivitas',
  socket: 'Soket',
  form_factor: 'Form Factor',
  vram: 'Memori Video (VRAM)',
  refresh_rate: 'Refresh Rate',
  battery_wh: 'Kapasitas Baterai (Wh)',
  storage_type: 'Tipe Penyimpanan',
  controller_condition: 'Kondisi Kontroler / Analog',
  firmware_status: 'Status Firmware / OS',
  dock_included: 'Dock / Kelengkapan',
  apu: 'APU / SoC',
  compatible_body: 'Kompatibilitas Bodi / Sistem',
  thread_standards: 'Standar Ulir (1/4"-20 / 3/8"-16)',
  rod_handle_integrity: 'Integritas Rod 15mm & Handle',
  structural_alignment: 'Keselarasan Struktural',
  material: 'Material Rangka',
  max_payload_kg: 'Beban Maksimal (Payload)',
  max_height_cm: 'Tinggi Maksimal',
  fluid_pan_tilt: 'Kehalusan Fluid Pan / Tilt',
  leg_lock_qr_condition: 'Kunci Kaki & Quick-Release Plate',
  head_mount: 'Mount / Bowl Head',
  screen_brightness: 'Layar & Kecerahan (nits)',
  hdmi_sdi_loop: 'Tes Port HDMI / SDI & Loop-Through',
  panel_pixel_check: 'Cek Dead-Pixel & Panel',
  power_npf_dc: 'Status Daya NP-F / DC',
  monitoring_tools: 'Tools Monitoring',
  sensor_mount: 'Sensor & Mount',
  thermal_recording: 'Uji Rekam & Termal',
  aperture_mount: 'Diafragma & Mount',
  optics_check: 'Kondisi Optik',
  af_aperture: 'Motor AF & Diafragma',
  payload_axis: 'Payload & Axis Motor',
  output_cri: 'Output & Akurasi Warna (CRI/TLCI)',
  data_source: 'Sumber Data',
};

const SPEC_LABEL_MAP_EN: Readonly<Record<string, string>> = {
  cpu: 'Processor (CPU)',
  gpu: 'Graphics (GPU)',
  ram: 'Memory (RAM)',
  storage: 'Storage',
  psu: 'Power Supply (PSU)',
  tdp_watts: 'Estimated TDP',
  qc_protocol: 'IoT QC Protocol',
  battery_health: 'Battery Health',
  grade: 'Condition Grade',
  target_segment: 'Target Segment',
  target_fps: 'Performance Target',
  motherboard: 'Motherboard',
  display: 'Display',
  cooling: 'Cooling System',
  case: 'Case',
  chassis: 'Chassis',
  warranty: 'Warranty',
  weight: 'Weight',
  chipset: 'Chipset',
  camera: 'Camera',
  charging: 'Charging',
  connectivity: 'Connectivity',
  socket: 'Socket',
  form_factor: 'Form Factor',
  vram: 'Video Memory (VRAM)',
  refresh_rate: 'Refresh Rate',
  battery_wh: 'Battery Capacity (Wh)',
  storage_type: 'Storage Type',
  controller_condition: 'Controller / Analog Condition',
  firmware_status: 'Firmware / OS Status',
  dock_included: 'Dock / Accessories',
  apu: 'APU / SoC',
  compatible_body: 'Compatible Body / System',
  thread_standards: 'Thread Standards',
  rod_handle_integrity: '15mm Rod & Handle Integrity',
  structural_alignment: 'Structural Alignment',
  material: 'Frame Material',
  max_payload_kg: 'Max Payload',
  max_height_cm: 'Max Height',
  fluid_pan_tilt: 'Fluid Pan / Tilt Smoothness',
  leg_lock_qr_condition: 'Leg Lock & Quick-Release Plate',
  head_mount: 'Head / Bowl Mount',
  screen_brightness: 'Screen & Brightness',
  hdmi_sdi_loop: 'HDMI / SDI & Loop-Through Test',
  panel_pixel_check: 'Dead-Pixel & Panel Check',
  power_npf_dc: 'NP-F / DC Power Status',
  monitoring_tools: 'Monitoring Tools',
  sensor_mount: 'Sensor & Mount',
  thermal_recording: 'Thermal & Recording Check',
  aperture_mount: 'Aperture & Mount',
  optics_check: 'Optics Clarity Check',
  af_aperture: 'AF Motor & Aperture Ring',
  payload_axis: 'Payload & Axis Motors',
  output_cri: 'Output & Color Accuracy',
  data_source: 'Data Source',
};

const HIDDEN_SPEC_KEYS = new Set([
  'gear_domain',
  'gear_subtype',
  'is_sample',
  'qc_telemetry_source',
  'live_esp32',
]);

const HIGHLIGHT_SPEC_PRIORITY: readonly string[] = [
  'compatible_body',
  'thread_standards',
  'rod_handle_integrity',
  'max_payload_kg',
  'max_height_cm',
  'fluid_pan_tilt',
  'screen_brightness',
  'hdmi_sdi_loop',
  'power_npf_dc',
  'sensor_mount',
  'aperture_mount',
  'payload_axis',
  'output_cri',
  'cpu',
  'gpu',
  'ram',
  'storage',
  'display',
  'battery_wh',
  'storage_type',
  'controller_condition',
  'firmware_status',
  'grade',
  'battery_health',
  'tdp_watts',
  'chipset',
  'psu',
];

const CATEGORY_SUMMARY_FALLBACKS: Readonly<Record<ProductCategory, string>> = {
  'pc-build':
    'Paket rakitan PC terkurasi lengkap dengan pengecekan stabilitas beban kerja dan dukungan Preset Builder ViciTech.',
  laptop:
    'Unit laptop teruji kesiapan baterai, termal, serta ekspansi memori dan penyimpanan oleh teknisi ViciTech.',
  smartphone:
    'Perangkat mobile tersertifikasi pengecekan layar, kesehatan baterai, pengisian daya, dan sanitasi data aman.',
  console:
    'Unit konsol gaming terkurasi dengan pengujian termal, port HDMI, media penyimpanan, dan akurasi kontroler bebas drift.',
  handheld:
    'Handheld PC portabel terverifikasi performa APU, kesehatan baterai Wh, layar, analog, serta status OS/firmware bersih.',
  component:
    'Komponen hardware terverifikasi kompatibilitas soket, daya TDP, dan performa benchmark ViciTech.',
  accessory:
    'Aksesori dan periferal penunjang produktivitas dengan standar pengecekan kelayakan fungsi ViciTech.',
};

export function isUuid(value: string): boolean {
  return UUID_REGEX.test(value.trim());
}

export function getProductHref(product: Pick<ProductRow, 'id' | 'slug'>): string {
  const identifier = product.slug.trim() || product.id.trim();
  return `/market/${encodeURIComponent(identifier)}`;
}

export function getCategoryLabel(category: ProductRow['category']): string {
  return PRODUCT_CATEGORY_LABELS[category] ?? category;
}

export function getSellerLabel(sellerType: ProductRow['seller_type']): string {
  return SELLER_TYPE_LABELS[sellerType] ?? sellerType;
}

export function getStockMeta(status: ProductRow['stock_status']): MarketStockMeta {
  switch (status) {
    case 'ready':
      return {
        label: 'Ready Stock · Siap Kirim',
        shortLabel: STOCK_STATUS_LABELS.ready,
        badgeClass: 'vt-badge-live',
        isAvailable: true,
      };
    case 'preorder':
      return {
        label: 'Pre-Order · Perakitan Terjadwal',
        shortLabel: STOCK_STATUS_LABELS.preorder,
        badgeClass: 'vt-badge-sample',
        isAvailable: true,
      };
    case 'sold_out':
      return {
        label: 'Stok Habis',
        shortLabel: STOCK_STATUS_LABELS.sold_out,
        badgeClass:
          'inline-flex items-center gap-1 rounded-md border border-status-danger/30 bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-status-danger',
        isAvailable: false,
      };
  }
}

export function getProductValidImages(
  product: Pick<ProductRow, 'images' | 'image_url' | 'gallery_urls'>,
): readonly string[] {
  return resolveProductImages(product);
}

export function getProductPrimaryImage(
  product: Pick<ProductRow, 'images' | 'image_url' | 'gallery_urls'>,
): string | null {
  const images = getProductValidImages(product);
  return images[0] ?? null;
}

export function isOptimizedImageSrc(src: string): boolean {
  const trimmed = src.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) return !trimmed.startsWith('//');
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' && parsed.hostname.toLowerCase().endsWith('.supabase.co');
  } catch {
    return false;
  }
}

const QC_SERIAL_PATTERN = /^VICI-[A-Z]{3}-\d{4}-\d{4}$/;

export function getProductTrustBadge(product: ProductRow): MarketTrustBadge {
  const entries = parseProductSpecs(product.specs);
  const specMap = new Map(
    entries.map((entry) => [entry.key.trim().toLowerCase(), entry.value.trim()]),
  );

  const telemetrySource = (specMap.get('qc_telemetry_source') ?? '').toLowerCase();
  const dataSource = (specMap.get('data_source') ?? '').toLowerCase();
  const liveFlag = (specMap.get('live_esp32') ?? '').toLowerCase();
  const qcSerial = (specMap.get('qc_serial') ?? '').toUpperCase();

  if (
    telemetrySource === 'esp32' ||
    liveFlag === 'true' ||
    QC_SERIAL_PATTERN.test(qcSerial)
  ) {
    return { label: 'Live ESP32 QC', tone: 'live', hasVerifiedQc: true };
  }

  if (dataSource === 'sample' || product.id.startsWith('sample-cam-')) {
    return {
      label: telemetrySource === 'simulated' ? 'Sample · Simulated QC' : 'Sample',
      tone: 'sample',
      hasVerifiedQc: true,
    };
  }

  if (telemetrySource === 'simulated') {
    return { label: 'Simulated / Demo', tone: 'simulated', hasVerifiedQc: true };
  }

  const gradeValue = specMap.get('grade');
  if (gradeValue) {
    return { label: gradeValue, tone: 'neutral', hasVerifiedQc: true };
  }

  const qcProtocol = specMap.get('qc_protocol');
  if (qcProtocol) {
    return { label: 'Standar QC 15-Titik', tone: 'neutral', hasVerifiedQc: true };
  }

  if (product.seller_type === 'vicitech') {
    return { label: 'Kurasi ViciTech', tone: 'neutral', hasVerifiedQc: false };
  }

  return { label: 'Mitra Terverifikasi', tone: 'neutral', hasVerifiedQc: false };
}

export function formatSpecLabel(rawKey: string, language: 'id' | 'en' = 'id'): string {
  const normalized = rawKey.trim().toLowerCase();
  const known = language === 'en' ? SPEC_LABEL_MAP_EN[normalized] : SPEC_LABEL_MAP[normalized];
  if (known) return known;

  const words = rawKey
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  if (words.length === 0) return language === 'en' ? 'Specification' : 'Spesifikasi';
  return words
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
}

export function formatSpecValue(rawKey: string, rawValue: string): string {
  const trimmed = rawValue.trim();
  const lowerKey = rawKey.trim().toLowerCase();

  if (trimmed === 'true') return 'Ya';
  if (trimmed === 'false') return 'Tidak';
  if (lowerKey === 'tdp_watts' && /^\d+(?:\.\d+)?$/.test(trimmed)) {
    return `${trimmed} W`;
  }
  if (lowerKey === 'battery_wh' && /^\d+(?:\.\d+)?$/.test(trimmed)) {
    return `${trimmed} Wh`;
  }
  return trimmed;
}

export function getFormattedProductMetadata(
  product: Pick<ProductRow, 'metadata'>,
  language: 'id' | 'en' = 'id',
): readonly MarketSpecItem[] {
  const entries = parseProductSpecs(product.metadata);
  return entries
    .filter((entry) => !HIDDEN_SPEC_KEYS.has(entry.key.trim().toLowerCase()))
    .map((entry) => ({
      id: `meta-${entry.id}`,
      key: entry.key.trim(),
      label: formatSpecLabel(entry.key, language),
      value: formatSpecValue(entry.key, entry.value),
    }))
    .filter((item) => item.value.length > 0);
}

export function getFormattedProductSpecs(
  product: Pick<ProductRow, 'specs'>,
  language: 'id' | 'en' = 'id',
): readonly MarketSpecItem[] {
  const entries = parseProductSpecs(product.specs);
  return entries
    .filter((entry) => !HIDDEN_SPEC_KEYS.has(entry.key.trim().toLowerCase()))
    .map((entry) => ({
      id: entry.id,
      key: entry.key.trim(),
      label: formatSpecLabel(entry.key, language),
      value: formatSpecValue(entry.key, entry.value),
    }))
    .filter((item) => item.value.length > 0);
}

export function getHighlightSpecs(
  product: Pick<ProductRow, 'specs' | 'metadata'>,
  maxItems = 3,
  language: 'id' | 'en' = 'id',
): readonly MarketSpecItem[] {
  const specItems = getFormattedProductSpecs(product, language);
  const metaItems = getFormattedProductMetadata(product, language);
  const seenKeys = new Set(specItems.map((item) => item.key.toLowerCase()));
  const all = [
    ...specItems,
    ...metaItems.filter((item) => !seenKeys.has(item.key.toLowerCase())),
  ];
  if (all.length === 0 || maxItems <= 0) return [];

  const picked: MarketSpecItem[] = [];
  const usedIds = new Set<string>();

  for (const priorityKey of HIGHLIGHT_SPEC_PRIORITY) {
    const match = all.find((item) => item.key.toLowerCase() === priorityKey);
    if (match && !usedIds.has(match.id)) {
      picked.push(match);
      usedIds.add(match.id);
      if (picked.length >= maxItems) return picked;
    }
  }

  for (const item of all) {
    if (!usedIds.has(item.id)) {
      picked.push(item);
      usedIds.add(item.id);
      if (picked.length >= maxItems) break;
    }
  }

  return picked;
}

export function getProductSummary(product: ProductRow): string {
  const desc = product.description.trim();
  if (!desc) {
    return CATEGORY_SUMMARY_FALLBACKS[product.category];
  }
  if (desc.length <= 180) return desc;

  const clipped = desc.slice(0, 177);
  const lastSpace = clipped.lastIndexOf(' ');
  const prefix = lastSpace > 110 ? clipped.slice(0, lastSpace) : clipped;
  return `${prefix}…`;
}

export function canOpenInPresetBuilder(
  product: Pick<ProductRow, 'category' | 'is_preset'>,
): boolean {
  return product.is_preset || product.category === 'pc-build' || product.category === 'component';
}

export function canSimulateTradeIn(product: Pick<ProductRow, 'category'>): boolean {
  return (
    product.category === 'pc-build' ||
    product.category === 'laptop' ||
    product.category === 'smartphone'
  );
}

export function rankRecommendedProducts(
  currentProduct: ProductRow,
  sameCategoryRows: readonly ProductRow[],
  fallbackRows: readonly ProductRow[],
  limit = 8,
): { readonly items: readonly ProductRow[]; readonly hasSameCategory: boolean } {
  const targetPrice = Number(currentProduct.price) || 0;
  const seen = new Set<string>([currentProduct.id]);

  const uniqueSame = sameCategoryRows.filter((row) => {
    if (seen.has(row.id)) return false;
    seen.add(row.id);
    return true;
  });

  const sortedSame = [...uniqueSame].sort((a, b) => {
    const aOut = a.stock_status === 'sold_out' ? 1 : 0;
    const bOut = b.stock_status === 'sold_out' ? 1 : 0;
    if (aOut !== bOut) return aOut - bOut;

    const aDiff = Math.abs((Number(a.price) || 0) - targetPrice);
    const bDiff = Math.abs((Number(b.price) || 0) - targetPrice);
    if (aDiff !== bDiff) return aDiff - bDiff;

    return b.created_at.localeCompare(a.created_at);
  });

  const uniqueFallback = fallbackRows.filter((row) => {
    if (seen.has(row.id)) return false;
    seen.add(row.id);
    return true;
  });

  const sortedFallback = [...uniqueFallback].sort((a, b) => {
    const aOut = a.stock_status === 'sold_out' ? 1 : 0;
    const bOut = b.stock_status === 'sold_out' ? 1 : 0;
    if (aOut !== bOut) return aOut - bOut;

    return b.created_at.localeCompare(a.created_at);
  });

  const combined = [...sortedSame, ...sortedFallback].slice(0, Math.max(0, limit));
  return {
    items: combined,
    hasSameCategory: sortedSame.length > 0,
  };
}

export function buildCheckoutPayloadFromProduct(product: ProductRow): MarketCheckoutPayload {
  const formattedSpecs = getFormattedProductSpecs(product);
  const specsRecord: { [key: string]: string } = {};
  for (const item of formattedSpecs) {
    specsRecord[item.label] = item.value;
  }

  const presetItems = parsePresetComponents(product.preset_components);
  const highlightSummary = formattedSpecs
    .slice(0, 3)
    .map((item) => `${item.label}: ${item.value}`)
    .join(' · ');
  const fallbackSpec =
    highlightSummary ||
    presetItems
      .slice(0, 3)
      .map((entry) => `${entry.slot}: ${entry.name}`)
      .join(' · ');

  const unitPrice = Number(product.price) || 0;
  const partnerAttribution = extractPartnerAttribution(product);

  return {
    id: product.id,
    title: product.title,
    price: unitPrice,
    type: 'direct_buy',
    specs: specsRecord,
    items: [
      {
        id: product.id,
        label: getCategoryLabel(product.category),
        name: product.title,
        spec: fallbackSpec,
        unitPrice,
        ...(partnerAttribution.isPartnerListing
          ? {
              sellerType: 'partner' as const,
              ...(partnerAttribution.partnerId ? { partnerId: partnerAttribution.partnerId } : {}),
              ...(partnerAttribution.partnerName
                ? { partnerName: partnerAttribution.partnerName }
                : {}),
            }
          : { sellerType: 'vicitech' as const }),
      },
    ],
  };
}
