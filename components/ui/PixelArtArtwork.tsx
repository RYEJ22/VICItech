'use client';

import type { ReactElement } from 'react';

// ── Types ──

export interface PixelArtArtworkProps {
  readonly alt: string;
  readonly width: number;
  readonly height: number;
  readonly src?: string;
  readonly lightSrc?: string;
  readonly darkSrc?: string;
  readonly className?: string;
  readonly imgClassName?: string;
  readonly priority?: boolean;
  readonly framed?: boolean;
  readonly caption?: string;
  readonly badgeLabel?: string;
  readonly badgeVariant?: 'live' | 'simulated' | 'sample';
}

const BADGE_CLASS: Record<NonNullable<PixelArtArtworkProps['badgeVariant']>, string> = {
  live: 'vt-badge-live',
  simulated: 'vt-badge-simulated',
  sample: 'vt-badge-sample',
};

/**
 * Renders pre-rendered WebGL2-lit pixel art as crisp static PNGs (`image-rendering: pixelated`)
 * with instant CSS-driven Light/Dark switching, zero hydration mismatch, and zero runtime WebGL cost.
 */
export function PixelArtArtwork({
  alt,
  width,
  height,
  src,
  lightSrc,
  darkSrc,
  className = '',
  imgClassName = '',
  priority = false,
  framed = true,
  caption,
  badgeLabel,
  badgeVariant = 'live',
}: PixelArtArtworkProps): ReactElement {
  const resolvedLight = lightSrc ?? src ?? '';
  const resolvedDark = darkSrc ?? src ?? resolvedLight;
  const hasDualSource = Boolean(lightSrc && darkSrc && lightSrc !== darkSrc);
  const loadingMode = priority ? 'eager' : 'lazy';
  const fetchPriority = priority ? 'high' : 'auto';
  const sharedImgClasses = `vt-pixel-art block h-full w-full select-none object-cover ${imgClassName}`;

  const frameClasses = framed
    ? 'vt-pixel-frame overflow-hidden rounded-[2px] border-2 border-[#18181B] bg-surface shadow-[3px_3px_0px_#18181B] dark:border-[#2E3440] dark:shadow-[3px_3px_0px_#07080B]'
    : 'overflow-hidden';

  return (
    <figure className={`${frameClasses} ${className}`}>
      <div
        className="relative w-full overflow-hidden bg-subtle"
        style={{ aspectRatio: `${width} / ${height}` }}
      >
        {hasDualSource ? (
          <>
            <img
              src={resolvedLight}
              alt={alt}
              width={width}
              height={height}
              loading={loadingMode}
              decoding="async"
              fetchPriority={fetchPriority}
              className={`${sharedImgClasses} block dark:hidden`}
            />
            <img
              src={resolvedDark}
              alt={alt}
              width={width}
              height={height}
              loading={loadingMode}
              decoding="async"
              fetchPriority={fetchPriority}
              className={`${sharedImgClasses} hidden dark:block`}
            />
          </>
        ) : (
          <img
            src={resolvedLight}
            alt={alt}
            width={width}
            height={height}
            loading={loadingMode}
            decoding="async"
            fetchPriority={fetchPriority}
            className={sharedImgClasses}
          />
        )}
      </div>
      {(caption || badgeLabel) && (
        <figcaption className="flex flex-wrap items-center justify-between gap-2 border-t-2 border-[#18181B] bg-surface px-3 py-2 dark:border-[#2E3440]">
          {caption ? (
            <span className="font-mono text-[11px] font-semibold tracking-wide text-primary">
              {caption}
            </span>
          ) : (
            <span />
          )}
          {badgeLabel ? (
            <span
              data-badge-essential="true"
              className={`${BADGE_CLASS[badgeVariant]} rounded-[2px] !px-2 !py-0.5 !text-[10px]`}
            >
              {badgeLabel}
            </span>
          ) : null}
        </figcaption>
      )}
    </figure>
  );
}
