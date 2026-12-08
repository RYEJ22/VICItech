'use client';

import Link from 'next/link';
import { ArrowRight, Bot, Lock, ShieldCheck, Sparkles } from 'lucide-react';
import type { ReactElement } from 'react';
import { useLanguage } from '@/components/providers/LanguageProvider';

import { HERO_CONTENT, HERO_SLIDES } from './hero-content';
import type { HeroContent, HeroSlides } from './hero-content';
import { HeroPixelBackdrop } from './hero-pixel-backdrop';
import { PixelGearIcon } from '@/components/ui/PixelGearIcon';
import { LiveCableConnector } from '@/components/ui/LiveCableConnector';
import styles from './hero.module.css';

interface HeroProps {
  readonly content?: HeroContent;
  readonly slides?: HeroSlides;
}

const TRUST_PILLAR_META = [
  { icon: ShieldCheck, href: '/qc-panel' },
  { icon: Lock, href: '/cookies' },
  { icon: Bot, href: '/toolkit/konsultan-ai' },
  { icon: Sparkles, href: '/builder' },
] as const;

export function Hero({
  content = HERO_CONTENT,
  slides = HERO_SLIDES,
}: HeroProps): ReactElement {
  const { t, isEnglish } = useLanguage();
  const firstSlide = slides[0];
  const eyebrow = isEnglish ? t.hero.eyebrow : content.eyebrow;
  const headline = isEnglish ? t.hero.headline : content.headline || firstSlide.headline;
  const subheadline = isEnglish
    ? t.hero.subheadline
    : content.subheadline || content.description || firstSlide.subheadline;
  const primaryCta = {
    href: (content.primaryCta || firstSlide.primaryCta).href,
    label: isEnglish ? t.hero.primaryCta : (content.primaryCta || firstSlide.primaryCta).label,
  };
  const secondaryCta = {
    href: (content.secondaryCta || firstSlide.secondaryCta).href,
    label: isEnglish ? t.hero.secondaryCta : (content.secondaryCta || firstSlide.secondaryCta).label,
  };

  return (
    <>
      <section
        aria-labelledby="hero-heading"
        className={`relative isolate flex items-center overflow-hidden bg-canvas ${styles.hero}`}
        style={{ position: 'relative', isolation: 'isolate', overflow: 'hidden' }}
      >
        <HeroPixelBackdrop />

        {/* Left-to-right gradient mask preserving high text contrast over full-bleed pixel art */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[2] bg-gradient-to-r from-[#FAF9F6] via-[#FAF9F6]/85 to-transparent dark:from-[#0E1015] dark:via-[#0E1015]/85 dark:to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[2] bg-[#FAF9F6]/55 dark:bg-[#0E1015]/55 md:hidden"
        />

        <div
          className={`relative z-10 mx-auto w-full max-w-7xl px-4 pb-6 pt-24 sm:px-6 md:pt-28 lg:px-8 ${styles.content}`}
          style={{ position: 'relative', zIndex: 10 }}
        >
          <div className="max-w-xl pb-12 sm:pb-14 lg:max-w-2xl lg:pb-16">
            <p
              className={`vt-chip inline-flex items-center gap-2 rounded-[2px] border-2 border-[#18181B] px-3.5 py-1.5 text-xs font-semibold tracking-wide text-primary shadow-[2px_2px_0px_#18181B] dark:border-[#2E3440] dark:shadow-[2px_2px_0px_#07080B] ${styles.stagger1}`}
            >
              <span className="vt-pixel-led vt-pixel-led-pulse bg-accent-primary" aria-hidden="true" />
              <span>{eyebrow}</span>
            </p>

            <h1
              id="hero-heading"
              className={`mt-5 text-4xl font-extrabold leading-[1.06] tracking-tight [text-wrap:balance] sm:text-5xl lg:text-[3.5rem] ${styles.headline} ${styles.stagger2}`}
            >
              {headline}
            </h1>
            <p
              className={`mt-5 max-w-[60ch] text-base leading-relaxed sm:text-lg ${styles.description} ${styles.stagger3}`}
            >
              {subheadline}
            </p>
            <div
              className={`mt-8 flex flex-wrap items-center gap-3 sm:mt-9 sm:gap-4 ${styles.stagger4}`}
            >
              <Link
                href={primaryCta.href}
                className={`vt-motion-press motion-reduce:active:transform-none inline-flex min-h-12 items-center justify-center gap-2 rounded-[2px] px-6 text-sm font-semibold sm:text-base ${styles.ctaPrimary}`}
              >
                <PixelGearIcon spinning size={14} />
                <span>{primaryCta.label}</span>
                <ArrowRight className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              </Link>
              <Link
                href={secondaryCta.href}
                className={`vt-motion-press motion-reduce:active:transform-none inline-flex min-h-12 items-center justify-center rounded-[2px] px-5 text-sm font-semibold sm:text-base ${styles.ctaSecondary}`}
              >
                {secondaryCta.label}
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Energized pixel power-bus bridge connecting Hero directly into the 4-pillar strip */}
      <div className="border-t-2 border-[#18181B] bg-surface/95 dark:border-[#2E3440]">
        <LiveCableConnector
          orientation="horizontal"
          active
          pulseOnHover
          label={isEnglish ? 'ESP32 POWER BUS · LIVE' : 'BUS DAYA ESP32 · AKTIF'}
          className="mx-auto max-w-7xl flex-wrap px-4 py-2 sm:flex-nowrap sm:px-6 lg:px-8"
        />
      </div>

      {/* Sleek Compact Trust Strip */}
      <section
        aria-label={t.hero.trustAria}
        className="border-y-2 border-[#18181B] bg-surface dark:border-[#2E3440]"
      >
        <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:px-8">
          <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4 lg:gap-4">
            {TRUST_PILLAR_META.map((meta, index) => {
              const Icon = meta.icon;
              const copy = t.hero.pillars[index];
              return (
                <li key={meta.href}>
                  <Link
                    href={meta.href}
                    className="group flex min-h-11 items-center gap-3 rounded-[2px] border-2 border-[#18181B] bg-surface px-3 py-2.5 shadow-[3px_3px_0px_#18181B] transition-all duration-200 ease-smooth hover:border-accent-primary hover:bg-canvas active:translate-x-[2px] active:translate-y-[2px] active:shadow-none dark:border-[#2E3440] dark:shadow-[3px_3px_0px_#07080B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/50"
                  >
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[2px] border-2 border-[#18181B] bg-accent-subtle text-accent-primary transition-colors group-hover:bg-accent-primary group-hover:text-white dark:border-[#2E3440]">
                      <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-bold text-primary">{copy.title}</span>
                        {copy.badge ? (
                          <span className="vt-badge-simulated font-mono !px-1.5 !py-0.5 !text-[10px]">
                            {copy.badge}
                          </span>
                        ) : null}
                      </span>
                      <span className="mt-0.5 block truncate text-[11px] text-secondary">
                        {copy.subtitle}
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      </section>
    </>
  );
}
