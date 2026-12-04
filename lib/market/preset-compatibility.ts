import {
  formatIdr,
  parsePresetComponents,
  parseProductSpecs,
} from '@/lib/admin/products-validation';
import type { ProductRow, ProductSpecEntry } from '@/lib/admin/products-validation';
import { getCameraProductionQcCheckpoints } from '@/lib/market/camera-production';
import { getProductTrustBadge } from '@/lib/market/product-presenter';
import { extractPartnerAttribution } from '@/lib/partners/partner-commerce';
import type { ServicePresetOption } from '@/lib/services/service-preset-brief';

// ── Types ──

export type MarketSellerFilter = 'all' | 'official' | 'partner';
export type PresetMatchConfidence = 'exact' | 'universal' | 'incompatible';

export interface ProductPresetMatchResult {
  readonly compatible: boolean;
  readonly confidence: PresetMatchConfidence;
  readonly badgeId: string;
  readonly badgeEn: string;
  readonly reasonId: string;
  readonly reasonEn: string;
}

export interface ConciseMarketNote {
  readonly id: string;
  readonly label: string;
  readonly value: string;
}

// ── Socket & Memory Token Extraction ──

const SOCKET_ORDER = ['AM5', 'AM4', 'LGA1851', 'LGA1700', 'LGA1200'] as const;

const AM5_HINT_REGEX =
  /\b(am5|b650|b850|x670|x870|7500f|7600x?|7700x?|7800x3d|7900x?|7950x(?:3d)?|9600x?|9700x?|9800x3d|9900x?|9950x(?:3d)?)\b/i;
const AM4_HINT_REGEX =
  /\b(am4|b450|b550|a520|x570|3600|5500|5600x?|5600g|5700x(?:3d)?|5800x(?:3d)?|5900x?|5950x?)\b/i;
const LGA1851_HINT_REGEX = /\b(lga\s*1851|z890|b860|ultra\s*[579]|core ultra)\b/i;
const LGA1700_HINT_REGEX =
  /\b(lga\s*1700|b660|b760|h610|z690|z790|12100|12400f?|12600k?f?|12700k?f?|12900k?f?|13100|13400f?|13600k?f?|13700k?f?|13900k?f?|14100|14400f?|14600k?f?|14700k?f?|14900k?f?)\b/i;
const LGA1200_HINT_REGEX = /\b(lga\s*1200|b460|b560|h510|z490|z590|10400|10600|11400|11600|11700|11900)\b/i;

function extractSockets(rawText: string): readonly string[] {
  const found = new Set<string>();
  if (AM5_HINT_REGEX.test(rawText)) found.add('AM5');
  if (AM4_HINT_REGEX.test(rawText)) found.add('AM4');
  if (LGA1851_HINT_REGEX.test(rawText)) found.add('LGA1851');
  if (LGA1700_HINT_REGEX.test(rawText)) found.add('LGA1700');
  if (LGA1200_HINT_REGEX.test(rawText)) found.add('LGA1200');
  return SOCKET_ORDER.filter((token) => found.has(token));
}

function extractMemoryTokens(rawText: string): readonly string[] {
  const found = new Set<string>();
  if (/\bddr5\b/i.test(rawText)) found.add('DDR5');
  if (/\bddr4\b/i.test(rawText)) found.add('DDR4');
  // AM5 exclusively uses DDR5 when memory generation is not stated explicitly
  if (found.size === 0 && AM5_HINT_REGEX.test(rawText) && !AM4_HINT_REGEX.test(rawText)) {
    found.add('DDR5');
  }
  return ['DDR5', 'DDR4'].filter((token) => found.has(token));
}

function buildProductSearchableText(product: ProductRow): string {
  const specs = parseProductSpecs(product.specs);
  const specChunks = specs.map((entry) => `${entry.key} ${entry.value}`);
  const metaChunks =
    product.metadata && typeof product.metadata === 'object' && !Array.isArray(product.metadata)
      ? Object.entries(product.metadata).map(([k, v]) => `${k} ${String(v ?? '')}`)
      : [];
  const presetChunks = parsePresetComponents(product.preset_components).map(
    (entry) => `${entry.slot} ${entry.name}`,
  );
  return [
    product.title,
    product.description,
    ...specChunks,
    ...metaChunks,
    ...presetChunks,
  ]
    .join(' ')
    .trim();
}

