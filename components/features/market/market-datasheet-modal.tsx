'use client';

import Link from 'next/link';
import {
  BadgeCheck,
  Check,
  CheckCircle2,
  Cpu,
  ExternalLink,
  MessageSquare,
  ShieldCheck,
  ShoppingCart,
  Store,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ReactElement } from 'react';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { useCheckout } from '@/context/CheckoutContext';
import type { ProductRow } from '@/lib/admin/products-validation';
import {
  getCameraProductionQcCheckpoints,
  getCameraSubtypeLabel,
  isCameraProductionProduct,
  isSampleCatalogProduct,
  resolveCameraProductionSubtype,
} from '@/lib/market/camera-production';
import {
  extractCompatibilityNotes,
  extractConciseQcHighlights,
  type ProductPresetMatchResult,
} from '@/lib/market/preset-compatibility';
import {
  buildCheckoutPayloadFromProduct,
  formatIdr,
  getCategoryLabel,
  getFormattedProductMetadata,
  getFormattedProductSpecs,
  getProductHref,
  getProductPrimaryImage,
  getProductSummary,
  getProductTrustBadge,
  getStockMeta,
  getTrustBadgeClassName,
} from '@/lib/market/product-presenter';
import { extractPartnerAttribution } from '@/lib/partners/partner-commerce';

interface MarketDatasheetModalProps {
  readonly product: ProductRow | null;
  readonly presetMatch?: ProductPresetMatchResult | null;
  readonly onClose: () => void;
}

