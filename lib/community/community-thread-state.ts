import type { CommunityCommentDetail } from '@/lib/community/community-posts';
import type { ServicePresetOption } from '@/lib/services/service-preset-brief';
import { mapSpecLabelToSlotKey } from '@/lib/toolkit/build-handoff';
import { sanitizeSingleLineText } from '@/lib/validation/sanitize-text';

// ── Storage Constants & Regex ──

export const COMMUNITY_THREAD_SIGNALS_STORAGE_KEY = 'vici_community_thread_signals_v1';
export const COMMUNITY_THREAD_SIGNALS_UPDATED_EVENT = 'vicitech:community-thread-signals-updated';
export const COMMUNITY_SAMPLE_REPLIES_STORAGE_KEY = 'vici_community_sample_replies_v1';
export const REPLY_MARKER_RE = /^\[\[REPLY:([^|\]]+)\|([^\]]+)\]\]\s*/;

// ── Types ──

export interface CommunityThreadPostSignals {
  readonly helpfulAnswerId: string | null;
  readonly helpfulVotes: Readonly<Record<string, number>>;
  readonly votedCommentIds: readonly string[];
}

export interface ParsedReplyCommentMeta {
  readonly parentId: string | null;
  readonly replyToName: string | null;
  readonly cleanText: string;
}

export interface SpecComparisonRow {
  readonly slotKey: string;
  readonly label: string;
  readonly postValue: string;
  readonly presetValue: string | null;
  readonly status: 'same' | 'different' | 'post_only';
}

export interface CommunityBuildComparisonResult {
  readonly rows: readonly SpecComparisonRow[];
  readonly sameCount: number;
  readonly differentCount: number;
  readonly postOnlyCount: number;
  readonly costDelta: number | null;
  readonly platformSummaryId: string;
  readonly platformSummaryEn: string;
}

// ── Seeded Default Signals ──

const DEFAULT_SAMPLE_THREAD_SIGNALS: Readonly<Record<string, CommunityThreadPostSignals>> = {
  p9: {
    helpfulAnswerId: 'p9-c1',
    helpfulVotes: { 'p9-c1': 3 },
    votedCommentIds: [],
  },
};

const EMPTY_SIGNAL: CommunityThreadPostSignals = {
  helpfulAnswerId: null,
  helpfulVotes: {},
  votedCommentIds: [],
};

// ── Threaded Reply Encoding / Parsing ──

export function encodeReplyCommentContent(
  parentId: string,
  parentAuthorName: string,
  bodyText: string,
): string {
  const cleanParentId = parentId.trim().replace(/[|\]]+/g, '');
  const cleanAuthorName =
    sanitizeSingleLineText(parentAuthorName, 48).replace(/[|\]]+/g, '') || 'Anggota';
  const cleanBody = bodyText.trim();
  if (!cleanParentId) return cleanBody;
  if (!cleanBody) return `[[REPLY:${cleanParentId}|${cleanAuthorName}]]`;
  return `[[REPLY:${cleanParentId}|${cleanAuthorName}]] ${cleanBody}`;
}

export function parseReplyCommentMeta(rawText: string): ParsedReplyCommentMeta {
  const source = typeof rawText === 'string' ? rawText : '';
  const match = source.match(REPLY_MARKER_RE);
  if (!match) {
    return {
      parentId: null,
      replyToName: null,
      cleanText: source,
    };
  }
  const parentId = match[1]?.trim() || null;
  const replyToName = match[2]?.trim() || null;
  const cleanText = source.slice(match[0].length).trimStart();
  return {
    parentId,
    replyToName,
    cleanText,
  };
}

// ── Thread Signals Persistence (Helpful Answers & Reply Upvotes) ──

function normalizeSignalEntry(raw: unknown): CommunityThreadPostSignals {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return EMPTY_SIGNAL;
  const rec = raw as Record<string, unknown>;
  const helpfulAnswerId =
    typeof rec.helpfulAnswerId === 'string' && rec.helpfulAnswerId.trim()
      ? rec.helpfulAnswerId.trim()
      : null;

  const helpfulVotes: Record<string, number> = {};
  if (rec.helpfulVotes && typeof rec.helpfulVotes === 'object' && !Array.isArray(rec.helpfulVotes)) {
    for (const [k, v] of Object.entries(rec.helpfulVotes)) {
      const count = Number(v);
      if (k.trim() && Number.isFinite(count) && count > 0) {
        helpfulVotes[k.trim()] = Math.round(count);
      }
    }
  }

  const votedCommentIds = Array.isArray(rec.votedCommentIds)
    ? [
        ...new Set(
          rec.votedCommentIds.filter(
            (item): item is string => typeof item === 'string' && item.trim().length > 0,
          ),
        ),
      ]
    : [];

  return {
    helpfulAnswerId,
    helpfulVotes,
    votedCommentIds,
  };
}