function normalizeSpecValue(
  specs: readonly ProductSpecEntry[],
  metadata: Record<string, unknown>,
  keys: readonly string[],
): string {
  for (const key of keys) {
    const lowerKey = key.toLowerCase();
    for (const entry of specs) {
      if (entry.key.toLowerCase() === lowerKey && entry.value.trim()) {
        return entry.value.trim();
      }
    }
    const fromMeta = metadata[key];
    if (typeof fromMeta === 'string' && fromMeta.trim()) {
      return fromMeta.trim();
    }
    if (typeof fromMeta === 'number' && Number.isFinite(fromMeta)) {
      return String(fromMeta);
    }
  }
  return '';
}

// ── Preset Compatibility Matching ──

export function evaluateProductPresetCompatibility(
  product: ProductRow,
  preset: ServicePresetOption,
): ProductPresetMatchResult {
  const presetText = `${preset.name} ${preset.role} ${preset.partsLines.join(' ')}`;
  const productText = buildProductSearchableText(product);

  const presetSockets = extractSockets(presetText);
  const productSockets = extractSockets(productText);
  const overlappingSockets = productSockets.filter((s) => presetSockets.includes(s));

  if (presetSockets.length > 0 && productSockets.length > 0 && overlappingSockets.length === 0) {
    return {
      compatible: false,
      confidence: 'incompatible',
      badgeId: 'Beda Soket',
      badgeEn: 'Socket Mismatch',
      reasonId: `Soket ${productSockets.join('/')} tidak cocok dengan preset ${presetSockets.join('/')}.`,
      reasonEn: `${productSockets.join('/')} socket does not match your ${presetSockets.join('/')} preset.`,
    };
  }

  const presetMemory = extractMemoryTokens(presetText);
  const productMemory = extractMemoryTokens(productText);
  const overlappingMemory = productMemory.filter((m) => presetMemory.includes(m));

  if (presetMemory.length > 0 && productMemory.length > 0 && overlappingMemory.length === 0) {
    return {
      compatible: false,
      confidence: 'incompatible',
      badgeId: 'Beda DDR',
      badgeEn: 'Memory Mismatch',
      reasonId: `Standar memori ${productMemory.join('/')} berbeda dari preset ${presetMemory.join('/')}.`,
      reasonEn: `${productMemory.join('/')} memory differs from your ${presetMemory.join('/')} preset.`,
    };
  }

  if (overlappingSockets.length > 0) {
    const token = overlappingSockets[0]!;
    return {
      compatible: true,
      confidence: 'exact',
      badgeId: `Cocok ${token}`,
      badgeEn: `${token} Match`,
      reasonId: `Soket ${token} selaras dengan komponen preset "${preset.name}".`,
      reasonEn: `${token} socket aligns with your "${preset.name}" preset.`,
    };
  }

  if (overlappingMemory.length > 0) {
    const token = overlappingMemory[0]!;
    return {
      compatible: true,
      confidence: 'exact',
      badgeId: `Cocok ${token}`,
      badgeEn: `${token} Match`,
      reasonId: `Standar memori ${token} selaras dengan preset "${preset.name}".`,
      reasonEn: `${token} memory matches your "${preset.name}" preset.`,
    };
  }

  if (product.category === 'component' || product.category === 'accessory') {
    return {
      compatible: true,
      confidence: 'universal',
      badgeId: 'Cocok Universal',
      badgeEn: 'Universal Fit',
      reasonId:
        product.category === 'component'
          ? 'Komponen universal (PCIe/M.2/ATX) tanpa konflik soket atau DDR dengan preset.'
          : 'Aksesori & periferal siap dipakai bersama setup preset Anda.',
      reasonEn:
        product.category === 'component'
          ? 'Universal PCIe/M.2/ATX component with no socket or DDR conflict against your preset.'
          : 'Accessory / peripheral fits directly with your preset setup.',
    };
  }

  if (product.category === 'pc-build') {
    return {
      compatible: true,
      confidence: 'universal',
      badgeId: 'Alternatif Rig',
      badgeEn: 'Rig Alternative',
      reasonId: `Unit rakitan siap kirim yang sekelas sebagai pembanding preset "${preset.name}".`,
      reasonEn: `Ready-to-ship build comparable to your "${preset.name}" preset.`,
    };
  }

  const lowerPreset = presetText.toLowerCase();
  const categoryAliases: Readonly<Record<string, readonly string[]>> = {
    laptop: ['laptop', 'notebook', 'ultrabook', 'macbook'],
    smartphone: ['smartphone', 'phone', 'hp', 'iphone', 'android'],
    console: ['console', 'ps5', 'xbox', 'switch', 'playstation'],
    handheld: ['handheld', 'rog ally', 'steam deck', 'legion go'],
  };
  const aliases = categoryAliases[product.category] ?? [];
  const matchesStandaloneCategory = aliases.some((alias) => lowerPreset.includes(alias));

  if (matchesStandaloneCategory) {
    return {
      compatible: true,
      confidence: 'exact',
      badgeId: 'Sesuai Kategori',
      badgeEn: 'Category Fit',
      reasonId: `Sesuai dengan platform ${product.category} pada preset "${preset.name}".`,
      reasonEn: `Matches the ${product.category} platform referenced in "${preset.name}".`,
    };
  }

  return {
    compatible: false,
    confidence: 'incompatible',
    badgeId: 'Unit Terpisah',
    badgeEn: 'Standalone Unit',
    reasonId: `Kategori ${product.category} berdiri sendiri di luar kompatibilitas komponen desktop preset.`,
    reasonEn: `Standalone ${product.category} unit outside desktop component matching.`,
  };
}

