'use client';

import type { CSSProperties, ReactElement } from 'react';
import { Flame } from 'lucide-react';
import { useLanguage } from '@/components/providers/LanguageProvider';
import {
  DEFAULT_PROFILE_VISUAL_STYLE,
  getSinPresetMeta,
} from '@/lib/profile/profile-customization';
import type {
  ProfileBadgeStyle,
  ProfileSinPresetId,
  ProfileVisualCustomization,
} from '@/lib/profile/profile-customization';
import { DEFAULT_PROFILE_ACCENT_COLOR } from '@/lib/profile/profile-types';
import styles from './profile-hub.module.css';

interface ProfileIdentityBadgesProps {
  readonly visualStyle?: ProfileVisualCustomization | null | undefined;
  readonly accentColor?: string | null | undefined;
  readonly compact?: boolean | undefined;
  readonly showPersonaTag?: boolean | undefined;
  readonly className?: string | undefined;
}

const BADGE_STYLE_CLASS_MAP: Readonly<Record<ProfileBadgeStyle, string | undefined>> = {
  solid: styles.badgeSolid,
  outline: styles.badgeOutline,
  pixel: styles.badgePixel,
};

const SIN_CLASS_MAP: Readonly<Record<ProfileSinPresetId, string | undefined>> = {
  none: undefined,
  pride: styles.sin_pride,
  greed: styles.sin_greed,
  wrath: styles.sin_wrath,
  sloth: styles.sin_sloth,
  envy: styles.sin_envy,
  gluttony: styles.sin_gluttony,
  lust: styles.sin_lust,
};

const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

/**
 * Renders a user's saved 7 Deadly Sins persona badge and custom role/tagline
 * with matching Light, Dark Ruby, and High-Contrast tokens across Profile, Community, and Messages.
 */
export function ProfileIdentityBadges({
  visualStyle,
  accentColor,
  compact = false,
  showPersonaTag = !compact,
  className = '',
}: ProfileIdentityBadgesProps): ReactElement | null {
  const { language } = useLanguage();
  const activeStyle = visualStyle ?? DEFAULT_PROFILE_VISUAL_STYLE;
  const sinMeta = getSinPresetMeta(activeStyle.sinPreset);
  const hasSinPreset = sinMeta.id !== 'none';
  const customRoleLine = activeStyle.customRoleLine.trim();

  if (!hasSinPreset && !customRoleLine) {
    return null;
  }

  const candidateAccent =
    (activeStyle.accentColor && HEX_COLOR_RE.test(activeStyle.accentColor)
      ? activeStyle.accentColor
      : null) ??
    (accentColor && HEX_COLOR_RE.test(accentColor.trim()) ? accentColor.trim().toUpperCase() : null) ??
    DEFAULT_PROFILE_ACCENT_COLOR;

  const sinClass = SIN_CLASS_MAP[sinMeta.id] ?? '';
  const badgeVariantClass =
    BADGE_STYLE_CLASS_MAP[activeStyle.badgeStyle] ?? styles.badgeOutline ?? '';

  const tokenStyle: CSSProperties & Record<`--${string}`, string> = {
    '--profile-accent': candidateAccent,
  };

  const sizeClass = compact
    ? 'px-1.5 py-0.5 text-[10px] leading-tight'
    : 'px-2 py-0.5 text-[11px] leading-tight';

  const sinBadgeStyleClass =
    activeStyle.badgeStyle === 'solid'
      ? styles.badgeSolid ?? ''
      : activeStyle.badgeStyle === 'pixel'
        ? `${styles.sinBadge ?? ''} ${styles.badgePixel ?? ''}`
        : styles.sinBadge ?? '';

  return (
    <span
      style={tokenStyle}
      className={`inline-flex min-w-0 max-w-full flex-wrap items-center gap-1.5 ${styles.trimCard ?? ''} ${sinClass} ${className}`}
    >
      {hasSinPreset && (
        <span
          className={`inline-flex max-w-full shrink-0 items-center gap-1 rounded-md border font-mono font-semibold ${sizeClass} ${sinBadgeStyleClass}`}
        >
          <Flame className={compact ? 'h-2.5 w-2.5 shrink-0' : 'h-3 w-3 shrink-0'} strokeWidth={2} aria-hidden="true" />
          <span className={compact ? 'max-w-[14ch] truncate' : 'truncate'}>
            {showPersonaTag && sinMeta.personaTag[language]
              ? `${sinMeta.label[language]} · ${sinMeta.personaTag[language]}`
              : sinMeta.label[language]}
          </span>
        </span>
      )}

      {customRoleLine && (
        <span
          className={`inline-flex max-w-full items-center rounded-md border font-mono font-semibold ${sizeClass} ${badgeVariantClass}`}
        >
          <span className={compact ? 'max-w-[18ch] truncate' : 'truncate'}>
            {customRoleLine}
          </span>
        </span>
      )}
    </span>
  );
}
