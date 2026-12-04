import { resolveCommunityPostHref } from '@/lib/community/community-posts';
import { getSupabaseBrowserClient, isSupabaseAuthConfigured } from '@/lib/supabase/client';
import { sanitizeSingleLineText, sanitizeUserText } from '@/lib/validation/sanitize-text';

// ── Types ──

export type ToolkitSlotKey =
  | 'cpu'
  | 'mobo'
  | 'ram'
  | 'storage'
  | 'gpu'
  | 'psu'
  | 'cooler'
  | 'case'
  | 'monitor';

export type ToolkitBuildHints = Partial<Record<ToolkitSlotKey, string>> & {
  readonly title?: string;
  readonly fromPost?: string;
  readonly cost?: number;
  readonly source?: string;
};

export interface ToolkitShareBuildInput {
  readonly title: string;
  readonly body: string;
  readonly hardwareSpecs: Readonly<Record<string, string | number>>;
  readonly tags?: readonly string[];
  readonly category?: 'build_showcase' | 'hardware';
}

export type ToolkitShareBuildResult =
  | { readonly ok: true; readonly postId: string; readonly href: string }
  | { readonly ok: false; readonly requiresAuth?: boolean; readonly error: string };

// ── Constants ──

export const TOOLKIT_SLOT_KEYS: readonly ToolkitSlotKey[] = [
  'cpu',
  'mobo',
  'ram',
  'storage',
  'gpu',
  'psu',
  'cooler',
  'case',
  'monitor',
];

export const TOOLKIT_COMMUNITY_POST_PUBLISHED_EVENT = 'vicitech:community_post_published';

// ── Slot & Spec Mapping ──

export function mapSpecLabelToSlotKey(rawLabel: string): ToolkitSlotKey | null {
  const s = String(rawLabel ?? '').trim().toLowerCase();
  if (!s) return null;
  if (s === 'cpu' || s.includes('cpu cooler') === false && (s.includes('cpu') || s.includes('prosesor') || s.includes('processor'))) {
    return 'cpu';
  }
  if (s.includes('cooler') || s.includes('pendingin') || s.includes('aio') || s.includes('heatsink')) {
    return 'cooler';
  }
  if (s.includes('mobo') || s.includes('motherboard') || s.includes('mainboard')) {
    return 'mobo';
  }
  if (s === 'ram' || s.includes('ram') || s.includes('memori') || s.includes('memory')) {
    return 'ram';
  }
  if (
    s.includes('storage') ||
    s.includes('ssd') ||
    s.includes('nvme') ||
    s.includes('hdd') ||
    s.includes('penyimpanan')
  ) {
    return 'storage';
  }
  if (s === 'gpu' || s.includes('gpu') || s.includes('vga') || s.includes('grafis') || s.includes('graphics')) {
    return 'gpu';
  }
  if (s === 'psu' || s.includes('psu') || s.includes('power supply')) {
    return 'psu';
  }
  if (s === 'case' || s.includes('casing') || s.includes('chassis') || s.includes('sasis') || s === 'case pc') {
    return 'case';
  }
  if (s.includes('monitor') || s.includes('layar') || s.includes('display')) {
    return 'monitor';
  }
  return null;
}

