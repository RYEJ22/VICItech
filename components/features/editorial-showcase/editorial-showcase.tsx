'use client';

import Link from 'next/link';
import {
  ArrowRight,
  Cpu,
  Layers,
  Lock,
  RefreshCw,
  ShieldCheck,
  Sliders,
} from 'lucide-react';
import type { ReactElement } from 'react';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { RevealOnScroll } from '@/components/ui/RevealOnScroll';
import { PixelGearDivider } from '@/components/ui/PixelGearDivider';
import { LiveCableConnector } from '@/components/ui/LiveCableConnector';
import { PixelCoreVideo } from '@/components/ui/PixelCoreVideo';
import {
  SHOWCASE_MANIFESTO,
  SHOWCASE_PILLAR_ROWS,
  TECHNICAL_CALLOUTS,
  WORKFLOW_STEP_CARDS,
  type DataBadgeVariant,
  type ShowcaseIconKey,
  type TechnicalCallout,
} from './editorial-showcase-content';
import { EditorialShowcaseSteps } from './editorial-showcase-steps';
import { TriPillarBento } from './tri-pillar-bento';
import styles from './editorial-showcase.module.css';

interface EditorialShowcaseProps {
  readonly onNavigate?: (moduleId: string, view?: string) => void;
}

function CalloutIcon({
  iconKey,
  className,
}: {
  readonly iconKey: ShowcaseIconKey;
  readonly className: string;
}): ReactElement {
  switch (iconKey) {
    case 'shield':
      return <ShieldCheck className={className} strokeWidth={1.75} aria-hidden="true" />;
    case 'lock':
      return <Lock className={className} strokeWidth={1.75} aria-hidden="true" />;
    case 'sliders':
      return <Sliders className={className} strokeWidth={1.75} aria-hidden="true" />;
    case 'refresh':
      return <RefreshCw className={className} strokeWidth={1.75} aria-hidden="true" />;
    case 'layers':
      return <Layers className={className} strokeWidth={1.75} aria-hidden="true" />;
    case 'cpu':
      return <Cpu className={className} strokeWidth={1.75} aria-hidden="true" />;
  }
}

function badgeClass(variant: DataBadgeVariant): string {
  if (variant === 'live') return 'vt-badge-live';
  if (variant === 'simulated') return 'vt-badge-simulated';
  return 'vt-badge-sample';
}

function resolveShowcaseHref(targetModule: string, targetView?: string): string {
  switch (targetModule) {
    case 'builder':
      return '/builder';
    case 'qc':
      return '/qc-panel';
    case 'tradein':
      return '/trade-in';
    case 'library':
      return targetView === 'upgrade' ? '/market?view=upgrade' : '/market?view=catalog';
    case 'market':
      return '/market';
    case 'community':
      return '/community';
    default:
      return '/';
  }
}

