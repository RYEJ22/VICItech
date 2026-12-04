'use client';

import Link from 'next/link';
import { Check, Copy, Cpu, Sliders } from 'lucide-react';
import { useEffect, useId, useMemo, useState } from 'react';
import type { ReactElement } from 'react';
import { useLanguage } from '@/components/providers/LanguageProvider';
import type { ProductRow } from '@/lib/admin/products-validation';
import {
  buildMarketInquiryBrief,
  evaluateProductPresetCompatibility,
} from '@/lib/market/preset-compatibility';
import { canOpenInPresetBuilder } from '@/lib/market/product-presenter';
import { extractPartnerAttribution } from '@/lib/partners/partner-commerce';
import {
  loadAvailableServicePresets,
  type ServicePresetOption,
} from '@/lib/services/service-preset-brief';

interface ProductPresetFitStripProps {
  readonly product: ProductRow;
}

export function ProductPresetFitStrip({
  product,
}: ProductPresetFitStripProps): ReactElement {
  const { isEnglish } = useLanguage();
  const [presets, setPresets] = useState<readonly ServicePresetOption[]>([]);
  const [selectedPresetId, setSelectedPresetId] = useState('');
  const [copiedBrief, setCopiedBrief] = useState(false);
  const selectId = useId();

  useEffect(() => {
    let active = true;
    void loadAvailableServicePresets().then((loaded) => {
      if (!active) return;
      setPresets(loaded);
      if (loaded.length > 0) {
        setSelectedPresetId(loaded[0]!.id);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!copiedBrief) return undefined;
    const timer = window.setTimeout(() => setCopiedBrief(false), 1600);
    return () => window.clearTimeout(timer);
  }, [copiedBrief]);

  const activePreset = useMemo(
    () => presets.find((item) => item.id === selectedPresetId) ?? presets[0] ?? null,
    [presets, selectedPresetId],
  );

  const matchResult = useMemo(() => {
    if (!activePreset) return null;
    return evaluateProductPresetCompatibility(product, activePreset);
  }, [activePreset, product]);

  const partnerAttribution = extractPartnerAttribution(product);
  const builderHref = canOpenInPresetBuilder(product)
    ? `/builder?productId=${encodeURIComponent(product.id)}`
    : '/builder';

  const handleCopyBrief = async () => {
    if (typeof navigator === 'undefined' || !navigator.clipboard) return;
    const brief = buildMarketInquiryBrief(
      product,
      partnerAttribution.isPartnerListing ? partnerAttribution.partnerName : undefined,
      isEnglish,
    );
    try {
      await navigator.clipboard.writeText(brief);
      setCopiedBrief(true);
    } catch {
      // Clipboard blocked in restricted contexts
    }
  };

  return (
    <div className="space-y-3 rounded-lg border border-default bg-canvas p-3.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-semibold text-primary">
          <Cpu className="h-3.5 w-3.5 text-accent-cta" strokeWidth={1.75} aria-hidden="true" />
          <span>{isEnglish ? 'Toolkit Preset Fit Check' : 'Cek Kecocokan Preset Toolkit'}</span>
        </span>
        {matchResult && (
          <span
            className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-semibold ${
              matchResult.compatible
                ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : 'border-amber-500/35 bg-amber-500/15 text-amber-800 dark:text-amber-300'
            }`}
          >
            {isEnglish ? matchResult.badgeEn : matchResult.badgeId}
          </span>
        )}
      </div>

      {presets.length > 0 && activePreset && matchResult ? (
        <div className="space-y-2">
          {presets.length > 1 ? (
            <div>
              <label htmlFor={selectId} className="sr-only">
                {isEnglish ? 'Select Toolkit Preset' : 'Pilih Preset Toolkit'}
              </label>
              <select
                id={selectId}
                value={activePreset.id}
                onChange={(event) => setSelectedPresetId(event.target.value)}
                className="vt-form-control min-h-11 w-full rounded-lg border border-default bg-surface px-3 py-1.5 text-xs font-medium text-primary outline-none focus:border-accent-primary focus:ring-2 focus:ring-accent-primary/20 sm:min-h-9"
              >
                {presets.map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    {preset.name}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <p className="font-mono text-[11px] font-medium text-secondary">
              {isEnglish ? 'Preset:' : 'Preset:'} {activePreset.name}
            </p>
          )}
          <p className="leading-relaxed text-secondary">
            {isEnglish ? matchResult.reasonEn : matchResult.reasonId}
          </p>
        </div>
      ) : (
        <p className="leading-relaxed text-secondary">
          {isEnglish
            ? 'Save a Toolkit preset to auto-check socket, DDR, and setup compatibility.'
            : 'Simpan preset di Toolkit untuk cek kecocokan soket, DDR, dan setup otomatis.'}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2 pt-0.5">
        <Link
          href={builderHref}
          className="vt-motion-press vt-btn-tactile inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg border border-default bg-surface px-3 py-1.5 text-xs font-semibold text-primary transition hover:border-accent-primary/50 hover:bg-subtle sm:min-h-9"
        >
          <Sliders className="h-3.5 w-3.5 text-accent-cta" strokeWidth={1.75} aria-hidden="true" />
          <span>{isEnglish ? 'Test in Toolkit' : 'Uji di Toolkit'}</span>
        </Link>
        <button
          type="button"
          onClick={handleCopyBrief}
          className="vt-motion-press vt-btn-tactile inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg border border-default bg-surface px-3 py-1.5 text-xs font-semibold text-primary transition hover:border-accent-primary/50 hover:bg-subtle sm:min-h-9"
        >
          {copiedBrief ? (
            <Check className="h-3.5 w-3.5 text-status-live" strokeWidth={2} aria-hidden="true" />
          ) : (
            <Copy className="h-3.5 w-3.5 text-accent-cta" strokeWidth={1.75} aria-hidden="true" />
          )}
          <span>
            {copiedBrief
              ? isEnglish
                ? 'Copied'
                : 'Tersalin'
              : isEnglish
                ? 'Copy Inquiry'
                : 'Salin Tanya'}
          </span>
        </button>
      </div>
    </div>
  );
}
