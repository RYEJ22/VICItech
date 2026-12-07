'use client';

import Link from 'next/link';
import { BadgeCheck, Check, FileText, ShieldCheck, ShoppingCart, Store } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { MouseEvent, ReactElement } from 'react';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { useCheckout } from '@/context/CheckoutContext';
import { RevealOnScroll } from '@/components/ui/RevealOnScroll';
import type { ProductRow } from '@/lib/admin/products-validation';
import {
  getCameraSubtypeLabel,
  isCameraProductionProduct,
  isSampleCatalogProduct,
  resolveCameraProductionSubtype,
} from '@/lib/market/camera-production';
import type { ProductPresetMatchResult } from '@/lib/market/preset-compatibility';
import {
  buildCheckoutPayloadFromProduct,
  formatIdr,
  getCategoryLabel,
  getHighlightSpecs,
  getProductHref,
  getProductPrimaryImage,
  getProductTrustBadge,
  getStockMeta,
  getTrustBadgeClassName,
} from '@/lib/market/product-presenter';
import { extractPartnerAttribution } from '@/lib/partners/partner-commerce';
import { MarketProductImage } from './market-product-image';

interface MarketProductCardProps {
  readonly product: ProductRow;
  readonly isPriorityImage?: boolean;
  readonly className?: string;
  readonly presetMatch?: ProductPresetMatchResult | null;
  readonly onOpenDatasheet?: (product: ProductRow) => void;
}

