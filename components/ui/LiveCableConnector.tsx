'use client';

import type { ReactElement } from 'react';

// ── Types ──

export interface LiveCableConnectorProps {
  readonly orientation?: 'horizontal' | 'vertical';
  readonly direction?: 'ltr' | 'rtl';
  readonly active?: boolean;
  readonly pulseOnHover?: boolean;
  readonly label?: string;
  readonly className?: string;
}

/**
 * Lightweight crisp pixel-grid SVG power cable with copper crimp lugs and electric surge
 * light pulses activated on hover or when live ESP32 telemetry is active.
 */
export function LiveCableConnector({
  orientation = 'horizontal',
  direction = 'ltr',
  active = false,
  pulseOnHover = true,
  label,
  className = '',
}: LiveCableConnectorProps): ReactElement {
  const isVertical = orientation === 'vertical';
  const pulseClass = active
    ? direction === 'rtl'
      ? 'vt-cable-pulse-rtl'
      : 'vt-cable-pulse-ltr'
    : pulseOnHover
      ? direction === 'rtl'
        ? 'vt-cable-pulse-hover-rtl'
        : 'vt-cable-pulse-hover-ltr'
      : '';

  if (isVertical) {
    return (
      <div
        aria-hidden={!label}
        aria-label={label}
        className={`vt-cable-hover-trigger flex flex-col items-center justify-center ${className}`}
      >
        <svg
          width="24"
          height="52"
          viewBox="0 0 24 52"
          shapeRendering="crispEdges"
          className="vt-pixel-art shrink-0"
        >
          {/* Top 2-prong pixel plug */}
          <rect x="8" y="0" width="2" height="3" fill="#FDBA74" />
          <rect x="14" y="0" width="2" height="3" fill="#FDBA74" />
          <rect x="5" y="3" width="14" height="6" fill="#18181B" />
          <rect x="7" y="4" width="10" height="4" fill="#EA580C" />

          {/* Bottom 2-prong pixel plug */}
          <rect x="5" y="43" width="14" height="6" fill="#18181B" />
          <rect x="7" y="44" width="10" height="4" fill="#EA580C" />
          <rect x="8" y="49" width="2" height="3" fill="#FDBA74" />
          <rect x="14" y="49" width="2" height="3" fill="#FDBA74" />

          {/* Black-orange insulated cable jacket */}
          <line x1="12" y1="9" x2="12" y2="43" stroke="#18181B" strokeWidth="6" />
          <line x1="12" y1="9" x2="12" y2="43" stroke="#9A3412" strokeWidth="2" />
          {pulseClass ? (
            <>
              <line
                x1="12"
                y1="9"
                x2="12"
                y2="43"
                stroke="#F97316"
                strokeWidth="4"
                className={pulseClass}
              />
              <line
                x1="12"
                y1="9"
                x2="12"
                y2="43"
                stroke="#FFF7ED"
                strokeWidth="2"
                className={pulseClass}
              />
            </>
          ) : null}
        </svg>
      </div>
    );
  }

  return (
    <div
      role={label ? 'status' : undefined}
      aria-hidden={!label}
      aria-label={label}
      className={`vt-cable-hover-trigger flex min-w-0 items-center gap-2 ${className}`}
    >
      <svg
        width="100%"
        height="18"
        viewBox="0 0 132 18"
        preserveAspectRatio="none"
        shapeRendering="crispEdges"
        className="vt-pixel-art block h-[18px] min-w-[32px] flex-1"
      >
        {/* Left & Right 2-prong copper pixel plugs */}
        <rect x="0" y="4" width="3" height="3" fill="#FDBA74" />
        <rect x="0" y="11" width="3" height="3" fill="#FDBA74" />
        <rect x="3" y="2" width="8" height="14" fill="#18181B" />
        <rect x="4" y="4" width="6" height="10" fill="#EA580C" />
        <rect x="6" y="6" width="2" height="6" fill="#FDBA74" />

        <rect x="129" y="4" width="3" height="3" fill="#FDBA74" />
        <rect x="129" y="11" width="3" height="3" fill="#FDBA74" />
        <rect x="121" y="2" width="8" height="14" fill="#18181B" />
        <rect x="122" y="4" width="6" height="10" fill="#EA580C" />
        <rect x="124" y="6" width="2" height="6" fill="#FDBA74" />

        {/* Black outer jacket & orange copper core conductor */}
        <line x1="11" y1="9" x2="121" y2="9" stroke="#18181B" strokeWidth="6" />
        <line x1="11" y1="9" x2="121" y2="9" stroke="#9A3412" strokeWidth="2" />

        {/* Animated electric surge packet */}
        {pulseClass ? (
          <>
            <line
              x1="11"
              y1="9"
              x2="121"
              y2="9"
              stroke="#F97316"
              strokeWidth="4"
              className={pulseClass}
            />
            <line
              x1="11"
              y1="9"
              x2="121"
              y2="9"
              stroke="#FFF7ED"
              strokeWidth="2"
              className={pulseClass}
            />
          </>
        ) : null}
      </svg>

      {label ? (
        <span className="vt-pixel-tag flex shrink-0 items-center gap-1.5 rounded-[2px] border border-[var(--border-pixel)] bg-surface px-2 py-0.5 text-secondary">
          <span
            className={`vt-pixel-led ${
              active ? 'vt-pixel-led-pulse bg-status-live' : 'bg-accent-primary'
            }`}
            aria-hidden="true"
          />
          <span>{label}</span>
        </span>
      ) : null}
    </div>
  );
}
