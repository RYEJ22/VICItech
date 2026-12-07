'use client';

import Link from 'next/link';
import {
  AlertCircle,
  ArrowUpDown,
  BadgeCheck,
  Camera,
  Cpu,
  Layers,
  RotateCcw,
  Search,
  ShieldCheck,
  ShoppingCart,
  Sliders,
  Store,
  Wrench,
  X,
} from 'lucide-react';
import { useEffect, useId, useMemo, useState } from 'react';
import type { ReactElement } from 'react';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { LiveCableConnector } from '@/components/ui/LiveCableConnector';
import { PixelArtArtwork } from '@/components/ui/PixelArtArtwork';
import { PixelGearAccent } from '@/components/ui/PixelGearAccent';
import { ToggleSwitch } from '@/components/ui/ToggleSwitch';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { useCheckout } from '@/context/CheckoutContext';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import {
  isProductCategory,
  PRODUCT_CATEGORIES,
  PRODUCT_CATEGORY_LABELS,
} from '@/lib/admin/products-validation';
import type {
  ProductCategory,
  ProductRow,
  ProductStockStatus,
} from '@/lib/admin/products-validation';
import {
  CAMERA_PRODUCTION_CATEGORY_ID,
  CAMERA_PRODUCTION_SUBTYPES,
  getCameraSubtypeLabel,
  isCameraProductionProduct,
  isSampleCatalogProduct,
  resolveCameraProductionSubtype,
  SAMPLE_CAMERA_PRODUCTION_PRODUCTS,
  type CameraProductionSubtype,
} from '@/lib/market/camera-production';
import {
  evaluateProductPresetCompatibility,
  type MarketSellerFilter,
  type ProductPresetMatchResult,
} from '@/lib/market/preset-compatibility';
import { getProductTrustBadge } from '@/lib/market/product-presenter';
import {
  PARTNER_LISTINGS_STORAGE_KEY,
  PARTNER_LISTINGS_UPDATED_EVENT,
  extractPartnerAttribution,
  getCombinedPartnerListings,
  partnerListingToProductRow,
} from '@/lib/partners/partner-commerce';
import {
  loadAvailableServicePresets,
  type ServicePresetOption,
} from '@/lib/services/service-preset-brief';
import { MarketDatasheetModal } from './market-datasheet-modal';
import { MarketProductCard } from './market-product-card';

type SortOption = 'newest' | 'price_asc' | 'price_desc';
type StorefrontCategoryFilter = 'all' | ProductCategory | typeof CAMERA_PRODUCTION_CATEGORY_ID;

function isStorefrontCategoryFilter(value: string): value is StorefrontCategoryFilter {
  return (
    value === 'all' ||
    value === CAMERA_PRODUCTION_CATEGORY_ID ||
    isProductCategory(value)
  );
}

const EN_CATEGORY_LABELS: Readonly<Record<ProductCategory, string>> = {
  'pc-build': 'PC Build',
  laptop: 'Laptop',
  smartphone: 'Smartphone',
  console: 'Consoles',
  handheld: 'Handhelds',
  component: 'Components',
  accessory: 'Accessories',
};

interface MarketStorefrontProps {
  readonly initialProducts: readonly ProductRow[];
  readonly initialCategory?: string;
  readonly initialError?: string | null;
  readonly onOpenLibrary?: () => void;
  readonly onOpenBuilder?: () => void;
}

const STOCK_FILTER_OPTIONS: readonly {
  readonly id: 'all' | ProductStockStatus;
  readonly label: string;
}[] = [
  { id: 'all', label: 'Semua Stok' },
  { id: 'ready', label: 'Ready Stock' },
  { id: 'preorder', label: 'Pre-Order' },
];