export function parseSpecsToBuildHints(
  specs: readonly (readonly [string, string])[] | Readonly<Record<string, unknown>>,
  meta?: { readonly title?: string; readonly fromPost?: string; readonly cost?: number | null },
): ToolkitBuildHints {
  const hints: Partial<Record<ToolkitSlotKey, string>> = {};
  let detectedCost: number | undefined =
    typeof meta?.cost === 'number' && Number.isFinite(meta.cost) && meta.cost > 0
      ? Math.round(meta.cost)
      : undefined;

  const assignEntry = (rawKey: string, rawVal: unknown): void => {
    const cleanKey = rawKey.trim();
    if (!cleanKey || cleanKey.startsWith('_')) return;
    const lowerKey = cleanKey.toLowerCase();
    if (lowerKey === 'cost' || lowerKey === 'total_price' || lowerKey === 'estimated_cost') {
      const numeric = Number(rawVal);
      if (Number.isFinite(numeric) && numeric > 0 && detectedCost === undefined) {
        detectedCost = Math.round(numeric);
      }
      return;
    }
    if (
      lowerKey.includes('estimasi daya') ||
      lowerKey === 'power_draw' ||
      lowerKey === 'device' ||
      lowerKey === 'upgrade_grade' ||
      lowerKey === 'perf_boost'
    ) {
      return;
    }
    const slotKey = mapSpecLabelToSlotKey(cleanKey);
    if (!slotKey || hints[slotKey]) return;
    const text =
      typeof rawVal === 'string' || typeof rawVal === 'number'
        ? String(rawVal).trim()
        : '';
    if (text) {
      hints[slotKey] = text.slice(0, 120);
    }
  };

  if (Array.isArray(specs)) {
    for (const pair of specs) {
      if (!Array.isArray(pair) || pair.length < 2) continue;
      assignEntry(String(pair[0] ?? ''), pair[1]);
    }
  } else if (specs && typeof specs === 'object') {
    for (const [key, val] of Object.entries(specs)) {
      assignEntry(key, val);
    }
  }

  return {
    ...hints,
    ...(meta?.title?.trim() ? { title: meta.title.trim().slice(0, 140) } : {}),
    ...(meta?.fromPost?.trim() ? { fromPost: meta.fromPost.trim() } : {}),
    ...(detectedCost !== undefined ? { cost: detectedCost } : {}),
  };
}

export function hasLoadableToolkitSpecs(specs: readonly (readonly [string, string])[]): boolean {
  for (const [label, value] of specs) {
    if (!value || !value.trim()) continue;
    if (mapSpecLabelToSlotKey(label)) return true;
  }
  return false;
}

export function buildToolkitUrlFromPost(post: {
  readonly id: string;
  readonly title: string;
  readonly specs: readonly (readonly [string, string])[];
  readonly cost?: number | null;
}): string {
  const params = new URLSearchParams();
  if (post.id.trim()) params.set('fromPost', post.id.trim());
  if (post.title.trim()) params.set('title', post.title.trim().slice(0, 120));

  const hints = parseSpecsToBuildHints(post.specs, {
    title: post.title,
    fromPost: post.id,
    cost: post.cost,
  });

  for (const slot of TOOLKIT_SLOT_KEYS) {
    const val = hints[slot];
    if (val && val.trim()) {
      params.set(slot, val.trim().slice(0, 100));
    }
  }

  const query = params.toString();
  return query ? `/builder?${query}` : '/builder';
}

export function buildBottleneckUrlFromSpecs(
  specs: readonly (readonly [string, string])[],
  meta?: { readonly fromPost?: string; readonly title?: string },
): string | null {
  const hints = parseSpecsToBuildHints(specs);
  if (!hints.cpu || !hints.gpu) return null;
  const params = new URLSearchParams();
  params.set('cpu', hints.cpu.slice(0, 100));
  params.set('gpu', hints.gpu.slice(0, 100));
  if (hints.ram) params.set('ram', hints.ram.slice(0, 80));
  if (hints.mobo) params.set('mobo', hints.mobo.slice(0, 80));
  if (hints.psu) params.set('psu', hints.psu.slice(0, 80));
  if (meta?.fromPost?.trim()) params.set('fromPost', meta.fromPost.trim());
  if (meta?.title?.trim()) params.set('title', meta.title.trim().slice(0, 120));
  return `/bottleneck?${params.toString()}`;
}

export function buildToolkitUrlFromPresetId(presetId: string): string {
  const cleanId = presetId.trim();
  return cleanId ? `/builder?preset=${encodeURIComponent(cleanId)}` : '/builder';
}

// ── Community Publishing Helper ──

function isMissingColumnError(error: { readonly code?: string; readonly message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === '42703' ||
    error.code === 'PGRST204' ||
    /column .* does not exist|could not find .* column/i.test(error.message ?? '')
  );
}

