import { getSupabaseBrowserClient, isSupabaseAuthConfigured } from '@/lib/supabase/client';
import { fetchOrEnsureUserProfile } from '@/lib/supabase/profile';
import {
  DEFAULT_PROFILE_VISUAL_STYLE,
  loadProfileVisualStyle,
} from './profile-customization';
import type { ProfileVisualCustomization } from './profile-customization';
import {
  resolveProfileVisualStyleFromRow,
  seedProfileVisualStyleCache,
} from './profile-visual-style-service';
import {
  normalizeProfileRecord,
  validateProfileDraft,
} from './profile-types';
import type {
  ProfileAuthFallback,
  ProfileCommunityPost,
  ProfileFormDraft,
  ProfileOrderItemSummary,
  ProfileOrderRecord,
  ProfileQcReportRecord,
  ProfileSavedPreset,
  ProfileSharedBuild,
  ProfileWorkspaceData,
  UnifiedProfile,
} from './profile-types';

const EXTENDED_PROFILE_COLUMNS =
  'id, username, display_name, full_name, avatar_url, banner_url, bio, status_text, accent_color, featured_rig, role, created_at, updated_at';

const EXTENDED_PROFILE_COLUMNS_WITH_VISUAL = `${EXTENDED_PROFILE_COLUMNS}, visual_customization`;

const EXTENDED_PROFILE_COLUMNS_WITH_SETTINGS = `${EXTENDED_PROFILE_COLUMNS}, settings`;

const BASE_PROFILE_COLUMNS =
  'id, username, display_name, full_name, avatar_url, bio, role, updated_at';

const PROFILE_UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isMissingColumnError(error: { readonly code?: string; readonly message?: string } | null): boolean {
  if (!error) return false;
  return error.code === '42703' || error.code === 'PGRST204' ||
    /column .* does not exist|could not find .* column .* schema cache/i.test(error.message ?? '');
}

function toRecord(raw: unknown): Readonly<Record<string, unknown>> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {};
  const map: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) {
    map[k] = v;
  }
  return map;
}

function strVal(rec: Readonly<Record<string, unknown>>, key: string, fallback = ''): string {
  const val = rec[key];
  return typeof val === 'string' ? val : fallback;
}

function numVal(rec: Readonly<Record<string, unknown>>, key: string, fallback = 0): number {
  const val = Number(rec[key]);
  return Number.isFinite(val) ? val : fallback;
}

