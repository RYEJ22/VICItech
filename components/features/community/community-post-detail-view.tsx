'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent, ReactElement } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import {
  Activity,
  ArrowLeft,
  ArrowUpRight,
  Award,
  Bookmark,
  CheckCircle2,
  CornerDownRight,
  Cpu,
  ExternalLink,
  Flag,
  Gamepad2,
  Gauge,
  LoaderCircle,
  MessageSquare,
  Send,
  Share2,
  ShoppingBag,
  Sliders,
  Smile,
  Store,
  ThumbsUp,
  User,
  UserRound,
  X,
} from 'lucide-react';
import { ChatMediaPicker } from '@/components/chat/ChatMediaPicker';
import { CommunitySpecComparisonCard } from '@/components/features/community/community-spec-comparison-card';
import { ProfileAvatarFrame } from '@/components/features/profile/profile-avatar-frame';
import { ProfileIdentityBadges } from '@/components/features/profile/profile-identity-badges';
import { useLanguage } from '@/components/providers/LanguageProvider';
import {
  CommentGifDisplay,
  CommunityGifPicker,
  encodeCommentGifFallback,
  parseCommentBody,
  sanitizeCommentGifUrl,
} from '@/components/vicitech/modules/CommunityGifPicker';
import communityStyles from '@/components/vicitech/modules/community-hub.module.css';
import { insertTextAtCursor } from '@/lib/chat/chat-media-catalog';
import type { LoadedCommunityPostDetail } from '@/lib/community/community-post-server';
import {
  COMMUNITY_BOOKMARKS_STORAGE_KEY,
  COMMUNITY_BOOKMARKS_UPDATED_EVENT,
  COMMUNITY_CATEGORY_LABELS,
  COMMUNITY_POST_FORMAT_META,
  COMMUNITY_ROLE_META,
  COMMUNITY_UUID_RE,
  formatCommunityFullDate,
  formatCommunityIdr,
  loadCommunityBookmarks,
  resolveCommunityPostFormat,
  resolveCommunityPostHref,
  toggleCommunityBookmark,
} from '@/lib/community/community-posts';
import type {
  CommunityAuthorSnapshot,
  CommunityCommentDetail,
  CommunityRelatedMarketItem,
} from '@/lib/community/community-posts';
import {
  COMMUNITY_THREAD_SIGNALS_STORAGE_KEY,
  COMMUNITY_THREAD_SIGNALS_UPDATED_EVENT,
  encodeReplyCommentContent,
  getPostThreadSignals,
  loadSamplePostReplies,
  parseReplyCommentMeta,
  saveSamplePostReply,
  toggleCommentHelpfulVote,
  toggleHelpfulAnswerMark,
  type CommunityThreadPostSignals,
} from '@/lib/community/community-thread-state';
import {
  DEFAULT_PROFILE_VISUAL_STYLE,
  PROFILE_STYLE_UPDATED_EVENT,
  normalizeProfileVisualStyle,
} from '@/lib/profile/profile-customization';
import { resolveProfileVisualStyleFromRow } from '@/lib/profile/profile-visual-style-service';
import { getSupabaseBrowserClient, isSupabaseAuthConfigured } from '@/lib/supabase/client';
import {
  buildBottleneckUrlFromSpecs,
  buildToolkitUrlFromPost,
  hasLoadableToolkitSpecs,
} from '@/lib/toolkit/build-handoff';
import { sanitizeUserText } from '@/lib/validation/sanitize-text';

const MediaLightbox = dynamic(
  () => import('@/components/vicitech/MediaLightbox').then((mod) => mod.MediaLightbox),
  { ssr: false },
);

interface CommunityPostDetailViewProps {
  readonly initialData: LoadedCommunityPostDetail;
}

const focusRing =
  'vt-motion-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/60 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas';

