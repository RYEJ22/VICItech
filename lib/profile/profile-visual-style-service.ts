import {
  DEFAULT_PROFILE_VISUAL_STYLE,
  PROFILE_STYLE_STORAGE_PREFIX,
  PROFILE_STYLE_UPDATED_EVENT,
  isValidImageBannerUrl,
  isValidVideoBannerUrl,
  loadProfileVisualStyle,
  normalizeProfileVisualStyle,
} from './profile-customization';
import type { ProfileVisualCustomization } from './profile-customization';
import { isPresetBannerValue } from './profile-types';
import type { ProfileBannerPresetId } from './profile-types';
import { getSupabaseBrowserClient, isSupabaseAuthConfigured } from '@/lib/supabase/client';

// ── Constants ──

export const PROFILE_VISUAL_STYLE_KEY = 'profileVisualStyle' as const;
const STYLE_CACHE_TTL_MS = 30_000;
const MAX_PERSISTED_DATA_IMAGE_LENGTH = 260_000;
const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

interface CachedStyleEntry {
  readonly style: ProfileVisualCustomization | null;
  readonly fetchedAt: number;
}

const resolvedStyleCache = new Map<string, CachedStyleEntry>();
const inFlightRequests = new Map<string, Promise<ProfileVisualCustomization | null>>();

// ── Pure Helpers ──

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isMissingColumnError(
  error: { readonly code?: string; readonly message?: string } | null | undefined,
): boolean {
  if (!error) return false;
  return (
    error.code === '42703' ||
    error.code === 'PGRST204' ||
    /column .* does not exist|could not find .* column .* schema cache/i.test(error.message ?? '')
  );
}

function readCleanHex(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return HEX_COLOR_RE.test(trimmed) ? trimmed.toUpperCase() : null;
}

function readCleanBanner(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return trimmed || null;
}

function hasStoredLocalVisualStyle(userId: string): boolean {
  if (typeof window === 'undefined') return false;
  const cleanId = userId.trim();
  if (!cleanId) return false;
  try {
    return Boolean(window.localStorage.getItem(`${PROFILE_STYLE_STORAGE_PREFIX}${cleanId}`));
  } catch {
    return false;
  }
}

export function extractVisualStyleFromSettings(
  settings: unknown,
): ProfileVisualCustomization | null {
  if (!isRecord(settings) || !isRecord(settings[PROFILE_VISUAL_STYLE_KEY])) {
    return null;
  }
  return normalizeProfileVisualStyle(settings[PROFILE_VISUAL_STYLE_KEY]);
}

/**
 * Builds a clean default visual customization from persisted `profiles` columns
 * (`banner_url`, `accent_color`) when `settings.profileVisualStyle` has not been saved yet.
 */
export function buildFallbackVisualStyleFromProfileRow(
  row: unknown,
): ProfileVisualCustomization {
  if (!isRecord(row)) {
    return DEFAULT_PROFILE_VISUAL_STYLE;
  }

  const bannerRaw = readCleanBanner(row.banner_url ?? row.bannerUrl);
  const accentColor = readCleanHex(row.accent_color ?? row.accentColor);

  if (bannerRaw && isPresetBannerValue(bannerRaw)) {
    const presetId = bannerRaw.slice('preset:'.length) as ProfileBannerPresetId;
    return {
      ...DEFAULT_PROFILE_VISUAL_STYLE,
      bannerKind: 'preset',
      bannerId: bannerRaw,
      presetId,
      accentColor,
    };
  }

  if (bannerRaw && isValidImageBannerUrl(bannerRaw)) {
    return {
      ...DEFAULT_PROFILE_VISUAL_STYLE,
      bannerKind: 'image',
      bannerId: 'custom-image',
      imageUrl: bannerRaw,
      accentColor,
    };
  }

  return {
    ...DEFAULT_PROFILE_VISUAL_STYLE,
    accentColor,
  };
}

