'use client';

import { Pause, Play } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ReactElement } from 'react';
import { useLanguage } from '@/components/providers/LanguageProvider';

interface BackdropEnvironment {
  readonly dark: boolean;
  readonly reducedMotion: boolean;
}

function readBackdropEnvironment(): BackdropEnvironment {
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
 * Renders headless-rendered `pixelcore` Hero backdrop artwork (`hero-pixel-light/dark.{mp4,png}`)
 * with static PNG fallback for SSR, reduced-motion preferences, hidden tabs, and user pause.
 */
export function HeroPixelBackdrop(): ReactElement {
  const { t } = useLanguage();
  const [mounted, setMounted] = useState(false);
  const [envState, setEnvState] = useState<BackdropEnvironment>({
    dark: false,
    reducedMotion: true,
  });
  const [isPageVisible, setIsPageVisible] = useState(true);
  const [isUserPaused, setIsUserPaused] = useState(false);

  useEffect(() => {
    setMounted(true);
    const syncEnv = () => setEnvState(readBackdropEnvironment());
    const syncVisibility = () => setIsPageVisible(document.visibilityState === 'visible');

    syncEnv();
    syncVisibility();

    const observer = new MutationObserver(syncEnv);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme', 'class', 'data-reduced-motion'],
    });

    const mediaQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (mediaQuery?.addEventListener) {
      mediaQuery.addEventListener('change', syncEnv);
    }
    document.addEventListener('visibilitychange', syncVisibility);

    return () => {
      observer.disconnect();
      if (mediaQuery?.removeEventListener) {
        mediaQuery.removeEventListener('change', syncEnv);
      }
      document.removeEventListener('visibilitychange', syncVisibility);
    };
  }, []);

  const showAnimatedVideo = mounted && !envState.reducedMotion && !isUserPaused && isPageVisible;
  const activeVideoSrc = envState.dark
    ? '/images/pixel/hero-pixel-dark.mp4'
    : '/images/pixel/hero-pixel-light.mp4';
  const activePosterSrc = envState.dark
    ? '/images/pixel/hero-pixel-dark.png'
    : '/images/pixel/hero-pixel-light.png';

  return (
    <div
      className="pointer-events-none absolute inset-0 z-[1] overflow-hidden"
      aria-hidden={showAnimatedVideo ? undefined : true}
    >
      {showAnimatedVideo ? (
        <video
          key={activeVideoSrc}
          src={activeVideoSrc}
          poster={activePosterSrc}
          autoPlay
          loop
          muted
          playsInline
          preload="metadata"
          aria-hidden="true"
          className="vt-pixel-art block h-full w-full select-none object-cover object-right opacity-90 dark:opacity-95"
        />
      ) : (
        <>
          <img
            src="/images/pixel/hero-pixel-light.png"
            alt=""
            width={960}
            height={540}
            aria-hidden="true"
            className="vt-pixel-art block h-full w-full select-none object-cover object-right dark:hidden"
          />
          <img
            src="/images/pixel/hero-pixel-dark.png"
            alt=""
            width={960}
            height={540}
            aria-hidden="true"
            className="vt-pixel-art hidden h-full w-full select-none object-cover object-right dark:block"
          />
        </>
      )}

      {mounted && !envState.reducedMotion ? (
        <button
          type="button"
          onClick={() => setIsUserPaused((prev) => !prev)}
          aria-pressed={isUserPaused}
          aria-label={isUserPaused ? t.hero.playBg : t.hero.pauseBg}
          className="pointer-events-auto absolute bottom-3 right-3 z-20 grid h-11 w-11 place-items-center rounded-[2px] border-2 border-[var(--border-pixel)] bg-surface text-primary shadow-[2px_2px_0px_var(--border-pixel)] transition-colors hover:border-accent-primary hover:bg-subtle active:translate-x-[2px] active:translate-y-[2px] active:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/60"
        >
          {isUserPaused ? (
            <Play className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
          ) : (
            <Pause className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
          )}
        </button>
      ) : null}
    </div>
  );
}
