'use client';

import type { ReactElement } from 'react';

// ── Types ──

export interface CoreMechanismVisualProps {
  readonly caption?: string;
  readonly badgeLabel?: string;
  readonly badgeVariant?: 'live' | 'simulated' | 'sample';
  readonly active?: boolean;
  readonly alt?: string;
  readonly className?: string;
}

const BADGE_CLASS: Record<NonNullable<CoreMechanismVisualProps['badgeVariant']>, string> = {
  live: 'vt-badge-live',
  simulated: 'vt-badge-simulated',
  sample: 'vt-badge-sample',
};

/**
 * Pure inline SVG pixel-grid (`crispEdges`) visual of ViciTech's interlocking drive gears,
 * black-and-orange surge power cables, and ESP32 microcontroller with blinking status LED.
 * Automatically adapts to Light/Dark CSS tokens with zero external media fetches.
 */
export function CoreMechanismVisual({
  caption,
  badgeLabel,
  badgeVariant = 'simulated',
  active = true,
  alt,
  className = '',
}: CoreMechanismVisualProps): ReactElement {
  const cwClass = active ? 'vt-gear-cw' : '';
  const ccwClass = active ? 'vt-gear-ccw' : '';
  const cablePulseClass = active ? 'vt-cable-pulse-ltr' : '';
  const ledPulseClass = active ? 'vt-pixel-led-pulse' : '';

  return (
    <figure
      className={`vt-pixel-frame overflow-hidden rounded-[2px] border-2 border-[#18181B] bg-surface shadow-[3px_3px_0px_#18181B] dark:border-[#2E3440] dark:shadow-[3px_3px_0px_#07080B] ${className}`}
    >
      <div className="relative aspect-[16/9] w-full overflow-hidden bg-canvas">
        <svg
          viewBox="0 0 320 180"
          shapeRendering="crispEdges"
          role="img"
          aria-label={
            alt ||
            caption ||
            'ViciTech Core Mechanism with interlocking gears, energized power cables, and ESP32 module'
          }
          className="vt-pixel-art block h-full w-full"
        >
          {/* Drafted workshop base */}
          <rect x="0" y="0" width="320" height="180" fill="var(--bg-canvas)" />
          <g fill="var(--bg-subtle)">
            <rect x="0" y="36" width="320" height="1" />
            <rect x="0" y="72" width="320" height="1" />
            <rect x="0" y="108" width="320" height="1" />
            <rect x="0" y="144" width="320" height="1" />
            <rect x="64" y="0" width="1" height="180" />
            <rect x="128" y="0" width="1" height="180" />
            <rect x="192" y="0" width="1" height="180" />
            <rect x="256" y="0" width="1" height="180" />
          </g>

          {/* Mounting chassis plate */}
          <rect x="12" y="14" width="296" height="152" fill="var(--bg-subtle)" stroke="var(--border-pixel)" strokeWidth="2" />
          <rect x="14" y="16" width="292" height="4" fill="var(--accent-primary)" />
          <rect x="14" y="160" width="292" height="4" fill="var(--accent-primary)" />
          <g fill="var(--bg-canvas)" stroke="var(--border-pixel)" strokeWidth="1.5">
            <rect x="18" y="24" width="5" height="5" />
            <rect x="297" y="24" width="5" height="5" />
            <rect x="18" y="151" width="5" height="5" />
            <rect x="297" y="151" width="5" height="5" />
          </g>

          {/* Backplate panel seam grid */}
          <g fill="var(--border-default)">
            <rect x="14" y="90" width="292" height="1" />
            <rect x="160" y="20" width="1" height="140" />
          </g>

          {/* Gear backing axles */}
          <g fill="var(--border-pixel)">
            <rect x="70" y="86" width="12" height="12" />
            <rect x="120" y="52" width="12" height="12" />
            <rect x="118" y="120" width="12" height="12" />
          </g>

          {/* Animated electric surge cables linking gears to ESP32 */}
          <g fill="none">
            <path d="M 140 58 C 162 46, 182 70, 204 68" stroke="#18181B" strokeWidth="8" />
            <path d="M 140 58 C 162 46, 182 70, 204 68" stroke="#9A3412" strokeWidth="3" />
            <path
              d="M 140 58 C 162 46, 182 70, 204 68"
              stroke="#F97316"
              strokeWidth="4"
              className={cablePulseClass}
            />
            <path
              d="M 140 58 C 162 46, 182 70, 204 68"
              stroke="#FFF7ED"
              strokeWidth="2"
              className={cablePulseClass}
            />

            <path d="M 138 126 C 160 138, 182 114, 204 116" stroke="#18181B" strokeWidth="8" />
            <path d="M 138 126 C 160 138, 182 114, 204 116" stroke="#9A3412" strokeWidth="3" />
            <path
              d="M 138 126 C 160 138, 182 114, 204 116"
              stroke="#F97316"
              strokeWidth="4"
              className={cablePulseClass}
            />
            <path
              d="M 138 126 C 160 138, 182 114, 204 116"
              stroke="#FFF7ED"
              strokeWidth="2"
              className={cablePulseClass}
            />
          </g>

          {/* Terminal plugs at cable ends */}
          <g>
            <rect x="137" y="53" width="7" height="10" fill="#18181B" />
            <rect x="139" y="55" width="3" height="6" fill="#EA580C" />
            <rect x="198" y="63" width="8" height="10" fill="#18181B" />
            <rect x="200" y="65" width="4" height="6" fill="#EA580C" />

            <rect x="135" y="121" width="7" height="10" fill="#18181B" />
            <rect x="137" y="123" width="3" height="6" fill="#EA580C" />
            <rect x="198" y="111" width="8" height="10" fill="#18181B" />
            <rect x="200" y="113" width="4" height="6" fill="#EA580C" />
          </g>

          {/* Gear 1: Primary 12-tooth drive gear centered at (76, 92) */}
          <g className={cwClass}>
            {/* Cardinal & diagonal pixel teeth ink outlines + fill */}
            <rect x="71" y="56" width="10" height="8" fill="var(--border-pixel)" />
            <rect x="73" y="58" width="6" height="6" className="fill-primary" />
            <rect x="71" y="120" width="10" height="8" fill="var(--border-pixel)" />
            <rect x="73" y="120" width="6" height="6" className="fill-primary" />
            <rect x="40" y="87" width="8" height="10" fill="var(--border-pixel)" />
            <rect x="42" y="89" width="6" height="6" className="fill-primary" />
            <rect x="104" y="87" width="8" height="10" fill="var(--border-pixel)" />
            <rect x="104" y="89" width="6" height="6" className="fill-primary" />

            <rect x="55" y="61" width="9" height="8" fill="var(--border-pixel)" />
            <rect x="57" y="63" width="5" height="5" className="fill-primary" />
            <rect x="88" y="61" width="9" height="8" fill="var(--border-pixel)" />
            <rect x="90" y="63" width="5" height="5" className="fill-primary" />
            <rect x="45" y="72" width="8" height="9" fill="var(--border-pixel)" />
            <rect x="47" y="74" width="5" height="5" className="fill-primary" />
            <rect x="99" y="72" width="8" height="9" fill="var(--border-pixel)" />
            <rect x="100" y="74" width="5" height="5" className="fill-primary" />

            <rect x="45" y="103" width="8" height="9" fill="var(--border-pixel)" />
            <rect x="47" y="105" width="5" height="5" className="fill-primary" />
            <rect x="99" y="103" width="8" height="9" fill="var(--border-pixel)" />
            <rect x="100" y="105" width="5" height="5" className="fill-primary" />
            <rect x="55" y="115" width="9" height="8" fill="var(--border-pixel)" />
            <rect x="57" y="116" width="5" height="5" className="fill-primary" />
            <rect x="88" y="115" width="9" height="8" fill="var(--border-pixel)" />
            <rect x="90" y="116" width="5" height="5" className="fill-primary" />

            {/* Outer wheel body, spokes, copper collar & center bore */}
            <rect x="48" y="64" width="56" height="56" fill="var(--border-pixel)" />
            <rect x="51" y="67" width="50" height="50" className="fill-primary" />
            <rect x="57" y="73" width="38" height="38" fill="var(--bg-subtle)" />
            {/* Spokes */}
            <rect x="74" y="73" width="4" height="38" className="fill-primary" />
            <rect x="57" y="90" width="38" height="4" className="fill-primary" />
            {/* Copper collar + hub */}
            <rect x="64" y="80" width="24" height="24" fill="var(--border-pixel)" />
            <rect x="66" y="82" width="20" height="20" className="fill-accent-primary" />
            <rect x="72" y="88" width="8" height="8" fill="var(--border-pixel)" />
            <rect x="74" y="90" width="4" height="4" fill="var(--bg-canvas)" />
          </g>

          {/* Gear 2: Upper meshed 8-tooth pinion gear centered at (126, 58) */}
          <g className={ccwClass}>
            <rect x="122" y="34" width="8" height="6" fill="var(--border-pixel)" />
            <rect x="123" y="35" width="6" height="5" className="fill-primary" />
            <rect x="122" y="76" width="8" height="6" fill="var(--border-pixel)" />
            <rect x="123" y="76" width="6" height="5" className="fill-primary" />
            <rect x="102" y="54" width="6" height="8" fill="var(--border-pixel)" />
            <rect x="103" y="55" width="5" height="6" className="fill-primary" />
            <rect x="144" y="54" width="6" height="8" fill="var(--border-pixel)" />
            <rect x="144" y="55" width="5" height="6" className="fill-primary" />

            <rect x="107" y="39" width="6" height="6" fill="var(--border-pixel)" />
            <rect x="109" y="41" width="4" height="4" className="fill-primary" />
            <rect x="139" y="39" width="6" height="6" fill="var(--border-pixel)" />
            <rect x="139" y="41" width="4" height="4" className="fill-primary" />
            <rect x="107" y="71" width="6" height="6" fill="var(--border-pixel)" />
            <rect x="109" y="71" width="4" height="4" className="fill-primary" />
            <rect x="139" y="71" width="6" height="6" fill="var(--border-pixel)" />
            <rect x="139" y="71" width="4" height="4" className="fill-primary" />

            <rect x="108" y="40" width="36" height="36" fill="var(--border-pixel)" />
            <rect x="110" y="42" width="32" height="32" className="fill-primary" />
            <rect x="114" y="46" width="24" height="24" fill="var(--bg-subtle)" />
            <rect x="118" y="50" width="16" height="16" fill="var(--border-pixel)" />
            <rect x="120" y="52" width="12" height="12" className="fill-accent-primary" />
            <rect x="124" y="56" width="4" height="4" fill="var(--bg-canvas)" />
          </g>

          {/* Gear 3: Lower meshed 8-tooth copper pinion gear centered at (124, 126) */}
          <g className={ccwClass}>
            <rect x="120" y="102" width="8" height="6" fill="var(--border-pixel)" />
            <rect x="121" y="103" width="6" height="5" className="fill-accent-primary" />
            <rect x="120" y="144" width="8" height="6" fill="var(--border-pixel)" />
            <rect x="121" y="144" width="6" height="5" className="fill-accent-primary" />
            <rect x="100" y="122" width="6" height="8" fill="var(--border-pixel)" />
            <rect x="101" y="123" width="5" height="6" className="fill-accent-primary" />
            <rect x="142" y="122" width="6" height="8" fill="var(--border-pixel)" />
            <rect x="142" y="123" width="5" height="6" className="fill-accent-primary" />

            <rect x="105" y="107" width="6" height="6" fill="var(--border-pixel)" />
            <rect x="107" y="109" width="4" height="4" className="fill-accent-primary" />
            <rect x="137" y="107" width="6" height="6" fill="var(--border-pixel)" />
            <rect x="137" y="109" width="4" height="4" className="fill-accent-primary" />
            <rect x="105" y="139" width="6" height="6" fill="var(--border-pixel)" />
            <rect x="107" y="139" width="4" height="4" className="fill-accent-primary" />
            <rect x="137" y="139" width="6" height="6" fill="var(--border-pixel)" />
            <rect x="137" y="139" width="4" height="4" className="fill-accent-primary" />

            <rect x="106" y="108" width="36" height="36" fill="var(--border-pixel)" />
            <rect x="108" y="110" width="32" height="32" className="fill-accent-primary" />
            <rect x="114" y="116" width="20" height="20" fill="var(--bg-subtle)" />
            <rect x="118" y="120" width="12" height="12" fill="var(--border-pixel)" />
            <rect x="122" y="124" width="4" height="4" fill="var(--bg-canvas)" />
          </g>

          {/* ESP32 Microcontroller Sensor Module */}
          <g>
            <rect x="204" y="30" width="94" height="120" fill="#18181B" />
            <rect x="206" y="32" width="90" height="116" fill="#14532D" />
            {/* Inner PCB trace grid */}
            <g fill="#052E16">
              <rect x="206" y="60" width="90" height="1" />
              <rect x="206" y="90" width="90" height="1" />
              <rect x="206" y="120" width="90" height="1" />
              <rect x="236" y="32" width="1" height="116" />
              <rect x="268" y="32" width="1" height="116" />
            </g>

            {/* Copper traces from cable plugs into board */}
            <rect x="206" y="66" width="16" height="3" fill="#EA580C" />
            <rect x="206" y="114" width="12" height="3" fill="#EA580C" />

            {/* Brushed RF Shield */}
            <rect x="222" y="38" width="46" height="28" fill="#18181B" />
            <rect x="224" y="40" width="42" height="24" fill="#CBD5E1" />
            <rect x="224" y="40" width="42" height="4" fill="#F1F5F9" />
            <text
              x="245"
              y="56"
              textAnchor="middle"
              fill="#18181B"
              fontSize="9"
              fontWeight="700"
              style={{ fontFamily: 'var(--font-mono, monospace)' }}
            >
              ESP32
            </text>

            {/* 0.96" Cyan OLED Diagnostic Display */}
            <rect x="218" y="74" width="54" height="30" fill="#18181B" />
            <rect x="220" y="76" width="50" height="26" fill="#0284C7" />
            {/* Telemetry step curve on OLED */}
            <g fill="#7DD3FC">
              <rect x="224" y="92" width="8" height="3" />
              <rect x="232" y="88" width="8" height="3" />
              <rect x="240" y="90" width="8" height="3" />
              <rect x="248" y="83" width="10" height="3" />
              <rect x="258" y="85" width="8" height="3" />
            </g>
            <rect x="224" y="79" width="18" height="3" fill="#4ADE80" />

            {/* Orange Terminal Block */}
            <rect x="212" y="114" width="26" height="20" fill="#18181B" />
            <rect x="214" y="116" width="22" height="16" fill="#EA580C" />
            <rect x="218" y="120" width="5" height="8" fill="#FDBA74" />
            <rect x="227" y="120" width="5" height="8" fill="#FDBA74" />

            {/* Blinking Green Live LED */}
            <rect x="254" y="116" width="14" height="14" fill="#052E16" />
            <rect x="256" y="118" width="10" height="10" fill="#16A34A" className={ledPulseClass} />
            <rect x="258" y="120" width="4" height="4" fill="#4ADE80" className={ledPulseClass} />

            {/* Right GPIO Header Pins */}
            <g fill="#F97316">
              <rect x="284" y="40" width="8" height="4" />
              <rect x="284" y="50" width="8" height="4" />
              <rect x="284" y="60" width="8" height="4" />
              <rect x="284" y="70" width="8" height="4" />
              <rect x="284" y="80" width="8" height="4" />
              <rect x="284" y="90" width="8" height="4" />
              <rect x="284" y="100" width="8" height="4" />
              <rect x="284" y="110" width="8" height="4" />
              <rect x="284" y="120" width="8" height="4" />
              <rect x="284" y="130" width="8" height="4" />
            </g>
          </g>
        </svg>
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
              className={`${BADGE_CLASS[badgeVariant]} !rounded-[2px] border-2 !px-2 !py-0.5 !text-[10px]`}
            >
              {badgeLabel}
            </span>
          ) : null}
        </figcaption>
      )}
    </figure>
  );
}