/**
 * Resolves the target profile's visual style from a Supabase `profiles` row.
 * Never reads browser `localStorage` unless `allowLocalFallback` is explicitly enabled for the owner.
 */
export function resolveProfileVisualStyleFromRow(
  row: unknown,
  options?: {
    readonly allowLocalFallback?: boolean | undefined;
    readonly userId?: string | undefined;
  },
): ProfileVisualCustomization {
  const rowRec = isRecord(row) ? row : {};
  const fromSettings = extractVisualStyleFromSettings(rowRec.settings);
  const rowAccent = readCleanHex(rowRec.accent_color ?? rowRec.accentColor);
  const rowBanner = readCleanBanner(rowRec.banner_url ?? rowRec.bannerUrl);

  if (fromSettings) {
    let resolved = fromSettings;
    if (!resolved.accentColor && rowAccent) {
      resolved = { ...resolved, accentColor: rowAccent };
    }
    if (
      resolved.bannerKind === 'preset' &&
      resolved.bannerId === 'preset:alabaster-grid' &&
      rowBanner &&
      rowBanner !== 'preset:alabaster-grid'
    ) {
      if (isPresetBannerValue(rowBanner)) {
        resolved = {
          ...resolved,
          bannerId: rowBanner,
          presetId: rowBanner.slice('preset:'.length) as ProfileBannerPresetId,
        };
      } else if (isValidImageBannerUrl(rowBanner)) {
        resolved = {
          ...resolved,
          bannerKind: 'image',
          bannerId: 'custom-image',
          imageUrl: rowBanner,
        };
      }
    }
    return resolved;
  }

  const targetUserId =
    options?.userId?.trim() || (typeof rowRec.id === 'string' ? rowRec.id.trim() : '');
  if (options?.allowLocalFallback && targetUserId && hasStoredLocalVisualStyle(targetUserId)) {
    const localStyle = loadProfileVisualStyle(targetUserId);
    return !localStyle.accentColor && rowAccent
      ? { ...localStyle, accentColor: rowAccent }
      : localStyle;
  }

  return buildFallbackVisualStyleFromProfileRow(rowRec);
}

/**
 * Strips ephemeral browser `blob:` URLs and oversized inline data payloads before saving
 * into `profiles.settings` JSONB so other users never receive unplayable URLs.
 */
export function sanitizeVisualStyleForDatabase(
  style: ProfileVisualCustomization,
): {
  readonly sanitized: ProfileVisualCustomization;
  readonly strippedEphemeralVideo: boolean;
} {
  const normalized = normalizeProfileVisualStyle(style);
  let videoUrl = normalized.videoUrl;
  let videoPosterUrl = normalized.videoPosterUrl;
  let imageUrl = normalized.imageUrl;
  let strippedEphemeralVideo = false;

  if (videoUrl) {
    const isEphemeralOrHuge =
      videoUrl.startsWith('blob:') ||
      videoUrl.startsWith('data:video/') ||
      !isValidVideoBannerUrl(videoUrl);
    if (isEphemeralOrHuge) {
      videoUrl = null;
      strippedEphemeralVideo = true;
    }
  }

  if (videoPosterUrl) {
    if (
      videoPosterUrl.startsWith('blob:') ||
      (videoPosterUrl.startsWith('data:image/') &&
        videoPosterUrl.length > MAX_PERSISTED_DATA_IMAGE_LENGTH) ||
      !isValidImageBannerUrl(videoPosterUrl)
    ) {
      videoPosterUrl = '/images/hero/pc-rig.jpg';
    }
  }

  if (imageUrl) {
    if (
      imageUrl.startsWith('blob:') ||
      (imageUrl.startsWith('data:image/') && imageUrl.length > MAX_PERSISTED_DATA_IMAGE_LENGTH) ||
      !isValidImageBannerUrl(imageUrl)
    ) {
      imageUrl = null;
    }
  }

  let bannerKind = normalized.bannerKind;
  let bannerId = normalized.bannerId;
  if (bannerKind === 'image' && !imageUrl && bannerId === 'custom-image') {
    bannerKind = 'preset';
    bannerId = `preset:${normalized.presetId}`;
  }

  return {
    sanitized: {
      ...normalized,
      bannerKind,
      bannerId,
      videoUrl,
      videoPosterUrl,
      imageUrl,
    },
    strippedEphemeralVideo,
  };
}