export function MarketStorefront({
  initialProducts,
  initialCategory = 'all',
  initialError = null,
  onOpenLibrary,
  onOpenBuilder,
}: MarketStorefrontProps): ReactElement {
  const { t, language, isEnglish } = useLanguage();
  const m = t.routes.market;
  const [selectedCategory, setSelectedCategory] = useState<StorefrontCategoryFilter>(() =>
    isStorefrontCategoryFilter(initialCategory) ? initialCategory : 'all',
  );
  const [selectedCameraSubtype, setSelectedCameraSubtype] = useState<'all' | CameraProductionSubtype>('all');
  const [datasheetProduct, setDatasheetProduct] = useState<ProductRow | null>(null);
  const [stockFilter, setStockFilter] = useState<'all' | ProductStockStatus>('all');
  const [sellerFilter, setSellerFilter] = useState<MarketSellerFilter>('all');
  const [iotQcOnly, setIotQcOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const [query, setQuery] = useState('');
  const [partnerProducts, setPartnerProducts] = useState<readonly ProductRow[]>([]);
  const [savedPresets, setSavedPresets] = useState<readonly ServicePresetOption[]>([]);
  const [selectedPresetId, setSelectedPresetId] = useState('');
  const debouncedQuery = useDebouncedValue(query, 250);

  const { totalCartItems, totalCartPrice, openCart, triggerCartCheckout } = useCheckout();

  const searchInputId = useId();
  const sortSelectId = useId();
  const presetSelectId = useId();

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const qParam = params.get('q');
    const sellerParam = params.get('seller');
    const qcParam = params.get('qc');
    if (qParam && qParam.trim()) {
      setQuery(qParam.trim());
    }
    if (sellerParam === 'official' || sellerParam === 'partner') {
      setSellerFilter(sellerParam);
    }
    if (qcParam === '1' || qcParam === 'true') {
      setIotQcOnly(true);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void loadAvailableServicePresets().then((presets) => {
      if (active) {
        setSavedPresets(presets);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const syncPartnerListings = () => {
      setPartnerProducts(getCombinedPartnerListings().map(partnerListingToProductRow));
    };
    syncPartnerListings();

    const handleStorage = (event: StorageEvent) => {
      if (event.key === PARTNER_LISTINGS_STORAGE_KEY) {
        syncPartnerListings();
      }
    };

    window.addEventListener(PARTNER_LISTINGS_UPDATED_EVENT, syncPartnerListings);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(PARTNER_LISTINGS_UPDATED_EVENT, syncPartnerListings);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  useEffect(() => {
    if (isStorefrontCategoryFilter(initialCategory)) {
      setSelectedCategory(initialCategory);
    }
  }, [initialCategory]);

  useEffect(() => {
    if (selectedCategory !== CAMERA_PRODUCTION_CATEGORY_ID) {
      setSelectedCameraSubtype('all');
    }
  }, [selectedCategory]);

  const catalogProducts = useMemo(() => {
    const hasLiveCameraGear = initialProducts.some((item) => isCameraProductionProduct(item));
    const baseProducts = hasLiveCameraGear
      ? initialProducts
      : [...initialProducts, ...SAMPLE_CAMERA_PRODUCTION_PRODUCTS];
    if (partnerProducts.length === 0) return baseProducts;
    const seenIds = new Set(baseProducts.map((item) => item.id));
    const uniquePartnerProducts = partnerProducts.filter((item) => !seenIds.has(item.id));
    return [...uniquePartnerProducts, ...baseProducts];
  }, [initialProducts, partnerProducts]);

  const categoryCounts = useMemo(() => {
    const counts: Record<ProductCategory | typeof CAMERA_PRODUCTION_CATEGORY_ID, number> = {
      'pc-build': 0,
      laptop: 0,
      smartphone: 0,
      console: 0,
      handheld: 0,
      [CAMERA_PRODUCTION_CATEGORY_ID]: 0,
      component: 0,
      accessory: 0,
    };
    for (const item of catalogProducts) {
      if (isCameraProductionProduct(item)) {
        counts[CAMERA_PRODUCTION_CATEGORY_ID] += 1;
        if (!isSampleCatalogProduct(item)) {
          counts[item.category] = (counts[item.category] ?? 0) + 1;
        }
      } else {
        counts[item.category] = (counts[item.category] ?? 0) + 1;
      }
    }
    return counts;
  }, [catalogProducts]);

  const cameraSubtypeCounts = useMemo(() => {
    const counts: Record<CameraProductionSubtype, number> = {
      camera: 0,
      lens: 0,
      gimbal: 0,
      lighting: 0,
      'camera-rig': 0,
      'tripod-fluid-head': 0,
      'field-monitor': 0,
    };
    for (const item of catalogProducts) {
      const subtype = resolveCameraProductionSubtype(item);
      if (subtype) {
        counts[subtype] += 1;
      }
    }
    return counts;
  }, [catalogProducts]);

  const sellerCounts = useMemo(() => {
    let official = 0;
    let partner = 0;
    for (const item of catalogProducts) {
      if (extractPartnerAttribution(item).isPartnerListing) {
        partner += 1;
      } else {
        official += 1;
      }
    }
    return {
      all: catalogProducts.length,
      official,
      partner,
    };
  }, [catalogProducts]);

  const activePreset = useMemo(
    () => savedPresets.find((preset) => preset.id === selectedPresetId) ?? null,
    [savedPresets, selectedPresetId],
  );

  const presetMatchMap = useMemo(() => {
    const map = new Map<string, ProductPresetMatchResult>();
    if (!activePreset) return map;
    for (const item of catalogProducts) {
      map.set(item.id, evaluateProductPresetCompatibility(item, activePreset));
    }
    return map;
  }, [activePreset, catalogProducts]);

  const presetMatchCount = useMemo(() => {
    if (!activePreset) return 0;
    let count = 0;
    for (const match of presetMatchMap.values()) {
      if (match.compatible) count += 1;
    }
    return count;
  }, [activePreset, presetMatchMap]);

  const filteredProducts = useMemo(() => {
    const normalizedQuery = debouncedQuery.trim().toLowerCase();

    const filtered = catalogProducts.filter((product) => {
      const isCamProd = isCameraProductionProduct(product);
      const isSample = isSampleCatalogProduct(product);

      if (selectedCategory === CAMERA_PRODUCTION_CATEGORY_ID) {
        if (!isCamProd) return false;
        if (
          selectedCameraSubtype !== 'all' &&
          resolveCameraProductionSubtype(product) !== selectedCameraSubtype
        ) {
          return false;
        }
      } else if (selectedCategory !== 'all') {
        if (isSample && isCamProd) return false;
        if (product.category !== selectedCategory) return false;
      }

      if (sellerFilter === 'official' && extractPartnerAttribution(product).isPartnerListing) {
        return false;
      }
      if (sellerFilter === 'partner' && !extractPartnerAttribution(product).isPartnerListing) {
        return false;
      }

      if (activePreset && !presetMatchMap.get(product.id)?.compatible) {
        return false;
      }

      if (stockFilter !== 'all' && product.stock_status !== stockFilter) return false;
      if (iotQcOnly && !getProductTrustBadge(product).hasVerifiedQc) return false;
      if (!normalizedQuery) return true;

      const specsValues =
        product.specs && typeof product.specs === 'object' && !Array.isArray(product.specs)
          ? Object.values(product.specs).map(String).join(' ')
          : '';
      const metadataValues =
        product.metadata && typeof product.metadata === 'object' && !Array.isArray(product.metadata)
          ? Object.values(product.metadata).map(String).join(' ')
          : '';
      const partnerMeta = extractPartnerAttribution(product);
      const subtype = resolveCameraProductionSubtype(product);
      const subtypeText = subtype
        ? `${getCameraSubtypeLabel(subtype, 'id')} ${getCameraSubtypeLabel(subtype, 'en')}`
        : '';
      const haystack = `${product.title} ${product.description} ${partnerMeta.partnerName} ${PRODUCT_CATEGORY_LABELS[product.category]} ${isCamProd ? 'kamera produksi camera production' : ''} ${subtypeText} ${specsValues} ${metadataValues}`.toLowerCase();
      return haystack.includes(normalizedQuery);
    });

    const sorted = [...filtered];
    if (sortBy === 'price_asc') {
      sorted.sort((a, b) => Number(a.price) - Number(b.price));
    } else if (sortBy === 'price_desc') {
      sorted.sort((a, b) => Number(b.price) - Number(a.price));
    } else if (activePreset) {
      sorted.sort((a, b) => {
        const aExact = presetMatchMap.get(a.id)?.confidence === 'exact' ? 1 : 0;
        const bExact = presetMatchMap.get(b.id)?.confidence === 'exact' ? 1 : 0;
        if (aExact !== bExact) return bExact - aExact;
        return b.created_at.localeCompare(a.created_at);
      });
    } else {
      sorted.sort((a, b) => b.created_at.localeCompare(a.created_at));
    }
    return sorted;
  }, [
    activePreset,
    catalogProducts,
    debouncedQuery,
    iotQcOnly,
    presetMatchMap,
    selectedCameraSubtype,
    selectedCategory,
    sellerFilter,
    sortBy,
    stockFilter,
  ]);

  const hasActiveFilters =
    selectedCategory !== 'all' ||
    selectedCameraSubtype !== 'all' ||
    sellerFilter !== 'all' ||
    selectedPresetId !== '' ||
    stockFilter !== 'all' ||
    iotQcOnly ||
    debouncedQuery.trim().length > 0;

  const hasVisibleSampleItems = useMemo(
    () => filteredProducts.some((item) => isSampleCatalogProduct(item)),
    [filteredProducts],
  );

  const resetFilters = () => {
    setSelectedCategory('all');
    setSelectedCameraSubtype('all');
    setSellerFilter('all');
    setSelectedPresetId('');
    setStockFilter('all');
    setIotQcOnly(false);
    setSortBy('newest');
    setQuery('');
  };

  return (
    <div className="mx-auto min-w-0 max-w-7xl space-y-4 overflow-x-clip px-4 pb-24 pt-4 sm:space-y-6 sm:px-6 sm:pb-24 sm:pt-8 lg:px-8">
      {(onOpenLibrary || onOpenBuilder) && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[2px] border-2 border-[var(--border-pixel)] bg-surface p-3 shadow-[3px_3px_0px_var(--border-pixel)] sm:gap-4 sm:p-5">
          <p className="max-w-[70ch] text-xs leading-relaxed text-secondary sm:text-sm">
            {m.bannerSummary}
          </p>
          <div className="flex w-full flex-wrap gap-2 sm:w-auto">
            {onOpenLibrary && (
              <button
                type="button"
                onClick={onOpenLibrary}
                className="vt-motion-press vt-btn-ghost vt-btn-tactile inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-[2px] border-2 border-[var(--border-pixel)] bg-subtle px-3 py-2 text-xs font-medium text-primary hover:bg-canvas active:translate-x-[2px] active:translate-y-[2px] active:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/60 sm:flex-initial sm:px-4 sm:text-sm"
              >
                <Layers className="h-4 w-4 text-accent-hover" strokeWidth={1.75} aria-hidden="true" />
                <span>{isEnglish ? 'Hardware Library' : 'Buka Library & Spek'}</span>
              </button>
            )}
            {onOpenBuilder && (
              <button
                type="button"
                onClick={onOpenBuilder}
                className="vt-motion-press vt-btn-primary vt-btn-tactile inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-[2px] border-2 border-[var(--border-pixel)] bg-accent-cta px-3 py-2 text-xs font-semibold text-accent-foreground hover:bg-accent-cta-hover active:translate-x-[2px] active:translate-y-[2px] active:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/60 sm:flex-initial sm:px-4 sm:text-sm"
              >
                <Sliders className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                <span>{isEnglish ? 'Open Preset Builder' : 'Buka Preset Builder'}</span>
              </button>
            )}
          </div>
        </div>
      )}

      {totalCartItems > 0 && (
        <div
          role="region"
          aria-label={isEnglish ? 'Market cart summary' : 'Ringkasan keranjang Market'}
          className="vt-pop flex flex-wrap items-center justify-between gap-3 rounded-[2px] border-2 border-[var(--border-pixel)] bg-accent-subtle px-3 py-2.5 shadow-[3px_3px_0px_var(--border-pixel)] sm:px-4 sm:py-3"
        >
          <div className="flex flex-wrap items-center gap-2.5 text-sm text-primary">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-[2px] border-2 border-[var(--border-pixel)] bg-surface text-accent-cta shadow-[2px_2px_0px_var(--border-pixel)]">
              <ShoppingCart className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </span>
            <div>
              <p className="font-semibold">
                {isEnglish ? 'Shopping Cart: ' : 'Keranjang Belanja: '}
                <AnimatedNumber value={totalCartItems} format="number" />{' '}
                {isEnglish ? 'items' : 'item'}
              </p>
              <p className="text-xs text-secondary">
                {isEnglish ? 'Estimated subtotal: ' : 'Subtotal estimasi: '}
                <AnimatedNumber
                  value={totalCartPrice}
                  format="currency"
                  className="font-semibold text-primary"
                />
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={openCart}
              className="vt-motion-press vt-btn-ghost vt-btn-tactile inline-flex min-h-11 items-center gap-2 rounded-[2px] border-2 border-[var(--border-pixel)] bg-surface px-3.5 py-2 text-xs font-semibold text-primary hover:bg-subtle active:translate-x-[2px] active:translate-y-[2px] active:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/60"
            >
              <span>{isEnglish ? 'View Cart' : 'Lihat Keranjang'}</span>
            </button>
            <button
              type="button"
              onClick={triggerCartCheckout}
              className="vt-motion-press vt-btn-primary vt-btn-tactile inline-flex min-h-11 items-center gap-2 rounded-[2px] border-2 border-[var(--border-pixel)] bg-accent-cta px-4 py-2 text-xs font-semibold text-accent-foreground hover:bg-accent-cta-hover active:translate-x-[2px] active:translate-y-[2px] active:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/60"
            >
              <ShoppingCart className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>{isEnglish ? 'Proceed to Checkout' : 'Lanjut Checkout'}</span>
            </button>
          </div>
        </div>
      )}

      {initialError && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-[2px] border-2 border-[var(--border-pixel)] bg-surface p-4 text-sm text-primary shadow-[3px_3px_0px_var(--border-pixel)]"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-status-danger" strokeWidth={1.75} aria-hidden="true" />
          <p>{initialError}</p>
        </div>
      )}

      {/* Services & Thermal QC Lab */}
      <section
        aria-labelledby="market-services-qc-heading"
        className="rounded-[2px] border-2 border-[var(--border-pixel)] bg-surface p-4 shadow-[3px_3px_0px_var(--border-pixel)] sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-default pb-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="vt-pixel-tag rounded-[2px] border border-[var(--border-pixel)] bg-accent-subtle px-2 py-0.5 text-[11px] font-semibold text-accent-hover">
                VICITECH LAB SERVICES · IOT QC
              </span>
              <PixelGearAccent count={2} size="sm" active variant="inline" />
            </div>
            <h2
              id="market-services-qc-heading"
              className="mt-2 font-sans text-lg font-bold tracking-tight text-primary sm:text-xl"
            >
              {isEnglish ? 'Services & Thermal QC Lab' : 'Layanan Servis & Thermal QC Lab'}
            </h2>
          </div>
          <Link
            href="/qc-panel"
            className="vt-motion-press vt-btn-ghost inline-flex min-h-11 items-center gap-1.5 rounded-[2px] border-2 border-[var(--border-pixel)] bg-canvas px-3 py-2 text-xs font-semibold text-primary hover:bg-subtle active:translate-x-[2px] active:translate-y-[2px] active:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/60"
          >
            <ShieldCheck className="h-4 w-4 text-accent-primary" strokeWidth={1.75} aria-hidden="true" />
            <span>{isEnglish ? 'Open QC Telemetry' : 'Buka Telemetri QC'}</span>
          </Link>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
          <article className="flex flex-col gap-3 rounded-[2px] border-2 border-[var(--border-pixel)] bg-canvas p-3 shadow-[2px_2px_0px_var(--border-pixel)] sm:flex-row sm:items-center">
            <img
              src="/images/hero/thermal-paste.jpg"
              alt={
                isEnglish
                  ? 'Precision CPU/GPU thermal compound application and deep cleaning bench service'
                  : 'Aplikasi thermal paste presisi dan pembersihan heatsink layanan ViciTech Lab'
              }
              width={112}
              height={80}
              className="h-20 w-28 shrink-0 rounded-[2px] border-2 border-[var(--border-pixel)] object-cover"
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <h3 className="font-sans text-sm font-bold text-primary">
                  Deep Cleaning &amp; Thermal Repasting (CPU/GPU Macro QC)
                </h3>
                <span className="font-mono text-xs font-bold tabular-nums text-accent-cta">
                  Rp 185.000
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-secondary">
                {isEnglish
                  ? 'Ultrasonic heatsink cleaning, PTM7950 / MX-6 application, and pre/post ESP32 temperature log verification.'
                  : 'Pembersihan ultrasonik heatsink, aplikasi PTM7950 / MX-6, dan verifikasi penurunan suhu sebelum & sesudah via ESP32.'}
              </p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory('component');
                    setQuery('Thermal');
                  }}
                  className="vt-motion-press vt-btn-primary inline-flex min-h-11 items-center gap-1.5 rounded-[2px] px-3 py-1.5 text-xs font-semibold active:translate-x-[2px] active:translate-y-[2px] active:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/60"
                >
                  <Wrench className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>{isEnglish ? 'Filter Services & Thermal' : 'Filter Layanan & Termal'}</span>
                </button>
                <Link
                  href="/qc-panel"
                  className="vt-motion-press vt-btn-ghost inline-flex min-h-11 items-center gap-1 rounded-[2px] border-2 border-[var(--border-pixel)] bg-surface px-3 py-1.5 text-xs font-semibold text-primary active:translate-x-[2px] active:translate-y-[2px] active:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/60"
                >
                  <span>{isEnglish ? 'View Burn-In Log' : 'Lihat Log Suhu'}</span>
                </Link>
              </div>
            </div>
          </article>

          <article className="flex flex-col gap-3 rounded-[2px] border-2 border-[var(--border-pixel)] bg-canvas p-3 shadow-[2px_2px_0px_var(--border-pixel)] sm:flex-row sm:items-center">
            <img
              src="/images/hero/repair-tech.jpg"
              alt={
                isEnglish
                  ? 'Partner technician performing 15-point motherboard and power rail IoT QC diagnostics'
                  : 'Teknisi mitra melakukan diagnostik board dan jalur daya 15 titik Hybrid IoT QC'
              }
              width={112}
              height={80}
              className="h-20 w-28 shrink-0 rounded-[2px] border-2 border-[var(--border-pixel)] object-cover"
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <h3 className="font-sans text-sm font-bold text-primary">
                  15-Point Hybrid IoT Burn-In &amp; Board Diagnostic
                </h3>
                <span className="vt-badge-simulated !px-2 !py-0.5 !text-[10px]">
                  Simulated / Demo
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-secondary">
                {isEnglish
                  ? 'Full electrical load check, NIST 800-88 wipe audit, and battery/VRM inspection before Market shipment.'
                  : 'Uji beban daya listrik, audit sanitasi NIST 800-88, dan inspeksi VRM/baterai sebelum unit dirilis ke Market.'}
              </p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                <Link
                  href="/qc-panel"
                  className="vt-motion-press vt-btn-ghost inline-flex min-h-11 items-center gap-1.5 rounded-[2px] border-2 border-[var(--border-pixel)] bg-surface px-3 py-1.5 text-xs font-semibold text-primary active:translate-x-[2px] active:translate-y-[2px] active:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/60"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-accent-primary" strokeWidth={1.75} aria-hidden="true" />
                  <span>{isEnglish ? 'Inspect Serial QC' : 'Cek Serial QC'}</span>
                </Link>
              </div>
            </div>
          </article>
        </div>
      </section>

      {/* Sticky Pixel-Editorial Search, Filter Controls & Category Pills */}
      <div className="vt-glass-bar sticky top-14 z-20 space-y-2.5 rounded-[2px] border-2 border-[var(--border-pixel)] p-3 shadow-[3px_3px_0px_var(--border-pixel)] sm:space-y-3 sm:p-4 md:top-[76px]">
        <div className="flex flex-col gap-2 sm:gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="relative flex-1">
            <label htmlFor={searchInputId} className="sr-only">
              Cari produk di ViciTech Market
            </label>
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <input
              id={searchInputId}
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={m.searchPlaceholder}
              className="vt-form-control min-h-11 w-full rounded-[2px] border-2 border-[var(--border-pixel)] bg-subtle py-2 pl-10 pr-4 text-sm text-primary outline-none transition placeholder:text-secondary/75 focus:border-accent-primary focus:bg-surface focus:ring-2 focus:ring-accent-primary/20 sm:py-2.5"
            />
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
            <div
              role="group"
              aria-label="Filter ketersediaan stok"
              className="grid w-full grid-cols-3 gap-1 rounded-[2px] border-2 border-[var(--border-pixel)] bg-subtle p-1 sm:inline-flex sm:w-auto"
            >
              {STOCK_FILTER_OPTIONS.map((option) => {
                const active = stockFilter === option.id;
                const stockLabel =
                  option.id === 'ready'
                    ? m.stockReady
                    : option.id === 'preorder'
                      ? m.stockPreorder
                      : m.stockAll;
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setStockFilter(option.id)}
                    className={`vt-motion-press vt-btn-tactile min-h-11 shrink-0 whitespace-nowrap rounded-[2px] px-2.5 py-1.5 text-xs font-medium active:translate-x-[2px] active:translate-y-[2px] active:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/50 sm:min-h-10 sm:px-3 ${
                      active
                        ? 'bg-accent-primary font-semibold text-white'
                        : 'text-secondary hover:bg-surface hover:text-primary'
                    }`}
                  >
                    {stockLabel}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2.5 sm:justify-start">
              <ToggleSwitch
                compact
                label={m.qcToggle}
                checked={iotQcOnly}
                onChange={setIotQcOnly}
              />

              <div className="flex items-center gap-2">
                <label htmlFor={sortSelectId} className="sr-only">
                  {m.sortLabel}
                </label>
                <span className="inline-flex items-center gap-1.5 text-xs text-secondary">
                  <ArrowUpDown className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span className="hidden sm:inline">{m.sortLabel}</span>
                </span>
                <select
                  id={sortSelectId}
                  value={sortBy}
                  onChange={(event) => {
                    const value = event.target.value;
                    if (value === 'newest' || value === 'price_asc' || value === 'price_desc') {
                      setSortBy(value);
                    }
                  }}
                  className="vt-form-control min-h-11 rounded-[2px] border-2 border-[var(--border-pixel)] bg-subtle px-3 py-2 text-xs font-medium text-primary outline-none transition focus:border-accent-primary focus:bg-surface focus:ring-2 focus:ring-accent-primary/20"
                >
                  <option value="newest">{m.sortNewest}</option>
                  <option value="price_asc">{m.sortPriceAsc}</option>
                  <option value="price_desc">{m.sortPriceDesc}</option>
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* Category Filter Pills (with mobile right-edge fade cue) + Live Count */}
        <div className="flex flex-col gap-2.5 border-t border-default pt-2.5 md:flex-row md:items-center md:justify-between md:gap-3">
          <div className="relative -mx-3 min-w-0 flex-1 sm:mx-0">
            <div
              role="tablist"
              aria-label="Filter kategori produk market"
              className="no-scrollbar flex flex-nowrap gap-2 overflow-x-auto px-3 pb-0.5 pr-9 sm:px-0 md:flex-wrap md:overflow-visible md:pb-0 md:pr-0"
            >
              <button
                type="button"
                role="tab"
                aria-selected={selectedCategory === 'all'}
                onClick={() => setSelectedCategory('all')}
                className={`vt-motion-press vt-btn-tactile inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[2px] border-2 px-3.5 py-2 text-xs active:translate-x-[2px] active:translate-y-[2px] active:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/60 sm:min-h-10 sm:gap-2 sm:px-4 ${
                  selectedCategory === 'all'
                    ? 'border-[var(--border-pixel)] bg-accent-cta font-semibold text-accent-foreground hover:bg-accent-cta-hover'
                    : 'border-[var(--border-pixel)] bg-canvas font-medium text-secondary hover:bg-subtle hover:text-primary'
                }`}
              >
                <span>{m.categoryAll}</span>
                <span className="font-mono text-[11px] tabular-nums opacity-85">
                  {catalogProducts.length}
                </span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={selectedCategory === CAMERA_PRODUCTION_CATEGORY_ID}
                onClick={() => setSelectedCategory(CAMERA_PRODUCTION_CATEGORY_ID)}
                className={`vt-motion-press vt-btn-tactile inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[2px] border-2 px-3.5 py-2 text-xs active:translate-x-[2px] active:translate-y-[2px] active:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/60 sm:min-h-10 sm:gap-2 sm:px-4 ${
                  selectedCategory === CAMERA_PRODUCTION_CATEGORY_ID
                    ? 'border-[var(--border-pixel)] bg-accent-cta font-semibold text-accent-foreground hover:bg-accent-cta-hover'
                    : 'border-[var(--border-pixel)] bg-canvas font-medium text-secondary hover:bg-subtle hover:text-primary'
                }`}
              >
                <Camera className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>{m.categoryCameraProduction}</span>
                <span className="font-mono text-[11px] tabular-nums opacity-85">
                  {categoryCounts[CAMERA_PRODUCTION_CATEGORY_ID]}
                </span>
              </button>

              {PRODUCT_CATEGORIES.map((category) => {
                const active = selectedCategory === category;
                const count = categoryCounts[category];
                const label = isEnglish
                  ? EN_CATEGORY_LABELS[category]
                  : PRODUCT_CATEGORY_LABELS[category];
                return (
                  <button
                    key={category}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSelectedCategory(category)}
                    className={`vt-motion-press vt-btn-tactile inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[2px] border-2 px-3.5 py-2 text-xs active:translate-x-[2px] active:translate-y-[2px] active:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/60 sm:min-h-10 sm:gap-2 sm:px-4 ${
                      active
                        ? 'border-[var(--border-pixel)] bg-accent-cta font-semibold text-accent-foreground hover:bg-accent-cta-hover'
                        : 'border-[var(--border-pixel)] bg-canvas font-medium text-secondary hover:bg-subtle hover:text-primary'
                    }`}
                  >
                    <span>{label}</span>
                    <span className="font-mono text-[11px] tabular-nums opacity-85">{count}</span>
                  </button>
                );
              })}
            </div>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-surface to-transparent md:hidden"
            />
          </div>

          <div className="flex shrink-0 items-center justify-between gap-2 md:justify-end">
            <p className="text-xs font-medium text-secondary">
              {m.showingPrefix}{' '}
              <AnimatedNumber
                value={filteredProducts.length}
                format="number"
                className="font-semibold text-primary"
              />{' '}
              {m.showingUnit}
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="vt-motion-press vt-btn-ghost inline-flex min-h-11 items-center gap-1 rounded-[2px] border-2 border-[var(--border-pixel)] px-3 text-xs font-semibold text-accent-cta hover:bg-accent-subtle active:translate-x-[2px] active:translate-y-[2px] active:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/60"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                <span>{m.reset}</span>
              </button>
            )}
          </div>
        </div>

        {/* Seller Attribution & Toolkit Preset Compatibility Bar */}
        <div className="flex flex-col gap-2 border-t border-default pt-2.5 lg:flex-row lg:items-center lg:justify-between lg:gap-3">
          <div
            role="group"
            aria-label={isEnglish ? 'Filter by seller attribution' : 'Filter asal penjual'}
            className="flex flex-wrap items-center gap-1.5"
          >
            {(
              [
                {
                  id: 'all',
                  label: isEnglish ? 'All Sellers' : 'Semua Penjual',
                  count: sellerCounts.all,
                  icon: null,
                },
                {
                  id: 'official',
                  label: 'ViciTech Official',
                  count: sellerCounts.official,
                  icon: 'official',
                },
                {
                  id: 'partner',
                  label: isEnglish ? 'Partner Verified' : 'Mitra Verified',
                  count: sellerCounts.partner,
                  icon: 'partner',
                },
              ] as const
            ).map((option) => {
              const active = sellerFilter === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSellerFilter(option.id)}
                  className={`vt-motion-press vt-btn-tactile inline-flex min-h-11 items-center gap-1.5 rounded-[2px] border-2 px-3 py-1.5 text-xs font-medium active:translate-x-[2px] active:translate-y-[2px] active:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/50 sm:min-h-10 ${
                    active
                      ? 'border-[var(--border-pixel)] bg-accent-primary font-semibold text-white'
                      : 'border-[var(--border-pixel)] bg-subtle text-secondary hover:bg-canvas hover:text-primary'
                  }`}
                >
                  {option.icon === 'official' && (
                    <BadgeCheck className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  )}
                  {option.icon === 'partner' && (
                    <Store className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  )}
                  <span>{option.label}</span>
                  <span className="font-mono text-[11px] tabular-nums opacity-85">
                    {option.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {savedPresets.length > 0 ? (
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2 sm:flex-initial">
                <label htmlFor={presetSelectId} className="sr-only">
                  {isEnglish
                    ? 'Match products with Toolkit preset'
                    : 'Cocokkan produk dengan preset Toolkit'}
                </label>
                <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-medium text-secondary">
                  <Cpu className="h-3.5 w-3.5 text-accent-cta" strokeWidth={1.75} aria-hidden="true" />
                  <span className="hidden sm:inline">
                    {isEnglish ? 'Preset Fit' : 'Cek Preset'}
                  </span>
                </span>
                <select
                  id={presetSelectId}
                  value={selectedPresetId}
                  onChange={(event) => setSelectedPresetId(event.target.value)}
                  className="vt-form-control min-h-11 min-w-0 max-w-full flex-1 rounded-[2px] border-2 border-[var(--border-pixel)] bg-subtle px-3 py-1.5 text-xs font-medium text-primary outline-none transition focus:border-accent-primary focus:bg-surface focus:ring-2 focus:ring-accent-primary/20 sm:max-w-[260px]"
                >
                  <option value="">
                    {isEnglish
                      ? 'Match Toolkit Preset (Optional)'
                      : 'Cocokkan Preset Toolkit (Opsional)'}
                  </option>
                  {savedPresets.map((preset) => (
                    <option key={preset.id} value={preset.id}>
                      {preset.name}
                    </option>
                  ))}
                </select>
                {activePreset && (
                  <div className="flex items-center gap-1.5">
                    <span className="inline-flex items-center rounded-[2px] border border-emerald-500/30 bg-emerald-500/15 px-2 py-1 font-mono text-[11px] font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
                      {presetMatchCount} {isEnglish ? 'match' : 'cocok'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedPresetId('')}
                      aria-label={
                        isEnglish ? 'Clear Toolkit preset filter' : 'Hapus filter preset Toolkit'
                      }
                      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-[2px] border-2 border-[var(--border-pixel)] bg-surface text-secondary hover:text-primary"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <Link
                href="/builder"
                className="vt-motion-press vt-btn-ghost inline-flex min-h-11 items-center gap-1.5 rounded-[2px] border-2 border-[var(--border-pixel)] bg-subtle px-3 py-1.5 text-xs font-medium text-secondary transition hover:border-accent-primary hover:text-primary active:translate-x-[2px] active:translate-y-[2px] active:shadow-none sm:min-h-10"
              >
                <Cpu className="h-3.5 w-3.5 text-accent-cta" strokeWidth={1.75} aria-hidden="true" />
                <span>
                  {isEnglish
                    ? 'Save Toolkit preset to check part fit'
                    : 'Simpan preset Toolkit untuk cek kecocokan'}
                </span>
              </Link>
            )}
          </div>
        </div>

        {/* Camera & Production Sub-Category Bar */}
        {selectedCategory === CAMERA_PRODUCTION_CATEGORY_ID && (
          <div className="space-y-2 border-t border-default pt-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs leading-relaxed text-secondary">{m.cameraFilterDesc}</p>
              {hasVisibleSampleItems && (
                <span data-badge-essential="true" className="vt-badge-sample shrink-0">
                  Sample · Simulated QC
                </span>
              )}
            </div>
            <div className="relative -mx-3 sm:mx-0">
              <div
                role="group"
                aria-label={m.cameraFilterHeading}
                className="no-scrollbar flex flex-nowrap gap-1.5 overflow-x-auto px-3 pb-0.5 pr-8 sm:px-0 md:flex-wrap md:overflow-visible md:pb-0 md:pr-0"
              >
                <button
                  type="button"
                  aria-pressed={selectedCameraSubtype === 'all'}
                  onClick={() => setSelectedCameraSubtype('all')}
                  className={`vt-motion-press inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[2px] border-2 px-3 py-1.5 text-xs font-semibold transition-colors active:translate-x-[2px] active:translate-y-[2px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/50 sm:min-h-10 ${
                    selectedCameraSubtype === 'all'
                      ? 'border-[var(--border-pixel)] bg-accent-primary text-white'
                      : 'border-[var(--border-pixel)] bg-surface text-secondary hover:bg-subtle hover:text-primary'
                  }`}
                >
                  <span>{m.cameraSubtypeAll}</span>
                  <span className="font-mono text-[11px] tabular-nums opacity-85">
                    {categoryCounts[CAMERA_PRODUCTION_CATEGORY_ID]}
                  </span>
                </button>
                {CAMERA_PRODUCTION_SUBTYPES.map((subtype) => {
                  const active = selectedCameraSubtype === subtype;
                  return (
                    <button
                      key={subtype}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setSelectedCameraSubtype(subtype)}
                      className={`vt-motion-press inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[2px] border-2 px-3 py-1.5 text-xs font-semibold transition-colors active:translate-x-[2px] active:translate-y-[2px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/50 sm:min-h-10 ${
                        active
                          ? 'border-[var(--border-pixel)] bg-accent-primary text-white'
                          : 'border-[var(--border-pixel)] bg-surface text-secondary hover:bg-subtle hover:text-primary'
                      }`}
                    >
                      <span>{getCameraSubtypeLabel(subtype, language, true)}</span>
                      <span className="font-mono text-[11px] tabular-nums opacity-85">
                        {cameraSubtypeCounts[subtype]}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 right-0 w-7 bg-gradient-to-l from-surface to-transparent md:hidden"
              />
            </div>
          </div>
        )}
      </div>

      {/* Honest Sample Notice when viewing fallback Camera & Production items */}
      {selectedCategory === CAMERA_PRODUCTION_CATEGORY_ID && hasVisibleSampleItems && (
        <p className="rounded-[2px] border-2 border-[var(--border-pixel)] bg-surface px-4 py-3 text-xs leading-relaxed text-secondary shadow-[2px_2px_0px_var(--border-pixel)]">
          {m.cameraSampleNotice}
        </p>
      )}

      <LiveCableConnector pulseOnHover className="my-3" />

      {/* Product Grid or Empty States */}
      {catalogProducts.length === 0 ? (
        <section
          aria-live="polite"
          className="rounded-[2px] border-2 border-default bg-surface p-5 text-center shadow-card sm:p-10"
        >
          <PixelArtArtwork
            src="/images/pixel/empty-search-bench.png"
            alt={isEnglish ? 'Empty tech bench awaiting curated Market hardware' : 'Meja teknisi kosong menanti unit katalog Market'}
            width={320}
            height={240}
            framed
            className="mx-auto max-w-[220px]"
          />
          <h2 className="tracking-tight mt-4 font-sans text-2xl font-bold text-primary">
            {isEnglish ? 'No Market products available yet' : 'Belum ada produk di etalase Market'}
          </h2>
          <p className="mx-auto mt-2 max-w-[65ch] text-sm leading-relaxed text-secondary">
            {isEnglish
              ? 'New curated builds and partner listings can be published from the Admin or Partner panels. Meanwhile, explore hardware specs or create your own preset in Toolkit.'
              : 'Admin atau Mitra dapat menambahkan produk baru dan paket preset ke katalog Market. Sementara itu, jelajahi komponen di Hardware Library atau rakit unit di Preset Builder.'}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {onOpenLibrary && (
              <button
                type="button"
                onClick={onOpenLibrary}
                className="vt-motion-press vt-btn-ghost inline-flex min-h-11 items-center gap-2 rounded-[2px] px-5 py-2.5 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/60"
              >
                <Layers className="h-4 w-4 text-accent-hover" strokeWidth={1.75} aria-hidden="true" />
                <span>{isEnglish ? 'Open Hardware Library' : 'Buka Hardware Library'}</span>
              </button>
            )}
            {onOpenBuilder && (
              <button
                type="button"
                onClick={onOpenBuilder}
                className="vt-motion-press vt-btn-primary inline-flex min-h-11 items-center gap-2 rounded-[2px] px-5 py-2.5 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/60"
              >
                <Sliders className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                <span>{isEnglish ? 'Open Preset Builder' : 'Buka Preset Builder'}</span>
              </button>
            )}
          </div>
        </section>
      ) : filteredProducts.length === 0 ? (
        <section
          aria-live="polite"
          className="rounded-[2px] border-2 border-default bg-surface p-6 text-center shadow-card sm:p-12"
        >
          <PixelArtArtwork
            src="/images/pixel/empty-search-bench.png"
            alt={isEnglish ? 'Magnifying glass over empty tech bench' : 'Kaca pembesar di atas meja teknisi kosong'}
            width={320}
            height={240}
            framed
            className="mx-auto max-w-[220px]"
          />
          <h2 className="mt-4 font-sans text-xl font-bold tracking-tight text-primary sm:text-2xl">
            {isEnglish ? 'No matching products found' : 'Produk tidak ditemukan'}
          </h2>
          <p className="mx-auto mt-2 max-w-[58ch] text-sm leading-relaxed text-secondary">
            {debouncedQuery.trim()
              ? isEnglish
                ? `No products match "${debouncedQuery.trim()}" with the active filters.`
                : `Tidak ada produk yang cocok dengan pencarian “${debouncedQuery.trim()}” pada filter aktif.`
              : isEnglish
                ? 'No units match the selected category, seller, QC, or Toolkit preset filter combination.'
                : 'Belum ada unit pada kombinasi kategori, penjual, QC, atau preset Toolkit yang Anda pilih.'}{' '}
            {isEnglish
              ? 'Reset filters to view the full ViciTech Market catalog.'
              : 'Atur ulang filter untuk kembali melihat seluruh etalase ViciTech Market.'}
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="vt-motion-press vt-btn-primary mt-5 inline-flex min-h-11 items-center gap-2 rounded-[2px] px-5 py-2.5 text-sm font-semibold transition-all duration-200 ease-smooth focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/50"
            >
              <RotateCcw className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>{m.reset}</span>
            </button>
          )}
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4">
          {filteredProducts.map((product, index) => (
            <MarketProductCard
              key={product.id}
              product={product}
              isPriorityImage={index === 0}
              presetMatch={activePreset ? (presetMatchMap.get(product.id) ?? null) : null}
              onOpenDatasheet={setDatasheetProduct}
            />
          ))}
        </div>
      )}

      <MarketDatasheetModal
        product={datasheetProduct}
        presetMatch={
          datasheetProduct && activePreset
            ? (presetMatchMap.get(datasheetProduct.id) ?? null)
            : null
        }
        onClose={() => setDatasheetProduct(null)}
      />
    </div>
  );
}