export function loadAllThreadSignals(): Record<string, CommunityThreadPostSignals> {
  const merged: Record<string, CommunityThreadPostSignals> = {
    ...DEFAULT_SAMPLE_THREAD_SIGNALS,
  };
  if (typeof window === 'undefined') return merged;
  try {
    const raw = window.localStorage.getItem(COMMUNITY_THREAD_SIGNALS_STORAGE_KEY);
    if (!raw) return merged;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return merged;
    for (const [postId, entry] of Object.entries(parsed)) {
      const cleanPostId = postId.trim();
      if (!cleanPostId) continue;
      merged[cleanPostId] = normalizeSignalEntry(entry);
    }
  } catch {
    // Non-blocking storage fallback
  }
  return merged;
}

export function getPostThreadSignals(postId: string): CommunityThreadPostSignals {
  const cleanId = postId.trim();
  if (!cleanId) return EMPTY_SIGNAL;
  return loadAllThreadSignals()[cleanId] ?? EMPTY_SIGNAL;
}

function persistThreadSignalsMap(nextMap: Record<string, CommunityThreadPostSignals>, postId: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(COMMUNITY_THREAD_SIGNALS_STORAGE_KEY, JSON.stringify(nextMap));
    window.dispatchEvent(
      new CustomEvent(COMMUNITY_THREAD_SIGNALS_UPDATED_EVENT, {
        detail: { postId, signals: nextMap[postId] ?? EMPTY_SIGNAL },
      }),
    );
  } catch {
    // Ignore storage quota restrictions cleanly
  }
}

export function toggleHelpfulAnswerMark(
  postId: string,
  commentId: string,
): CommunityThreadPostSignals {
  const cleanPostId = postId.trim();
  const cleanCommentId = commentId.trim();
  if (!cleanPostId || !cleanCommentId) return EMPTY_SIGNAL;

  const all = loadAllThreadSignals();
  const current = all[cleanPostId] ?? EMPTY_SIGNAL;
  const nextHelpfulId = current.helpfulAnswerId === cleanCommentId ? null : cleanCommentId;
  const nextSignal: CommunityThreadPostSignals = {
    helpfulAnswerId: nextHelpfulId,
    helpfulVotes: current.helpfulVotes,
    votedCommentIds: current.votedCommentIds,
  };
  all[cleanPostId] = nextSignal;
  persistThreadSignalsMap(all, cleanPostId);
  return nextSignal;
}

export function toggleCommentHelpfulVote(
  postId: string,
  commentId: string,
): CommunityThreadPostSignals {
  const cleanPostId = postId.trim();
  const cleanCommentId = commentId.trim();
  if (!cleanPostId || !cleanCommentId) return EMPTY_SIGNAL;

  const all = loadAllThreadSignals();
  const current = all[cleanPostId] ?? EMPTY_SIGNAL;
  const alreadyVoted = current.votedCommentIds.includes(cleanCommentId);
  const currentCount = current.helpfulVotes[cleanCommentId] ?? 0;

  const nextVotes: Record<string, number> = { ...current.helpfulVotes };
  if (alreadyVoted) {
    const decremented = Math.max(0, currentCount - 1);
    if (decremented === 0) delete nextVotes[cleanCommentId];
    else nextVotes[cleanCommentId] = decremented;
  } else {
    nextVotes[cleanCommentId] = currentCount + 1;
  }

  const nextVotedIds = alreadyVoted
    ? current.votedCommentIds.filter((id) => id !== cleanCommentId)
    : [...current.votedCommentIds, cleanCommentId];

  const nextSignal: CommunityThreadPostSignals = {
    helpfulAnswerId: current.helpfulAnswerId,
    helpfulVotes: nextVotes,
    votedCommentIds: nextVotedIds,
  };
  all[cleanPostId] = nextSignal;
  persistThreadSignalsMap(all, cleanPostId);
  return nextSignal;
}

// ── Local Sample Reply Persistence ──

