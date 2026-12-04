import type { ProfileVisualCustomization } from '@/lib/profile/profile-customization';

// ── Types ──

export type CommunityCategoryId =
  | 'hardware'
  | 'gaming'
  | 'dev'
  | 'creative'
  | 'qa'
  | 'guide'
  | 'meme'
  | 'news';

export type CommunityPostFormatId = 'build' | 'help' | 'review' | 'discussion';

export type CommunityRoleId = 'tech' | 'lab' | 'fan' | 'buyer' | 'team';

export interface CommunityRelatedMarketItem {
  readonly id: string;
  readonly title: string;
  readonly category: string;
  readonly price: number;
  readonly stockStatus: string;
  readonly href: string;
  readonly imageUrl: string | null;
  readonly matchedLabel: string | null;
  readonly partnerName: string | null;
}

export interface CommunityAuthorSnapshot {
  readonly userId: string;
  readonly username: string;
  readonly name: string;
  readonly role: CommunityRoleId;
  readonly avatarUrl: string;
  readonly bio: string;
  readonly statusText: string;
  readonly featuredRig: string;
  readonly accentColor: string | null;
  readonly visualStyle: ProfileVisualCustomization | null;
  readonly profileHref: string;
  readonly messageHref: string;
}

export interface CommunityCommentDetail {
  readonly id: string;
  readonly byUserId: string;
  readonly text: string;
  readonly gifUrl: string | null;
  readonly createdAt: number;
  readonly author: CommunityAuthorSnapshot;
}

export interface CommunityPostLfgDetails {
  readonly game?: string | undefined;
  readonly rank?: string | undefined;
  readonly slots_needed?: string | number | undefined;
}

export interface CommunityPostDetail {
  readonly id: string;
  readonly byUserId: string;
  readonly cat: CommunityCategoryId;
  readonly title: string;
  readonly body: string;
  readonly tags: readonly string[];
  readonly isLfg: boolean;
  readonly lfgDetails: CommunityPostLfgDetails | null;
  readonly mediaUrls: readonly string[];
  readonly mediaType: 'image' | 'video' | null;
  readonly specs: readonly (readonly [string, string])[];
  readonly cost: number | null;
  readonly youtubeUrl: string | null;
  readonly audioUrl: string | null;
  readonly audioTitle: string | null;
  readonly likes: number;
  readonly createdAt: number;
  readonly isSample: boolean;
}

export interface CommunityRelatedPostItem {
  readonly id: string;
  readonly title: string;
  readonly cat: CommunityCategoryId;
  readonly likes: number;
  readonly createdAt: number;
}

// ── Constants ──

export const COMMUNITY_BOOKMARKS_STORAGE_KEY = 'vici_community_bookmarks_v1';
export const COMMUNITY_BOOKMARKS_UPDATED_EVENT = 'vicitech:community-bookmarks-updated';

export const COMMUNITY_UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const COMMUNITY_POST_FORMAT_META: Readonly<
  Record<
    CommunityPostFormatId,
    {
      readonly id: string;
      readonly en: string;
      readonly defaultCategory: CommunityCategoryId;
      readonly suggestedTags: readonly string[];
      readonly badgeClass: string;
    }
  >
