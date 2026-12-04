import type { SupabaseClient } from '@supabase/supabase-js';
import { resolveProfileVisualStyleFromRow } from '@/lib/profile/profile-visual-style-service';
import { createClient } from '@/lib/supabase/server';
import {
  COMMUNITY_UUID_RE,
  getSampleCommunityPostBundle,
  mapDatabaseRowToCommunityPost,
  normalizeCommunityCategory,
} from './community-posts';
import type {
  CommunityAuthorSnapshot,
  CommunityCommentDetail,
  CommunityPostDetail,
  CommunityRelatedPostItem,
  CommunityRoleId,
} from './community-posts';

// ── Constants ──

const POST_EXTENDED_COLUMNS =
  'id, user_id, title, content, category, tags, is_lfg, lfg_details, media_urls, media_type, hardware_specs, youtube_url, audio_url, audio_title, likes_count, created_at';

const POST_BASE_COLUMNS =
  'id, user_id, title, content, category, media_urls, media_type, hardware_specs, likes_count, created_at';

const PROFILE_VISUAL_COLUMNS =
  'id, username, display_name, full_name, avatar_url, banner_url, bio, status_text, accent_color, featured_rig, role, visual_customization';

const PROFILE_SETTINGS_COLUMNS =
  'id, username, display_name, full_name, avatar_url, banner_url, bio, status_text, accent_color, featured_rig, role, settings';

const PROFILE_BASE_COLUMNS =
  'id, username, display_name, full_name, avatar_url, bio, role';

const GIF_MARKER_RE = /\[\[GIF:(https?:\/\/[^\]]+)\]\]/i;

export interface LoadedCommunityPostDetail {
  readonly post: CommunityPostDetail;
  readonly author: CommunityAuthorSnapshot;
  readonly comments: readonly CommunityCommentDetail[];
  readonly relatedPosts: readonly CommunityRelatedPostItem[];
  readonly viewerLiked: boolean;
  readonly viewerUserId: string | null;
}

// ── Helpers ──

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

function parseCommentTextAndGif(
  rawContent: unknown,
  rawGifUrl: unknown,
): { readonly text: string; readonly gifUrl: string | null } {
  const explicitGif =
    typeof rawGifUrl === 'string' && /^https?:\/\//i.test(rawGifUrl.trim())
      ? rawGifUrl.trim()
      : null;
  const content = typeof rawContent === 'string' ? rawContent : '';
  const markerMatch = content.match(GIF_MARKER_RE);
  const markerGif = markerMatch?.[1]?.trim() || null;
  const cleanText = content.replace(GIF_MARKER_RE, '').trim();
  return {
    text: cleanText,
    gifUrl: explicitGif ?? markerGif,
  };
}

function toAuthorSnapshot(
  userId: string,
  row: Record<string, unknown> | undefined,
): CommunityAuthorSnapshot {
  const cleanId = userId.trim();
  const username =
    typeof row?.username === 'string' && /^[a-z0-9_]{3,20}$/.test(row.username.trim().toLowerCase())
      ? row.username.trim().toLowerCase()
      : '';
  const displayName =
    (typeof row?.display_name === 'string' && row.display_name.trim()) ||
    (typeof row?.full_name === 'string' && row.full_name.trim()) ||
    (username ? `@${username}` : 'Anggota ViciTech');
  const rawRole = typeof row?.role === 'string' ? row.role.trim().toLowerCase() : '';
  const role: CommunityRoleId = rawRole === 'admin' ? 'team' : 'fan';
  const visualStyle = row
    ? resolveProfileVisualStyleFromRow(row, { allowLocalFallback: false })
    : null;
  const accentColor =
    (typeof row?.accent_color === 'string' && row.accent_color.trim()) ||
    visualStyle?.accentColor ||
    null;
  const profileHref = username
    ? `/profile/${encodeURIComponent(username)}`
    : COMMUNITY_UUID_RE.test(cleanId)
      ? `/profile/${encodeURIComponent(cleanId)}`
      : '';
  const messageHref = username
    ? `/messages?to=${encodeURIComponent(username)}`
    : COMMUNITY_UUID_RE.test(cleanId)
      ? `/messages?peer=${encodeURIComponent(cleanId)}`
      : '';

  return {
    userId: cleanId,
    username,
    name: displayName,
    role,
    avatarUrl: typeof row?.avatar_url === 'string' ? row.avatar_url.trim() : '',
    bio: typeof row?.bio === 'string' ? row.bio.trim() : '',
    statusText: typeof row?.status_text === 'string' ? row.status_text.trim() : '',
    featuredRig: typeof row?.featured_rig === 'string' ? row.featured_rig.trim() : '',
    accentColor,
    visualStyle,
    profileHref,
    messageHref,
  };
}

