'use client';

import Link from 'next/link';
import { ChevronDown, ChevronUp, GitCompareArrows, Sliders } from 'lucide-react';
import { useEffect, useId, useMemo, useState } from 'react';
import type { ReactElement } from 'react';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { formatCommunityIdr } from '@/lib/community/community-posts';
import { comparePostSpecsWithPreset } from '@/lib/community/community-thread-state';
import {
  loadAvailableServicePresets,
  type ServicePresetOption,
} from '@/lib/services/service-preset-brief';

interface CommunitySpecComparisonCardProps {
  readonly postSpecs: readonly (readonly [string, string])[];
  readonly postCost: number | null;
  readonly toolkitHref: string;
  readonly canLoadInToolkit: boolean;
}

const focusRing =
  'vt-motion-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/60 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas';

export function CommunitySpecComparisonCard({
  postSpecs,
  postCost,
  toolkitHref,
  canLoadInToolkit,
}: CommunitySpecComparisonCardProps): ReactElement {
  const { isEnglish } = useLanguage();
  const [presets, setPresets] = useState<readonly ServicePresetOption[]>([]);
  const [selectedPresetId, setSelectedPresetId] = useState('');
  const [showAllRows, setShowAllRows] = useState(false);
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

  const activePreset = useMemo(
    () => presets.find((item) => item.id === selectedPresetId) ?? presets[0] ?? null,
    [presets, selectedPresetId],
  );

  const comparison = useMemo(() => {
    if (!activePreset) return null;
    return comparePostSpecsWithPreset(postSpecs, postCost, activePreset);
  }, [activePreset, postCost, postSpecs]);

  const visibleRows = useMemo(() => {
    if (!comparison) return [];
    return showAllRows ? comparison.rows : comparison.rows.slice(0, 4);
  }, [comparison, showAllRows]);

  return (
    <div className="space-y-3 border-t border-default bg-surface/75 px-4 py-3.5">
      {presets.length > 0 && activePreset && comparison ? (
        <>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-primary">
              <GitCompareArrows className="h-4 w-4 shrink-0 text-accent-cta" aria-hidden="true" />
              <span className="truncate">
                {isEnglish ? 'Compare with Your Preset' : 'Bandingkan dengan Preset Anda'}
              </span>
            </div>

            {presets.length > 1 ? (
              <div className="min-w-0 sm:max-w-[230px]">
                <label htmlFor={selectId} className="sr-only">
                  {isEnglish ? 'Choose Toolkit preset to compare' : 'Pilih preset Toolkit'}
                </label>
                <select
                  id={selectId}
                  value={activePreset.id}
                  onChange={(event) => setSelectedPresetId(event.target.value)}
                  className={`vt-form-control min-h-11 w-full rounded-lg border border-default bg-canvas px-2.5 py-1.5 text-xs font-medium text-primary outline-none focus:border-accent-primary focus:ring-2 focus:ring-accent-primary/20 sm:min-h-9 ${focusRing}`}
                >
                  {presets.map((preset) => (
                    <option key={preset.id} value={preset.id}>
                      {preset.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <span className="truncate font-mono text-[11px] font-medium text-secondary">
                {activePreset.name}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
            <span className="inline-flex items-center rounded-md border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 font-mono tabular-nums text-emerald-700 dark:text-emerald-300">
              {comparison.sameCount} {isEnglish ? 'same' : 'sama'}
            </span>
            <span className="inline-flex items-center rounded-md border border-amber-500/35 bg-amber-500/15 px-2 py-0.5 font-mono tabular-nums text-amber-800 dark:text-amber-300">
              {comparison.differentCount} {isEnglish ? 'diff' : 'beda'}
            </span>
            {comparison.costDelta !== null && comparison.costDelta !== 0 && (
              <span
                className={`inline-flex items-center rounded-md border px-2 py-0.5 font-mono tabular-nums ${
                  comparison.costDelta < 0
                    ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'border-sky-500/30 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                }`}
              >
                {comparison.costDelta < 0
                  ? `${formatCommunityIdr(Math.abs(comparison.costDelta))} ${isEnglish ? 'lower' : 'lebih hemat'}`
                  : `+${formatCommunityIdr(comparison.costDelta)} ${isEnglish ? 'vs yours' : 'dr preset'}`}
              </span>
            )}
          </div>

          <p className="text-xs leading-relaxed text-secondary">
            {isEnglish ? comparison.platformSummaryEn : comparison.platformSummaryId}
          </p>

          {visibleRows.length > 0 && (
            <ul className="divide-y divide-default overflow-hidden rounded-lg border border-default bg-canvas">
              {visibleRows.map((row) => (
                <li
                  key={`${row.slotKey}-${row.label}`}
                  className="grid grid-cols-1 gap-1 px-3 py-2 text-xs sm:grid-cols-12 sm:items-center sm:gap-2"
                >
                  <span className="font-medium text-secondary sm:col-span-3">{row.label}</span>
                  <span className="min-w-0 truncate font-mono font-semibold text-primary sm:col-span-4">
                    {row.postValue}
                  </span>
                  <span className="min-w-0 truncate font-mono text-secondary sm:col-span-5 sm:text-right">
                    {row.presetValue ? (
                      <>
                        <span className="text-[10px] uppercase opacity-75">
                          {isEnglish ? 'Yours: ' : 'Preset: '}
                        </span>
                        <span
                          className={
                            row.status === 'same'
                              ? 'font-semibold text-emerald-700 dark:text-emerald-300'
                              : 'font-medium text-primary'
                          }
                        >
                          {row.presetValue}
                        </span>
                      </>
                    ) : (
                      <span className="text-[11px] opacity-70">
                        {isEnglish ? 'Not in preset' : 'Belum di preset'}
                      </span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            {comparison.rows.length > 4 ? (
              <button
                type="button"
                onClick={() => setShowAllRows((prev) => !prev)}
                className={`inline-flex min-h-11 items-center gap-1 rounded-lg border border-default bg-canvas px-3 py-1.5 text-xs font-semibold text-primary hover:bg-subtle sm:min-h-9 ${focusRing}`}
              >
                <span>
                  {showAllRows
                    ? isEnglish
                      ? 'Show Less'
                      : 'Ringkas'
                    : isEnglish
                      ? `Show All (${comparison.rows.length})`
                      : `Lihat Semua (${comparison.rows.length})`}
                </span>
                {showAllRows ? (
                  <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </button>
            ) : (
              <span />
            )}

            {canLoadInToolkit && (
              <Link
                href={toolkitHref}
                className={`vt-btn-tactile inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-accent-cta px-4 py-2 text-xs font-semibold text-white hover:bg-accent-cta-hover sm:text-sm ${focusRing}`}
              >
                <Sliders className="h-4 w-4" aria-hidden="true" />
                <span>{isEnglish ? 'Load in Toolkit' : 'Uji di Toolkit'}</span>
              </Link>
            )}
          </div>
        </>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <p className="min-w-0 flex-1 text-xs leading-relaxed text-secondary">
            {isEnglish
              ? 'Save a build preset in Toolkit to compare parts side-by-side, or load this rig directly to test wattage & pricing.'
              : 'Simpan preset di Toolkit untuk membandingkan part otomatis, atau muat spesifikasi ini untuk uji daya & harga terbaru.'}
          </p>
          <Link
            href={canLoadInToolkit ? toolkitHref : '/builder'}
            className={`vt-btn-tactile inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-accent-cta px-4 py-2 text-xs font-semibold text-white hover:bg-accent-cta-hover sm:text-sm ${focusRing}`}
          >
            <Sliders className="h-4 w-4" aria-hidden="true" />
            <span>
              {canLoadInToolkit
                ? isEnglish
                  ? 'Load in Toolkit'
                  : 'Uji di Toolkit'
                : isEnglish
                  ? 'Open Toolkit'
                  : 'Buka Toolkit'}
            </span>
          </Link>
        </div>
      )}
    </div>
  );
}