// ── Cache Controls ──

export function getCachedProfileVisualStyle(
  userId: string,
): ProfileVisualCustomization | null {
  const cleanUserId = userId.trim();
  if (!cleanUserId) return null;
  const cached = resolvedStyleCache.get(cleanUserId);
  if (!cached) return null;
  if (Date.now() - cached.fetchedAt > STYLE_CACHE_TTL_MS) {
    resolvedStyleCache.delete(cleanUserId);
    return null;
  }
  return cached.style;
}

export function seedProfileVisualStyleCache(
  userId: string,
  style: ProfileVisualCustomization | null,
): void {
  const cleanUserId = userId.trim();
  if (!cleanUserId) return;
  resolvedStyleCache.set(cleanUserId, {
    style: style ? normalizeProfileVisualStyle(style) : null,
    fetchedAt: Date.now(),
  });
}

export function clearProfileVisualStyleCache(userId?: string): void {
  if (userId) {
    const clean = userId.trim();
    resolvedStyleCache.delete(clean);
    inFlightRequests.delete(clean);
    return;
  }
  resolvedStyleCache.clear();
  inFlightRequests.clear();
}

// ── Supabase Read & Write ──

export function fetchProfileVisualStyle(
  userId: string,
  allowLocalFallback = false,
  options?: { readonly forceRefresh?: boolean | undefined },
): Promise<ProfileVisualCustomization> {
  const cleanUserId = userId.trim();
  if (!cleanUserId || !isSupabaseAuthConfigured) {
    return Promise.resolve(
      allowLocalFallback && hasStoredLocalVisualStyle(cleanUserId)
        ? loadProfileVisualStyle(cleanUserId)
        : DEFAULT_PROFILE_VISUAL_STYLE,
    );
  }

  if (!options?.forceRefresh) {
    const cached = resolvedStyleCache.get(cleanUserId);
    if (cached && Date.now() - cached.fetchedAt <= STYLE_CACHE_TTL_MS) {
      return Promise.resolve(
        cached.style ??
          (allowLocalFallback && hasStoredLocalVisualStyle(cleanUserId)
            ? loadProfileVisualStyle(cleanUserId)
            : DEFAULT_PROFILE_VISUAL_STYLE),
      );
    }

    const inFlight = inFlightRequests.get(cleanUserId);
    if (inFlight) {
      return inFlight.then(
        (style) =>
          style ??
          (allowLocalFallback && hasStoredLocalVisualStyle(cleanUserId)
            ? loadProfileVisualStyle(cleanUserId)
            : DEFAULT_PROFILE_VISUAL_STYLE),
      );
    }
  }

  const request = (async (): Promise<ProfileVisualCustomization | null> => {
    try {
      const supabase = getSupabaseBrowserClient();
      const { data, error } = await supabase
        .from('profiles')
        .select('id, banner_url, accent_color, settings')
        .eq('id', cleanUserId)
        .maybeSingle();

      if (!error) {
        if (!data) {
          resolvedStyleCache.set(cleanUserId, { style: null, fetchedAt: Date.now() });
          return null;
        }
        const fromSettings = extractVisualStyleFromSettings(data.settings);
        const resolved = fromSettings
          ? resolveProfileVisualStyleFromRow(data)
          : buildFallbackVisualStyleFromProfileRow(data);
        const hasPersistedCustomization = Boolean(
          fromSettings ||
            (typeof data.banner_url === 'string' && data.banner_url.trim()) ||
            readCleanHex(data.accent_color),
        );
        resolvedStyleCache.set(cleanUserId, {
          style: hasPersistedCustomization ? resolved : null,
          fetchedAt: Date.now(),
        });
        return hasPersistedCustomization ? resolved : null;
      }

      if (isMissingColumnError(error)) {
        const legacyRes = await supabase
          .from('profiles')
          .select('id, banner_url, accent_color')
          .eq('id', cleanUserId)
          .maybeSingle();
        if (!legacyRes.error && legacyRes.data) {
          const fallbackStyle = buildFallbackVisualStyleFromProfileRow(legacyRes.data);
          resolvedStyleCache.set(cleanUserId, { style: fallbackStyle, fetchedAt: Date.now() });
          return fallbackStyle;
        }
        return null;
      }

      console.error('[ViciTech] Profile visual style query failed:', error);
      return null;
    } catch (error: unknown) {
      console.error('[ViciTech] Profile visual style fetch threw:', error);
      return null;
    } finally {
      inFlightRequests.delete(cleanUserId);
    }
  })();

  inFlightRequests.set(cleanUserId, request);
  return request.then(
    (style) =>
      style ??
      (allowLocalFallback && hasStoredLocalVisualStyle(cleanUserId)
        ? loadProfileVisualStyle(cleanUserId)
        : DEFAULT_PROFILE_VISUAL_STYLE),
  );
}