export function MarketProductCard({
  product,
  isPriorityImage = false,
  className = '',
  presetMatch = null,
  onOpenDatasheet,
}: MarketProductCardProps): ReactElement {
  const { t, language, isEnglish } = useLanguage();
  const { addToCart, triggerCheckout } = useCheckout();
  const [justAdded, setJustAdded] = useState(false);
  const href = getProductHref(product);
  const primaryImage = getProductPrimaryImage(product);
  const stockMeta = getStockMeta(product.stock_status);
  const trustBadge = getProductTrustBadge(product);
  const specs = getHighlightSpecs(product, 2, language);
  const isCamProd = isCameraProductionProduct(product);
  const gearSubtype = resolveCameraProductionSubtype(product);
  const partnerAttribution = extractPartnerAttribution(product);
  const isSample = isSampleCatalogProduct(product) || partnerAttribution.isSimulatedDemo;
  const categoryDisplay = isCamProd
    ? gearSubtype
      ? `${t.routes.market.categoryCameraProduction} · ${getCameraSubtypeLabel(gearSubtype, language, true)}`
      : t.routes.market.categoryCameraProduction
    : getCategoryLabel(product.category);

  const trustBadgeClass = getTrustBadgeClassName(trustBadge.tone);

  const handleOpenLocalPartnerDetail = (event: MouseEvent<HTMLAnchorElement>) => {
    if (partnerAttribution.isLocalPartnerListing && onOpenDatasheet) {
      event.preventDefault();
      onOpenDatasheet(product);
    }
  };

  useEffect(() => {
    if (!justAdded) return undefined;
    const timer = window.setTimeout(() => setJustAdded(false), 1400);
    return () => window.clearTimeout(timer);
  }, [justAdded]);

  const handleQuickAdd = (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (!stockMeta.isAvailable) return;

    const checkoutPayload = buildCheckoutPayloadFromProduct(product);
    addToCart({
      ...checkoutPayload,
      name: product.title,
      slug: product.slug,
      category: getCategoryLabel(product.category),
      image: primaryImage,
      seller_type: product.seller_type,
      source: 'market',
    });
    setJustAdded(true);
  };

  const handleBuyNow = (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (!stockMeta.isAvailable) return;

    triggerCheckout(buildCheckoutPayloadFromProduct(product));
  };

  return (
    <RevealOnScroll
      as="article"
      className={`vt-card-lift group flex h-full flex-col overflow-hidden rounded-[2px] border-2 border-[var(--border-pixel)] bg-surface shadow-[3px_3px_0px_var(--border-pixel)] transition-all duration-200 ease-smooth hover:-translate-y-0.5 hover:border-accent-primary hover:shadow-[4px_4px_0px_var(--border-pixel)] motion-reduce:transition-none motion-reduce:hover:transform-none ${className}`}
    >
      <Link
        href={href}
        onClick={handleOpenLocalPartnerDetail}
        className="relative block aspect-[16/10] w-full shrink-0 overflow-hidden border-b-2 border-[var(--border-pixel)] bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-primary/60 sm:aspect-[4/3]"
      >
        <MarketProductImage
          src={primaryImage}
          alt={product.title}
          category={product.category}
          gearSubtype={gearSubtype}
          isSample={isSample}
          sizes="(min-width: 1280px) 25vw, (min-width: 1024px) 33vw, (min-width: 640px) 50vw, 90vw"
          isPriority={isPriorityImage}
          className="vt-media-zoom object-cover"
        />

        <div className="pointer-events-none absolute inset-x-2.5 top-2.5 flex flex-wrap items-start justify-between gap-1.5">
          <span
            data-badge-essential={isSample ? 'true' : undefined}
            className={`${trustBadgeClass} shadow-sm`}
          >
            <ShieldCheck className="h-3 w-3 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>{trustBadge.label}</span>
          </span>
          <span className={`${stockMeta.badgeClass} shadow-sm`}>{stockMeta.shortLabel}</span>
        </div>
      </Link>

      <div className="flex flex-1 flex-col p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px] text-secondary">
          <span className="truncate font-semibold uppercase tracking-wide text-accent-cta">
            {categoryDisplay}
          </span>
          {presetMatch?.compatible && (
            <span
              title={isEnglish ? presetMatch.reasonEn : presetMatch.reasonId}
              className="inline-flex shrink-0 items-center gap-1 rounded border border-emerald-500/30 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300"
            >
              <Check className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>{isEnglish ? presetMatch.badgeEn : presetMatch.badgeId}</span>
            </span>
          )}
        </div>

        <div className="mt-1.5 flex min-w-0 flex-wrap items-center gap-1.5">
          {partnerAttribution.isPartnerListing ? (
            <>
              <span className="inline-flex max-w-full items-center gap-1 rounded border border-accent-primary/35 bg-accent-subtle px-2 py-0.5 text-[11px] font-semibold text-accent-hover">
                <Store className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  {isEnglish ? 'Partner' : 'Mitra'}: {partnerAttribution.partnerName}
                </span>
              </span>
              {partnerAttribution.partnerVerified ? (
                <span className="vt-badge-live inline-flex shrink-0 items-center gap-1 text-[10px]">
                  <BadgeCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>Partner Verified</span>
                </span>
              ) : (
                <span className="shrink-0 rounded border border-default bg-canvas px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-secondary">
                  Partner Listing
                </span>
              )}
              {partnerAttribution.conditionGrade && (
                <span className="shrink-0 truncate rounded border border-default bg-canvas px-1.5 py-0.5 text-[10px] font-medium text-secondary">
                  {partnerAttribution.conditionGrade}
                </span>
              )}
            </>
          ) : (
            <span className="inline-flex shrink-0 items-center gap-1 rounded border border-default bg-subtle px-2 py-0.5 text-[11px] font-semibold text-primary">
              <BadgeCheck className="h-3 w-3 shrink-0 text-accent-cta" aria-hidden="true" />
              <span>ViciTech Official</span>
            </span>
          )}
        </div>

        <Link
          href={href}
          onClick={handleOpenLocalPartnerDetail}
          className="mt-1.5 block rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/60"
        >
          <h3 className="min-h-[2.75rem] line-clamp-2 font-sans text-sm font-bold leading-snug tracking-tight text-primary transition-colors group-hover:text-accent-cta [text-wrap:balance] sm:min-h-[3rem] sm:text-base">
            {product.title}
          </h3>
        </Link>

        {specs.length > 0 && (
          <ul
            aria-label={isEnglish ? 'Key specifications summary' : 'Ringkasan spesifikasi utama'}
            className="mt-2.5 flex flex-wrap gap-1.5"
          >
            {specs.map((spec) => (
              <li
                key={spec.id}
                title={`${spec.label}: ${spec.value}`}
                className="inline-flex max-w-full items-center gap-1 rounded-[2px] border border-[var(--border-pixel)] bg-canvas px-2 py-1 text-[11px]"
              >
                <span className="shrink-0 font-medium text-secondary">{spec.label.split(' ')[0]}:</span>
                <span className="truncate font-mono font-semibold tabular-nums text-primary">{spec.value}</span>
              </li>
            ))}
          </ul>
        )}

        {/* Bottom-aligned Price & Action Footer */}
        <div className="mt-auto space-y-2.5 border-t-2 border-default pt-3">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-secondary">
                {isEnglish ? 'Price' : 'Harga'}
              </p>
              <p className="truncate font-mono text-base font-bold tabular-nums text-primary sm:text-lg">
                {formatIdr(product.price)}
              </p>
            </div>
            {onOpenDatasheet && (
              <button
                type="button"
                onClick={() => onOpenDatasheet(product)}
                className="vt-motion-press vt-btn-ghost inline-flex min-h-11 shrink-0 items-center justify-center gap-1 rounded-[2px] border-2 border-[var(--border-pixel)] bg-subtle px-2.5 py-1.5 text-xs font-semibold text-primary transition-colors hover:border-accent-primary hover:bg-canvas active:translate-x-[2px] active:translate-y-[2px] active:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/50"
              >
                <FileText className="h-3.5 w-3.5 text-accent-primary" strokeWidth={1.75} aria-hidden="true" />
                <span>{isEnglish ? 'Specs' : 'Datasheet'}</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleQuickAdd}
              disabled={!stockMeta.isAvailable}
              aria-label={
                stockMeta.isAvailable
                  ? isEnglish
                    ? `Add ${product.title} to cart`
                    : `Tambah ${product.title} ke keranjang`
                  : isEnglish
                    ? `${product.title} is out of stock`
                    : `${product.title} sedang habis`
              }
              className="vt-motion-press vt-btn-ghost vt-btn-tactile inline-flex min-h-11 items-center justify-center gap-1 rounded-[2px] px-2 py-1.5 text-xs font-semibold transition-all duration-200 ease-smooth active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:cursor-not-allowed disabled:bg-subtle disabled:text-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/50"
            >
              {justAdded ? (
                <Check className="h-3.5 w-3.5 shrink-0 text-status-live" strokeWidth={2} aria-hidden="true" />
              ) : (
                <ShoppingCart className="h-3.5 w-3.5 shrink-0 text-accent-primary" strokeWidth={1.75} aria-hidden="true" />
              )}
              <span key={justAdded ? 'added' : 'ready'} className={justAdded ? 'vt-motion-pop' : ''}>
                {!stockMeta.isAvailable
                  ? isEnglish
                    ? 'Sold Out'
                    : 'Habis'
                  : justAdded
                    ? isEnglish
                      ? 'Added'
                      : 'Masuk'
                    : isEnglish
                      ? '+ Cart'
                      : '+ Keranjang'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleBuyNow}
              disabled={!stockMeta.isAvailable}
              aria-label={
                stockMeta.isAvailable
                  ? isEnglish
                    ? `Buy ${product.title} now`
                    : `Beli sekarang ${product.title}`
                  : isEnglish
                    ? `${product.title} is out of stock`
                    : `${product.title} sedang habis`
              }
              className="vt-motion-press vt-btn-primary vt-btn-tactile inline-flex min-h-11 items-center justify-center rounded-[2px] px-2 py-1.5 text-xs font-semibold transition-all duration-200 ease-smooth active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:cursor-not-allowed disabled:bg-subtle disabled:text-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/50"
            >
              <span>
                {!stockMeta.isAvailable
                  ? isEnglish
                    ? 'Out of Stock'
                    : 'Stok Habis'
                  : isEnglish
                    ? 'Buy Now'
                    : 'Beli Sekarang'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </RevealOnScroll>
  );
}