// ── Product Compatibility & QC Highlights ──

export function extractCompatibilityNotes(
  product: ProductRow,
  isEnglish: boolean,
): readonly ConciseMarketNote[] {
  const specs = parseProductSpecs(product.specs);
  const metadata =
    product.metadata && typeof product.metadata === 'object' && !Array.isArray(product.metadata)
      ? (product.metadata as Record<string, unknown>)
      : {};
  const searchable = buildProductSearchableText(product);
  const notes: ConciseMarketNote[] = [];

  const explicitSocket = normalizeSpecValue(specs, metadata, ['socket', 'soket', 'platform']);
  const detectedSockets = extractSockets(searchable);
  const socketValue = explicitSocket || detectedSockets.join(' / ');
  if (socketValue) {
    notes.push({
      id: 'socket',
      label: isEnglish ? 'Platform / Socket' : 'Platform / Soket',
      value: socketValue,
    });
  }

  const explicitRam = normalizeSpecValue(specs, metadata, ['ram', 'memory', 'ddr']);
  const detectedMemory = extractMemoryTokens(searchable);
  const memoryHint = explicitRam || detectedMemory.join(' / ');
  if (memoryHint && (detectedMemory.length > 0 || /ddr\d/i.test(memoryHint))) {
    notes.push({
      id: 'memory',
      label: isEnglish ? 'Memory Standard' : 'Standar Memori',
      value: memoryHint,
    });
  }

  const psuOrTdp = normalizeSpecValue(specs, metadata, ['psu', 'tdp_watts', 'wattage', 'charging']);
  if (psuOrTdp) {
    notes.push({
      id: 'power',
      label: isEnglish ? 'Power / PSU Requirement' : 'Kebutuhan Daya / PSU',
      value: psuOrTdp,
    });
  }

  const mountOrBody = normalizeSpecValue(specs, metadata, [
    'compatible_body',
    'form_factor',
    'connectivity',
    'interface',
    'mount',
    'chassis',
  ]);
  if (mountOrBody) {
    notes.push({
      id: 'interface',
      label: isEnglish ? 'Fitment / Interface' : 'Kecocokan / Antarmuka',
      value: mountOrBody,
    });
  }

  if (notes.length === 0) {
    const fallbackValue =
      product.category === 'pc-build'
        ? isEnglish
          ? 'Complete desktop rig with standard HDMI/DP display & AC power ready'
          : 'Unit rakitan lengkap siap pakai dengan output display HDMI/DP standar'
        : product.category === 'component'
          ? isEnglish
            ? 'Verify case clearance, motherboard slot, and PSU headroom in Toolkit'
            : 'Cek ruang casing, slot motherboard, dan headroom PSU via Toolkit'
          : isEnglish
            ? 'Standalone unit ready for immediate use without extra desktop parts'
            : 'Perangkat mandiri siap digunakan tanpa ketergantungan komponen PC lain';

    notes.push({
      id: 'general-fit',
      label: isEnglish ? 'Compatibility Scope' : 'Cakupan Kompatibilitas',
      value: fallbackValue,
    });
  }

  return notes.slice(0, 4);
}