export async function publishToolkitBuildToCommunity(
  input: ToolkitShareBuildInput,
  isEnglish = false,
): Promise<ToolkitShareBuildResult> {
  if (!isSupabaseAuthConfigured) {
    return {
      ok: false,
      error: isEnglish
        ? 'Supabase is not configured in this environment yet.'
        : 'Koneksi Supabase belum aktif di lingkungan ini.',
    };
  }

  const cleanTitle = sanitizeSingleLineText(input.title, 200);
  const cleanBody = sanitizeUserText(input.body, 4000);
  if (!cleanTitle || !cleanBody) {
    return {
      ok: false,
      error: isEnglish
        ? 'Enter both a build title and short summary before publishing.'
        : 'Masukkan judul dan ringkasan rakitan yang valid sebelum membagikan.',
    };
  }

  const cleanTags = [
    ...new Set(
      (input.tags ?? [])
        .map((tag) => sanitizeSingleLineText(String(tag ?? '').replace(/^#/, ''), 32))
        .filter((tag) => tag.length > 0),
    ),
  ].slice(0, 8);

  const cleanSpecs: Record<string, string | number> = {};
  for (const [rawKey, rawVal] of Object.entries(input.hardwareSpecs ?? {})) {
    const cleanKey = sanitizeSingleLineText(rawKey, 40);
    if (!cleanKey) continue;
    if (typeof rawVal === 'number') {
      if (Number.isFinite(rawVal) && rawVal > 0) {
        cleanSpecs[cleanKey] = Math.round(rawVal);
      }
      continue;
    }
    const cleanVal = sanitizeSingleLineText(rawVal, 160);
    if (cleanVal) cleanSpecs[cleanKey] = cleanVal;
  }

  try {
    const client = getSupabaseBrowserClient();
    const {
      data: { user: activeUser },
      error: authError,
    } = await client.auth.getUser();

    if (authError) {
      return { ok: false, error: authError.message };
    }
    if (!activeUser) {
      return {
        ok: false,
        requiresAuth: true,
        error: isEnglish
          ? 'Sign in first to share your build to the Community.'
          : 'Silakan masuk terlebih dahulu untuk membagikan rakitan ke Komunitas.',
      };
    }

    const dbCategory = input.category ?? 'build_showcase';
    let postId = '';

    const { data: rpcData, error: rpcError } = await client.rpc('publish_community_post', {
      p_title: cleanTitle,
      p_content: cleanBody,
      p_category: dbCategory,
      p_record_shared_build: true,
      p_media_urls: [],
      p_media_type: null,
    });

    if (!rpcError && rpcData) {
      const firstRow = Array.isArray(rpcData) ? rpcData[0] : rpcData;
      if (firstRow && typeof firstRow === 'object' && typeof firstRow.id === 'string') {
        postId = firstRow.id;
      }

      if (postId && (cleanTags.length > 0 || Object.keys(cleanSpecs).length > 0)) {
        const { error: patchError } = await client
          .from('community_posts')
          .update({
            ...(cleanTags.length > 0 ? { tags: cleanTags } : {}),
            ...(Object.keys(cleanSpecs).length > 0 ? { hardware_specs: cleanSpecs } : {}),
          })
          .eq('id', postId)
          .eq('user_id', activeUser.id);

        if (patchError && isMissingColumnError(patchError) && cleanTags.length > 0) {
          await client
            .from('community_posts')
            .update({ tags: cleanTags })
            .eq('id', postId)
            .eq('user_id', activeUser.id);
        }
      }
    } else if (rpcError && rpcError.code !== 'PGRST202' && rpcError.code !== '42883') {
      return { ok: false, error: rpcError.message };
    } else {
      const { data: insertedRow, error: insertError } = await client
        .from('community_posts')
        .insert({
          user_id: activeUser.id,
          title: cleanTitle,
          content: cleanBody,
          category: dbCategory,
          tags: cleanTags,
          hardware_specs: cleanSpecs,
          media_urls: [],
          media_type: null,
        })
        .select('id')
        .single();

      if (insertError) {
        return { ok: false, error: insertError.message };
      }
      if (insertedRow && typeof insertedRow.id === 'string') {
        postId = insertedRow.id;
      }

      await client.from('shared_builds').insert({
        user_id: activeUser.id,
        title: cleanTitle,
      });
    }

    if (!postId) {
      return {
        ok: false,
        error: isEnglish
          ? 'Post was created without an ID. Check the Community feed.'
          : 'Postingan berhasil dibuat namun ID tidak dikembalikan. Periksa feed Komunitas.',
      };
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent(TOOLKIT_COMMUNITY_POST_PUBLISHED_EVENT, {
          detail: { postId, title: cleanTitle },
        }),
      );
    }

    return {
      ok: true,
      postId,
      href: resolveCommunityPostHref(postId),
    };
  } catch (err: unknown) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : isEnglish
            ? 'Failed to publish build to Community.'
            : 'Gagal menerbitkan rakitan ke Komunitas.',
    };
  }
}