export function MarketDatasheetModal({
  product,
  presetMatch = null,
  onClose,
}: MarketDatasheetModalProps): ReactElement | null {
  const { t, language, isEnglish } = useLanguage();
  const { addToCart } = useCheckout();
  const [added, setAdded] = useState(false);

  useEffect(() => {
    setAdded(false);
  }, [product?.id]);

  useEffect(() => {
    if (!product) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose, product]);

  if (!product) return null;

  const m = t.routes.market;
  const href = getProductHref(product);
  const stockMeta = getStockMeta(product.stock_status);
  const trustBadge = getProductTrustBadge(product);
  const trustClass = getTrustBadgeClassName(trustBadge.tone);
  const isCamProd = isCameraProductionProduct(product);
  const subtype = resolveCameraProductionSubtype(product);
  const partnerAttribution = extractPartnerAttribution(product);
  const isSample = isSampleCatalogProduct(product) || partnerAttribution.isSimulatedDemo;
  const specs = getFormattedProductSpecs(product, language);
  const metadata = getFormattedProductMetadata(product, language);
  const seenKeys = new Set(specs.map((item) => item.key.toLowerCase()));
  const mergedSpecs = [
    ...specs,
    ...metadata.filter((item) => !seenKeys.has(item.key.toLowerCase())),
  ];
  const qcCheckpoints = getCameraProductionQcCheckpoints(product, language);
  const categoryText = isCamProd
    ? subtype
      ? `${m.categoryCameraProduction} · ${getCameraSubtypeLabel(subtype, language)}`
      : m.categoryCameraProduction
    : getCategoryLabel(product.category);

  const handleAddToCart = () => {
    if (!stockMeta.isAvailable) return;
    const checkoutPayload = buildCheckoutPayloadFromProduct(product);
    addToCart({
      ...checkoutPayload,
      name: product.title,
      slug: product.slug,
      category: categoryText,
      image: getProductPrimaryImage(product),
      seller_type: product.seller_type,
      source: 'market',
    });
    setAdded(true);
  };

  return (
    <div
      className="vt-backdrop-enter fixed inset-0 z-[80] flex items-end justify-center bg-black/55 p-0 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="market-datasheet-title"
        onClick={(event) => event.stopPropagation()}
        className="vt-dialog-enter flex max-h-[88dvh] w-full max-w-2xl flex-col overflow-hidden rounded-[2px] border-2 border-[var(--border-pixel)] bg-surface shadow-[4px_4px_0px_var(--border-pixel)]"
      >
        {/* Modal Header */}
        <div className="flex shrink-0 items-start justify-between gap-3 border-b-2 border-[var(--border-pixel)] px-4 py-3.5 sm:px-6 sm:py-4">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-accent-primary">
              {categoryText}
            </p>
            <h2
              id="market-datasheet-title"
              className="mt-0.5 break-words font-sans text-base font-bold leading-snug text-primary sm:text-lg"
            >
              {product.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={m.datasheetCloseAria}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-default bg-canvas text-primary transition-colors hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/50"
          >
            <X className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-default bg-canvas p-3.5 sm:p-4">
            <div className="min-w-0">
              <p className="text-xs font-medium text-secondary">
                {isEnglish ? 'Reference Price' : 'Harga Referensi'}
              </p>
              <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-primary sm:text-2xl">
                {formatIdr(product.price)}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span data-badge-essential={isSample ? 'true' : undefined} className={trustClass}>
                <ShieldCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>{trustBadge.label}</span>
              </span>
              <span className={stockMeta.badgeClass}>{stockMeta.shortLabel}</span>
            </div>
          </div>

          <p className="text-xs leading-relaxed text-secondary sm:text-sm">
            {getProductSummary(product)}
          </p>

          {presetMatch && (
            <div
              className={`flex items-start gap-2 rounded-xl border p-3 text-xs ${
                presetMatch.compatible
                  ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'border-amber-500/35 bg-amber-500/15 text-amber-800 dark:text-amber-300'
              }`}
            >
              <Check className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <p className="font-semibold">
                  {isEnglish ? presetMatch.badgeEn : presetMatch.badgeId}
                </p>
                <p className="mt-0.5 leading-relaxed opacity-90">
                  {isEnglish ? presetMatch.reasonEn : presetMatch.reasonId}
                </p>
              </div>
            </div>
          )}

          {partnerAttribution.isPartnerListing ? (
            <div className="space-y-2 rounded-xl border border-accent-primary/30 bg-accent-subtle p-3.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-bold text-primary">
                  <Store className="h-4 w-4 text-accent-cta" aria-hidden="true" />
                  <span>
                    {isEnglish ? 'Partner' : 'Mitra'}: {partnerAttribution.partnerName} (
                    {partnerAttribution.partnerCity})
                  </span>
                </span>
                {partnerAttribution.partnerVerified ? (
                  <span className="vt-badge-live inline-flex items-center gap-1 text-[10px]">
                    <BadgeCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>Partner Verified</span>
                  </span>
                ) : (
                  <span className="rounded border border-default bg-surface px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-primary">
                    Partner Listing
                  </span>
                )}
              </div>
              {partnerAttribution.conditionGrade && (
                <p className="font-mono text-[11px] font-semibold text-accent-hover">
                  {isEnglish ? 'Condition' : 'Kondisi'}: {partnerAttribution.conditionGrade}
                </p>
              )}
              {partnerAttribution.partnerNotes && (
                <p className="text-secondary">{partnerAttribution.partnerNotes}</p>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-default bg-canvas px-3.5 py-2.5 text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-primary">
                <BadgeCheck className="h-4 w-4 text-accent-cta" aria-hidden="true" />
                <span>ViciTech Official</span>
              </span>
              <span className="text-secondary">
                {isEnglish ? 'Direct fulfillment & QC warranty' : 'Unit langsung & garansi IoT QC'}
              </span>
            </div>
          )}

          {/* Concise Compatibility & QC Highlights */}
          <div className="grid gap-3 sm:grid-cols-2">
            <section
              aria-labelledby="datasheet-compat-heading"
              className="space-y-2 rounded-xl border border-default bg-canvas p-3"
            >
              <h3
                id="datasheet-compat-heading"
                className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-secondary"
              >
                <Cpu className="h-3.5 w-3.5 text-accent-cta" aria-hidden="true" />
                <span>{isEnglish ? 'Compatibility Notes' : 'Catatan Kompatibilitas'}</span>
              </h3>
              <dl className="space-y-1.5 text-xs">
                {extractCompatibilityNotes(product, isEnglish).map((note) => (
                  <div key={note.id} className="flex flex-col gap-0.5">
                    <dt className="text-[11px] text-secondary">{note.label}</dt>
                    <dd className="font-mono font-semibold text-primary">{note.value}</dd>
                  </div>
                ))}
              </dl>
            </section>

            <section
              aria-labelledby="datasheet-qc-highlights-heading"
              className="space-y-2 rounded-xl border border-default bg-canvas p-3"
            >
              <h3
                id="datasheet-qc-highlights-heading"
                className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-secondary"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-status-live" aria-hidden="true" />
                <span>{isEnglish ? 'QC Highlights' : 'Ringkasan QC'}</span>
              </h3>
              <dl className="space-y-1.5 text-xs">
                {extractConciseQcHighlights(product, isEnglish).map((item) => (
                  <div key={item.id} className="flex flex-col gap-0.5">
                    <dt className="text-[11px] text-secondary">{item.label}</dt>
                    <dd className="font-mono font-semibold text-primary">{item.value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          </div>

          {/* Tailored QC Checkpoints */}
          {qcCheckpoints.length > 0 && (
            <section aria-labelledby="datasheet-qc-heading" className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3
                  id="datasheet-qc-heading"
                  className="text-xs font-bold uppercase tracking-wider text-accent-primary"
                >
                  {m.datasheetQcHeading}
                </h3>
                <span
                  data-badge-essential="true"
                  className={isSample ? 'vt-badge-simulated' : 'vt-badge-live'}
                >
                  {isSample ? 'Simulated / Demo' : 'Live QC'}
                </span>
              </div>
              <ul className="divide-y divide-default overflow-hidden rounded-xl border border-default bg-surface">
                {qcCheckpoints.map((cp) => (
                  <li
                    key={cp.id}
                    className="grid grid-cols-1 gap-1 px-3.5 py-2.5 text-xs sm:grid-cols-5 sm:items-center sm:gap-3"
                  >
                    <span className="flex items-start gap-2 font-medium text-primary sm:col-span-2">
                      <CheckCircle2
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-status-live"
                        aria-hidden="true"
                      />
                      <span>{cp.label}</span>
                    </span>
                    <span className="break-words font-mono font-semibold tabular-nums text-secondary sm:col-span-3 sm:text-right">
                      {cp.value}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Full Technical Specs */}
          {mergedSpecs.length > 0 && (
            <section aria-labelledby="datasheet-specs-heading" className="space-y-2.5">
              <h3
                id="datasheet-specs-heading"
                className="text-xs font-bold uppercase tracking-wider text-secondary"
              >
                {m.datasheetSpecsHeading}
              </h3>
              <dl className="divide-y divide-default overflow-hidden rounded-xl border border-default bg-surface">
                {mergedSpecs.map((spec) => (
                  <div
                    key={spec.id}
                    className="grid grid-cols-1 gap-0.5 px-3.5 py-2.5 text-xs odd:bg-canvas/65 even:bg-surface sm:grid-cols-5 sm:gap-3 sm:text-sm"
                  >
                    <dt className="font-medium text-secondary sm:col-span-2">{spec.label}</dt>
                    <dd className="break-words font-mono font-semibold tabular-nums text-primary sm:col-span-3">
                      {spec.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          {isSample && (
            <p className="rounded-lg border border-default bg-canvas px-3.5 py-2.5 text-xs leading-relaxed text-secondary">
              {m.cameraSampleNotice}
            </p>
          )}
        </div>

        {/* Modal Footer */}
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-t-2 border-[var(--border-pixel)] bg-surface px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">
          {!partnerAttribution.isLocalPartnerListing && (
            <Link
              href={href}
              onClick={onClose}
              className="vt-motion-press vt-btn-ghost inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-[2px] border-2 border-[var(--border-pixel)] bg-canvas px-3 text-xs font-semibold text-primary transition-colors hover:bg-subtle active:translate-x-[2px] active:translate-y-[2px] active:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/50"
            >
              <ExternalLink className="h-3.5 w-3.5 text-accent-primary" aria-hidden="true" />
              <span>{m.datasheetOpenDetail}</span>
            </Link>
          )}
          <Link
            href="/messages"
            onClick={onClose}
            className="vt-motion-press vt-btn-ghost inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-[2px] border-2 border-[var(--border-pixel)] bg-canvas px-3 text-xs font-semibold text-primary transition-colors hover:bg-subtle active:translate-x-[2px] active:translate-y-[2px] active:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/50"
          >
            <MessageSquare className="h-3.5 w-3.5 text-accent-primary" aria-hidden="true" />
            <span>{isEnglish ? 'Ask Seller' : 'Tanya Penjual'}</span>
          </Link>
          <button
            type="button"
            disabled={!stockMeta.isAvailable}
            onClick={handleAddToCart}
            className="vt-motion-press vt-btn-primary inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-[2px] border-2 border-[var(--border-pixel)] bg-accent-primary px-4 text-xs font-semibold text-white shadow-[3px_3px_0px_var(--border-pixel)] transition-colors hover:bg-accent-hover active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/50"
          >
            {added ? (
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ShoppingCart className="h-4 w-4" aria-hidden="true" />
            )}
            <span>
              {!stockMeta.isAvailable
                ? isEnglish
                  ? 'Out of Stock'
                  : 'Stok Habis'
                : added
                  ? isEnglish
                    ? 'Added to Cart'
                    : 'Masuk Keranjang'
                  : isEnglish
                    ? 'Add to Cart'
                    : '+ Keranjang'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
