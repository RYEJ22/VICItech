'use client';

import { Pause, Play } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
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
 * Renders headless-rendered `pixelcore` full-bleed Hero workshop backdrop
 * (`hero-fullbleed-light/dark.{png,mp4}`) with permanent static PNG base layers,
 * IntersectionObserver viewport pausing, and reduced-motion compliance.
 */
export function HeroPixelBackdrop(): ReactElement {
  const { t } = useLanguage();
  const containerRef = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(false);
  const [envState, setEnvState] = useState<BackdropEnvironment>({
    dark: false,
    reducedMotion: true,
  });
  const [isPageVisible, setIsPageVisible] = useState(true);
  const [isInViewport, setIsInViewport] = useState(true);
  const [isUserPaused, setIsUserPaused] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);

  const activeVideoSrc = envState.dark
    ? '/images/pixel/hero-fullbleed-dark.mp4'
    : '/images/pixel/hero-fullbleed-light.mp4';
  const activePosterSrc = envState.dark
    ? '/images/pixel/hero-fullbleed-dark.png'
    : '/images/pixel/hero-fullbleed-light.png';

  useEffect(() => {
    setMounted(true);
    const syncEnv = () => setEnvState(readBackdropEnvironment());
    const syncVisibility = () => setIsPageVisible(document.visibilityState === 'visible');

    syncEnv();
    syncVisibility();

    const mutObserver = new MutationObserver(syncEnv);
    mutObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme', 'class', 'data-reduced-motion'],
    });

    const mediaQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (mediaQuery?.addEventListener) {
      mediaQuery.addEventListener('change', syncEnv);
    }
    document.addEventListener('visibilitychange', syncVisibility);

    let ioObserver: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined' && containerRef.current) {
      ioObserver = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (entry) setIsInViewport(entry.isIntersecting);
        },
        { threshold: 0.05 },
      );
      ioObserver.observe(containerRef.current);
    }

    return () => {
      mutObserver.disconnect();
      ioObserver?.disconnect();
      if (mediaQuery?.removeEventListener) {
        mediaQuery.removeEventListener('change', syncEnv);
      }
      document.removeEventListener('visibilitychange', syncVisibility);
    };
  }, []);

  useEffect(() => {
    setVideoReady(false);
    setVideoFailed(false);
  }, [activeVideoSrc]);

  const showAnimatedVideo =
    mounted && !envState.reducedMotion && !isUserPaused && isPageVisible && isInViewport && !videoFailed;

  return (
    <div
      ref={containerRef}
      className="pointer-events-none absolute inset-0 z-[1] overflow-hidden"
    >
      {/* Permanent static PNG base layers for instant SSR / mobile LCP & zero-blank fallback */}
      <img
        src="/images/pixel/hero-fullbleed-light.png"
        alt=""
        width={960}
        height={540}
        loading="eager"
        decoding="async"
        aria-hidden="true"
        className="vt-pixel-art block h-full w-full select-none object-cover object-right dark:hidden"
      />
      <img
        src="/images/pixel/hero-fullbleed-dark.png"
        alt=""
        width={960}
        height={540}
        loading="eager"
        decoding="async"
        aria-hidden="true"
        className="vt-pixel-art hidden h-full w-full select-none object-cover object-right dark:block"
      />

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
          onLoadedData={() => setVideoReady(true)}
          onPlaying={() => setVideoReady(true)}
          onError={() => setVideoFailed(true)}
          className={`vt-pixel-art absolute inset-0 block h-full w-full select-none object-cover object-right transition-opacity duration-200 ${
            videoReady ? 'opacity-100' : 'opacity-0'
          }`}
        />
      ) : null}

      {mounted && !envState.reducedMotion ? (
        <button
          type="button"
          onClick={() => setIsUserPaused((prev) => !prev)}
          aria-pressed={isUserPaused}
          aria-label={isUserPaused ? t.hero.playBg : t.hero.pauseBg}
          className="pointer-events-auto absolute bottom-4 right-4 z-20 grid h-11 w-11 place-items-center rounded-[2px] border-2 border-[#18181B] bg-surface text-primary shadow-[2px_2px_0px_#18181B] transition-colors hover:border-accent-primary hover:bg-subtle active:translate-x-[2px] active:translate-y-[2px] active:shadow-none dark:border-[#2E3440] dark:shadow-[2px_2px_0px_#07080B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/60"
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
