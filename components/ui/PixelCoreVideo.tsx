'use client';

import { useEffect, useState } from 'react';
import type { ReactElement } from 'react';

// ── Types ──

export interface PixelCoreVideoProps {
  readonly lightVideoSrc: string;
  readonly darkVideoSrc: string;
  readonly lightPosterSrc: string;
  readonly darkPosterSrc: string;
  readonly alt: string;
  readonly width?: number;
  readonly height?: number;
  readonly caption?: string;
  readonly badgeLabel?: string;
  readonly badgeVariant?: 'live' | 'simulated' | 'sample';
  readonly className?: string;
}

const BADGE_CLASS: Record<NonNullable<PixelCoreVideoProps['badgeVariant']>, string> = {
  live: 'vt-badge-live',
  simulated: 'vt-badge-simulated',
  sample: 'vt-badge-sample',
};

function readEnvironmentState(): { readonly dark: boolean; readonly reducedMotion: boolean } {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { dark: false, reducedMotion: true };
  }
  const root = document.documentElement;
  const dark = root.getAttribute('data-theme') === 'dark' || root.classList.contains('dark');
  const attrReduced = root.getAttribute('data-reduced-motion') === 'true';
  const mediaReduced = Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
  return { dark, reducedMotion: attrReduced || mediaReduced };
}

/**
 * Renders pre-rendered seamless looping pixelcore MP4 artwork with automatic static PNG fallback
 * before hydration and whenever reduced-motion is active. Never mounts a live WebGL2 canvas.
 */
export function PixelCoreVideo({
  lightVideoSrc,
  darkVideoSrc,
  lightPosterSrc,
  darkPosterSrc,
  alt,
  width = 640,
  height = 360,
  caption,
  badgeLabel,
  badgeVariant = 'live',
  className = '',
}: PixelCoreVideoProps): ReactElement {
  const [mounted, setMounted] = useState(false);
  const [envState, setEnvState] = useState<{ readonly dark: boolean; readonly reducedMotion: boolean }>({
    dark: false,
    reducedMotion: true,
  });

  useEffect(() => {
    setMounted(true);
    const sync = () => setEnvState(readEnvironmentState());
    sync();

    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme', 'class', 'data-reduced-motion'],
    });

    const mediaQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (mediaQuery?.addEventListener) {
      mediaQuery.addEventListener('change', sync);
    }

    return () => {
      observer.disconnect();
      if (mediaQuery?.removeEventListener) {
        mediaQuery.removeEventListener('change', sync);
      }
    };
  }, []);

  const showVideo = mounted && !envState.reducedMotion;
  const activeVideoSrc = envState.dark ? darkVideoSrc : lightVideoSrc;
  const activePosterSrc = envState.dark ? darkPosterSrc : lightPosterSrc;

  return (
    <figure className={`vt-pixel-frame overflow-hidden rounded-xl bg-surface ${className}`}>
      <div
        className="relative w-full overflow-hidden bg-subtle"
        style={{ aspectRatio: `${width} / ${height}` }}
      >
        {showVideo ? (
          <video
            key={activeVideoSrc}
            src={activeVideoSrc}
            poster={activePosterSrc}
            width={width}
            height={height}
            autoPlay
            loop
            muted
            playsInline
            preload="metadata"
            aria-label={alt}
            className="vt-pixel-art block h-full w-full object-cover"
          />
        ) : (
          <>
            <img
              src={lightPosterSrc}
              alt={alt}
              width={width}
              height={height}
              loading="lazy"
              decoding="async"
              className="vt-pixel-art block h-full w-full select-none object-cover dark:hidden"
            />
            <img
              src={darkPosterSrc}
              alt={alt}
              width={width}
              height={height}
              loading="lazy"
              decoding="async"
              className="vt-pixel-art hidden h-full w-full select-none object-cover dark:block"
            />
          </>
        )}
      </div>
      {(caption || badgeLabel) && (
        <figcaption className="flex flex-wrap items-center justify-between gap-2 border-t-2 border-default bg-surface px-3 py-2">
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
              className={`${BADGE_CLASS[badgeVariant]} !px-2 !py-0.5 !text-[10px]`}
            >
              {badgeLabel}
            </span>
          ) : null}
        </figcaption>
      )}
    </figure>
  );
}
