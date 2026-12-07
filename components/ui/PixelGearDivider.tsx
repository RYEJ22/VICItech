'use client';

import type { ReactElement } from 'react';

// ── Types ──

export interface PixelGearDividerProps {
  readonly active?: boolean;
  readonly label?: string;
  readonly badgeLabel?: string;
  readonly badgeVariant?: 'live' | 'simulated' | 'sample';
  readonly className?: string;
}

const BADGE_CLASS: Record<NonNullable<PixelGearDividerProps['badgeVariant']>, string> = {
  live: 'vt-badge-live',
  simulated: 'vt-badge-simulated',
  sample: 'vt-badge-sample',
};

/**
 * Crisp SVG pixel-grid section divider featuring interlocking mechanical gears
 * with stepped animation and full reduced-motion support.
 */
export function PixelGearDivider({
  active = true,
  label,
  badgeLabel,
  badgeVariant = 'live',
  className = '',
}: PixelGearDividerProps): ReactElement {
  return (
    <div
      role="separator"
      aria-label={label || 'ViciTech Mechanical Core Divider'}
      className={`flex w-full min-w-0 items-center gap-3 py-1 ${className}`}
    >
      <div className="vt-pixel-divider min-w-[24px] flex-1" aria-hidden="true" />

      <div className="vt-chip inline-flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-1.5">
        <svg
          width="44"
          height="24"
          viewBox="0 0 44 24"
          shapeRendering="crispEdges"
          aria-hidden="true"
          className="vt-pixel-art shrink-0 overflow-visible"
        >
          {/* Primary 12-tooth drive gear (center 13,12) */}
          <g className={active ? 'vt-gear-cw' : ''}>
            <rect x="11" y="2" width="4" height="3" className="fill-accent-primary" />
            <rect x="11" y="19" width="4" height="3" className="fill-accent-primary" />
            <rect x="3" y="10" width="3" height="4" className="fill-accent-primary" />
            <rect x="20" y="10" width="3" height="4" className="fill-accent-primary" />
            <rect x="5" y="4" width="3" height="3" className="fill-accent-primary" />
            <rect x="18" y="4" width="3" height="3" className="fill-accent-primary" />
            <rect x="5" y="17" width="3" height="3" className="fill-accent-primary" />
            <rect x="18" y="17" width="3" height="3" className="fill-accent-primary" />
            <rect x="6" y="5" width="14" height="14" className="fill-primary" />
            <rect x="8" y="7" width="10" height="10" className="fill-surface" />
            <rect x="10" y="9" width="6" height="6" className="fill-accent-primary" />
            <rect x="12" y="11" width="2" height="2" className="fill-canvas" />
          </g>

          {/* Secondary meshed pinion gear (center 32,12) */}
          <g className={active ? 'vt-gear-ccw' : ''}>
            <rect x="30" y="4" width="4" height="2" className="fill-primary" />
            <rect x="30" y="18" width="4" height="2" className="fill-primary" />
            <rect x="24" y="10" width="2" height="4" className="fill-primary" />
            <rect x="38" y="10" width="2" height="4" className="fill-primary" />
            <rect x="26" y="6" width="12" height="12" className="fill-accent-primary" />
            <rect x="28" y="8" width="8" height="8" className="fill-surface" />
            <rect x="30" y="10" width="4" height="4" className="fill-primary" />
            <rect x="31" y="11" width="2" height="2" className="fill-canvas" />
          </g>
        </svg>

        {label ? (
          <span className="vt-pixel-tag whitespace-nowrap text-primary">{label}</span>
        ) : null}

        {badgeLabel ? (
          <span
            data-badge-essential="true"
            className={`${BADGE_CLASS[badgeVariant]} !px-2 !py-0.5 !text-[10px]`}
          >
            {badgeLabel}
          </span>
        ) : null}
      </div>

      <div className="vt-pixel-divider min-w-[24px] flex-1" aria-hidden="true" />
    </div>
  );
}
