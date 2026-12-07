'use client';

import type { ReactElement } from 'react';

// ── Types ──

export interface PixelGearIconProps {
  readonly spinning?: boolean;
  readonly size?: number;
  readonly className?: string;
}

/**
 * Crisp 14×14 pixel-grid SVG gear icon that steps smoothly when spinning and freezes
 * automatically under reduced-motion preferences.
 */
export function PixelGearIcon({
  spinning = true,
  size = 14,
  className = '',
}: PixelGearIconProps): ReactElement {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 14 14"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className={`vt-pixel-art shrink-0 ${spinning ? 'vt-gear-cw' : ''} ${className}`}
    >
      <rect x="5" y="0" width="4" height="2" fill="currentColor" />
      <rect x="5" y="12" width="4" height="2" fill="currentColor" />
      <rect x="0" y="5" width="2" height="4" fill="currentColor" />
      <rect x="12" y="5" width="2" height="4" fill="currentColor" />
      <rect x="2" y="2" width="2" height="2" fill="currentColor" />
      <rect x="10" y="2" width="2" height="2" fill="currentColor" />
      <rect x="2" y="10" width="2" height="2" fill="currentColor" />
      <rect x="10" y="10" width="2" height="2" fill="currentColor" />
      <rect x="3" y="3" width="8" height="8" fill="currentColor" />
      <rect x="5" y="5" width="4" height="4" fill="#FAF9F6" opacity="0.92" />
    </svg>
  );
}