function CalloutCard({
  item,
  onNavigate,
}: {
  readonly item: TechnicalCallout;
  readonly onNavigate?: (moduleId: string, view?: string) => void;
}): ReactElement {
  const content = (
    <div className="flex items-start gap-3">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[2px] border-2 border-[#18181B] bg-subtle text-accent-primary dark:border-[#2E3440]">
        <CalloutIcon iconKey={item.iconKey} className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <span className={`${badgeClass(item.badgeVariant)} rounded-[2px]`}>{item.badgeLabel}</span>
        <h3 className="tracking-tight mt-2 font-sans text-base font-bold text-primary [text-wrap:balance]">
          {item.title}
        </h3>
        <p className="mt-1 text-xs leading-relaxed text-secondary">{item.summary}</p>
      </div>
    </div>
  );

  const sharedClasses =
    'block min-h-11 w-full rounded-[2px] border-2 border-[#18181B] bg-surface p-4 text-left shadow-[3px_3px_0px_#18181B] transition-all hover:border-accent-primary hover:bg-subtle active:translate-x-[2px] active:translate-y-[2px] active:shadow-none dark:border-[#2E3440] dark:shadow-[3px_3px_0px_#07080B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/60';

  if (onNavigate) {
    return (
      <button
        type="button"
        onClick={() => onNavigate(item.targetModule, item.targetView)}
        className={sharedClasses}
      >
        {content}
      </button>
    );
  }

  return (
    <Link
      href={resolveShowcaseHref(item.targetModule, item.targetView)}
      className={sharedClasses}
    >
      {content}
    </Link>
  );
}

export function EditorialShowcase({ onNavigate }: EditorialShowcaseProps): ReactElement {
  const { t } = useLanguage();
  const s = t.showcase;
  const localizedCallouts: TechnicalCallout[] = TECHNICAL_CALLOUTS.map((item) => {
    const tr = s.callouts[item.id];
    return tr
      ? { ...item, badgeLabel: tr.badgeLabel, title: tr.title, summary: tr.summary }
      : item;
  });
  const leftCallouts = localizedCallouts.filter(
    (item) => item.position === 'top-left' || item.position === 'bottom-left',
  );
  const rightCallouts = localizedCallouts.filter(
    (item) => item.position === 'top-right' || item.position === 'bottom-right',
  );

  return (
    <section
      aria-label={s.sectionAria}
      className="bg-canvas pb-24 pt-12 sm:pb-24 sm:pt-16"
    >
      <div className="mx-auto max-w-7xl space-y-14 px-4 sm:space-y-16 sm:px-6 lg:px-8">
        {/* Tri-Pillar Moat Asymmetric Bento Grid */}
        <RevealOnScroll>
          <TriPillarBento />
        </RevealOnScroll>

        <PixelGearDivider label="VICITECH CORE · PRECISION MECHANISM" />

        {/* Editorial Manifesto Band */}
        <RevealOnScroll>
        <div className={`rounded-[2px] border-2 border-[#18181B] px-6 py-10 text-center shadow-[3px_3px_0px_#18181B] dark:border-[#2E3440] dark:shadow-[3px_3px_0px_#07080B] sm:px-10 sm:py-14 ${styles.manifestoBand ?? ''}`}>
          <span className="inline-flex items-center rounded-[2px] border-2 border-[#18181B] bg-surface px-3.5 py-1 text-xs font-semibold text-accent-hover shadow-[2px_2px_0px_#18181B] dark:border-[#2E3440] dark:shadow-[2px_2px_0px_#07080B]">
            {s.manifestoBadge}
          </span>
          <h2 className="mx-auto mt-5 max-w-3xl font-sans text-3xl font-extrabold leading-tight tracking-tight text-primary [text-wrap:balance] sm:text-4xl">
            {s.manifestoHeadline}
          </h2>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            {onNavigate ? (
              <button
                type="button"
                onClick={() => onNavigate(SHOWCASE_MANIFESTO.ctaModule)}
                className="vt-motion-press vt-btn-primary inline-flex min-h-11 items-center gap-2 rounded-[2px] border-2 border-[#18181B] bg-accent-primary px-6 py-2.5 text-sm font-semibold text-white shadow-[3px_3px_0px_#18181B] transition-all duration-200 ease-smooth hover:bg-accent-hover active:translate-x-[2px] active:translate-y-[2px] active:shadow-none dark:border-[#2E3440] dark:shadow-[3px_3px_0px_#07080B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/50"
              >
                <span>{s.manifestoPrimaryCta}</span>
                <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
            ) : (
              <Link
                href={resolveShowcaseHref(SHOWCASE_MANIFESTO.ctaModule)}
                className="vt-motion-press vt-btn-primary inline-flex min-h-11 items-center gap-2 rounded-[2px] border-2 border-[#18181B] bg-accent-primary px-6 py-2.5 text-sm font-semibold text-white shadow-[3px_3px_0px_#18181B] transition-all duration-200 ease-smooth hover:bg-accent-hover active:translate-x-[2px] active:translate-y-[2px] active:shadow-none dark:border-[#2E3440] dark:shadow-[3px_3px_0px_#07080B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/50"
              >
                <span>{s.manifestoPrimaryCta}</span>
                <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </Link>
            )}
            <Link
              href={SHOWCASE_MANIFESTO.secondaryHref}
              className="vt-motion-press vt-btn-ghost inline-flex min-h-11 items-center gap-2 rounded-[2px] border-2 border-[#18181B] bg-surface px-5 py-2.5 text-sm font-semibold text-primary shadow-[3px_3px_0px_#18181B] transition-all duration-200 ease-smooth hover:bg-subtle active:translate-x-[2px] active:translate-y-[2px] active:shadow-none dark:border-[#2E3440] dark:shadow-[3px_3px_0px_#07080B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/50"
            >
              <span>{s.manifestoSecondaryCta}</span>
            </Link>
          </div>
        </div>
        </RevealOnScroll>

        <PixelGearDivider label="HARDWARE TELEMETRY · 15-POINT QC" />

        {/* Reference 00:09–00:13: 4-Corner Hardware Diagram with Technical Callouts */}
        <RevealOnScroll>
        <div className={`rounded-[2px] border-2 border-[#18181B] p-5 shadow-[3px_3px_0px_#18181B] dark:border-[#2E3440] dark:shadow-[3px_3px_0px_#07080B] sm:p-8 ${styles.diagramFrame ?? ''}`}>
          <div className="mb-6 max-w-2xl">
            <span className="vt-badge-simulated rounded-[2px]">{s.diagramBadge}</span>
            <h2 className="tracking-tight mt-3 font-sans text-2xl font-bold text-primary [text-wrap:balance] sm:text-3xl">
              {s.diagramHeadline}
            </h2>
          </div>

          <div className="grid gap-3 lg:grid-cols-12 lg:items-center lg:gap-4">
            <div className="space-y-4 lg:col-span-4">
              {leftCallouts.map((item) => (
                <div key={item.id} className="group relative flex items-center gap-2">
                  <CalloutCard item={item} onNavigate={onNavigate} />
                  <LiveCableConnector
                    direction="ltr"
                    pulseOnHover
                    className="hidden w-10 shrink-0 lg:flex"
                  />
                </div>
              ))}
            </div>

            <LiveCableConnector
              orientation="vertical"
              pulseOnHover
              className="my-1 flex lg:hidden"
            />

            <div className="lg:col-span-4">
              <PixelCoreVideo
                lightVideoSrc="/images/pixel/vicitech-core-light.mp4"
                darkVideoSrc="/images/pixel/vicitech-core-dark.mp4"
                lightPosterSrc="/images/pixel/vicitech-core-light.png"
                darkPosterSrc="/images/pixel/vicitech-core-dark.png"
                width={640}
                height={360}
                alt="Mekanisme gir ViciTech Core terhubung kabel daya berpulsa listrik ke modul sensor ESP32"
                caption="CORE MECHANISM · GEAR + ESP32 SURGE"
                badgeLabel={s.diagramBadge}
                badgeVariant="simulated"
                className="mx-auto w-full max-w-sm"
              />
            </div>

            <LiveCableConnector
              orientation="vertical"
              pulseOnHover
              className="my-1 flex lg:hidden"
            />

            <div className="space-y-4 lg:col-span-4">
              {rightCallouts.map((item) => (
                <div key={item.id} className="group relative flex items-center gap-2">
                  <LiveCableConnector
                    direction="rtl"
                    pulseOnHover
                    className="hidden w-10 shrink-0 lg:flex"
                  />
                  <CalloutCard item={item} onNavigate={onNavigate} />
                </div>
              ))}
            </div>
          </div>
        </div>
        </RevealOnScroll>

        {/* Interactive Stacked Step Deck (00:14–00:21) + Editorial Pillar List (00:22–00:27) */}
        <LiveCableConnector
          pulseOnHover
          label="TOOLKIT -> IOT QC -> MARKET PIPELINE"
        />

        <RevealOnScroll>
          <EditorialShowcaseSteps
            steps={WORKFLOW_STEP_CARDS}
            pillars={SHOWCASE_PILLAR_ROWS}
            onNavigate={onNavigate}
          />
        </RevealOnScroll>

        {/* Reference 00:28–00:30: Closing Watermark Banner CTA */}
        <RevealOnScroll>
        <div className={`rounded-[2px] border-2 border-[#18181B] p-6 shadow-[3px_3px_0px_#18181B] dark:border-[#2E3440] dark:shadow-[3px_3px_0px_#07080B] sm:p-10 ${styles.watermarkBanner ?? ''}`}>
          <svg
            aria-hidden="true"
            focusable="false"
            viewBox="0 0 430 104"
            className={`block h-12 w-auto max-w-full sm:h-[4.5rem] lg:h-24 ${styles.watermarkText ?? ''}`}
          >
            <text
              x="0"
              y="82"
              fill="currentColor"
              fontSize="94"
              fontWeight="700"
              letterSpacing="-0.025em"
              style={{ fontFamily: 'var(--font-sans, "Plus Jakarta Sans", Arial, sans-serif)' }}
            >
              ViciTech
            </text>
          </svg>
          <div className="relative -mt-3 flex flex-wrap items-center justify-between gap-6 sm:-mt-5">
            <div className="max-w-xl">
              <h2 className="tracking-tight font-sans text-2xl font-bold text-primary [text-wrap:balance] sm:text-3xl">
                {s.closingHeadline}
              </h2>
              <p className="mt-2 max-w-[65ch] text-sm leading-relaxed text-secondary">
                {s.closingDesc}
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/community"
                className="vt-motion-press vt-btn-primary inline-flex min-h-11 items-center gap-2 rounded-[2px] border-2 border-[#18181B] bg-accent-cta px-5 py-2.5 text-sm font-semibold text-white shadow-[3px_3px_0px_#18181B] transition hover:bg-accent-cta-hover active:translate-x-[2px] active:translate-y-[2px] active:shadow-none dark:border-[#2E3440] dark:shadow-[3px_3px_0px_#07080B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/60"
              >
                <span>{s.closingPrimaryCta}</span>
                <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </Link>
              <Link
                href="/partners"
                className="vt-motion-press vt-btn-ghost inline-flex min-h-11 items-center gap-2 rounded-[2px] border-2 border-[#18181B] bg-subtle px-5 py-2.5 text-sm font-medium text-primary shadow-[3px_3px_0px_#18181B] transition hover:bg-canvas active:translate-x-[2px] active:translate-y-[2px] active:shadow-none dark:border-[#2E3440] dark:shadow-[3px_3px_0px_#07080B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/60"
              >
                <span>{s.closingSecondaryCta}</span>
              </Link>
            </div>
          </div>
        </div>
        </RevealOnScroll>
      </div>
    </section>
  );
}