function isValidHttpsUrl(raw: string | null | undefined): raw is string {
  if (!raw) return false;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function renderRichBody(text: string): readonly (ReactElement | string)[] {
  return text.split(/(#[A-Za-z0-9_]+)/g).map((part, idx) =>
    /^#[A-Za-z0-9_]+$/.test(part) ? (
      <Link
        key={`${part}-${idx}`}
        href={`/community?q=${encodeURIComponent(part)}`}
        className={`mx-0.5 inline-block rounded bg-accent-subtle px-1.5 py-0.5 font-mono text-[13px] font-medium text-accent-hover hover:bg-accent-primary/15 ${focusRing}`}
      >
        {part}
      </Link>
    ) : (
      part
    ),
  );
}

export function CommunityPostDetailView({
  initialData,
}: CommunityPostDetailViewProps): ReactElement {
  const { isEnglish } = useLanguage();
  const { post, relatedPosts } = initialData;

  const [author, setAuthor] = useState<CommunityAuthorSnapshot>(initialData.author);
  const [comments, setComments] = useState<readonly CommunityCommentDetail[]>(initialData.comments);
  const [liked, setLiked] = useState<boolean>(initialData.viewerLiked);
  const [likesCount, setLikesCount] = useState<number>(post.likes);
  const [bookmarked, setBookmarked] = useState<boolean>(false);
  const [viewerUserId, setViewerUserId] = useState<string | null>(initialData.viewerUserId);

  const [mediaUnavailable, setMediaUnavailable] = useState(false);
  const [lightbox, setLightbox] = useState<{ readonly index: number } | null>(null);
  const [shareNote, setShareNote] = useState('');
  const [actionError, setActionError] = useState('');
  const [isLiking, setIsLiking] = useState(false);

  const [reportOpen, setReportOpen] = useState(false);
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [reportDone, setReportDone] = useState('');

  const [replyDraft, setReplyDraft] = useState('');
  const [replyingTo, setReplyingTo] = useState<{
    readonly id: string;
    readonly authorName: string;
    readonly snippet: string;
  } | null>(null);
  const [threadSignals, setThreadSignals] = useState<CommunityThreadPostSignals>(() =>
    getPostThreadSignals(post.id),
  );
  const [selectedGif, setSelectedGif] = useState<{
    readonly url: string;
    readonly title: string;
  } | null>(null);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [gifOpen, setGifOpen] = useState(false);
  const [submittingComment, setSubmittingComment] = useState(false);

  const replyInputRef = useRef<HTMLInputElement | null>(null);
  const emojiTriggerRef = useRef<HTMLButtonElement | null>(null);
  const gifTriggerRef = useRef<HTMLButtonElement | null>(null);
  const replySelectionRef = useRef<{ start: number; end: number }>({ start: 0, end: 0 });

  // Sync bookmark state from viewer-local storage after hydration
  useEffect(() => {
    const syncBookmark = () => {
      setBookmarked(loadCommunityBookmarks().has(post.id));
    };
    syncBookmark();

    const handleStorage = (event: StorageEvent) => {
      if (event.key === COMMUNITY_BOOKMARKS_STORAGE_KEY) syncBookmark();
    };
    window.addEventListener(COMMUNITY_BOOKMARKS_UPDATED_EVENT, syncBookmark);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(COMMUNITY_BOOKMARKS_UPDATED_EVENT, syncBookmark);
      window.removeEventListener('storage', handleStorage);
    };
  }, [post.id]);

  // Sync helpful-answer signals & local sample replies after hydration
  useEffect(() => {
    const syncSignals = () => {
      setThreadSignals(getPostThreadSignals(post.id));
    };
    syncSignals();

    if (!COMMUNITY_UUID_RE.test(post.id)) {
      const savedSampleReplies = loadSamplePostReplies(post.id);
      if (savedSampleReplies.length > 0) {
        const baseIds = new Set(initialData.comments.map((item) => item.id));
        const extraReplies = savedSampleReplies.filter((item) => !baseIds.has(item.id));
        if (extraReplies.length > 0) {
          setComments([...initialData.comments, ...extraReplies]);
        }
      }
    }

    const handleSignalsUpdated = (event: Event) => {
      if (event instanceof CustomEvent && event.detail && typeof event.detail === 'object') {
        const detail = event.detail as Record<string, unknown>;
        if (detail.postId === post.id) {
          syncSignals();
        }
      }
    };
    const handleStorage = (event: StorageEvent) => {
      if (event.key === COMMUNITY_THREAD_SIGNALS_STORAGE_KEY) syncSignals();
    };

    window.addEventListener(COMMUNITY_THREAD_SIGNALS_UPDATED_EVENT, handleSignalsUpdated);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(COMMUNITY_THREAD_SIGNALS_UPDATED_EVENT, handleSignalsUpdated);
      window.removeEventListener('storage', handleStorage);
    };
  }, [initialData.comments, post.id]);

  // Keep viewer session & author's live visual customization synchronized
  useEffect(() => {
    if (!isSupabaseAuthConfigured || typeof window === 'undefined') return undefined;
    let active = true;
    try {
      const supabase = getSupabaseBrowserClient();
      void supabase.auth.getUser().then((authRes: { readonly data?: { readonly user?: { readonly id?: string } | null } | null }) => {
        if (!active) return;
        const uid = authRes.data?.user?.id ?? null;
        setViewerUserId(uid);
        if (uid && COMMUNITY_UUID_RE.test(post.id)) {
          void supabase
            .from('community_post_likes')
            .select('post_id')
            .eq('user_id', uid)
            .eq('post_id', post.id)
            .maybeSingle()
            .then((likeQueryRes: { readonly data?: unknown }) => {
              if (active && likeQueryRes.data) setLiked(true);
            });
        }
      });
    } catch {
      // Non-blocking
    }

    const handleStyleUpdate = (event: Event) => {
      if (event instanceof CustomEvent && event.detail && typeof event.detail === 'object') {
        const detail = event.detail as Record<string, unknown>;
        const targetId = typeof detail.userId === 'string' ? detail.userId.trim() : '';
        if (targetId && targetId === author.userId && detail.style) {
          const normalized = normalizeProfileVisualStyle(detail.style);
          setAuthor((prev) => ({
            ...prev,
            accentColor: normalized.accentColor ?? prev.accentColor,
            visualStyle: normalized,
          }));
        }
      }
    };
    window.addEventListener(PROFILE_STYLE_UPDATED_EVENT, handleStyleUpdate);
    return () => {
      active = false;
      window.removeEventListener(PROFILE_STYLE_UPDATED_EVENT, handleStyleUpdate);
    };
  }, [author.userId, post.id]);

  useEffect(() => {
    if (!shareNote) return undefined;
    const timer = window.setTimeout(() => setShareNote(''), 2400);
    return () => window.clearTimeout(timer);
  }, [shareNote]);

  const catMeta = COMMUNITY_CATEGORY_LABELS[post.cat] ?? COMMUNITY_CATEGORY_LABELS.guide;
  const roleMeta = COMMUNITY_ROLE_META[author.role] ?? COMMUNITY_ROLE_META.fan;
  const authorStyle = author.visualStyle ?? DEFAULT_PROFILE_VISUAL_STYLE;
  const authorAccent = author.accentColor || authorStyle.accentColor || '#EA580C';

  const handleToggleLike = async (): Promise<void> => {
    setActionError('');
    if (!COMMUNITY_UUID_RE.test(post.id)) {
      const next = !liked;
      setLiked(next);
      setLikesCount((c) => Math.max(0, c + (next ? 1 : -1)));
      return;
    }
    if (!viewerUserId) {
      setActionError(
        isEnglish
          ? 'Please sign in first to like this post.'
          : 'Silakan masuk ke akun Anda terlebih dahulu untuk menyukai postingan ini.',
      );
      return;
    }
    if (isLiking) return;

    const nextLiked = !liked;
    setIsLiking(true);
    setLiked(nextLiked);
    setLikesCount((c) => Math.max(0, c + (nextLiked ? 1 : -1)));

    try {
      const supabase = getSupabaseBrowserClient();
      if (nextLiked) {
        const { error } = await supabase
          .from('community_post_likes')
          .insert({ post_id: post.id, user_id: viewerUserId });
        if (error && error.code !== '23505') throw error;
      } else {
        const { error } = await supabase
          .from('community_post_likes')
          .delete()
          .eq('post_id', post.id)
          .eq('user_id', viewerUserId);
        if (error) throw error;
      }
    } catch (err: unknown) {
      setLiked(!nextLiked);
      setLikesCount((c) => Math.max(0, c + (nextLiked ? -1 : 1)));
      setActionError(
        err instanceof Error
          ? err.message
          : isEnglish
            ? 'Unable to save like.'
            : 'Gagal menyimpan tanda suka.',
      );
    } finally {
      setIsLiking(false);
    }
  };

  const handleToggleBookmark = (): void => {
    const res = toggleCommunityBookmark(post.id);
    setBookmarked(res.bookmarked);
  };

  const handleShare = async (): Promise<void> => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const canonicalUrl = `${origin}${resolveCommunityPostHref(post.id)}`;
    const payload =
      post.specs.length > 0
        ? `${post.title}\n${post.specs.map(([k, v]) => `${k}: ${v}`).join('\n')}${
            post.cost ? `\nTotal: ${formatCommunityIdr(post.cost)}` : ''
          }\n${canonicalUrl}`
        : `${post.title}\n${canonicalUrl}`;
    try {
      await navigator.clipboard.writeText(payload);
      setShareNote(isEnglish ? 'Link copied to clipboard' : 'Tautan disalin ke papan klip');
    } catch {
      setShareNote(isEnglish ? 'Clipboard unavailable' : 'Fitur salin tidak tersedia');
    }
  };

  const handleReportPost = async (reason: string): Promise<void> => {
    if (reportSubmitting) return;
    setReportSubmitting(true);
    try {
      if (isSupabaseAuthConfigured) {
        const supabase = getSupabaseBrowserClient();
        await supabase.from('user_feedback').insert({
          category: 'Lainnya',
          rating: 3,
          page_module: 'Detail Postingan Komunitas (/community/[id])',
          message: `[LAPORAN KONTEN KOMUNITAS] Postingan "${post.title}" (ID: ${post.id}) dilaporkan dengan alasan: ${reason}.`,
        });
      }
      setReportDone(
        isEnglish
          ? `Report (${reason}) sent to ViciTech moderation.`
          : `Laporan (${reason}) telah dikirim ke tim moderasi ViciTech.`,
      );
      setReportOpen(false);
    } catch {
      setReportDone(
        isEnglish
          ? 'Report noted. You can also submit feedback via /feedback.'
          : 'Laporan dicatat. Anda juga dapat melaporkannya melalui /feedback.',
      );
      setReportOpen(false);
    } finally {
      setReportSubmitting(false);
    }
  };

  const syncSelection = (target: HTMLInputElement | null): void => {
    if (!target) return;
    replySelectionRef.current = {
      start: typeof target.selectionStart === 'number' ? target.selectionStart : replyDraft.length,
      end: typeof target.selectionEnd === 'number' ? target.selectionEnd : replyDraft.length,
    };
  };

  const handleInsertEmoji = (emoji: string): void => {
    const inputEl = replyInputRef.current;
    const rawStart =
      inputEl && document.activeElement === inputEl
        ? inputEl.selectionStart
        : replySelectionRef.current.start;
    const rawEnd =
      inputEl && document.activeElement === inputEl
        ? inputEl.selectionEnd
        : replySelectionRef.current.end;

    const { nextValue, nextCursor } = insertTextAtCursor({
      value: replyDraft,
      selectionStart: rawStart,
      selectionEnd: rawEnd,
      insertText: emoji,
      maxLength: 1000,
    });
    replySelectionRef.current = { start: nextCursor, end: nextCursor };
    setReplyDraft(nextValue);

    if (
      inputEl &&
      typeof window !== 'undefined' &&
      !window.matchMedia('(max-width: 767px)').matches
    ) {
      window.requestAnimationFrame(() => {
        inputEl.focus();
        inputEl.setSelectionRange(nextCursor, nextCursor);
      });
    }
  };

  const handleStartReply = (targetId: string, authorName: string, bodyText: string): void => {
    setReplyingTo({
      id: targetId,
      authorName,
      snippet: bodyText.slice(0, 72),
    });
    if (typeof window !== 'undefined') {
      window.requestAnimationFrame(() => {
        replyInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        replyInputRef.current?.focus();
      });
    }
  };

  const handleSubmitReply = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    setActionError('');
    const cleanText = sanitizeUserText(replyDraft, 1000);
    const cleanGifUrl = sanitizeCommentGifUrl(selectedGif?.url ?? null);
    if ((!cleanText && !cleanGifUrl) || submittingComment) return;

    const encodedText = replyingTo
      ? encodeReplyCommentContent(replyingTo.id, replyingTo.authorName, cleanText)
      : cleanText;

    if (!COMMUNITY_UUID_RE.test(post.id)) {
      const localComment: CommunityCommentDetail = {
        id: `${post.id}-c${comments.length + 1}-${Date.now()}`,
        byUserId: viewerUserId ?? 'you',
        text: encodedText,
        gifUrl: cleanGifUrl,
        createdAt: Date.now(),
        author: {
          userId: viewerUserId ?? '',
          username: '',
          name: isEnglish ? 'You' : 'Anda',
          role: 'fan',
          avatarUrl: '',
          bio: '',
          statusText: '',
          featuredRig: '',
          accentColor: null,
          visualStyle: null,
          profileHref: '',
          messageHref: '',
        },
      };
      setComments((prev) => [...prev, localComment]);
      saveSamplePostReply(post.id, localComment);
      setReplyDraft('');
      setReplyingTo(null);
      setSelectedGif(null);
      setEmojiOpen(false);
      setGifOpen(false);
      return;
    }

    if (!viewerUserId) {
      setActionError(
        isEnglish
          ? 'Sign in first to reply to this discussion.'
          : 'Silakan masuk terlebih dahulu untuk mengirim balasan.',
      );
      return;
    }

    setSubmittingComment(true);
    try {
      const supabase = getSupabaseBrowserClient();
      const insertRow = {
        post_id: post.id,
        user_id: viewerUserId,
        content: encodedText,
        ...(cleanGifUrl ? { gif_url: cleanGifUrl } : {}),
      };

      let { data, error } = await supabase
        .from('community_comments')
        .insert(insertRow)
        .select('id, post_id, user_id, content, gif_url, created_at')
        .single();

      const needsLegacyFallback =
        Boolean(error) &&
        (error.code === '42703' ||
          error.code === 'PGRST204' ||
          error.code === '23514' ||
          /gif_url/i.test(error.message || ''));

      if (needsLegacyFallback) {
        const fallbackContent = cleanGifUrl
          ? encodeCommentGifFallback(encodedText, cleanGifUrl)
          : encodedText;
        const retryRes = await supabase
          .from('community_comments')
          .insert({
            post_id: post.id,
            user_id: viewerUserId,
            content: fallbackContent,
          })
          .select('id, post_id, user_id, content, created_at')
          .single();
        data = retryRes.data as typeof data;
        error = retryRes.error;
      }

      if (error || !data) throw error ?? new Error('Gagal menyimpan balasan.');

      const { data: viewerProfileRow } = await supabase
        .from('profiles')
        .select('id, username, display_name, full_name, avatar_url, accent_color, role')
        .eq('id', viewerUserId)
        .maybeSingle();

      const parsed = parseCommentBody(data.content, data.gif_url);
      const viewerUsername =
        typeof viewerProfileRow?.username === 'string' ? viewerProfileRow.username : '';
      const viewerVisualStyle = viewerProfileRow
        ? resolveProfileVisualStyleFromRow(viewerProfileRow, {
            allowLocalFallback: true,
            userId: viewerUserId,
          })
        : null;

      const added: CommunityCommentDetail = {
        id: data.id,
        byUserId: viewerUserId,
        text: parsed.text,
        gifUrl: parsed.gifUrl ?? cleanGifUrl,
        createdAt: new Date(data.created_at).getTime(),
        author: {
          userId: viewerUserId,
          username: viewerUsername,
          name:
            viewerProfileRow?.display_name ||
            viewerProfileRow?.full_name ||
            (viewerUsername ? `@${viewerUsername}` : isEnglish ? 'You' : 'Anda'),
          role: viewerProfileRow?.role === 'admin' ? 'team' : 'fan',
          avatarUrl: viewerProfileRow?.avatar_url || '',
          bio: '',
          statusText: '',
          featuredRig: '',
          accentColor: viewerProfileRow?.accent_color || viewerVisualStyle?.accentColor || null,
          visualStyle: viewerVisualStyle,
          profileHref: `/profile/${encodeURIComponent(viewerUsername || viewerUserId)}`,
          messageHref: '',
        },
      };

      setComments((prev) => [...prev, added]);
      setReplyDraft('');
      setReplyingTo(null);
      setSelectedGif(null);
      setEmojiOpen(false);
      setGifOpen(false);
      replySelectionRef.current = { start: 0, end: 0 };
    } catch (err: unknown) {
      setActionError(
        err instanceof Error
          ? err.message
          : isEnglish
            ? 'Unable to submit reply.'
            : 'Komentar gagal dikirim.',
      );
    } finally {
      setSubmittingComment(false);
    }
  };

  const extraTags = [
    ...new Set([
      ...(post.body.match(/#[A-Za-z0-9_]+/g) ?? []),
      ...post.tags,
    ]),
  ].filter((tag) => !post.body.includes(tag));

  const isVideoPost =
    post.mediaType === 'video' ||
    (post.mediaUrls.length === 1 && /\.(mp4|webm)(\?|$)/i.test(post.mediaUrls[0] ?? ''));
  const postFormat = resolveCommunityPostFormat(post);
  const formatMeta = COMMUNITY_POST_FORMAT_META[postFormat];
  const isHelpPost = postFormat === 'help';

  const parsedThread = useMemo(() => {
    const knownIds = new Set(comments.map((c) => c.id));
    const topLevel: { readonly comment: CommunityCommentDetail; readonly cleanText: string }[] = [];
    const repliesMap = new Map<
      string,
      readonly {
        readonly comment: CommunityCommentDetail;
        readonly replyToName: string | null;
        readonly cleanText: string;
      }[]
    >();

    for (const comment of comments) {
      const parsedMeta = parseReplyCommentMeta(comment.text);
      if (parsedMeta.parentId && knownIds.has(parsedMeta.parentId)) {
        const list = [...(repliesMap.get(parsedMeta.parentId) ?? [])];
        list.push({
          comment,
          replyToName: parsedMeta.replyToName,
          cleanText: parsedMeta.cleanText,
        });
        repliesMap.set(parsedMeta.parentId, list);
      } else {
        topLevel.push({ comment, cleanText: parsedMeta.cleanText });
      }
    }

    return { topLevel, repliesMap };
  }, [comments]);

  const helpfulComment = useMemo(() => {
    if (!isHelpPost || !threadSignals.helpfulAnswerId) return null;
    const found = comments.find((c) => c.id === threadSignals.helpfulAnswerId);
    if (!found) return null;
    return {
      comment: found,
      cleanText: parseReplyCommentMeta(found.text).cleanText,
    };
  }, [comments, isHelpPost, threadSignals.helpfulAnswerId]);
  const relatedMarketItems = initialData.relatedMarketItems ?? [];
  const marketBySpecLabel = new Map<string, CommunityRelatedMarketItem>();
  for (const item of relatedMarketItems) {
    if (item.matchedLabel) {
      marketBySpecLabel.set(item.matchedLabel.trim().toLowerCase(), item);
    }
  }
  const showLinkedHardwareTools =
    post.specs.length > 0 || post.cost !== null || post.cat === 'hardware' || post.cat === 'qa' || post.cat === 'guide';
  const canLoadInToolkit = hasLoadableToolkitSpecs(post.specs);
  const toolkitHref = canLoadInToolkit ? buildToolkitUrlFromPost(post) : '/builder';
  const bottleneckHref = buildBottleneckUrlFromSpecs(post.specs, {
    fromPost: post.id,
    title: post.title,
  });

  const actionBtnClass = `vt-motion-press inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors sm:text-sm ${focusRing}`;

  return (
    <div
      className={`min-h-[75vh] overflow-x-clip bg-canvas pb-24 pt-4 text-primary sm:pb-16 sm:pt-8 ${
        communityStyles.communityShell ?? ''
      }`}
    >
      <div className="mx-auto w-full max-w-shell px-4 sm:px-6 lg:px-8">
        {/* Back Navigation Bar */}
        <nav
          aria-label={isEnglish ? 'Community navigation' : 'Navigasi komunitas'}
          className="mb-4 flex flex-wrap items-center justify-between gap-2.5 sm:mb-6"
        >
          <Link
            href="/community"
            className={`vt-btn-tactile inline-flex min-h-11 items-center gap-2 rounded-lg border border-default bg-surface px-4 py-2 text-xs font-semibold text-primary shadow-sm hover:bg-subtle sm:text-sm ${focusRing}`}
          >
            <ArrowLeft className="h-4 w-4 text-accent-cta" strokeWidth={1.75} aria-hidden="true" />
            <span>{isEnglish ? 'Back to Community' : 'Kembali ke Komunitas'}</span>
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide ${formatMeta.badgeClass}`}
            >
              <span>{isEnglish ? formatMeta.en : formatMeta.id}</span>
            </span>
            {isHelpPost && helpfulComment && (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{isEnglish ? 'Solved' : 'Terjawab'}</span>
              </span>
            )}
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${catMeta.badgeClass}`}
            >
              <span>{isEnglish ? catMeta.en : catMeta.id}</span>
            </span>
            {post.isSample && (
              <span className="vt-badge-sample">
                {isEnglish ? 'Sample Showcase' : 'Contoh Showcase'}
              </span>
            )}
          </div>
        </nav>

        <div className="grid w-full max-w-full min-w-0 gap-6 lg:grid-cols-12 lg:items-start">
          {/* Left / Main Post Detail Card + Comments */}
          <div className="min-w-0 space-y-5 lg:col-span-8">
            <article className="box-border w-full max-w-full min-w-0 overflow-hidden rounded-2xl border border-default bg-surface shadow-sm">
              {/* Author Custom Accent Top Rail */}
              <div
                aria-hidden="true"
                style={{ backgroundColor: authorAccent }}
                className="h-1.5 w-full"
              />

              <div className="space-y-5 p-4 sm:p-6">
                {/* Author Showcase Header with Saved Customization */}
                <header className="flex flex-col gap-4 border-b border-default pb-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-start gap-3">
                    {author.profileHref ? (
                      <Link
                        href={author.profileHref}
                        aria-label={
                          isEnglish
                            ? `View profile of ${author.name}`
                            : `Lihat profil ${author.name}`
                        }
                        className="shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
                      >
                        <ProfileAvatarFrame
                          userId={author.userId}
                          visualStyle={authorStyle}
                          accentColor={author.accentColor}
                          size="md"
                          sizeClassName="h-12 w-12"
                        >
                          {author.avatarUrl ? (
                            <img
                              src={author.avatarUrl}
                              alt=""
                              width={48}
                              height={48}
                              decoding="async"
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <span className="grid h-full w-full place-items-center bg-accent-subtle text-sm font-semibold text-accent-cta">
                              {author.name
                                .split(/\s+/)
                                .filter(Boolean)
                                .slice(0, 2)
                                .map((part) => part[0]?.toUpperCase())
                                .join('') || <User className="h-5 w-5" />}
                            </span>
                          )}
                        </ProfileAvatarFrame>
                      </Link>
                    ) : (
                      <ProfileAvatarFrame
                        userId={author.userId}
                        visualStyle={authorStyle}
                        accentColor={author.accentColor}
                        size="md"
                        sizeClassName="h-12 w-12"
                      >
                        <span className="grid h-full w-full place-items-center bg-accent-subtle text-sm font-semibold text-accent-cta">
                          {author.name.slice(0, 2).toUpperCase() || 'VT'}
                        </span>
                      </ProfileAvatarFrame>
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                        {author.profileHref ? (
                          <Link
                            href={author.profileHref}
                            className="break-words text-base font-bold text-primary hover:text-accent-cta"
                          >
                            {author.name}
                          </Link>
                        ) : (
                          <span className="break-words text-base font-bold text-primary">
                            {author.name}
                          </span>
                        )}
                        <span
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${roleMeta.badgeClass}`}
                        >
                          {roleMeta.verified && (
                            <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                          )}
                          <span>{isEnglish ? roleMeta.en : roleMeta.id}</span>
                        </span>
                        <ProfileIdentityBadges
                          visualStyle={authorStyle}
                          accentColor={author.accentColor}
                          compact
                        />
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-secondary">
                        {author.username && <span className="font-mono">@{author.username}</span>}
                        <span className="font-mono">
                          {formatCommunityFullDate(post.createdAt, isEnglish)}
                        </span>
                        {author.statusText && (
                          <span className="truncate font-medium text-primary">
                            · {author.statusText}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {author.profileHref && (
                    <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                      <Link
                        href={author.profileHref}
                        className={`vt-btn-tactile inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-default bg-canvas px-3 py-2 text-xs font-semibold text-primary hover:bg-subtle ${focusRing}`}
                      >
                        <UserRound className="h-3.5 w-3.5 text-accent-cta" aria-hidden="true" />
                        <span>{isEnglish ? 'View Profile' : 'Lihat Profil'}</span>
                      </Link>
                      {author.messageHref && (
                        <Link
                          href={author.messageHref}
                          className={`vt-btn-tactile inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-accent-cta px-3 py-2 text-xs font-semibold text-white hover:bg-accent-cta-hover ${focusRing}`}
                        >
                          <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{isEnglish ? 'Message' : 'Kirim DM'}</span>
                        </Link>
                      )}
                    </div>
                  )}
                </header>

                {/* Post Headline & Complete Body */}
                <div className="space-y-3">
                  <h1 className="font-sans text-xl font-bold leading-snug tracking-tight text-primary [text-wrap:balance] sm:text-3xl">
                    {post.title}
                  </h1>
                  <div className="max-w-[72ch] whitespace-pre-line break-words text-sm leading-relaxed text-secondary sm:text-base">
                    {renderRichBody(post.body)}
                  </div>
                </div>

                {/* LFG Banner if present */}
                {post.isLfg && post.lfgDetails && (
                  <div className="flex flex-wrap items-center gap-2 rounded-xl border border-emerald-600/25 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-primary">
                    <Gamepad2 className="h-4 w-4 text-status-live" aria-hidden="true" />
                    <span className="font-semibold">
                      Mabar LFG{post.lfgDetails.game ? ` · ${post.lfgDetails.game}` : ''}
                    </span>
                    {post.lfgDetails.rank && <span>· Rank: {post.lfgDetails.rank}</span>}
                    {post.lfgDetails.slots_needed && (
                      <span>
                        · {isEnglish ? 'Slots left' : 'Sisa slot'}: {post.lfgDetails.slots_needed}
                      </span>
                    )}
                    {author.profileHref && (
                      <Link
                        href={author.profileHref}
                        className="ml-auto font-semibold text-accent-cta hover:underline"
                      >
                        {isEnglish ? 'Contact Host' : 'Hubungi Host'}
                      </Link>
                    )}
                  </div>
                )}

                {extraTags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {extraTags.map((tag) => (
                      <Link
                        key={tag}
                        href={`/community?q=${encodeURIComponent(tag)}`}
                        className={`rounded-md bg-accent-subtle px-2.5 py-1 font-mono text-xs font-medium text-accent-hover hover:bg-accent-primary/15 ${focusRing}`}
                      >
                        {tag}
                      </Link>
                    ))}
                  </div>
                )}

                {/* Full Post Media */}
                {(post.mediaUrls.length > 0 || post.mediaType) &&
                  (mediaUnavailable || post.mediaUrls.length === 0 ? (
                    <div
                      role="status"
                      className="grid aspect-video place-items-center rounded-xl border border-dashed border-default bg-canvas px-4 text-center text-xs text-secondary"
                    >
                      {isEnglish
                        ? 'Media unavailable. Post text remains readable.'
                        : 'Media tidak tersedia. Isi postingan tetap dapat dibaca.'}
                    </div>
                  ) : isVideoPost ? (
                    <div className="aspect-video w-full overflow-hidden rounded-xl border border-default bg-black">
                      <video
                        src={post.mediaUrls[0]}
                        controls
                        playsInline
                        preload="metadata"
                        onError={() => setMediaUnavailable(true)}
                        className="h-full w-full object-contain"
                      />
                    </div>
                  ) : post.mediaUrls.length === 1 ? (
                    <button
                      type="button"
                      onClick={() => setLightbox({ index: 0 })}
                      aria-label={
                        isEnglish
                          ? `Zoom image for ${post.title}`
                          : `Perbesar gambar dari ${post.title}`
                      }
                      className={`block aspect-video w-full overflow-hidden rounded-xl border border-default bg-canvas ${focusRing}`}
                    >
                      <img
                        src={post.mediaUrls[0]}
                        alt={post.title}
                        width={960}
                        height={540}
                        decoding="async"
                        onError={() => setMediaUnavailable(true)}
                        className="h-full w-full object-contain transition hover:opacity-95"
                      />
                    </button>
                  ) : (
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {post.mediaUrls.map((url, idx) => (
                        <button
                          key={`${url}-${idx}`}
                          type="button"
                          onClick={() => setLightbox({ index: idx })}
                          aria-label={
                            isEnglish
                              ? `Zoom image ${idx + 1} for ${post.title}`
                              : `Perbesar gambar ${idx + 1} dari ${post.title}`
                          }
                          className={`overflow-hidden rounded-xl border border-default bg-canvas ${focusRing}`}
                        >
                          <img
                            src={url}
                            alt={`${post.title} (${idx + 1})`}
                            width={600}
                            height={360}
                            loading="lazy"
                            decoding="async"
                            onError={() => setMediaUnavailable(true)}
                            className="aspect-video w-full object-cover transition hover:opacity-95"
                          />
                        </button>
                      ))}
                    </div>
                  ))}

                {/* Optional Audio / YouTube Embeds */}
                {isValidHttpsUrl(post.audioUrl) && (
                  <div className="rounded-xl border border-default bg-canvas p-3.5">
                    {post.audioTitle && (
                      <p className="mb-2 font-mono text-xs font-semibold text-primary">
                        {post.audioTitle}
                      </p>
                    )}
                    <audio controls src={post.audioUrl} className="w-full" />
                  </div>
                )}

                {isValidHttpsUrl(post.youtubeUrl) && (
                  <a
                    href={post.youtubeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`flex min-h-11 items-center justify-between gap-2 rounded-xl border border-default bg-canvas px-4 py-2.5 text-xs font-semibold text-primary hover:bg-subtle ${focusRing}`}
                  >
                    <span className="truncate font-mono">{post.youtubeUrl}</span>
                    <ExternalLink className="h-4 w-4 shrink-0 text-accent-cta" aria-hidden="true" />
                  </a>
                )}

                {/* Full Hardware Specs Table */}
                {post.specs.length > 0 && (
                  <section className="overflow-hidden rounded-xl border border-default bg-canvas">
                    <div className="flex items-center justify-between gap-2 border-b border-default bg-surface/70 px-4 py-2.5">
                      <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-primary">
                        <Cpu className="h-4 w-4 text-accent-cta" aria-hidden="true" />
                        <span>{isEnglish ? 'Attached Hardware Specs' : 'Spesifikasi Perangkat'}</span>
                      </h2>
                      {post.cost !== null && (
                        <span className="font-mono text-xs font-bold tabular-nums text-status-live">
                          {formatCommunityIdr(post.cost)}
                        </span>
                      )}
                    </div>
                    <dl className="divide-y divide-default text-xs sm:grid sm:grid-cols-2 sm:divide-y-0 sm:gap-x-6 sm:p-3 sm:text-sm">
                      {post.specs.map(([label, val]) => {
                        const matchedMarketItem = marketBySpecLabel.get(label.trim().toLowerCase());
                        return (
                          <div
                            key={label}
                            className="flex min-w-0 items-baseline justify-between gap-3 px-4 py-2 sm:px-1"
                          >
                            <dt className="min-w-0 break-words font-medium text-secondary">
                              {label}
                            </dt>
                            <dd className="min-w-0 break-words text-right font-mono font-semibold text-primary">
                              <span>{val}</span>
                              {matchedMarketItem && (
                                <Link
                                  href={matchedMarketItem.href}
                                  className={`ml-2 inline-flex items-center gap-0.5 rounded bg-accent-subtle px-1.5 py-0.5 font-sans text-[10px] font-semibold text-accent-cta hover:bg-accent-primary/15 ${focusRing}`}
                                >
                                  <span>Market</span>
                                  <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                                </Link>
                              )}
                            </dd>
                          </div>
                        );
                      })}
                    </dl>
                    <CommunitySpecComparisonCard
                      postSpecs={post.specs}
                      postCost={post.cost}
                      toolkitHref={toolkitHref}
                      canLoadInToolkit={canLoadInToolkit}
                    />
                  </section>
                )}

                {/* Interaction Action Footer (Like / Bookmark / Share / Report) */}
                <div className="flex flex-wrap items-center gap-1.5 border-t border-default pt-4">
                  <button
                    type="button"
                    aria-pressed={liked}
                    onClick={() => void handleToggleLike()}
                    className={`${actionBtnClass} ${
                      liked
                        ? 'bg-accent-subtle text-accent-hover'
                        : 'text-secondary hover:bg-subtle hover:text-primary'
                    }`}
                  >
                    <ThumbsUp
                      className="h-4 w-4"
                      fill={liked ? 'currentColor' : 'none'}
                      aria-hidden="true"
                    />
                    <span className="font-mono tabular-nums">{likesCount}</span>
                    <span className="hidden sm:inline">
                      {isEnglish ? 'Like' : 'Suka'}
                    </span>
                  </button>

                  <a
                    href="#post-comments"
                    className={`${actionBtnClass} text-secondary hover:bg-subtle hover:text-primary`}
                  >
                    <MessageSquare className="h-4 w-4" aria-hidden="true" />
                    <span className="font-mono tabular-nums">{comments.length}</span>
                    <span>{isEnglish ? 'Comments' : 'Komentar'}</span>
                  </a>

                  <button
                    type="button"
                    aria-pressed={bookmarked}
                    onClick={handleToggleBookmark}
                    className={`${actionBtnClass} ${
                      bookmarked
                        ? 'bg-accent-subtle text-accent-hover'
                        : 'text-secondary hover:bg-subtle hover:text-primary'
                    }`}
                  >
                    <Bookmark
                      className="h-4 w-4"
                      fill={bookmarked ? 'currentColor' : 'none'}
                      aria-hidden="true"
                    />
                    <span>
                      {bookmarked
                        ? isEnglish
                          ? 'Saved'
                          : 'Tersimpan'
                        : isEnglish
                          ? 'Bookmark'
                          : 'Simpan'}
                    </span>
                  </button>

                  <div className="ml-auto flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleShare()}
                      className={`${actionBtnClass} text-secondary hover:bg-subtle hover:text-primary`}
                    >
                      <Share2 className="h-4 w-4" aria-hidden="true" />
                      <span>{isEnglish ? 'Share' : 'Bagikan'}</span>
                    </button>

                    <button
                      type="button"
                      aria-expanded={reportOpen}
                      onClick={() => setReportOpen((v) => !v)}
                      className={`${actionBtnClass} ${
                        reportOpen
                          ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                          : 'text-secondary hover:bg-rose-500/15 hover:text-rose-700 dark:hover:text-rose-300'
                      }`}
                    >
                      <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="hidden sm:inline">
                        {isEnglish ? 'Report' : 'Laporkan'}
                      </span>
                    </button>
                  </div>
                </div>

                {reportOpen && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/30 bg-rose-500/15 px-3.5 py-2.5 text-xs">
                    <span className="font-semibold text-rose-800 dark:text-rose-200">
                      {isEnglish ? 'Report reason:' : 'Alasan laporan:'}
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {['Spam / Penipuan', 'Data Pribadi (UU PDP)', 'Konten Tidak Pantas'].map(
                        (reason) => (
                          <button
                            key={reason}
                            type="button"
                            disabled={reportSubmitting}
                            onClick={() => void handleReportPost(reason)}
                            className="min-h-10 rounded-full border border-rose-500/35 bg-surface px-3 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-500/20 disabled:opacity-50 dark:text-rose-300"
                          >
                            {reason}
                          </button>
                        ),
                      )}
                    </div>
                  </div>
                )}

                {actionError && (
                  <p
                    role="alert"
                    className="rounded-lg border border-amber-500/35 bg-amber-500/15 px-3 py-2 text-xs font-medium text-amber-800 dark:text-amber-300"
                  >
                    {actionError}
                  </p>
                )}
                {reportDone && (
                  <p role="status" className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
                    {reportDone}
                  </p>
                )}
                {shareNote && (
                  <p role="status" className="text-right text-xs font-medium text-status-live">
                    {shareNote}
                  </p>
                )}
              </div>
            </article>

            {/* Full Comments Thread & Reply Composer */}
            <section
              id="post-comments"
              className="box-border w-full max-w-full min-w-0 space-y-4 rounded-2xl border border-default bg-surface p-4 shadow-sm sm:p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-default pb-3">
                <h2 className="flex items-center gap-2 font-sans text-lg font-bold text-primary">
                  <MessageSquare className="h-5 w-5 text-accent-cta" aria-hidden="true" />
                  <span>
                    {isEnglish ? 'Discussion & Replies' : 'Diskusi & Komentar'} ({comments.length})
                  </span>
                </h2>
                {isHelpPost && (
                  <span className="text-xs font-medium text-secondary">
                    {helpfulComment
                      ? isEnglish
                        ? 'Resolution marked below'
                        : 'Solusi terpilih ditandai di bawah'
                      : isEnglish
                        ? 'Help / Fix Q&A · Mark the helpful answer'
                        : 'Help / Fix · Tandai jawaban paling membantu'}
                  </span>
                )}
              </div>

              {isHelpPost && helpfulComment && (
                <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-emerald-500/35 bg-emerald-500/15 p-3.5 text-xs">
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="inline-flex items-center gap-1.5 font-bold text-emerald-700 dark:text-emerald-300">
                      <Award className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>
                        {isEnglish
                          ? `Helpful Answer by ${helpfulComment.comment.author.name}`
                          : `Solusi Terpilih oleh ${helpfulComment.comment.author.name}`}
                      </span>
                    </p>
                    {helpfulComment.cleanText && (
                      <p className="line-clamp-2 text-primary">{helpfulComment.cleanText}</p>
                    )}
                  </div>
                  <a
                    href={`#comment-${helpfulComment.comment.id}`}
                    className={`inline-flex min-h-11 shrink-0 items-center rounded-lg border border-emerald-500/35 bg-surface px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-subtle dark:text-emerald-300 sm:min-h-9 ${focusRing}`}
                  >
                    {isEnglish ? 'Jump to answer' : 'Lihat solusi'}
                  </a>
                </div>
              )}

              {comments.length === 0 ? (
                <p className="text-sm text-secondary">
                  {isEnglish
                    ? 'No comments yet. Start the discussion below!'
                    : 'Belum ada komentar. Jadilah yang pertama menanggapi diskusi ini!'}
                </p>
              ) : (
                <ul className="space-y-3.5">
                  {parsedThread.topLevel.map(({ comment, cleanText }) => {
                    const childReplies = parsedThread.repliesMap.get(comment.id) ?? [];
                    const renderCommentCard = (
                      item: CommunityCommentDetail,
                      itemText: string,
                      replyTargetId: string,
                      replyToName: string | null,
                    ) => {
                      const cStyle = item.author.visualStyle ?? DEFAULT_PROFILE_VISUAL_STYLE;
                      const cRole =
                        COMMUNITY_ROLE_META[item.author.role] ?? COMMUNITY_ROLE_META.fan;
                      const isHelpfulAnswer = isHelpPost && threadSignals.helpfulAnswerId === item.id;
                      const voteCount = threadSignals.helpfulVotes[item.id] ?? 0;
                      const viewerVoted = threadSignals.votedCommentIds.includes(item.id);
                      const isOriginalPoster =
                        Boolean(item.byUserId) && item.byUserId === post.byUserId;

                      return (
                        <div
                          id={`comment-${item.id}`}
                          className={`flex min-w-0 gap-3 rounded-xl border p-3 transition-colors ${
                            isHelpfulAnswer
                              ? 'border-emerald-500/45 bg-emerald-500/10'
                              : 'border-default bg-canvas'
                          }`}
                        >
                          <ProfileAvatarFrame
                            userId={item.author.userId}
                            visualStyle={cStyle}
                            accentColor={item.author.accentColor}
                            size="sm"
                            sizeClassName="h-8 w-8"
                          >
                            {item.author.avatarUrl ? (
                              <img
                                src={item.author.avatarUrl}
                                alt=""
                                width={32}
                                height={32}
                                loading="lazy"
                                decoding="async"
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <span className="grid h-full w-full place-items-center bg-accent-subtle text-[11px] font-semibold text-accent-cta">
                                {item.author.name.slice(0, 2).toUpperCase() || 'VT'}
                              </span>
                            )}
                          </ProfileAvatarFrame>

                          <div className="min-w-0 flex-1 space-y-1.5">
                            {replyToName && (
                              <p className="inline-flex items-center gap-1 font-mono text-[11px] font-medium text-accent-cta">
                                <CornerDownRight className="h-3 w-3 shrink-0" aria-hidden="true" />
                                <span>
                                  {isEnglish ? `Replying to ${replyToName}` : `Membalas ${replyToName}`}
                                </span>
                              </p>
                            )}

                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                              {item.author.profileHref ? (
                                <Link
                                  href={item.author.profileHref}
                                  className="font-semibold text-primary hover:text-accent-cta"
                                >
                                  {item.author.name}
                                </Link>
                              ) : (
                                <span className="font-semibold text-primary">
                                  {item.author.name}
                                </span>
                              )}
                              {isOriginalPoster && (
                                <span className="rounded border border-accent-primary/35 bg-accent-subtle px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-accent-cta">
                                  OP
                                </span>
                              )}
                              <ProfileIdentityBadges
                                visualStyle={cStyle}
                                accentColor={item.author.accentColor}
                                compact
                              />
                              {isHelpfulAnswer && (
                                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                                  <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                                  <span>{isEnglish ? 'Helpful Answer' : 'Solusi Membantu'}</span>
                                </span>
                              )}
                              <span className="text-secondary">
                                {isEnglish ? cRole.en : cRole.id} ·{' '}
                                {formatCommunityFullDate(item.createdAt, isEnglish)}
                              </span>
                            </div>

                            {itemText && (
                              <p className="whitespace-pre-line break-words text-sm text-secondary">
                                {itemText}
                              </p>
                            )}
                            {item.gifUrl && (
                              <CommentGifDisplay
                                src={item.gifUrl}
                                alt={itemText || 'GIF komentar'}
                              />
                            )}

                            <div className="flex flex-wrap items-center gap-1.5 pt-1">
                              <button
                                type="button"
                                aria-pressed={viewerVoted}
                                onClick={() => setThreadSignals(toggleCommentHelpfulVote(post.id, item.id))}
                                className={`inline-flex min-h-11 items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors sm:min-h-8 ${focusRing} ${
                                  viewerVoted
                                    ? 'border-accent-primary/40 bg-accent-subtle text-accent-cta'
                                    : 'border-default bg-surface text-secondary hover:text-primary'
                                }`}
                              >
                                <ThumbsUp className="h-3 w-3 shrink-0" aria-hidden="true" />
                                <span>{isEnglish ? 'Helpful' : 'Membantu'}</span>
                                {voteCount > 0 && (
                                  <span className="font-mono tabular-nums">({voteCount})</span>
                                )}
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  handleStartReply(
                                    replyTargetId,
                                    item.author.name,
                                    itemText || 'GIF',
                                  )
                                }
                                className={`inline-flex min-h-11 items-center gap-1 rounded-lg border border-default bg-surface px-2.5 py-1 text-[11px] font-semibold text-secondary transition-colors hover:text-primary sm:min-h-8 ${focusRing}`}
                              >
                                <CornerDownRight className="h-3 w-3 shrink-0" aria-hidden="true" />
                                <span>{isEnglish ? 'Reply' : 'Balas'}</span>
                              </button>

                              {isHelpPost && (
                                <button
                                  type="button"
                                  aria-pressed={isHelpfulAnswer}
                                  onClick={() =>
                                    setThreadSignals(toggleHelpfulAnswerMark(post.id, item.id))
                                  }
                                  className={`inline-flex min-h-11 items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors sm:min-h-8 ${focusRing} ${
                                    isHelpfulAnswer
                                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                      : 'border-default bg-surface text-secondary hover:border-emerald-500/35 hover:text-emerald-700 dark:hover:text-emerald-300'
                                  }`}
                                >
                                  <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                                  <span>
                                    {isHelpfulAnswer
                                      ? isEnglish
                                        ? 'Marked Helpful'
                                        : 'Solusi Terpilih'
                                      : isEnglish
                                        ? 'Mark Helpful'
                                        : 'Tandai Solusi'}
                                  </span>
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    };

                    return (
                      <li key={comment.id} className="space-y-2">
                        {renderCommentCard(comment, cleanText, comment.id, null)}
                        {childReplies.length > 0 && (
                          <ul className="ml-4 space-y-2 border-l-2 border-default pl-3 sm:ml-8 sm:pl-4">
                            {childReplies.map((reply) => (
                              <li key={reply.comment.id}>
                                {renderCommentCard(
                                  reply.comment,
                                  reply.cleanText,
                                  comment.id,
                                  reply.replyToName,
                                )}
                              </li>
                            ))}
                          </ul>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}

              {replyingTo && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-accent-primary/35 bg-accent-subtle px-3 py-2 text-xs">
                  <span className="min-w-0 truncate text-primary">
                    <span className="font-semibold text-accent-cta">
                      {isEnglish ? 'Replying to ' : 'Membalas '}
                      {replyingTo.authorName}:
                    </span>{' '}
                    <span className="text-secondary">{replyingTo.snippet}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setReplyingTo(null)}
                    aria-label={isEnglish ? 'Cancel reply target' : 'Batalkan target balasan'}
                    className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-default bg-surface text-secondary hover:text-primary ${focusRing}`}
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}

              {selectedGif && (
                <div className="flex min-w-0 items-center gap-3 rounded-xl border border-default bg-canvas p-2.5">
                  <img
                    src={selectedGif.url}
                    alt={selectedGif.title}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="h-14 w-20 shrink-0 rounded-lg border border-default bg-subtle object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-primary">
                      {selectedGif.title}
                    </p>
                    <p className="text-[11px] text-secondary">
                      {isEnglish ? 'GIF ready to send' : 'GIF siap dikirim bersama komentar'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedGif(null)}
                    aria-label={isEnglish ? 'Remove selected GIF' : 'Hapus GIF terpilih'}
                    className={`grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-default text-secondary hover:bg-rose-500/15 hover:text-status-danger ${focusRing}`}
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}

              <form
                onSubmit={handleSubmitReply}
                className="relative flex w-full max-w-full min-w-0 items-center gap-2 border-t border-default pt-3"
              >
                <ChatMediaPicker
                  isOpen={emojiOpen}
                  onClose={() => setEmojiOpen(false)}
                  onSelectEmoji={handleInsertEmoji}
                  enabledTabs={['emoji']}
                  restoreFocusTo={emojiTriggerRef}
                  align="left"
                />
                <CommunityGifPicker
                  isOpen={gifOpen}
                  onClose={() => setGifOpen(false)}
                  onSelectGif={(gif) => {
                    setSelectedGif(gif);
                    setGifOpen(false);
                  }}
                  triggerRef={gifTriggerRef}
                  disabled={submittingComment}
                />

                <button
                  ref={emojiTriggerRef}
                  type="button"
                  onClick={() => {
                    setGifOpen(false);
                    setEmojiOpen((v) => !v);
                  }}
                  aria-expanded={emojiOpen}
                  aria-label={isEnglish ? 'Insert emoji' : 'Sisipkan emoji'}
                  className={`grid h-11 w-11 shrink-0 place-items-center rounded-lg border ${focusRing} ${
                    emojiOpen
                      ? 'border-accent-primary bg-accent-subtle text-accent-hover'
                      : 'border-default bg-canvas text-secondary hover:text-primary'
                  }`}
                >
                  <Smile className="h-4 w-4" aria-hidden="true" />
                </button>

                <button
                  ref={gifTriggerRef}
                  type="button"
                  disabled={submittingComment}
                  onClick={() => {
                    setEmojiOpen(false);
                    setGifOpen((v) => !v);
                  }}
                  aria-expanded={gifOpen}
                  aria-label={isEnglish ? 'Pick GIF' : 'Pilih GIF'}
                  className={`inline-flex h-11 shrink-0 items-center justify-center rounded-lg border px-2.5 font-mono text-[11px] font-bold tracking-wider ${focusRing} ${
                    gifOpen
                      ? 'border-accent-primary bg-accent-subtle text-accent-hover'
                      : 'border-default bg-canvas text-secondary hover:text-primary'
                  }`}
                >
                  GIF
                </button>

                <label htmlFor="detail-reply-input" className="sr-only">
                  {isEnglish ? 'Write a reply' : 'Tulis balasan'}
                </label>
                <input
                  ref={replyInputRef}
                  id="detail-reply-input"
                  type="text"
                  value={replyDraft}
                  maxLength={1000}
                  disabled={submittingComment}
                  onSelect={(e) => syncSelection(e.currentTarget)}
                  onKeyUp={(e) => syncSelection(e.currentTarget)}
                  onChange={(e) => {
                    setReplyDraft(e.target.value);
                    syncSelection(e.currentTarget);
                  }}
                  placeholder={
                    isEnglish ? 'Write a reply to this post…' : 'Tulis komentar atau balasan…'
                  }
                  className={`vt-form-control min-h-11 min-w-0 flex-1 rounded-lg border border-default bg-canvas px-3 py-2 text-sm text-primary placeholder:text-secondary ${focusRing}`}
                />

                <button
                  type="submit"
                  disabled={(!replyDraft.trim() && !selectedGif) || submittingComment}
                  className={`vt-btn-tactile inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-accent-cta px-4 py-2 text-xs font-semibold text-white hover:bg-accent-cta-hover disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm ${focusRing}`}
                >
                  {submittingComment ? (
                    <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Send className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span className="hidden sm:inline">
                    {isEnglish ? 'Reply' : 'Kirim'}
                  </span>
                </button>
              </form>
            </section>
          </div>

          {/* Right Sidebar: Author Spotlight, Linked Actions & Related Discussions */}
          <aside className="min-w-0 space-y-5 lg:col-span-4 lg:sticky lg:top-24">
            {author.featuredRig || author.bio ? (
              <section className="rounded-2xl border border-default bg-surface p-4 shadow-sm sm:p-5">
                <h2 className="text-xs font-bold uppercase tracking-wider text-accent-primary">
                  {isEnglish ? 'Author Hardware Rig' : 'Perangkat Penulis'}
                </h2>
                {author.featuredRig && (
                  <p className="mt-2.5 flex items-center gap-2 rounded-lg border border-default bg-canvas px-3 py-2 font-mono text-xs text-primary">
                    <Cpu className="h-3.5 w-3.5 shrink-0 text-accent-cta" aria-hidden="true" />
                    <span className="truncate">{author.featuredRig}</span>
                  </p>
                )}
                {author.bio && (
                  <p className="mt-2.5 whitespace-pre-line break-words text-xs leading-relaxed text-secondary">
                    {author.bio}
                  </p>
                )}
              </section>
            ) : null}

            {relatedMarketItems.length > 0 && (
              <section className="space-y-3 rounded-2xl border border-default bg-surface p-4 shadow-sm sm:p-5">
                <div className="flex items-center justify-between gap-2 border-b border-default pb-2.5">
                  <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-accent-primary">
                    <Store className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{isEnglish ? 'Related Market Items' : 'Produk Terkait di Market'}</span>
                  </h2>
                  <Link
                    href="/market"
                    className="text-xs font-semibold text-accent-cta hover:underline"
                  >
                    {isEnglish ? 'Market' : 'Semua'}
                  </Link>
                </div>
                <ul className="space-y-2.5">
                  {relatedMarketItems.map((item) => (
                    <li key={item.id}>
                      <Link
                        href={item.href}
                        className={`vt-btn-tactile group flex min-h-11 items-center gap-3 rounded-xl border border-default bg-canvas p-2.5 transition-colors hover:border-accent-primary/40 hover:bg-subtle ${focusRing}`}
                      >
                        {item.imageUrl ? (
                          <img
                            src={item.imageUrl}
                            alt=""
                            width={48}
                            height={48}
                            loading="lazy"
                            decoding="async"
                            className="h-12 w-12 shrink-0 rounded-lg border border-default object-cover"
                          />
                        ) : (
                          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-lg border border-default bg-surface text-accent-cta">
                            <ShoppingBag className="h-5 w-5" aria-hidden="true" />
                          </span>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {item.matchedLabel && (
                              <span className="rounded bg-accent-subtle px-1.5 py-0.5 font-mono text-[10px] font-semibold text-accent-cta">
                                {item.matchedLabel}
                              </span>
                            )}
                            {item.partnerName && (
                              <span className="truncate rounded border border-emerald-600/25 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                                {isEnglish ? `Partner: ${item.partnerName}` : `Mitra: ${item.partnerName}`}
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 line-clamp-2 text-xs font-semibold text-primary group-hover:text-accent-cta">
                            {item.title}
                          </p>
                          <p className="mt-0.5 font-mono text-xs font-bold tabular-nums text-status-live">
                            {formatCommunityIdr(item.price)}
                          </p>
                        </div>
                        <ArrowUpRight className="h-4 w-4 shrink-0 text-secondary group-hover:text-accent-cta" aria-hidden="true" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {showLinkedHardwareTools && (
              <section className="space-y-3 rounded-2xl border border-default bg-surface p-4 shadow-sm sm:p-5">
                <div>
                  <h2 className="text-xs font-bold uppercase tracking-wider text-accent-primary">
                    {isEnglish ? 'Linked ViciTech Tools' : 'Aksi Ekosistem Terkait'}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-secondary">
                    {isEnglish
                      ? 'Compare specs, verify IoT QC logs, or price parts discussed in this thread.'
                      : 'Bandingkan spesifikasi, periksa harga komponen, atau cek validasi IoT QC.'}
                  </p>
                </div>
                <div className="space-y-2">
                  <Link
                    href={toolkitHref}
                    className={`vt-btn-tactile flex min-h-11 items-center justify-between gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold ${focusRing} ${
                      canLoadInToolkit
                        ? 'border-accent-primary/40 bg-accent-subtle text-primary hover:bg-accent-primary/15'
                        : 'border-default bg-canvas text-primary hover:bg-subtle'
                    }`}
                  >
                    <span className="inline-flex min-w-0 items-center gap-2">
                      <Sliders className="h-4 w-4 shrink-0 text-accent-cta" aria-hidden="true" />
                      <span className="truncate">
                        {canLoadInToolkit
                          ? isEnglish
                            ? 'Load Build in Toolkit'
                            : 'Uji Rakitan di Toolkit'
                          : isEnglish
                            ? 'Open Preset Builder'
                            : 'Buka Preset Builder'}
                      </span>
                    </span>
                    <span className="inline-flex shrink-0 items-center gap-1.5">
                      {canLoadInToolkit && (
                        <span className="rounded-md bg-surface px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-accent-cta">
                          {post.specs.length} spec
                        </span>
                      )}
                      <ArrowUpRight className="h-3.5 w-3.5 text-secondary" aria-hidden="true" />
                    </span>
                  </Link>
                  {bottleneckHref && (
                    <Link
                      href={bottleneckHref}
                      className={`vt-btn-tactile flex min-h-11 items-center justify-between gap-2 rounded-lg border border-default bg-canvas px-3.5 py-2 text-xs font-semibold text-primary hover:bg-subtle ${focusRing}`}
                    >
                      <span className="inline-flex items-center gap-2">
                        <Gauge className="h-4 w-4 text-accent-cta" aria-hidden="true" />
                        <span>{isEnglish ? 'Check Bottleneck' : 'Cek Bottleneck'}</span>
                      </span>
                      <ArrowUpRight className="h-3.5 w-3.5 text-secondary" aria-hidden="true" />
                    </Link>
                  )}
                  <Link
                    href="/market"
                    className={`vt-btn-tactile flex min-h-11 items-center justify-between gap-2 rounded-lg border border-default bg-canvas px-3.5 py-2 text-xs font-semibold text-primary hover:bg-subtle ${focusRing}`}
                  >
                    <span className="inline-flex items-center gap-2">
                      <ShoppingBag className="h-4 w-4 text-accent-cta" aria-hidden="true" />
                      <span>{isEnglish ? 'Browse Market' : 'Jelajahi Market'}</span>
                    </span>
                    <ArrowUpRight className="h-3.5 w-3.5 text-secondary" aria-hidden="true" />
                  </Link>
                  <Link
                    href="/qc-panel"
                    className={`vt-btn-tactile flex min-h-11 items-center justify-between gap-2 rounded-lg border border-default bg-canvas px-3.5 py-2 text-xs font-semibold text-primary hover:bg-subtle ${focusRing}`}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Activity className="h-4 w-4 text-accent-cta" aria-hidden="true" />
                      <span>{isEnglish ? 'Check IoT QC Panel' : 'Cek Panel IoT QC'}</span>
                    </span>
                    <ArrowUpRight className="h-3.5 w-3.5 text-secondary" aria-hidden="true" />
                  </Link>
                </div>
              </section>
            )}

            <section className="space-y-3 rounded-2xl border border-default bg-surface p-4 shadow-sm sm:p-5">
              <div className="flex items-center justify-between gap-2 border-b border-default pb-2.5">
                <h2 className="text-xs font-bold uppercase tracking-wider text-primary">
                  {isEnglish ? 'Related Community Posts' : 'Diskusi Terkait'}
                </h2>
                <Link
                  href="/community"
                  className="text-xs font-semibold text-accent-cta hover:underline"
                >
                  {isEnglish ? 'All' : 'Semua'}
                </Link>
              </div>
              {relatedPosts.length === 0 ? (
                <p className="text-xs text-secondary">
                  {isEnglish
                    ? 'Explore more builds and Q&A threads in the Community Hub.'
                    : 'Jelajahi diskusi dan showcase lainnya di Community Hub.'}
                </p>
              ) : (
                <ul className="divide-y divide-default">
                  {relatedPosts.map((rel) => {
                    const relCat =
                      COMMUNITY_CATEGORY_LABELS[rel.cat] ?? COMMUNITY_CATEGORY_LABELS.guide;
                    return (
                      <li key={rel.id} className="py-2 first:pt-0 last:pb-0">
                        <Link
                          href={resolveCommunityPostHref(rel.id)}
                          className={`group block min-h-11 rounded-lg py-1.5 ${focusRing}`}
                        >
                          <p className="line-clamp-2 text-xs font-semibold text-primary group-hover:text-accent-cta sm:text-sm">
                            {rel.title}
                          </p>
                          <p className="mt-1 flex items-center gap-2 text-[11px] text-secondary">
                            <span>{isEnglish ? relCat.en : relCat.id}</span>
                            <span>·</span>
                            <span className="font-mono tabular-nums">
                              {rel.likes} {isEnglish ? 'likes' : 'suka'}
                            </span>
                          </p>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </aside>
        </div>
      </div>

      {lightbox && post.mediaUrls.length > 0 && (
        <MediaLightbox
          images={[...post.mediaUrls]}
          initialIndex={lightbox.index}
          altPrefix={post.title}
          onClose={() => setLightbox(null)}
        />
      )}
    </div>
  );
}