async function fetchProfilesMap(
  db: SupabaseClient,
  userIds: readonly string[],
): Promise<Map<string, Record<string, unknown>>> {
  const uniqueIds = [...new Set(userIds.filter((id) => COMMUNITY_UUID_RE.test(id)))];
  const map = new Map<string, Record<string, unknown>>();
  if (uniqueIds.length === 0) return map;

  const primaryRes = await db
    .from('profiles')
    .select(PROFILE_VISUAL_COLUMNS)
    .in('id', uniqueIds);

  let rows: readonly unknown[] | null = primaryRes.data;
  let error = primaryRes.error;

  if (error && isMissingColumnError(error)) {
    const settingsRes = await db
      .from('profiles')
      .select(PROFILE_SETTINGS_COLUMNS)
      .in('id', uniqueIds);
    rows = settingsRes.data;
    error = settingsRes.error;
  }

  if (error && isMissingColumnError(error)) {
    const baseRes = await db
      .from('profiles')
      .select(PROFILE_BASE_COLUMNS)
      .in('id', uniqueIds);
    rows = baseRes.data;
    error = baseRes.error;
  }

  if (!error && Array.isArray(rows)) {
    for (const row of rows) {
      if (isRecord(row) && typeof row.id === 'string') {
        map.set(row.id, row);
      }
    }
  }

  return map;
}

// ── Public Loader ──