export async function saveProfileVisualStyleToProfile(
  userId: string,
  style: ProfileVisualCustomization,
): Promise<
  | {
      readonly ok: true;
      readonly style: ProfileVisualCustomization;
      readonly strippedEphemeralVideo: boolean;
    }
  | { readonly ok: false; readonly error: string }
> {
  const cleanUserId = userId.trim();
  if (!cleanUserId) {
    return { ok: false, error: 'ID profil tidak tersedia untuk menyimpan kustomisasi.' };
  }
  if (!isSupabaseAuthConfigured) {
    return { ok: false, error: 'Konfigurasi Supabase belum aktif.' };
  }

  const { sanitized, strippedEphemeralVideo } = sanitizeVisualStyleForDatabase(style);

  try {
    const supabase = getSupabaseBrowserClient();
    const { data: profile, error: readError } = await supabase
      .from('profiles')
      .select('settings')
      .eq('id', cleanUserId)
      .maybeSingle();

    if (readError) {
      return { ok: false, error: `Gagal membaca pengaturan profil: ${readError.message}` };
    }
    if (!profile) {
      return { ok: false, error: 'Profil tidak ditemukan. Muat ulang halaman lalu coba lagi.' };
    }

    const existingSettings = isRecord(profile.settings) ? profile.settings : {};
    const { data: updatedRow, error: updateError } = await supabase
      .from('profiles')
      .update({
        settings: { ...existingSettings, [PROFILE_VISUAL_STYLE_KEY]: sanitized },
        updated_at: new Date().toISOString(),
      })
      .eq('id', cleanUserId)
      .select('id')
      .maybeSingle();

    if (updateError) {
      return { ok: false, error: `Gagal menyimpan kustomisasi profil: ${updateError.message}` };
    }
    if (!updatedRow) {
      return {
        ok: false,
        error: 'Gagal menyimpan kustomisasi profil: izin pembaruan akun tidak terpenuhi.',
      };
    }

    seedProfileVisualStyleCache(cleanUserId, sanitized);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent(PROFILE_STYLE_UPDATED_EVENT, {
          detail: { userId: cleanUserId, style: sanitized },
        }),
      );
    }

    return { ok: true, style: sanitized, strippedEphemeralVideo };
  } catch (error: unknown) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? `Gagal menyimpan kustomisasi profil: ${error.message}`
          : 'Gagal menyimpan kustomisasi profil.',
    };
  }
}