export async function fetchOwnProfile(
  authUser: { readonly id: string; readonly email?: string | undefined; readonly created_at?: string | undefined; readonly user_metadata?: unknown },
): Promise<{
  readonly profile: UnifiedProfile | null;
  readonly visualStyle: ProfileVisualCustomization;
  readonly error: string | null;
}> {
  if (!isSupabaseAuthConfigured) {
    return {
      profile: normalizeProfileRecord({}, {
        id: authUser.id,
        email: authUser.email,
        createdAt: authUser.created_at,
        metadata: authUser.user_metadata,
      }),
      visualStyle: loadProfileVisualStyle(authUser.id),
      error: null,
    };
  }

  try {
    const supabase = getSupabaseBrowserClient();
    let { data, error } = await supabase
      .from('profiles')
      .select(EXTENDED_PROFILE_COLUMNS_WITH_VISUAL)
      .eq('id', authUser.id)
      .maybeSingle();

    if (error && isMissingColumnError(error)) {
      const settingsRes = await supabase
        .from('profiles')
        .select(EXTENDED_PROFILE_COLUMNS_WITH_SETTINGS)
        .eq('id', authUser.id)
        .maybeSingle();
      data = settingsRes.data as typeof data;
      error = settingsRes.error;
    }

    if (error && isMissingColumnError(error)) {
      const extendedRes = await supabase
        .from('profiles')
        .select(EXTENDED_PROFILE_COLUMNS)
        .eq('id', authUser.id)
        .maybeSingle();
      data = extendedRes.data as typeof data;
      error = extendedRes.error;
    }

    if (error && isMissingColumnError(error)) {
      const ensured = await fetchOrEnsureUserProfile(supabase, authUser);
      if (ensured.error) {
        console.error('[ViciTech] Profile fallback query failed:', ensured.error);
        return {
          profile: null,
          visualStyle: DEFAULT_PROFILE_VISUAL_STYLE,
          error: `Gagal memuat profil: ${ensured.error.message}`,
        };
      }
      const fallbackRow = ensured.profile ?? {};
      const resolvedStyle = resolveProfileVisualStyleFromRow(fallbackRow, {
        allowLocalFallback: true,
        userId: authUser.id,
      });
      seedProfileVisualStyleCache(authUser.id, resolvedStyle);
      return {
        profile: normalizeProfileRecord(fallbackRow, {
          id: authUser.id,
          email: authUser.email,
          createdAt: authUser.created_at,
          metadata: authUser.user_metadata,
        }),
        visualStyle: resolvedStyle,
        error: null,
      };
    }

    if (error) {
      console.error('[ViciTech] Profile query failed:', error);
      return {
        profile: null,
        visualStyle: DEFAULT_PROFILE_VISUAL_STYLE,
        error: `Gagal memuat profil: ${error.message}`,
      };
    }

    if (!data) {
      const ensured = await fetchOrEnsureUserProfile(supabase, authUser);
      if (ensured.error) {
        console.error('[ViciTech] Profile creation fallback failed:', ensured.error);
        return {
          profile: null,
          visualStyle: DEFAULT_PROFILE_VISUAL_STYLE,
          error: `Gagal membuat profil awal: ${ensured.error.message}`,
        };
      }
      const createdRow = ensured.profile ?? {};
      const resolvedStyle = resolveProfileVisualStyleFromRow(createdRow, {
        allowLocalFallback: true,
        userId: authUser.id,
      });
      seedProfileVisualStyleCache(authUser.id, resolvedStyle);
      return {
        profile: normalizeProfileRecord(createdRow, {
          id: authUser.id,
          email: authUser.email,
          createdAt: authUser.created_at,
          metadata: authUser.user_metadata,
        }),
        visualStyle: resolvedStyle,
        error: null,
      };
    }

    const resolvedStyle = resolveProfileVisualStyleFromRow(data, {
      allowLocalFallback: true,
      userId: authUser.id,
    });
    seedProfileVisualStyleCache(authUser.id, resolvedStyle);
    return {
      profile: normalizeProfileRecord(data, {
        id: authUser.id,
        email: authUser.email,
        createdAt: authUser.created_at,
        metadata: authUser.user_metadata,
      }),
      visualStyle: resolvedStyle,
      error: null,
    };
  } catch (err: unknown) {
    console.error('[ViciTech] Profile fetch threw:', err);
    return {
      profile: null,
      visualStyle: DEFAULT_PROFILE_VISUAL_STYLE,
      error: err instanceof Error ? err.message : 'Gagal memuat data profil Anda.',
    };
  }
}