> = {
  build: {
    id: 'Build & Rig',
    en: 'Build & Rig',
    defaultCategory: 'hardware',
    suggestedTags: ['#BuildRig', '#RTX4060', '#Ryzen5', '#CableManagement'],
    badgeClass: 'border-accent-primary/35 bg-accent-subtle text-accent-cta',
  },
  help: {
    id: 'Help / Fix',
    en: 'Help / Fix',
    defaultCategory: 'qa',
    suggestedTags: ['#HelpFix', '#PSU', '#Thermal', '#NoDisplay'],
    badgeClass: 'border-sky-500/30 bg-sky-500/15 text-sky-700 dark:text-sky-300',
  },
  review: {
    id: 'Review',
    en: 'Review',
    defaultCategory: 'guide',
    suggestedTags: ['#Review', '#LaptopQC', '#Benchmark', '#ValueForMoney'],
    badgeClass: 'border-amber-500/30 bg-amber-500/15 text-amber-800 dark:text-amber-300',
  },
  discussion: {
    id: 'Diskusi',
    en: 'Discussion',
    defaultCategory: 'guide',
    suggestedTags: ['#DiskusiTech', '#TipsRakit', '#Upgrade', '#Setup'],
    badgeClass: 'border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  },
};

export const COMMUNITY_CATEGORY_LABELS: Readonly<
  Record<CommunityCategoryId, { readonly id: string; readonly en: string; readonly badgeClass: string }>
> = {
  hardware: {
    id: 'Hardware & Rakit',
    en: 'Hardware & Builds',
    badgeClass: 'border-accent-primary/30 bg-accent-subtle text-accent-hover',
  },
  gaming: {
    id: 'Gaming & Mabar',
    en: 'Gaming & LFG',
    badgeClass: 'border-emerald-600/25 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  },
  dev: {
    id: 'Dev & Coding',
    en: 'Dev & Coding',
    badgeClass: 'border-default bg-subtle text-primary',
  },
  creative: {
    id: 'Desain & Kreatif',
    en: 'Design & Creative',
    badgeClass: 'border-accent-primary/25 bg-accent-subtle text-primary',
  },
  qa: {
    id: 'Tanya Jawab Teknis',
    en: 'Tech Q&A',
    badgeClass: 'border-sky-600/25 bg-sky-500/15 text-sky-700 dark:text-sky-300',
  },
  guide: {
    id: 'Panduan & Diskusi',
    en: 'Guides & Discussion',
    badgeClass: 'border-emerald-600/25 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  },
  meme: {
    id: 'Meme Tech',
    en: 'Tech Memes',
    badgeClass: 'border-amber-600/25 bg-amber-500/15 text-amber-800 dark:text-amber-300',
  },
  news: {
    id: 'Pengumuman Resmi',
    en: 'Official Announcement',
    badgeClass: 'border-accent-primary bg-accent-primary font-semibold text-white shadow-card',
  },
};

export const COMMUNITY_ROLE_META: Readonly<
  Record<
    CommunityRoleId,
    { readonly id: string; readonly en: string; readonly badgeClass: string; readonly verified?: boolean }
  >
> = {
  tech: {
    id: 'Teknisi Tersertifikasi',
    en: 'Certified Technician',
    badgeClass: 'border-emerald-600/25 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
    verified: true,
  },
  lab: {
    id: 'Admin Lab CBT',
    en: 'CBT Lab Admin',
    badgeClass: 'border-accent-primary/30 bg-accent-subtle text-accent-hover',
  },
  fan: {
    id: 'Penggemar Hardware',
    en: 'Hardware Enthusiast',
    badgeClass: 'border-default bg-subtle text-secondary',
  },
  buyer: {
    id: 'Tim Pengadaan IT',
    en: 'IT Procurement',
    badgeClass: 'border-amber-600/25 bg-amber-500/15 text-amber-800 dark:text-amber-300',
  },
  team: {
    id: 'Tim ViciTech',
    en: 'ViciTech Team',
    badgeClass: 'border-accent-primary bg-accent-primary text-white',
    verified: true,
  },
};

const FEED_CATEGORY_MAP: Readonly<Record<string, CommunityCategoryId>> = {
  hardware: 'hardware',
  build_showcase: 'hardware',
  gaming: 'gaming',
  dev: 'dev',
  creative: 'creative',
  troubleshooting: 'qa',
  general: 'guide',
  meme: 'meme',
  news: 'news',
};

// ── Seeded Fallback Sample Posts (matches CommunityHub fallback IDs) ──

const SEEDED_AUTHORS: Readonly<Record<string, { readonly name: string; readonly role: CommunityRoleId }>> = {
  team: { name: 'Tim ViciTech', role: 'team' },
  rizky: { name: 'Rizky Aditya', role: 'tech' },
  dewi: { name: 'Dewi Anggraini', role: 'tech' },
  hendra: { name: 'Hendra Wijaya', role: 'lab' },
  sari: { name: 'Sari Nugraha', role: 'lab' },
  bagas: { name: 'Bagas Pratama', role: 'fan' },
  nadia: { name: 'Nadia Putri', role: 'fan' },
  fajar: { name: 'Fajar Ramadhan', role: 'buyer' },
};

function makeSeedAuthor(key: string): CommunityAuthorSnapshot {
  const info = SEEDED_AUTHORS[key] ?? { name: 'Anggota ViciTech', role: 'fan' as const };
  const hasHandle = key !== 'team' && /^[a-z0-9_]{3,20}$/.test(key);
  return {
    userId: '',
    username: hasHandle ? key : '',
    name: info.name,
    role: info.role,
    avatarUrl: '',
    bio: '',
    statusText: '',
    featuredRig: '',
    accentColor: null,
    visualStyle: null,
    profileHref: hasHandle ? `/profile/${encodeURIComponent(key)}` : '',
    messageHref: hasHandle ? `/messages?to=${encodeURIComponent(key)}` : '',
  };
}

export interface SampleCommunityPostBundle {
  readonly post: CommunityPostDetail;
  readonly author: CommunityAuthorSnapshot;
  readonly comments: readonly CommunityCommentDetail[];
}

export function getSampleCommunityPostBundle(id: string): SampleCommunityPostBundle | null {
  const now = Date.now();
  const bundles: Readonly<Record<string, SampleCommunityPostBundle>> = {
    p1: {
      post: {
        id: 'p1',
        byUserId: 'team',
        cat: 'news',
        title: 'Update indeks harga: lini RTX 40-series turun minggu ini',
        body: 'Indeks Harga Hardware harian menunjukkan listing #RTX4060 dan #RTX4070 bergerak lebih rendah minggu ini, sementara stok refurbished #ThinkPadGradeA stabil. Buka Market untuk membandingkan harga terbaru.',
        tags: ['#RTX4060', '#RTX4070', '#ThinkPadGradeA'],
        isLfg: false,
        lfgDetails: null,
        mediaUrls: ['/images/hero/pc-rig.jpg'],
        mediaType: 'image',
        specs: [],
        cost: null,
        youtubeUrl: null,
        audioUrl: null,
        audioTitle: null,
        likes: 128,
        createdAt: now - 35 * 60_000,
        isSample: true,
      },
      author: makeSeedAuthor('team'),
      comments: [
        {
          id: 'p1-c1',
          byUserId: 'bagas',
          text: 'Pas sekali waktunya, saya memang berencana memesan RTX 4060.',
          gifUrl: null,
          createdAt: now - 20 * 60_000,
          author: makeSeedAuthor('bagas'),
        },
      ],
    },
    p3: {
      post: {
        id: 'p3',
        byUserId: 'bagas',
        cat: 'hardware',
        title: 'Rakitan esports 1080p di bawah Rp 14 juta',
        body: 'Baru selesai dirakit akhir pekan ini. Mayoritas game esports berjalan di atas 140 FPS pada resolusi 1080p dan suhu terjaga di bawah 65 °C. #RTX4060 #Ryzen5 #BudgetBuild',
        tags: ['#RTX4060', '#Ryzen5', '#BudgetBuild'],
        isLfg: false,
        lfgDetails: null,
        mediaUrls: ['/images/hero/pc-rig.jpg'],
        mediaType: 'image',
        specs: [
          ['CPU', 'AMD Ryzen 5 7600'],
          ['GPU', 'NVIDIA RTX 4060 8 GB'],
          ['RAM', '16 GB DDR5-5600'],
          ['Storage', '1 TB NVMe SSD'],
          ['PSU', '550 W 80+ Bronze'],
        ],
        cost: 13_900_000,
        youtubeUrl: null,
        audioUrl: null,
        audioTitle: null,
        likes: 94,
        createdAt: now - 320 * 60_000,
        isSample: true,
      },
      author: makeSeedAuthor('bagas'),
      comments: [
        {
          id: 'p3-c1',
          byUserId: 'rizky',
          text: 'Cable management-nya rapi! PSU 550 W Bronze sudah sangat cukup untuk kombinasi ini.',
          gifUrl: null,
          createdAt: now - 250 * 60_000,
          author: makeSeedAuthor('rizky'),
        },
      ],
    },
    p4: {
      post: {
        id: 'p4',
        byUserId: 'dewi',
        cat: 'guide',
        title: 'Review 6 bulan Lenovo ThinkPad T14 Gen 4 Recertified A+ untuk coding & kuliah',
        body: 'Setelah 6 bulan pemakaian harian Docker, VS Code, dan Figma, suhu idle stabil di 44 °C dan keyboard tetap nyaman dipakai maraton. Lolos Smart Bench IoT QC tanpa thermal throttling. #Review #ThinkPadGradeA #LaptopQC',
        tags: ['#Review', '#ThinkPadGradeA', '#LaptopQC'],
        isLfg: false,
        lfgDetails: null,
        mediaUrls: [],
        mediaType: null,
        specs: [
          ['Device', 'Lenovo ThinkPad T14 Gen 4'],
          ['RAM', '16 GB DDR5-5600'],
          ['Storage', '512 GB NVMe SSD'],
          ['Rating', '4.8 / 5'],
        ],
        cost: 9_800_000,
        youtubeUrl: null,
        audioUrl: null,
        audioTitle: null,
        likes: 67,
        createdAt: now - 480 * 60_000,
        isSample: true,
      },
      author: makeSeedAuthor('dewi'),
      comments: [
        {
          id: 'p4-c1',
          byUserId: 'fajar',
          text: 'Baterainya rata-rata tahan berapa jam untuk compile proyek Node.js?',
          gifUrl: null,
          createdAt: now - 410 * 60_000,
          author: makeSeedAuthor('fajar'),
        },
      ],
    },
    p6: {
      post: {
        id: 'p6',
        byUserId: 'hendra',
        cat: 'guide',
        title: 'Cara mencegah thermal throttling pada lab komputer sekolah',
        body: 'Solusi efektif di lab berisi 36 PC:\n1. Bersihkan filter debu setiap semester.\n2. Lakukan repaste CPU yang usianya di atas 3 tahun.\n3. Jaga suhu ruangan di bawah 28 °C.\n#CBTSetup #ThermalThrottling #LabMaintenance',
        tags: ['#CBTSetup', '#ThermalThrottling', '#LabMaintenance'],
        isLfg: false,
        lfgDetails: null,
        mediaUrls: ['/images/hero/thermal-paste.jpg'],
        mediaType: 'image',
        specs: [],
        cost: null,
        youtubeUrl: null,
        audioUrl: null,
        audioTitle: null,
        likes: 203,
        createdAt: now - 4300 * 60_000,
        isSample: true,
      },
      author: makeSeedAuthor('hendra'),
      comments: [
        {
          id: 'p6-c1',
          byUserId: 'rizky',
          text: 'Repaste memang langkah yang paling sering terlewat sekolah, padahal dampaknya besar.',
          gifUrl: null,
          createdAt: now - 4200 * 60_000,
          author: makeSeedAuthor('rizky'),
        },
      ],
    },
    p9: {
      post: {
        id: 'p9',
        byUserId: 'fajar',
        cat: 'qa',
        title: 'Apakah PSU 350 W cukup untuk Core i5-12400 dengan GTX 1650?',
        body: 'Kami menyiapkan 20 PC kantor dan berencana menambah GPU low-profile di beberapa unit. Perlu naik kapasitas PSU? #PSU #i512400',
        tags: ['#PSU', '#i512400'],
        isLfg: false,
        lfgDetails: null,
        mediaUrls: [],
        mediaType: null,
        specs: [],
        cost: null,
        youtubeUrl: null,
        audioUrl: null,
        audioTitle: null,
        likes: 24,
        createdAt: now - 600 * 60_000,
        isSample: true,
      },
      author: makeSeedAuthor('fajar'),
      comments: [
        {
          id: 'p9-c1',
          byUserId: 'rizky',
          text: 'PSU 450 W Bronze memberi ruang efisiensi lebih baik. Cek meteran beban daya di Preset Builder.',
          gifUrl: null,
          createdAt: now - 540 * 60_000,
          author: makeSeedAuthor('rizky'),
        },
      ],
    },
  };

  return bundles[id.trim()] ?? null;
}

// ── Pure Helpers ──

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function normalizeCommunityCategory(raw: unknown): CommunityCategoryId {
  if (typeof raw !== 'string') return 'guide';
  return FEED_CATEGORY_MAP[raw.trim().toLowerCase()] ?? 'guide';
}

export function resolveCommunityPostFormat(post: {
  readonly cat?: string | undefined;
  readonly tags?: readonly string[] | undefined;
  readonly title?: string | undefined;
  readonly body?: string | undefined;
  readonly specs?: readonly (readonly [string, string])[] | undefined;
}): CommunityPostFormatId {
  const tagText = (post.tags ?? []).map((t) => String(t).toLowerCase()).join(' ');
  const titleText = String(post.title ?? '').toLowerCase();
  const bodyText = String(post.body ?? '').toLowerCase();
  const combinedTags = `${tagText} ${bodyText}`;

  if (
    /#(review|ulasan|benchmark)\b/.test(combinedTags) ||
    /^(review|ulasan)\b/.test(titleText)
  ) {
    return 'review';
  }
  if (
    post.cat === 'qa' ||
    /#(helpfix|troubleshooting|tanya)\b/.test(combinedTags)
  ) {
    return 'help';
  }
  if (
    post.cat === 'hardware' ||
    (Array.isArray(post.specs) && post.specs.length > 0) ||
    /#(buildrig|vicitechbuild|budgetbuild|build)\b/.test(combinedTags)
  ) {
    return 'build';
  }
  return 'discussion';
}

export function resolveCommunityPostHref(postId: string): string {
  return `/community/${encodeURIComponent(postId.trim())}`;
}

const HARDWARE_SPEC_LABEL_MAP: Readonly<Record<string, string>> = {
  cpu: 'CPU',
  mobo: 'Motherboard',
  motherboard: 'Motherboard',
  ram: 'RAM',
  storage: 'Storage',
  gpu: 'GPU',
  psu: 'PSU',
  cooler: 'CPU Cooler',
  case: 'Casing',
  monitor: 'Monitor',
  power_draw: 'Estimasi Daya',
};

const SPEC_ACRONYMS = new Set(['cpu', 'gpu', 'ram', 'psu', 'ssd', 'hdd', 'nvme']);

function formatSpecLabel(cleanKey: string): string {
  const mapped = HARDWARE_SPEC_LABEL_MAP[cleanKey.toLowerCase()];
  if (mapped) return mapped;
  return cleanKey
    .replace(/[_-]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map((word) =>
      SPEC_ACRONYMS.has(word.toLowerCase())
        ? word.toUpperCase()
        : `${word.charAt(0).toUpperCase()}${word.slice(1)}`,
    )
    .join(' ');
}

export function extractHardwareSpecs(raw: unknown): {
  readonly specs: readonly (readonly [string, string])[];
  readonly cost: number | null;
} {
  if (!isRecord(raw)) {
    return { specs: [], cost: null };
  }

  let cost: number | null = null;
  const specs: (readonly [string, string])[] = [];

  for (const [key, value] of Object.entries(raw)) {
    const cleanKey = key.trim();
    if (!cleanKey || cleanKey.startsWith('_') || value === null || value === undefined) continue;
    const lowerKey = cleanKey.toLowerCase();
    if (lowerKey === 'cost' || lowerKey === 'total_price' || lowerKey === 'estimated_cost') {
      const numeric = Number(value);
      if (Number.isFinite(numeric) && numeric > 0) {
        cost = Math.round(numeric);
      }
      continue;
    }

    const label = formatSpecLabel(cleanKey);

    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      const str = String(value).trim();
      if (str) specs.push([label, str]);
    }
  }

  return { specs, cost };
}

export function mapDatabaseRowToCommunityPost(row: Record<string, unknown>): CommunityPostDetail {
  const rawUrls = Array.isArray(row.media_urls)
    ? row.media_urls.filter((url): url is string => typeof url === 'string' && url.trim().length > 0)
    : [];
  const rawTags = Array.isArray(row.tags)
    ? row.tags
        .filter((tag): tag is string => typeof tag === 'string' && tag.trim().length > 0)
        .map((tag) => (tag.startsWith('#') ? tag.trim() : `#${tag.trim()}`))
    : [];
  const mediaType: 'image' | 'video' | null =
    row.media_type === 'video' || row.media_type === 'image'
      ? row.media_type
      : rawUrls.some((url) => /\.(mp4|webm)(\?|$)/i.test(url))
        ? 'video'
        : rawUrls.length > 0
          ? 'image'
          : null;

  const { specs, cost } = extractHardwareSpecs(row.hardware_specs);
  const rawLfg = isRecord(row.lfg_details) ? row.lfg_details : null;
  const lfgDetails: CommunityPostLfgDetails | null = rawLfg
    ? {
        game: typeof rawLfg.game === 'string' ? rawLfg.game : undefined,
        rank: typeof rawLfg.rank === 'string' ? rawLfg.rank : undefined,
        slots_needed:
          typeof rawLfg.slots_needed === 'string' || typeof rawLfg.slots_needed === 'number'
            ? rawLfg.slots_needed
            : undefined,
      }
    : null;

  const createdRaw = typeof row.created_at === 'string' ? new Date(row.created_at).getTime() : NaN;

  return {
    id: typeof row.id === 'string' ? row.id : '',
    byUserId: typeof row.user_id === 'string' ? row.user_id : '',
    cat: normalizeCommunityCategory(row.category),
    title: typeof row.title === 'string' && row.title.trim() ? row.title.trim() : 'Diskusi Komunitas',
    body: typeof row.content === 'string' ? row.content : '',
    tags: rawTags,
    isLfg: Boolean(row.is_lfg),
    lfgDetails,
    mediaUrls: rawUrls,
    mediaType,
    specs,
    cost,
    youtubeUrl: typeof row.youtube_url === 'string' && row.youtube_url.trim() ? row.youtube_url.trim() : null,
    audioUrl: typeof row.audio_url === 'string' && row.audio_url.trim() ? row.audio_url.trim() : null,
    audioTitle: typeof row.audio_title === 'string' && row.audio_title.trim() ? row.audio_title.trim() : null,
    likes: Math.max(0, Number(row.likes_count) || 0),
    createdAt: Number.isFinite(createdRaw) ? createdRaw : Date.now(),
    isSample: false,
  };
}

export function formatCommunityFullDate(timestampMs: number, isEnglish: boolean): string {
  const date = new Date(timestampMs);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(isEnglish ? 'en-US' : 'id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

export function formatCommunityIdr(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(Math.max(0, Math.round(amount)));
}

// ── Viewer-Local Bookmark Helpers (No Schema Mutation) ──

export function loadCommunityBookmarks(): ReadonlySet<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(COMMUNITY_BOOKMARKS_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(
      parsed.filter((item): item is string => typeof item === 'string' && item.trim().length > 0),
    );
  } catch {
    return new Set();
  }
}

export function toggleCommunityBookmark(postId: string): {
  readonly bookmarked: boolean;
  readonly all: ReadonlySet<string>;
} {
  const cleanId = postId.trim();
  const current = new Set(loadCommunityBookmarks());
  let bookmarked = false;
  if (cleanId) {
    if (current.has(cleanId)) {
      current.delete(cleanId);
      bookmarked = false;
    } else {
      current.add(cleanId);
      bookmarked = true;
    }
  }
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(COMMUNITY_BOOKMARKS_STORAGE_KEY, JSON.stringify([...current]));
      window.dispatchEvent(
        new CustomEvent(COMMUNITY_BOOKMARKS_UPDATED_EVENT, {
          detail: { postId: cleanId, bookmarked, ids: [...current] },
        }),
      );
    } catch {
      // Ignore storage quota restrictions cleanly
    }
  }
  return { bookmarked, all: current };
}
