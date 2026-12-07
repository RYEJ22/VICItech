'use client';

import type { ReactElement } from 'react';

// ── Types ──

export interface PixelGearAccentProps {
  readonly count?: 2 | 3;
  readonly size?: 'sm' | 'md' | 'lg';
  readonly active?: boolean;
  readonly variant?: 'inline' | 'corner' | 'badge';
  readonly label?: string;
  readonly className?: string;
}

const SIZE_MAP: Record<NonNullable<PixelGearAccentProps['size']>, { readonly width: number; readonly height: number }> = {
  sm: { width: 38, height: 24 },
  md: { width: 54, height: 32 },
  lg: { width: 68, height: 40 },
};

/**
 * Crisp pixel-grid SVG accent showing 2 or 3 interlocking toothed gears with
 * cartoonist ink outlines that spin synchronously when active and obey reduced motion.
 */
export function PixelGearAccent({
  count = 2,
  size = 'md',
  active = true,
  variant = 'inline',
  label,
  className = '',
}: PixelGearAccentProps): ReactElement {
  const dims = SIZE_MAP[size];
  const cwClass = active ? 'vt-gear-cw' : '';
  const ccwClass = active ? 'vt-gear-ccw' : '';
  const viewWidth = count === 3 ? 60 : 44;

  const gearSvg = (
    <svg
      width={dims.width}
      height={dims.height}
      viewBox={`0 0 ${viewWidth} 28`}
      shapeRendering="crispEdges"
      aria-hidden="true"
      className="vt-pixel-art shrink-0 overflow-visible"
    >
      {/* Primary 12-tooth drive gear (center 14,14) */}
      <g className={cwClass}>
        <rect x="11" y="1" width="6" height="3" fill="var(--border-pixel)" />
        <rect x="12" y="2" width="4" height="3" className="fill-accent-primary" />
        <rect x="11" y="24" width="6" height="3" fill="var(--border-pixel)" />
        <rect x="12" y="23" width="4" height="3" className="fill-accent-primary" />
        <rect x="1" y="11" width="3" height="6" fill="var(--border-pixel)" />
        <rect x="2" y="12" width="3" height="4" className="fill-accent-primary" />
        <rect x="24" y="11" width="3" height="6" fill="var(--border-pixel)" />
        <rect x="23" y="12" width="3" height="4" className="fill-accent-primary" />

        <rect x="4" y="4" width="4" height="4" fill="var(--border-pixel)" />
        <rect x="5" y="5" width="3" height="3" className="fill-accent-primary" />
        <rect x="20" y="4" width="4" height="4" fill="var(--border-pixel)" />
        <rect x="20" y="5" width="3" height="3" className="fill-accent-primary" />
        <rect x="4" y="20" width="4" height="4" fill="var(--border-pixel)" />
        <rect x="5" y="20" width="3" height="3" className="fill-accent-primary" />
        <rect x="20" y="20" width="4" height="4" fill="var(--border-pixel)" />
        <rect x="20" y="20" width="3" height="3" className="fill-accent-primary" />

        <rect x="5" y="5" width="18" height="18" fill="var(--border-pixel)" />
        <rect x="7" y="7" width="14" height="14" className="fill-primary" />
        <rect x="9" y="9" width="10" height="10" className="fill-surface" />
        <rect x="11" y="11" width="6" height="6" className="fill-accent-primary" />
        <rect x="13" y="13" width="2" height="2" className="fill-canvas" />
      </g>

      {/* Secondary meshed 8-tooth pinion gear (center 33,12) */}
      <g className={ccwClass}>
        <rect x="30" y="2" width="6" height="3" fill="var(--border-pixel)" />
        <rect x="31" y="3" width="4" height="2" className="fill-primary" />
        <rect x="30" y="19" width="6" height="3" fill="var(--border-pixel)" />
        <rect x="31" y="19" width="4" height="2" className="fill-primary" />
        <rect x="24" y="9" width="3" height="6" fill="var(--border-pixel)" />
        <rect x="25" y="10" width="2" height="4" className="fill-primary" />
        <rect x="39" y="9" width="3" height="6" fill="var(--border-pixel)" />
        <rect x="39" y="10" width="2" height="4" className="fill-primary" />

        <rect x="26" y="5" width="14" height="14" fill="var(--border-pixel)" />
        <rect x="28" y="7" width="10" height="10" className="fill-accent-primary" />
        <rect x="30" y="9" width="6" height="6" className="fill-surface" />
        <rect x="32" y="11" width="2" height="2" className="fill-canvas" />
      </g>

      {/* Optional 3rd interlocking 6-tooth micro-gear (center 49,19) */}
      {count === 3 ? (
        <g className={cwClass}>
          <rect x="47" y="10" width="4" height="3" fill="var(--border-pixel)" />
          <rect x="48" y="11" width="2" height="2" className="fill-accent-primary" />
          <rect x="47" y="25" width="4" height="3" fill="var(--border-pixel)" />
          <rect x="48" y="25" width="2" height="2" className="fill-accent-primary" />
          <rect x="40" y="17" width="3" height="4" fill="var(--border-pixel)" />
          <rect x="41" y="18" width="2" height="2" className="fill-accent-primary" />
          <rect x="55" y="17" width="3" height="4" fill="var(--border-pixel)" />
          <rect x="55" y="18" width="2" height="2" className="fill-accent-primary" />

          <rect x="43" y="13" width="12" height="12" fill="var(--border-pixel)" />
          <rect x="45" y="15" width="8" height="8" className="fill-primary" />
          <rect x="47" y="17" width="4" height="4" className="fill-accent-primary" />
          <rect x="48" y="18" width="2" height="2" className="fill-canvas" />
        </g>
      ) : null}
    </svg>
  );

  if (variant === 'corner') {
    return (
      <div
        role={label ? 'status' : undefined}
        aria-hidden={!label}
        aria-label={label}
        className={`inline-flex items-center gap-1.5 rounded-[2px] border-2 border-[var(--border-pixel)] bg-surface px-1.5 py-1 shadow-[2px_2px_0px_var(--border-pixel)] ${className}`}
      >
        {gearSvg}
        {label ? <span className="vt-pixel-tag text-primary">{label}</span> : null}
      </div>
    );
  }

  if (variant === 'badge') {
    return (
      <div
        role={label ? 'status' : undefined}
        aria-hidden={!label}
        aria-label={label}
        className={`vt-chip inline-flex items-center gap-2 rounded-[2px] border-2 border-[var(--border-pixel)] bg-surface px-2.5 py-1 shadow-[2px_2px_0px_var(--border-pixel)] ${className}`}
      >
        {gearSvg}
        {label ? <span className="vt-pixel-tag whitespace-nowrap text-primary">{label}</span> : null}
      </div>
    );
  }

  return (
    <span
      role={label ? 'status' : undefined}
      aria-hidden={!label}
      aria-label={label}
      className={`inline-flex items-center gap-1.5 ${className}`}
    >
      {gearSvg}
      {label ? <span className="vt-pixel-tag whitespace-nowrap text-secondary">{label}</span> : null}
    </span>
  );
}