export function extractConciseQcHighlights(
  product: ProductRow,
  isEnglish: boolean,
): readonly ConciseMarketNote[] {
  const specs = parseProductSpecs(product.specs);
  const metadata =
    product.metadata && typeof product.metadata === 'object' && !Array.isArray(product.metadata)
      ? (product.metadata as Record<string, unknown>)
      : {};
  const trustBadge = getProductTrustBadge(product);
  const partnerAttribution = extractPartnerAttribution(product);
  const cameraCheckpoints = getCameraProductionQcCheckpoints(product, isEnglish ? 'en' : 'id');

  const highlights: ConciseMarketNote[] = [
    {
      id: 'qc-status',
      label: isEnglish ? 'Verification Status' : 'Status Verifikasi',
      value: trustBadge.label,
    },
  ];

  const conditionValue =
    partnerAttribution.conditionGrade ||
    normalizeSpecValue(specs, metadata, ['grade', 'condition', 'condition_grade', 'kondisi']) ||
    (isEnglish ? 'Curated Ready Unit' : 'Unit Terkurasi Siap Pakai');
  highlights.push({
    id: 'condition',
    label: isEnglish ? 'Unit Condition' : 'Kondisi Unit',
    value: conditionValue,
  });

  if (cameraCheckpoints.length > 0) {
    const firstCheckpoint = cameraCheckpoints[0]!;
    highlights.push({
      id: 'camera-qc',
      label: firstCheckpoint.label,
      value: firstCheckpoint.value,
    });
  } else {
    const batteryOrThermal = normalizeSpecValue(specs, metadata, [
      'battery_health',
      'qc_protocol',
      'tdp_watts',
      'cooling',
    ]);
    highlights.push({
      id: 'thermal-bench',
      label: isEnglish ? 'Thermal & Stress Check' : 'Uji Termal & Beban',
      value:
        batteryOrThermal ||
        (isEnglish ? '15-Point Thermal & Burn-In Passed' : 'Lolos 15-Titik Termal & Burn-In'),
    });
  }

  const warrantyValue = normalizeSpecValue(specs, metadata, ['warranty', 'garansi']);
  highlights.push({
    id: 'warranty',
    label: isEnglish ? 'Warranty & Serial' : 'Garansi & Serial',
    value:
      warrantyValue ||
      (isEnglish ? 'ViciTech Digital Serial Protected' : 'Terdaftar Serial Digital IoT QC'),
  });

  return highlights.slice(0, 4);
}

// ── Inquiry Brief Helper ──

export function buildMarketInquiryBrief(
  product: ProductRow,
  partnerName?: string,
  isEnglish = false,
): string {
  const cleanPartner = partnerName?.trim();
  const formattedPrice = formatIdr(product.price);
  if (isEnglish) {
    return cleanPartner
      ? `Hi ${cleanPartner} / ViciTech Team, I would like to ask about "${product.title}" (${formattedPrice}). Is the unit stock & latest QC report ready?`
      : `Hi ViciTech Team, I would like to ask about "${product.title}" (${formattedPrice}). Could you share unit availability & QC check details?`;
  }
  return cleanPartner
    ? `Halo Tim ${cleanPartner} / ViciTech, saya ingin menanyakan produk "${product.title}" (${formattedPrice}). Apakah stok & laporan QC terbarunya siap?`
    : `Halo Tim ViciTech, saya ingin menanyakan ketersediaan serta detail QC untuk "${product.title}" (${formattedPrice}).`;
}