export async function fetchPublicProfileByUsername(
  usernameOrId: string,
): Promise<{
  readonly profile: UnifiedProfile | null;
  readonly visualStyle: ProfileVisualCustomization;
  readonly error: string | null;
}> {
  const cleaned = usernameOrId.trim().toLowerCase();
  const isUuidLookup = PROFILE_UUID_RE.test(cleaned);
  if (!isUuidLookup && !/^[a-z0-9_]{3,20}$/.test(cleaned)) {
    return { profile: null, visualStyle: DEFAULT_PROFILE_VISUAL_STYLE, error: null };
  }

  if (!isSupabaseAuthConfigured) {
    return {
      profile: null,
      visualStyle: DEFAULT_PROFILE_VISUAL_STYLE,
      error: 'Konfigurasi Supabase belum tersedia.',
    };
  }

  const filterColumn = isUuidLookup ? 'id' : 'username';

  try {
    const supabase = getSupabaseBrowserClient();
    let { data, error } = await supabase
      .from('profiles')
      .select(EXTENDED_PROFILE_COLUMNS_WITH_VISUAL)
      .eq(filterColumn, cleaned)
      .maybeSingle();

    if (error && isMissingColumnError(error)) {
      const settingsRes = await supabase
        .from('profiles')
        .select(EXTENDED_PROFILE_COLUMNS_WITH_SETTINGS)
        .eq(filterColumn, cleaned)
        .maybeSingle();
      data = settingsRes.data as typeof data;
      error = settingsRes.error;
    }

    if (error && isMissingColumnError(error)) {
      const extendedRes = await supabase
        .from('profiles')
        .select(EXTENDED_PROFILE_COLUMNS)
        .eq(filterColumn, cleaned)
        .maybeSingle();
      data = extendedRes.data as typeof data;
      error = extendedRes.error;
    }

    if (error && isMissingColumnError(error)) {
      const legacyRes = await supabase
        .from('profiles')
        .select(BASE_PROFILE_COLUMNS)
        .eq(filterColumn, cleaned)
        .maybeSingle();

      if (legacyRes.error) {
        console.error('[ViciTech] Legacy public profile query failed:', legacyRes.error);
        return {
          profile: null,
          visualStyle: DEFAULT_PROFILE_VISUAL_STYLE,
          error: `Gagal memuat profil anggota: ${legacyRes.error.message}`,
        };
      }
      if (!legacyRes.data) {
        return { profile: null, visualStyle: DEFAULT_PROFILE_VISUAL_STYLE, error: null };
      }
      const normalized = normalizeProfileRecord(legacyRes.data);
      const resolvedStyle = resolveProfileVisualStyleFromRow(legacyRes.data, {
        allowLocalFallback: false,
      });
      if (normalized.id) {
        seedProfileVisualStyleCache(normalized.id, resolvedStyle);
      }
      return {
        profile: normalized,
        visualStyle: resolvedStyle,
        error: null,
      };
    }

    if (error) {
      console.error('[ViciTech] Public profile query failed:', error);
      return {
        profile: null,
        visualStyle: DEFAULT_PROFILE_VISUAL_STYLE,
        error: `Gagal memuat profil anggota: ${error.message}`,
      };
    }
    if (!data) {
      return { profile: null, visualStyle: DEFAULT_PROFILE_VISUAL_STYLE, error: null };
    }

    const normalized = normalizeProfileRecord(data);
    const resolvedStyle = resolveProfileVisualStyleFromRow(data, {
      allowLocalFallback: false,
    });
    if (normalized.id) {
      seedProfileVisualStyleCache(normalized.id, resolvedStyle);
    }
    return {
      profile: normalized,
      visualStyle: resolvedStyle,
      error: null,
    };
  } catch (err: unknown) {
    console.error('[ViciTech] Public profile fetch threw:', err);
    return {
      profile: null,
      visualStyle: DEFAULT_PROFILE_VISUAL_STYLE,
      error: err instanceof Error ? err.message : 'Gagal memuat profil anggota.',
    };
  }
}

function parseOrderItemsSummary(rawSummary: unknown): readonly ProfileOrderItemSummary[] {
  const summaryRec = toRecord(rawSummary);
  const rawItems = summaryRec.items;
  if (!Array.isArray(rawItems)) return [];

  const defaultQty = Math.max(1, numVal(summaryRec, 'quantity', 1));
  const items: ProfileOrderItemSummary[] = [];
  for (const entry of rawItems) {
    const rec = toRecord(entry);
    const name = strVal(rec, 'name').trim();
    if (!name) continue;
    const label = strVal(rec, 'label').trim() || null;
    const quantity = Math.max(1, numVal(rec, 'quantity', defaultQty));
    const unitPrice = Math.max(0, numVal(rec, 'unitPrice', 0));
    items.push({ name, label, quantity, unitPrice });
  }
  return items;
}