export async function getCommunityPostDetailById(
  rawId: string,
): Promise<LoadedCommunityPostDetail | null> {
  let decoded = '';
  try {
    decoded = decodeURIComponent(rawId).trim();
  } catch {
    return null;
  }
  if (!decoded || decoded.length > 120) return null;

  const sampleBundle = getSampleCommunityPostBundle(decoded);
  if (sampleBundle) {
    const sampleSiblings = ['p1', 'p3', 'p6', 'p9']
      .filter((id) => id !== sampleBundle.post.id)
      .map((id) => getSampleCommunityPostBundle(id))
      .filter((item): item is NonNullable<typeof item> => Boolean(item))
      .map((item) => ({
        id: item.post.id,
        title: item.post.title,
        cat: item.post.cat,
        likes: item.post.likes,
        createdAt: item.post.createdAt,
      }));

    return {
      post: sampleBundle.post,
      author: sampleBundle.author,
      comments: sampleBundle.comments,
      relatedPosts: sampleSiblings,
      viewerLiked: false,
      viewerUserId: null,
    };
  }

  if (!COMMUNITY_UUID_RE.test(decoded)) {
    return null;
  }

  try {
    const supabase = await createClient();
    const db = supabase as unknown as SupabaseClient;

    const [authRes, postPrimaryRes] = await Promise.all([
      supabase.auth.getUser(),
      db.from('community_posts').select(POST_EXTENDED_COLUMNS).eq('id', decoded).maybeSingle(),
    ]);

    const viewerUserId = authRes.data.user?.id ?? null;
    let postRow: unknown = postPrimaryRes.data;
    let postError = postPrimaryRes.error;

    if (postError && isMissingColumnError(postError)) {
      const postFallbackRes = await db
        .from('community_posts')
        .select(POST_BASE_COLUMNS)
        .eq('id', decoded)
        .maybeSingle();
      postRow = postFallbackRes.data;
      postError = postFallbackRes.error;
    }

    if (postError || !isRecord(postRow)) {
      return null;
    }

    const post = mapDatabaseRowToCommunityPost(postRow);
    const rawDbCategory = typeof postRow.category === 'string' ? postRow.category : 'general';

    const [commentsPrimaryRes, likeRes, relatedRes] = await Promise.all([
      db
        .from('community_comments')
        .select('id, post_id, user_id, content, gif_url, created_at')
        .eq('post_id', post.id)
        .order('created_at', { ascending: true })
        .limit(100),
      viewerUserId
        ? db
            .from('community_post_likes')
            .select('post_id')
            .eq('user_id', viewerUserId)
            .eq('post_id', post.id)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
      db
        .from('community_posts')
        .select('id, title, category, likes_count, created_at')
        .neq('id', post.id)
        .eq('category', rawDbCategory)
        .order('created_at', { ascending: false })
        .limit(3),
    ]);

    let commentsData: readonly unknown[] | null = commentsPrimaryRes.data;
    let commentsError = commentsPrimaryRes.error;

    if (commentsError && isMissingColumnError(commentsError)) {
      const commentsFallbackRes = await db
        .from('community_comments')
        .select('id, post_id, user_id, content, created_at')
        .eq('post_id', post.id)
        .order('created_at', { ascending: true })
        .limit(100);
      commentsData = commentsFallbackRes.data;
      commentsError = commentsFallbackRes.error;
    }

    const rawComments = !commentsError && Array.isArray(commentsData) ? commentsData : [];
    const userIdsToLoad: string[] = [post.byUserId];
    for (const item of rawComments) {
      if (isRecord(item) && typeof item.user_id === 'string') {
        userIdsToLoad.push(item.user_id);
      }
    }

    const profilesMap = await fetchProfilesMap(db, userIdsToLoad);
    const author = toAuthorSnapshot(post.byUserId, profilesMap.get(post.byUserId));

    const comments: CommunityCommentDetail[] = [];
    for (const item of rawComments) {
      if (!isRecord(item) || typeof item.id !== 'string') continue;
      const commentUserId = typeof item.user_id === 'string' ? item.user_id : '';
      const parsed = parseCommentTextAndGif(item.content, item.gif_url);
      const createdAtMs =
        typeof item.created_at === 'string' ? new Date(item.created_at).getTime() : Date.now();
      comments.push({
        id: item.id,
        byUserId: commentUserId,
        text: parsed.text,
        gifUrl: parsed.gifUrl,
        createdAt: Number.isFinite(createdAtMs) ? createdAtMs : Date.now(),
        author: toAuthorSnapshot(commentUserId, profilesMap.get(commentUserId)),
      });
    }

    const relatedPosts: CommunityRelatedPostItem[] = [];
    if (!relatedRes.error && Array.isArray(relatedRes.data)) {
      for (const rel of relatedRes.data) {
        if (!isRecord(rel) || typeof rel.id !== 'string') continue;
        const createdAtMs =
          typeof rel.created_at === 'string' ? new Date(rel.created_at).getTime() : Date.now();
        relatedPosts.push({
          id: rel.id,
          title: typeof rel.title === 'string' ? rel.title : 'Diskusi Komunitas',
          cat: normalizeCommunityCategory(rel.category),
          likes: Math.max(0, Number(rel.likes_count) || 0),
          createdAt: Number.isFinite(createdAtMs) ? createdAtMs : Date.now(),
        });
      }
    }

    return {
      post,
      author,
      comments,
      relatedPosts,
      viewerLiked: Boolean(!likeRes.error && likeRes.data),
      viewerUserId,
    };
  } catch (error: unknown) {
    console.error('[ViciTech] Community post detail load failed:', error);
    return null;
  }
}
