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
          width="20"
          height="44"
          viewBox="0 0 20 44"
          shapeRendering="crispEdges"
          className="vt-pixel-art shrink-0"
        >
          <rect x="5" y="0" width="10" height="5" className="fill-accent-primary" />
          <rect x="5" y="39" width="10" height="5" className="fill-accent-primary" />
          <line x1="10" y1="5" x2="10" y2="39" stroke="#1C1917" strokeWidth="6" />
          <line x1="10" y1="5" x2="10" y2="39" stroke="#EA580C" strokeWidth="2" />
          {pulseClass ? (
            <>
              <line
                x1="10"
                y1="5"
                x2="10"
                y2="39"
                stroke="#FDBA74"
                strokeWidth="3"
                className={pulseClass}
              />
              <line
                x1="10"
                y1="5"
                x2="10"
                y2="39"
                stroke="#FFF7ED"
                strokeWidth="1.5"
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
        height="16"
        viewBox="0 0 120 16"
        preserveAspectRatio="none"
        shapeRendering="crispEdges"
        className="vt-pixel-art block h-4 min-w-[28px] flex-1"
      >
        {/* Copper crimp plugs at left & right terminals */}
        <rect x="0" y="3" width="6" height="10" fill="#EA580C" />
        <rect x="114" y="3" width="6" height="10" fill="#EA580C" />
        <rect x="2" y="5" width="2" height="6" fill="#FDBA74" />
        <rect x="116" y="5" width="2" height="6" fill="#FDBA74" />

        {/* Black outer jacket & orange copper core conductor */}
        <line x1="6" y1="8" x2="114" y2="8" stroke="#1C1917" strokeWidth="6" />
        <line x1="6" y1="8" x2="114" y2="8" stroke="#9A3412" strokeWidth="2" />

        {/* Animated electric surge packet */}
        {pulseClass ? (
          <>
            <line
              x1="6"
              y1="8"
              x2="114"
              y2="8"
              stroke="#F97316"
              strokeWidth="4"
              className={pulseClass}
            />
            <line
              x1="6"
              y1="8"
              x2="114"
              y2="8"
              stroke="#FFF7ED"
              strokeWidth="2"
              className={pulseClass}
            />
          </>
        ) : null}
      </svg>

      {label ? (
        <span className="vt-pixel-tag flex shrink-0 items-center gap-1.5 text-secondary">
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