export async function fetchProfileWorkspaceData(
  profileUserId: string,
  isOwner: boolean,
): Promise<ProfileWorkspaceData> {
  if (!isSupabaseAuthConfigured || !profileUserId) {
    return {
      posts: [],
      sharedBuilds: [],
      presets: [],
      orders: [],
      qcReports: [],
      stats: { communityPosts: 0, savedPresets: 0, sharedBuilds: 0 },
    };
  }

  const supabase = getSupabaseBrowserClient();

  let [postsRes, buildsRes, statsRes, presetsRes, ordersRes, qcRes] = await Promise.all([
    supabase
      .from('community_posts')
      .select('id, title, category, likes_count, media_urls, created_at')
      .eq('user_id', profileUserId)
      .order('created_at', { ascending: false })
      .limit(12),
    supabase
      .from('shared_builds')
      .select('id, title, created_at')
      .eq('user_id', profileUserId)
      .order('created_at', { ascending: false })
      .limit(12),
    supabase.rpc('get_public_profile_stats', { profile_user_id: profileUserId }),
    isOwner
      ? supabase
          .from('user_presets')
          .select('id, user_id, name, role, parts, qty, unit_total, created_at')
          .eq('user_id', profileUserId)
          .order('created_at', { ascending: false })
          .limit(50)
      : Promise.resolve({ data: [], error: null }),
    isOwner
      ? supabase
          .from('orders')
          .select('id, order_number, product_name, status, total_price, base_price, jit_buffer, serial_number, order_summary, cancel_reason, cancelled_at, created_at, payment_status, payment_reference, payment_method, paid_at')
          .eq('user_id', profileUserId)
          .order('created_at', { ascending: false })
          .limit(30)
      : Promise.resolve({ data: [], error: null }),
    isOwner
      ? supabase
          .from('qc_test_reports')
          .select('id, overall_status, environment, created_at')
          .eq('user_id', profileUserId)
          .order('created_at', { ascending: false })
          .limit(10)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (isOwner && ordersRes.error && isMissingColumnError(ordersRes.error)) {
    ordersRes = await supabase
      .from('orders')
      .select('id, order_number, product_name, status, total_price, base_price, jit_buffer, serial_number, order_summary, created_at, payment_status, payment_reference, payment_method, paid_at')
      .eq('user_id', profileUserId)
      .order('created_at', { ascending: false })
      .limit(30);
    if (ordersRes.error && isMissingColumnError(ordersRes.error)) {
      ordersRes = await supabase
        .from('orders')
        .select('id, order_number, product_name, status, total_price, base_price, jit_buffer, serial_number, order_summary, created_at')
        .eq('user_id', profileUserId)
        .order('created_at', { ascending: false })
        .limit(30);
    }
  }

  for (const [queryName, queryError] of [
    ['community posts', postsRes.error],
    ['shared builds', buildsRes.error],
    ['profile stats', statsRes.error],
    ['saved presets', presetsRes.error],
    ['orders', ordersRes.error],
    ['QC reports', qcRes.error],
  ] as const) {
    if (queryError) console.error(`[ViciTech] Profile ${queryName} query failed:`, queryError);
  }

  const rawPosts: readonly unknown[] = Array.isArray(postsRes.data) ? postsRes.data : [];
  const posts: ProfileCommunityPost[] = [];
  for (const row of rawPosts) {
    const rec = toRecord(row);
    const id = strVal(rec, 'id');
    if (!id) continue;
    const mediaRaw = rec.media_urls;
    const mediaUrls = Array.isArray(mediaRaw)
      ? mediaRaw.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      : [];
    posts.push({
      id,
      title: strVal(rec, 'title', 'Diskusi Komunitas'),
      category: strVal(rec, 'category', 'general'),
      likesCount: Math.max(0, numVal(rec, 'likes_count', 0)),
      mediaUrls,
      createdAt: strVal(rec, 'created_at'),
    });
  }

  const rawBuilds: readonly unknown[] = Array.isArray(buildsRes.data) ? buildsRes.data : [];
  const sharedBuilds: ProfileSharedBuild[] = [];
  for (const row of rawBuilds) {
    const rec = toRecord(row);
    const id = strVal(rec, 'id');
    if (!id) continue;
    sharedBuilds.push({
      id,
      title: strVal(rec, 'title', 'Rakitan Dibagikan'),
      createdAt: strVal(rec, 'created_at'),
    });
  }

  const rawPresets: readonly unknown[] = Array.isArray(presetsRes.data) ? presetsRes.data : [];
  const presets: ProfileSavedPreset[] = [];
  for (const row of rawPresets) {
    const rec = toRecord(row);
    const id = strVal(rec, 'id');
    if (!id) continue;
    const partsCount = Array.isArray(rec.parts)
      ? rec.parts.length
      : rec.parts && typeof rec.parts === 'object'
        ? Object.keys(rec.parts).length
        : 0;
    presets.push({
      id,
      name: strVal(rec, 'name', 'Preset Kustom'),
      role: strVal(rec, 'role', 'b2c'),
      qty: Math.max(1, numVal(rec, 'qty', 1)),
      unitTotal: Math.max(0, numVal(rec, 'unit_total', 0)),
      partsCount,
      parts: rec.parts,
      createdAt: strVal(rec, 'created_at'),
    });
  }

  const rawOrders: readonly unknown[] = Array.isArray(ordersRes.data) ? ordersRes.data : [];
  const orders: ProfileOrderRecord[] = [];
  for (const row of rawOrders) {
    const rec = toRecord(row);
    const id = strVal(rec, 'id');
    if (!id) continue;
    const basePlusJit = numVal(rec, 'base_price', 0) + numVal(rec, 'jit_buffer', 0);
    orders.push({
      id,
      orderNumber: strVal(rec, 'order_number') || null,
      productName: strVal(rec, 'product_name', 'Pesanan ViciTech'),
      status: strVal(rec, 'status', 'Diproses'),
      totalPrice: Math.max(0, numVal(rec, 'total_price', basePlusJit)),
      serialNumber: strVal(rec, 'serial_number') || null,
      cancelReason: strVal(rec, 'cancel_reason') || null,
      cancelledAt: strVal(rec, 'cancelled_at') || null,
      itemsSummary: parseOrderItemsSummary(rec.order_summary),
      createdAt: strVal(rec, 'created_at'),
      paymentStatus: strVal(rec, 'payment_status', 'unpaid'),
      paymentReference: strVal(rec, 'payment_reference') || null,
    });
  }

  const rawQc: readonly unknown[] = Array.isArray(qcRes.data) ? qcRes.data : [];
  const qcReports: ProfileQcReportRecord[] = [];
  for (const row of rawQc) {
    const rec = toRecord(row);
    const id = strVal(rec, 'id');
    if (!id) continue;
    qcReports.push({
      id,
      overallStatus: strVal(rec, 'overall_status', 'pass'),
      environment: strVal(rec, 'environment', 'simulated'),
      createdAt: strVal(rec, 'created_at'),
    });
  }

  const rpcFirst = Array.isArray(statsRes.data) ? toRecord(statsRes.data[0]) : {};
  const rpcSavedPresets = numVal(rpcFirst, 'saved_presets', 0);
  const rpcSharedBuilds = numVal(rpcFirst, 'shared_builds', 0);

  return {
    posts,
    sharedBuilds,
    presets,
    orders,
    qcReports,
    stats: {
      communityPosts: posts.length,
      savedPresets: isOwner ? presets.length : rpcSavedPresets,
      sharedBuilds: Math.max(sharedBuilds.length, rpcSharedBuilds),
    },
  };
}

export type SaveProfileResult =
  | {
      readonly ok: true;
      readonly profile: UnifiedProfile;
      readonly usedMetadataFallback: boolean;
    }
  | {
      readonly ok: false;
      readonly error: string;
    };

export async function saveProfileCustomization(
  userId: string,
  draft: ProfileFormDraft,
  authFallback?: ProfileAuthFallback,
): Promise<SaveProfileResult> {
  if (!userId.trim()) {
    return { ok: false, error: 'Anda harus masuk untuk menyimpan perubahan profil.' };
  }

  const validation = validateProfileDraft(draft);
  if (!validation.ok) {
    return { ok: false, error: validation.error };
  }

  const clean = validation.normalized;
  if (!isSupabaseAuthConfigured) {
    return { ok: false, error: 'Konfigurasi Supabase belum aktif.' };
  }

  const supabase = getSupabaseBrowserClient();
  const nowIso = new Date().toISOString();
  let usedMetadataFallback = false;

  const fullPayload = {
    id: userId,
    username: clean.username,
    display_name: clean.displayName,
    full_name: clean.displayName,
    avatar_url: clean.avatarUrl || null,
    banner_url: clean.bannerUrl || null,
    bio: clean.bio || null,
    status_text: clean.statusText || null,
    accent_color: clean.accentColor,
    featured_rig: clean.featuredRig || null,
    updated_at: nowIso,
  };

  let savedRow: unknown = null;
  const extendedUpsert = await supabase
    .from('profiles')
    .upsert(fullPayload, { onConflict: 'id' })
    .select(EXTENDED_PROFILE_COLUMNS)
    .maybeSingle();

  if (extendedUpsert.error && isMissingColumnError(extendedUpsert.error)) {
    usedMetadataFallback = true;
    const baseUpsert = await supabase
      .from('profiles')
      .upsert(
        {
          id: userId,
          username: clean.username,
          display_name: clean.displayName,
          full_name: clean.displayName,
          avatar_url: clean.avatarUrl || null,
          bio: clean.bio || null,
          updated_at: nowIso,
        },
        { onConflict: 'id' },
      )
      .select(BASE_PROFILE_COLUMNS)
      .maybeSingle();

    if (baseUpsert.error) {
      if (baseUpsert.error.code === '23505') {
        return { ok: false, error: 'Username tersebut sudah dipakai pengguna lain. Pilih username lain.' };
      }
      return { ok: false, error: `Gagal menyimpan profil: ${baseUpsert.error.message}` };
    }
    savedRow = baseUpsert.data;
  } else if (extendedUpsert.error) {
    if (extendedUpsert.error.code === '23505') {
      return { ok: false, error: 'Username tersebut sudah dipakai pengguna lain. Pilih username lain.' };
    }
    return { ok: false, error: `Gagal menyimpan profil: ${extendedUpsert.error.message}` };
  } else {
    savedRow = extendedUpsert.data;
  }

  const isInlineAvatar = clean.avatarUrl.startsWith('data:image/');
  const isInlineBanner = clean.bannerUrl.startsWith('data:image/');
  const authMetaPayload: Record<string, unknown> = {
    username: clean.username,
    full_name: clean.displayName,
    bio: clean.bio || null,
    status_text: clean.statusText || null,
    accent_color: clean.accentColor,
    featured_rig: clean.featuredRig || null,
  };
  if (!isInlineAvatar) {
    authMetaPayload.avatar_url = clean.avatarUrl || null;
  }
  if (!isInlineBanner) {
    authMetaPayload.banner_url = clean.bannerUrl || null;
  }

  const { error: authError } = await supabase.auth.updateUser({
    data: authMetaPayload,
  });
  if (authError && usedMetadataFallback) {
    return { ok: false, error: `Profil tersimpan, namun sinkronisasi sesi gagal: ${authError.message}` };
  }

  const normalized = normalizeProfileRecord(savedRow ?? fullPayload, {
    ...authFallback,
    id: userId,
    metadata: authMetaPayload,
  });

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('vicitech:profile-updated', { detail: normalized }));
  }

  return {
    ok: true,
    profile: normalized,
    usedMetadataFallback,
  };
}