export function loadSamplePostReplies(postId: string): readonly CommunityCommentDetail[] {
  const cleanId = postId.trim();
  if (!cleanId || typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(COMMUNITY_SAMPLE_REPLIES_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return [];
    const list = (parsed as Record<string, unknown>)[cleanId];
    return Array.isArray(list) ? (list as CommunityCommentDetail[]) : [];
  } catch {
    return [];
  }
}

export function saveSamplePostReply(
  postId: string,
  reply: CommunityCommentDetail,
): readonly CommunityCommentDetail[] {
  const cleanId = postId.trim();
  if (!cleanId || typeof window === 'undefined') return [reply];
  try {
    const raw = window.localStorage.getItem(COMMUNITY_SAMPLE_REPLIES_STORAGE_KEY);
    const parsed: Record<string, CommunityCommentDetail[]> =
      raw && !Array.isArray(JSON.parse(raw)) ? (JSON.parse(raw) as Record<string, CommunityCommentDetail[]>) : {};
    const existing = Array.isArray(parsed[cleanId]) ? parsed[cleanId]! : [];
    const updated = [...existing, reply].slice(-40);
    parsed[cleanId] = updated;
    window.localStorage.setItem(COMMUNITY_SAMPLE_REPLIES_STORAGE_KEY, JSON.stringify(parsed));
    return updated;
  } catch {
    return [reply];
  }
}

// ── Spec Comparison Against Viewer Preset ──

const PLATFORM_HINT_RE = /\b(am5|am4|lga1851|lga1700|lga1200|ddr5|ddr4)\b/gi;

function extractPlatformTokens(text: string): readonly string[] {
  const found = new Set<string>();
  for (const match of text.matchAll(PLATFORM_HINT_RE)) {
    const token = match[1]?.toUpperCase();
    if (token) found.add(token);
  }
  if (/\b(7500f|7600x?|7700x?|7800x3d|7900x?|7950x|9600x?|9700x?|9800x3d|b650|x670|x870)\b/i.test(text)) {
    found.add('AM5');
    found.add('DDR5');
  }
  if (/\b(3600|5500|5600x?|5700x(?:3d)?|5800x(?:3d)?|b450|b550)\b/i.test(text)) {
    found.add('AM4');
    found.add('DDR4');
  }
  if (/\b(12400f?|12600k?f?|12700k?f?|13400f?|13600k?f?|14400f?|14600k?f?|14700k?f?|b660|b760|z790)\b/i.test(text)) {
    found.add('LGA1700');
  }
  return [...found];
}

function normalizeComparablePart(value: string): string {
  return value
    .toLowerCase()
    .replace(/\b(nvidia|amd|intel|geforce|radeon|core|ryzen|ddr[45]-\d+|gb|tb|ssd|nvme|80\+|bronze|gold)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function areSpecsEquivalent(a: string, b: string): boolean {
  const rawA = a.trim().toLowerCase();
  const rawB = b.trim().toLowerCase();
  if (!rawA || !rawB) return false;
  if (rawA === rawB || rawA.includes(rawB) || rawB.includes(rawA)) return true;

  const normA = normalizeComparablePart(a);
  const normB = normalizeComparablePart(b);
  if (!normA || !normB) return false;
  return normA === normB || normA.includes(normB) || normB.includes(normA);
}

export function comparePostSpecsWithPreset(
  postSpecs: readonly (readonly [string, string])[],
  postCost: number | null,
  preset: ServicePresetOption,
): CommunityBuildComparisonResult {
  const presetBySlot = new Map<string, string>();

  for (const line of preset.partsLines) {
    const colonIdx = line.indexOf(':');
    if (colonIdx <= 0) continue;
    const rawSlot = line.slice(0, colonIdx).trim();
    const rawValue = line.slice(colonIdx + 1).trim();
    if (!rawValue) continue;
    const mapped = mapSpecLabelToSlotKey(rawSlot) ?? rawSlot.toLowerCase();
    presetBySlot.set(mapped, rawValue);
  }

  const rows: SpecComparisonRow[] = [];
  let sameCount = 0;
  let differentCount = 0;
  let postOnlyCount = 0;

  for (const [label, postValue] of postSpecs) {
    const slotKey = mapSpecLabelToSlotKey(label) ?? label.trim().toLowerCase();
    const presetValue = presetBySlot.get(slotKey) ?? null;

    let status: SpecComparisonRow['status'] = 'post_only';
    if (presetValue) {
      if (areSpecsEquivalent(postValue, presetValue)) {
        status = 'same';
        sameCount += 1;
      } else {
        status = 'different';
        differentCount += 1;
      }
    } else {
      postOnlyCount += 1;
    }

    rows.push({
      slotKey,
      label,
      postValue,
      presetValue,
      status,
    });
  }

  const costDelta =
    postCost !== null && postCost > 0 && preset.unitTotal > 0 ? postCost - preset.unitTotal : null;

  const postTokens = extractPlatformTokens(postSpecs.map(([, val]) => val).join(' '));
  const presetTokens = extractPlatformTokens(preset.partsLines.join(' '));
  const sharedTokens = postTokens.filter((token) => presetTokens.includes(token));

  let platformSummaryId = `Membandingkan ${rows.length} spesifikasi terhadap "${preset.name}".`;
  let platformSummaryEn = `Comparing ${rows.length} specs against "${preset.name}".`;

  if (sharedTokens.length > 0) {
    const tokenText = sharedTokens.join(' / ');
    platformSummaryId = `Basis platform selaras (${tokenText}) dengan preset "${preset.name}".`;
    platformSummaryEn = `Platform aligns (${tokenText}) with your "${preset.name}" preset.`;
  } else if (postTokens.length > 0 && presetTokens.length > 0) {
    platformSummaryId = `Build memakai ${postTokens.join('/')} sedangkan preset Anda memakai ${presetTokens.join('/')}.`;
    platformSummaryEn = `Post uses ${postTokens.join('/')} while your preset targets ${presetTokens.join('/')}.`;
  }

  return {
    rows,
    sameCount,
    differentCount,
    postOnlyCount,
    costDelta,
    platformSummaryId,
    platformSummaryEn,
  };
}