export type CancelOrderResult =
  | {
      readonly ok: true;
      readonly status: 'cancelled';
      readonly cancelReason: string | null;
      readonly cancelledAt: string;
    }
  | {
      readonly ok: false;
      readonly error: string;
    };

export async function cancelUserOrder({
  orderId,
  userId,
  reason = '',
}: {
  readonly orderId: string;
  readonly userId: string;
  readonly reason?: string;
}): Promise<CancelOrderResult> {
  if (!orderId.trim() || !userId.trim()) {
    return { ok: false, error: 'Identitas pesanan atau akun tidak valid.' };
  }
  if (!isSupabaseAuthConfigured) {
    return { ok: false, error: 'Konfigurasi Supabase belum aktif.' };
  }

  const supabase = getSupabaseBrowserClient();
  const cleanReason = reason.trim().slice(0, 240) || null;
  const nowIso = new Date().toISOString();

  const extendedUpdate = await supabase
    .from('orders')
    .update({
      status: 'cancelled',
      cancel_reason: cleanReason,
      cancelled_at: nowIso,
    })
    .eq('id', orderId)
    .eq('user_id', userId)
    .select('id, status, cancel_reason, cancelled_at')
    .maybeSingle();

  if (extendedUpdate.error && isMissingColumnError(extendedUpdate.error)) {
    const legacyUpdate = await supabase
      .from('orders')
      .update({ status: 'cancelled' })
      .eq('id', orderId)
      .eq('user_id', userId)
      .select('id, status')
      .maybeSingle();

    if (legacyUpdate.error) {
      return {
        ok: false,
        error: `Gagal membatalkan pesanan: ${legacyUpdate.error.message}`,
      };
    }
    if (!legacyUpdate.data) {
      return {
        ok: false,
        error:
          'Pesanan tidak dapat dibatalkan. Pastikan status pesanan masih menunggu/diproses dan migrasi RLS UPDATE sudah diterapkan.',
      };
    }
    return {
      ok: true,
      status: 'cancelled',
      cancelReason: cleanReason,
      cancelledAt: nowIso,
    };
  }

  if (extendedUpdate.error) {
    return {
      ok: false,
      error: `Gagal membatalkan pesanan: ${extendedUpdate.error.message}`,
    };
  }

  if (!extendedUpdate.data) {
    return {
      ok: false,
      error:
        'Pesanan tidak dapat dibatalkan. Status pesanan mungkin sudah berubah atau izin RLS UPDATE belum aktif.',
    };
  }

  return {
    ok: true,
    status: 'cancelled',
    cancelReason:
      typeof extendedUpdate.data.cancel_reason === 'string'
        ? extendedUpdate.data.cancel_reason
        : cleanReason,
    cancelledAt:
      typeof extendedUpdate.data.cancelled_at === 'string'
        ? extendedUpdate.data.cancelled_at
        : nowIso,
  };
}
