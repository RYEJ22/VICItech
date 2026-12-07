import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LiveCableConnector } from "@/components/ui/LiveCableConnector";
import { PixelGearAccent } from "@/components/ui/PixelGearAccent";
import { RevealOnScroll } from "@/components/ui/RevealOnScroll";
import { useLanguage } from "@/components/providers/LanguageProvider";
import {
  MessageSquare, ThumbsUp, Share2, Tag, User, Users, Award, PenSquare, Search, Image as ImageIcon, Send,
  CheckCircle2, HelpCircle, BookOpen, Cpu, Megaphone, X, LoaderCircle, Video, AlertCircle, Smile,
  Gamepad2, Code2, Palette, Laugh, Flag, ChevronDown, ChevronUp, Bookmark, ArrowUpRight,
  Sliders, Star, Wrench, CornerDownRight, RotateCcw, Sparkles, MoreHorizontal,
} from "lucide-react";
import { getSupabaseBrowserClient, isSupabaseAuthConfigured } from "@/lib/supabase/client";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { sanitizeSingleLineText, sanitizeUserText } from "@/lib/validation/sanitize-text";
import { insertTextAtCursor } from "@/lib/chat/chat-media-catalog";
import { ChatMediaPicker } from "@/components/chat/ChatMediaPicker";
import { ProfileAvatarFrame } from "@/components/features/profile/profile-avatar-frame";
import { ProfileIdentityBadges } from "@/components/features/profile/profile-identity-badges";
import {
  DEFAULT_PROFILE_VISUAL_STYLE,
  PROFILE_STYLE_UPDATED_EVENT,
} from "@/lib/profile/profile-customization";
import {
  resolveProfileVisualStyleFromRow,
  seedProfileVisualStyleCache,
} from "@/lib/profile/profile-visual-style-service";
import {
  COMMUNITY_BOOKMARKS_STORAGE_KEY,
  COMMUNITY_BOOKMARKS_UPDATED_EVENT,
  COMMUNITY_POST_FORMAT_META,
  extractHardwareSpecs,
  loadCommunityBookmarks,
  resolveCommunityPostFormat,
  resolveCommunityPostHref,
  toggleCommunityBookmark,
} from "@/lib/community/community-posts";
import {
  COMMUNITY_POST_REACTIONS,
  COMMUNITY_POST_REACTIONS_STORAGE_KEY,
  COMMUNITY_POST_REACTIONS_UPDATED_EVENT,
  COMMUNITY_THREAD_SIGNALS_STORAGE_KEY,
  COMMUNITY_THREAD_SIGNALS_UPDATED_EVENT,
  EMPTY_POST_REACTIONS,
  computeCommunitySpotlight,
  loadAllPostReactions,
  loadAllThreadSignals,
  parseReplyCommentMeta,
  togglePostReaction,
} from "@/lib/community/community-thread-state";
import {
  buildToolkitUrlFromPost,
  hasLoadableToolkitSpecs,
} from "@/lib/toolkit/build-handoff";
import {
  CommentGifDisplay,
  CommunityGifPicker,
  encodeCommentGifFallback,
  parseCommentBody,
  sanitizeCommentGifUrl,
} from "./CommunityGifPicker";
import {
  MEDIA_ACCEPT_ATTRIBUTE,
  MAX_IMAGE_ATTACHMENTS,
  formatMediaFileSize,
  uploadMediaFile,
  validateMediaFile,
} from "@/lib/storage/uploadMedia";
import communityStyles from "./community-hub.module.css";

const MediaLightbox = dynamic(
  () => import("@/components/vicitech/MediaLightbox").then((mod) => mod.MediaLightbox),
  { ssr: false },
);

/* ───────────────────────── Konfigurasi Kategori & Fallback Sampel ───────────────────────── */

const CATEGORIES = {
  all: { label: "Semua Postingan", icon: MessageSquare },
  hardware: { label: "Hardware & Rakit", icon: Cpu, cls: "border-accent-primary/30 bg-accent-subtle text-accent-hover" },
  gaming: { label: "Gaming & Mabar", icon: Gamepad2, cls: "border-emerald-600/25 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" },
  dev: { label: "Dev & Coding", icon: Code2, cls: "border-default bg-subtle text-primary" },
  creative: { label: "Desain & Kreatif", icon: Palette, cls: "border-accent-primary/25 bg-accent-subtle text-primary" },
  qa: { label: "Tanya Jawab Teknis", icon: HelpCircle, cls: "border-sky-600/25 bg-sky-500/15 text-sky-700 dark:text-sky-300" },
  guide: { label: "Panduan & Diskusi", icon: BookOpen, cls: "border-emerald-600/25 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" },
  meme: { label: "Meme Tech", icon: Laugh, cls: "border-amber-600/25 bg-amber-500/15 text-amber-800 dark:text-amber-300" },
  news: { label: "Pengumuman Resmi", icon: Megaphone, cls: "border-accent-primary bg-accent-primary font-semibold text-white shadow-card" },
};

const FORMAT_ORDER = ["all", "build", "help", "review", "discussion", "saved"];
const FORMAT_ICONS = {
  all: MessageSquare,
  build: Cpu,
  help: Wrench,
  review: Star,
  discussion: BookOpen,
  saved: Bookmark,
};
const COMPOSER_FORMATS = ["build", "help", "review", "discussion"];

const CAT_ORDER = ["all", "hardware", "gaming", "dev", "creative", "qa", "guide", "meme", "news"];
const POSTABLE = ["hardware", "gaming", "dev", "creative", "qa", "guide", "meme"];
const hasAdminRole = (...roles) => roles.some((role) => String(role ?? "").trim().toLowerCase() === "admin");

const databaseCategory = {
  hardware: "hardware",
  gaming: "gaming",
  dev: "dev",
  creative: "creative",
  qa: "troubleshooting",
  guide: "general",
  meme: "meme",
  news: "news",
};

const feedCategory = {
  hardware: "hardware",
  build_showcase: "hardware",
  gaming: "gaming",
  dev: "dev",
  creative: "creative",
  troubleshooting: "qa",
  general: "guide",
  meme: "meme",
  news: "news",
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const isUuid = (value) => typeof value === "string" && UUID_RE.test(value);

function mapDatabasePost(row) {
  const category = feedCategory[row.category] || "guide";
  const rawUrls = Array.isArray(row.media_urls)
    ? row.media_urls.filter((url) => typeof url === "string" && url.trim().length > 0)
    : [];
  const rawTags = Array.isArray(row.tags)
    ? row.tags
        .filter((tag) => typeof tag === "string" && tag.trim().length > 0)
        .map((tag) => (tag.startsWith("#") ? tag.trim() : `#${tag.trim()}`))
    : [];
  const mediaType =
    row.media_type === "video" || row.media_type === "image"
      ? row.media_type
      : rawUrls.some((url) => /\.(mp4|webm)(\?|$)/i.test(url))
        ? "video"
        : rawUrls.length > 0
          ? "image"
          : null;
  const { specs: hardwareSpecsList, cost: hardwareSpecsCost } = extractHardwareSpecs(row.hardware_specs);
  return {
    id: row.id,
    by: row.user_id || "member",
    cat: category,
    title: row.title,
    body: row.content,
    tags: rawTags,
    isLfg: Boolean(row.is_lfg),
    lfgDetails: row.lfg_details && typeof row.lfg_details === "object" ? row.lfg_details : null,
    createdAt: new Date(row.created_at).getTime(),
    likes: Number(row.likes_count) || 0,
    liked: false,
    comments: [],
    mediaUrls: rawUrls,
    mediaType,
    specs: hardwareSpecsList.length > 0 ? hardwareSpecsList : undefined,
    cost: hardwareSpecsCost ?? undefined,
  };
}

const ROLES = {
  tech: { label: "Teknisi Tersertifikasi", cls: "border-emerald-600/25 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300", verified: true },
  lab: { label: "Admin Lab CBT", cls: "border-accent-primary/30 bg-accent-subtle text-accent-hover" },
  fan: { label: "Penggemar Hardware", cls: "border-default bg-subtle text-secondary" },
  buyer: { label: "Tim Pengadaan IT", cls: "border-amber-600/25 bg-amber-500/15 text-amber-800 dark:text-amber-300" },
  team: { label: "Tim ViciTech", cls: "border-accent-primary bg-accent-primary text-white", verified: true },
};

const AUTHORS = {
  team: { name: "Tim ViciTech", role: "team" },
  rizky: { name: "Rizky Aditya", role: "tech" },
  dewi: { name: "Dewi Anggraini", role: "tech" },
  hendra: { name: "Hendra Wijaya", role: "lab" },
  sari: { name: "Sari Nugraha", role: "lab" },
  bagas: { name: "Bagas Pratama", role: "fan" },
  nadia: { name: "Nadia Putri", role: "fan" },
  fajar: { name: "Fajar Ramadhan", role: "buyer" },
  you: { name: "Anda", role: "fan" },
};

const ATTACH_SPECS = [["CPU", "AMD Ryzen 5 7600"], ["GPU", "NVIDIA RTX 4060 8 GB"], ["RAM", "16 GB DDR5-5600"], ["Storage", "1 TB NVMe SSD"], ["PSU", "550 W 80+ Bronze"]];
const PROMPTS = {
  hardware: "Ceritakan rakitan atau komponen Anda: daftar part, suhu kerja, dan potensi upgrade. Sertakan tag seperti #RTX4060.",
  gaming: "Bagikan info game, benchmark FPS, atau ajakan mabar (LFG). Tambahkan tag seperti #Valorant atau #LFG.",
  dev: "Diskusikan setup Docker, local LLM, atau integrasi ESP32 Anda. Tambahkan tag seperti #Docker atau #ESP32.",
  creative: "Ceritakan workstation rendering, kalibrasi warna layar, atau workflow 4K Anda. Tambahkan tag seperti #CreatorRig.",
  qa: "Kendala apa yang sedang terjadi? Cantumkan seri perangkat dan gejala lengkap beserta tag seperti #PSU.",
  guide: "Bagikan panduan teknis untuk lab sekolah, kantor, atau perawatan laptop. Tambahkan tag seperti #CBTSetup.",
  meme: "Bagikan momen unik atau humor seputar dunia rakit PC dan oprek hardware. Tambahkan tag seperti #PCMeme.",
};

const mk = (id, by, cat, minsAgo, title, body, likes, comments = [], extra = {}) => ({
  id, by, cat, title, body, tags: [], isLfg: false, lfgDetails: null, likes, liked: false, createdAt: Date.now() - minsAgo * 60000,
  comments: comments.map(([cby, m, text], i) => ({ id: `${id}-c${i + 1}`, by: cby, text, createdAt: Date.now() - m * 60000 })),
  ...extra,
});

const FALLBACK_SAMPLE_POSTS = [
  mk("p1", "team", "news", 35, "Update indeks harga: lini RTX 40-series turun minggu ini",
    "Indeks Harga Hardware harian menunjukkan listing #RTX4060 dan #RTX4070 bergerak lebih rendah minggu ini, sementara stok refurbished #ThinkPadGradeA stabil. Buka Market untuk membandingkan harga terbaru.",
    128, [["bagas", 20, "Pas sekali waktunya, saya memang berencana memesan RTX 4060."]]),
  mk("p3", "bagas", "hardware", 320, "Rakitan esports 1080p di bawah Rp 14 juta",
    "Baru selesai dirakit akhir pekan ini. Mayoritas game esports berjalan di atas 140 FPS pada resolusi 1080p dan suhu terjaga di bawah 65 °C. #RTX4060 #Ryzen5 #BudgetBuild",
    94, [["rizky", 250, "Cable management-nya rapi! PSU 550 W Bronze sudah sangat cukup untuk kombinasi ini."]],
    { cost: 13900000, specs: [["CPU", "AMD Ryzen 5 7600"], ["GPU", "NVIDIA RTX 4060 8 GB"], ["RAM", "16 GB DDR5-5600"], ["Storage", "1 TB NVMe SSD"], ["PSU", "550 W 80+ Bronze"]] }),
  mk("p4", "dewi", "guide", 480, "Review 6 bulan Lenovo ThinkPad T14 Gen 4 Recertified A+ untuk coding & kuliah",
    "Setelah 6 bulan pemakaian harian Docker, VS Code, dan Figma, suhu idle stabil di 44 °C dan keyboard tetap nyaman dipakai maraton. Lolos Smart Bench IoT QC tanpa thermal throttling. #Review #ThinkPadGradeA #LaptopQC",
    67, [["fajar", 410, "Baterainya rata-rata tahan berapa jam untuk compile proyek Node.js?"]],
    { cost: 9800000, specs: [["Device", "Lenovo ThinkPad T14 Gen 4"], ["RAM", "16 GB DDR5-5600"], ["Storage", "512 GB NVMe SSD"], ["Rating", "4.8 / 5"]] }),
  mk("p6", "hendra", "guide", 4300, "Cara mencegah thermal throttling pada lab komputer sekolah",
    "Solusi efektif di lab berisi 36 PC:\n1. Bersihkan filter debu setiap semester.\n2. Lakukan repaste CPU yang usianya di atas 3 tahun.\n3. Jaga suhu ruangan di bawah 28 °C.\n#CBTSetup #ThermalThrottling #LabMaintenance",
    203, [["rizky", 4200, "Repaste memang langkah yang paling sering terlewat sekolah, padahal dampaknya besar."]]),
  mk("p9", "fajar", "qa", 600, "Apakah PSU 350 W cukup untuk Core i5-12400 dengan GTX 1650?",
    "Kami menyiapkan 20 PC kantor dan berencana menambah GPU low-profile di beberapa unit. Perlu naik kapasitas PSU? #PSU #i512400",
    24, [["rizky", 540, "PSU 450 W Bronze memberi ruang efisiensi lebih baik. Cek meteran beban daya di Preset Builder."]]),
];

const TOPIC_GUIDES = [
  { title: "Mencegah Thermal Throttling di Lab Sekolah", q: "thermal" },
  { title: "Panduan Memilih Laptop Refurbished Lolos QC", q: "refurbished" },
  { title: "Menghitung Kapasitas PSU & Bottleneck", q: "psu" },
  { title: "Checklist Jaringan & UPS untuk Lab CBT", q: "cbtsetup" },
];

/* ───────────────────────── Helpers ───────────────────────── */

const idr = (n) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(n);
const num = (n) => new Intl.NumberFormat("id-ID").format(n);
const focusRing = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/60 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas";
const TAG_RE = /#[A-Za-z0-9_]+/g;
const POST_BODY_CHAR_LIMIT = 190;
const POST_BODY_LINE_LIMIT = 3;
const AVATAR_TONES = [
  "bg-accent-subtle text-accent-hover",
  "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  "bg-sky-500/15 text-sky-700 dark:text-sky-300",
  "bg-amber-500/15 text-amber-800 dark:text-amber-300",
];

function getTruncatedPostBody(rawText) {
  const text = typeof rawText === "string" ? rawText.trim() : "";
  if (!text) return { isTruncatable: false, preview: "" };

  const lines = text.split(/\r?\n/);
  const exceedsLines = lines.length > POST_BODY_LINE_LIMIT;
  const exceedsChars = text.length > POST_BODY_CHAR_LIMIT;
  if (!exceedsLines && !exceedsChars) {
    return { isTruncatable: false, preview: text };
  }

  let candidate = exceedsLines
    ? lines.slice(0, POST_BODY_LINE_LIMIT).join("\n")
    : text;

  if (candidate.length > POST_BODY_CHAR_LIMIT) {
    const slice = candidate.slice(0, POST_BODY_CHAR_LIMIT);
    const lastBreak = Math.max(slice.lastIndexOf(" "), slice.lastIndexOf("\n"), slice.lastIndexOf("\t"));
    candidate = lastBreak >= Math.floor(POST_BODY_CHAR_LIMIT * 0.6)
      ? slice.slice(0, lastBreak)
      : slice;
  }

  const cleaned = candidate.replace(/[\s,.;:!?-]+$/u, "").trimEnd();
  if (!cleaned || cleaned.length >= text.length) {
    return { isTruncatable: false, preview: text };
  }

  return {
    isTruncatable: true,
    preview: `${cleaned}…`,
  };
}

function timeAgo(ts, isEnglish = false) {
  const m = Math.floor((Date.now() - ts) / 60000);
  if (m < 1) return isEnglish ? "just now" : "baru saja";
  if (m < 60) return isEnglish ? `${m}m ago` : `${m} mnt lalu`;
  if (m < 1440) return isEnglish ? `${Math.floor(m / 60)}h ago` : `${Math.floor(m / 60)} jam lalu`;
  return isEnglish ? `${Math.floor(m / 1440)}d ago` : `${Math.floor(m / 1440)} hr lalu`;
}

/* ───────────────────────── Small UI pieces ───────────────────────── */

const USERNAME_RE = /^[a-z0-9_]{3,20}$/;
const usernameHref = (username) =>
  typeof username === "string" && USERNAME_RE.test(username.toLowerCase()) ? `/profile/${encodeURIComponent(username.toLowerCase())}` : "";

const COMMUNITY_PROFILE_COLUMNS_VISUAL =
  "id, username, display_name, full_name, avatar_url, banner_url, bio, status_text, accent_color, featured_rig, role, visual_customization";
const COMMUNITY_PROFILE_COLUMNS_SETTINGS =
  "id, username, display_name, full_name, avatar_url, banner_url, bio, status_text, accent_color, featured_rig, role, settings";
const COMMUNITY_PROFILE_BASE_COLUMNS =
  "id, username, display_name, full_name, avatar_url, role";

function isMissingProfileColumn(error) {
  if (!error) return false;
  return (
    error.code === "42703" ||
    error.code === "PGRST204" ||
    /column .* does not exist|could not find .* column .* schema cache/i.test(error.message || "")
  );
}

function seedCommunityProfileStyles(rows) {
  if (!Array.isArray(rows)) return;
  for (const row of rows) {
    if (row?.id) {
      seedProfileVisualStyleCache(
        row.id,
        resolveProfileVisualStyleFromRow(row, { allowLocalFallback: false }),
      );
    }
  }
}

function resolveAuthor(key, { currentUser, profiles }) {
  const seed = key !== "you" ? AUTHORS[key] : undefined;
  if (seed) {
    return {
      ...seed,
      userId: "",
      avatarUrl: "",
      accentColor: null,
      visualStyle: DEFAULT_PROFILE_VISUAL_STYLE,
      href: key === "team" ? "" : usernameHref(key),
      isSelf: false,
    };
  }

  const userId = key === "you" ? currentUser?.id : key;
  const isSelf = key === "you" || (Boolean(userId) && userId === currentUser?.id);
  const profile = userId ? profiles[userId] : undefined;
  const username = profile?.username || (isSelf ? currentUser?.user_metadata?.username : "");
  const avatarUrl = profile?.avatar_url || (isSelf ? currentUser?.user_metadata?.avatar_url : "") || "";
  const visualStyle = profile
    ? resolveProfileVisualStyleFromRow(profile, { allowLocalFallback: isSelf, userId })
    : DEFAULT_PROFILE_VISUAL_STYLE;
  const accentColor = profile?.accent_color || visualStyle.accentColor || null;
  const profileHref = usernameHref(username) || (isUuid(userId) ? `/profile/${encodeURIComponent(userId)}` : "");

  return {
    userId: userId || "",
    name: profile?.display_name || profile?.full_name || username || "Anggota ViciTech",
    role: profile?.role === "admin" ? "team" : "fan",
    avatarUrl,
    accentColor,
    visualStyle,
    href: profileHref,
    isSelf,
  };
}

function Avatar({ author, size = "h-10 w-10" }) {
  const frameSize = size === "h-8 w-8" ? "sm" : "md";
  const innerAvatar = author.avatarUrl ? (
    <img
      src={author.avatarUrl}
      alt=""
      width={40}
      height={40}
      loading="lazy"
      decoding="async"
      className="h-full w-full object-cover"
    />
  ) : author.isSelf ? (
    <span className="grid h-full w-full place-items-center bg-subtle text-primary">
      <User className="h-1/2 w-1/2" />
    </span>
  ) : (
    <span
      className={`grid h-full w-full place-items-center text-sm font-semibold ${AVATAR_TONES[[...author.name].reduce((s, c) => s + c.charCodeAt(0), 0) % AVATAR_TONES.length]}`}
      aria-hidden="true"
    >
      {author.name.split(" ").map((w) => w[0]).slice(0, 2).join("")}
    </span>
  );
  const framedAvatar = (
    <ProfileAvatarFrame
      userId={author.userId}
      visualStyle={author.visualStyle}
      accentColor={author.accentColor}
      allowLocalFallback={Boolean(author.isSelf)}
      size={frameSize}
      sizeClassName={size}
    >
      {innerAvatar}
    </ProfileAvatarFrame>
  );
  return author.href
    ? <Link href={author.href} aria-label={author.isSelf ? "Lihat profil Anda" : `Lihat profil ${author.name}`} className="shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary">{framedAvatar}</Link>
    : framedAvatar;
}

function RoleBadge({ role }) {
  const { t } = useLanguage();
  const r = ROLES[role] || ROLES.fan;
  const label = t.routes.community.roles[role] || r.label;
  return (
    <span className={`inline-flex max-w-full items-center gap-1 rounded-md border px-2 py-0.5 text-xs ${r.cls}`}>
      {r.verified && <CheckCircle2 className="h-3 w-3 shrink-0" />}<span className="truncate">{label}</span>
    </span>
  );
}

function RichText({ text, onTag }) {
  return text.split(/(#[A-Za-z0-9_]+)/g).map((part, i) =>
    /^#[A-Za-z0-9_]+$/.test(part) ? (
      <button key={i} type="button" onClick={() => onTag(part)} className={`mx-0.5 rounded bg-accent-subtle px-1.5 py-0.5 text-[13px] font-medium text-accent-hover hover:bg-accent-primary/15 ${focusRing}`}>{part}</button>
    ) : part
  );
}

/* ───────────────────────── Post creator ───────────────────────── */

function Composer({
  onPublish,
  sectionRef,
  titleInputRef,
  canPublishOfficial,
  isOpen = false,
  onToggleOpen,
  requestedFormat = null,
  viewerAuthor = null,
}) {
  const { t, isEnglish } = useLanguage();
  const com = t.routes.community;
  const [postFormat, setPostFormat] = useState("build");
  const [title, setTitle] = useState("");
  const [cat, setCat] = useState("hardware");
  const [body, setBody] = useState("");
  const [attachedSpecs, setAttachedSpecs] = useState(false);
  const [specDraft, setSpecDraft] = useState({
    cpu: "",
    gpu: "",
    ram: "",
    storage: "",
    psu: "",
    cost: "",
  });
  const [stagedMedia, setStagedMedia] = useState([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [publishStage, setPublishStage] = useState("");
  const fileInputRef = useRef(null);
  const stagedMediaRef = useRef([]);
  stagedMediaRef.current = stagedMedia;

  const isPublishing = Boolean(publishStage);
  const tags = useMemo(() => [...new Set(body.match(TAG_RE) ?? [])], [body]);
  const activeFormatMeta = COMMUNITY_POST_FORMAT_META[postFormat] || COMMUNITY_POST_FORMAT_META.build;

  const handleSelectFormat = useCallback(
    (fmt) => {
      setPostFormat(fmt);
      const targetDefault = COMMUNITY_POST_FORMAT_META[fmt]?.defaultCategory || "guide";
      if (!["gaming", "dev", "creative", "meme", "news"].includes(cat)) {
        setCat(targetDefault);
      }
      if (fmt === "build" && !attachedSpecs) {
        setAttachedSpecs(true);
      }
    },
    [attachedSpecs, cat],
  );

  useEffect(() => {
    if (requestedFormat?.format && COMPOSER_FORMATS.includes(requestedFormat.format)) {
      handleSelectFormat(requestedFormat.format);
    }
  }, [requestedFormat, handleSelectFormat]);

  const handleAppendQuickTag = (tag) => {
    setBody((prev) => {
      if (prev.toLowerCase().includes(tag.toLowerCase())) return prev;
      const trimmed = prev.trimEnd();
      return trimmed ? `${trimmed} ${tag}` : `${tag} `;
    });
  };

  const handleFillSampleSpecs = () => {
    setSpecDraft({
      cpu: "AMD Ryzen 5 7600",
      gpu: "NVIDIA RTX 4060 8 GB",
      ram: "16 GB DDR5-5600",
      storage: "1 TB NVMe SSD",
      psu: "550 W 80+ Bronze",
      cost: "13900000",
    });
  };

  useEffect(() => {
    if (!notice) return undefined;
    const t = setTimeout(() => setNotice(""), 3500);
    return () => clearTimeout(t);
  }, [notice]);

  useEffect(() => {
    return () => {
      stagedMediaRef.current.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    };
  }, []);

  const handleFilesSelected = (event) => {
    const fileList = Array.from(event.target.files || []);
    event.target.value = "";
    if (!fileList.length) return;

    setError("");
    const currentList = [...stagedMedia];

    for (const file of fileList) {
      const validation = validateMediaFile(file);
      if (!validation.ok) {
        setError(validation.error);
        return;
      }

      if (currentList.some((item) => item.mediaType !== validation.mediaType)) {
        setError("Pilih hingga 4 foto ATAU 1 video per postingan (tidak dapat dicampur).");
        return;
      }

      if (validation.mediaType === "video" && currentList.length >= 1) {
        setError("Maksimal 1 video yang dapat dilampirkan dalam satu postingan.");
        return;
      }

      if (validation.mediaType === "image" && currentList.length >= MAX_IMAGE_ATTACHMENTS) {
        setError(`Maksimal ${MAX_IMAGE_ATTACHMENTS} foto dapat dilampirkan dalam satu postingan.`);
        return;
      }

      currentList.push({
        id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
        file,
        previewUrl: URL.createObjectURL(file),
        mediaType: validation.mediaType,
        name: file.name,
        size: file.size,
      });
    }

    setStagedMedia(currentList);
  };

  const removeStagedMedia = (id) => {
    setStagedMedia((current) => {
      const removed = current.find((item) => item.id === id);
      if (removed) URL.revokeObjectURL(removed.previewUrl);
      return current.filter((item) => item.id !== id);
    });
  };

  const publish = async () => {
    if (title.trim().length < 5) return setError(com.composerTitleMinError);
    if (body.trim().length < 10) return setError(com.composerBodyMinError);
    setPublishStage(stagedMedia.length ? "uploading" : "saving");
    setError("");
    try {
      const formatTagMap = {
        build: "#BuildRig",
        help: "#HelpFix",
        review: "#Review",
        discussion: "#DiskusiTech",
      };
      const ensuredFormatTag = formatTagMap[postFormat];
      const mergedTags =
        ensuredFormatTag && !tags.some((tItem) => tItem.toLowerCase() === ensuredFormatTag.toLowerCase())
          ? [...tags, ensuredFormatTag]
          : tags;

      const cleanHardwareSpecs = {};
      if (attachedSpecs) {
        if (specDraft.cpu.trim()) cleanHardwareSpecs.cpu = specDraft.cpu.trim();
        if (specDraft.gpu.trim()) cleanHardwareSpecs.gpu = specDraft.gpu.trim();
        if (specDraft.ram.trim()) cleanHardwareSpecs.ram = specDraft.ram.trim();
        if (specDraft.storage.trim()) cleanHardwareSpecs.storage = specDraft.storage.trim();
        if (specDraft.psu.trim()) cleanHardwareSpecs.psu = specDraft.psu.trim();
        const parsedCost = Number(String(specDraft.cost || "").replace(/[^0-9]/g, ""));
        if (Number.isFinite(parsedCost) && parsedCost > 0) {
          cleanHardwareSpecs.cost = parsedCost;
        }
      }

      const published = await onPublish({
        title: title.trim(),
        body: body.trim(),
        cat,
        tags: mergedTags,
        attachedSpecs,
        hardwareSpecs: Object.keys(cleanHardwareSpecs).length > 0 ? cleanHardwareSpecs : null,
        mediaFiles: stagedMedia,
        onStageChange: setPublishStage,
      });
      if (!published) return;
      stagedMedia.forEach((item) => URL.revokeObjectURL(item.previewUrl));
      setTitle("");
      setBody("");
      setAttachedSpecs(false);
      setSpecDraft({ cpu: "", gpu: "", ram: "", storage: "", psu: "", cost: "" });
      setStagedMedia([]);
      setNotice(com.composerPublishedNotice);
    } catch (publishError) {
      setError(publishError instanceof Error ? publishError.message : "Gagal menerbitkan postingan.");
    } finally {
      setPublishStage("");
    }
  };

  const formatTitlePlaceholderMap = {
    build: isEnglish
      ? "e.g., Ryzen 5 7600 + RTX 4060 1080p SFF build under 14M"
      : "cth. Rakit Ryzen 5 7600 + RTX 4060 hemat daya di bawah 14 jt",
    help: isEnglish
      ? "e.g., PC restarts under GPU load with 450W PSU — help diagnose?"
      : "cth. PC restart saat main game pakai PSU 450W — cek penyebab?",
    review: isEnglish
      ? "e.g., 6-month thermals & battery review: ThinkPad T14 Gen 4 Grade A"
      : "cth. Review suhu & baterai 6 bulan pakai ThinkPad T14 Grade A",
    discussion: com.composerTitlePlaceholder,
  };

  const formatPlaceholderMap = {
    build: isEnglish
      ? "Share your build parts, thermals, FPS or upgrade plan. Tap tags below to categorize faster."
      : "Bagikan rincian rakitan, suhu kerja, FPS atau rencana upgrade. Ketuk tag cepat di bawah agar mudah ditemukan.",
    help: isEnglish
      ? "Describe your device model, symptoms, and steps you already tried (e.g. PSU wattage, beep codes)…"
      : "Jelaskan seri perangkat, gejala kerusakan, PSU/suhu, dan langkah yang sudah dicoba…",
    review: isEnglish
      ? "Share honest pros, cons, thermals, battery/noise after real usage. #Review is tagged automatically."
      : "Bagikan kelebihan, kekurangan, suhu, dan daya tahan setelah pemakaian nyata. Tag #Review ditambahkan otomatis.",
    discussion: com.composerPrompts[cat] || PROMPTS[cat] || PROMPTS.guide,
  };

  const field = `vt-form-control box-border min-h-11 w-full max-w-full min-w-0 rounded-lg border border-default bg-canvas px-3 py-2.5 text-sm text-primary placeholder:text-secondary ${focusRing}`;

  if (!isOpen) {
    return (
      <section
        id="community-composer"
        ref={sectionRef}
        aria-label={com.composerTitle}
        className="box-border w-full max-w-full min-w-0 scroll-mt-24 rounded-2xl border border-default bg-surface p-3 shadow-card sm:p-4"
      >
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
          {viewerAuthor && <Avatar author={viewerAuthor} size="h-10 w-10" />}
          <button
            type="button"
            onClick={() => onToggleOpen?.(true)}
            className={`vt-motion-press min-h-11 min-w-0 flex-1 rounded-full border border-default bg-canvas px-4 py-2 text-left text-xs text-secondary transition-colors hover:border-accent-primary/45 hover:text-primary sm:text-sm ${focusRing}`}
          >
            <span className="block truncate">
              {isEnglish
                ? "Share a rig, benchmark, or hardware question…"
                : "Bagikan rakitan, review, atau kendala hardware…"}
            </span>
          </button>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-default pt-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {["build", "help"].map((quickFmt) => {
              const meta = COMMUNITY_POST_FORMAT_META[quickFmt];
              const QuickIcon = FORMAT_ICONS[quickFmt] || MessageSquare;
              return (
                <button
                  key={quickFmt}
                  type="button"
                  onClick={() => {
                    handleSelectFormat(quickFmt);
                    onToggleOpen?.(true);
                  }}
                  className={`vt-motion-press vt-btn-tactile inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-default bg-canvas px-3 py-1.5 text-xs font-semibold text-primary transition-colors hover:border-accent-primary/45 hover:bg-subtle sm:min-h-9 ${focusRing}`}
                >
                  <QuickIcon className="h-3.5 w-3.5 shrink-0 text-accent-cta" aria-hidden="true" />
                  <span>{isEnglish ? meta.en : meta.id}</span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => onToggleOpen?.(true)}
            className={`vt-motion-press vt-btn-tactile inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-accent-cta px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-accent-cta-hover sm:min-h-9 ${focusRing}`}
          >
            <PenSquare className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{com.createPostBtn}</span>
          </button>
        </div>
      </section>
    );
  }

  return (
    <section
      id="community-composer"
      ref={sectionRef}
      aria-labelledby="composer-title"
      className="box-border w-full max-w-full min-w-0 scroll-mt-24 rounded-[2px] border-2 border-[var(--border-pixel)] bg-surface p-4 shadow-[3px_3px_0px_var(--border-pixel)] sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="composer-title" className="tracking-tight flex min-w-0 items-start gap-2 font-sans text-lg font-bold leading-snug text-primary sm:items-center sm:text-xl">
          <PenSquare className="mt-0.5 h-5 w-5 shrink-0 text-accent-primary sm:mt-0" aria-hidden="true" />
          <span className="min-w-0 break-words">{com.composerTitle}</span>
        </h2>
        <div className="flex items-center gap-2">
          <span className="hidden font-mono text-[11px] font-medium text-secondary sm:inline">
            {isEnglish ? "Select Post Type" : "Pilih Format"}
          </span>
          {onToggleOpen && (
            <button
              type="button"
              onClick={() => onToggleOpen(false)}
              aria-label={isEnglish ? "Collapse post composer" : "Tutup editor postingan"}
              className={`vt-motion-press inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-default bg-canvas text-secondary hover:text-primary sm:min-h-9 sm:min-w-9 ${focusRing}`}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Format Post Selector Chips */}
      <div
        role="radiogroup"
        aria-label={isEnglish ? "Choose post format" : "Pilih format postingan"}
        className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4"
      >
        {COMPOSER_FORMATS.map((fmt) => {
          const meta = COMMUNITY_POST_FORMAT_META[fmt];
          const FormatIcon = FORMAT_ICONS[fmt] || MessageSquare;
          const active = postFormat === fmt;
          return (
            <button
              key={fmt}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => handleSelectFormat(fmt)}
              className={`vt-motion-press inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${focusRing} ${
                active
                  ? "border-accent-primary bg-accent-subtle text-accent-cta shadow-sm"
                  : "border-default bg-canvas text-secondary hover:bg-subtle hover:text-primary"
              }`}
            >
              <FormatIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{isEnglish ? meta.en : meta.id}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-3.5 grid min-w-0 grid-cols-1 gap-3 sm:mt-4 sm:grid-cols-3">
        <div className="min-w-0 sm:col-span-2">
          <label htmlFor="post-title" className="mb-1.5 block text-xs font-medium text-primary sm:text-sm">{com.composerTitleLabel}</label>
          <input ref={titleInputRef} id="post-title" value={title} onChange={(e) => { setTitle(e.target.value); setError(""); }} maxLength={120} placeholder={formatTitlePlaceholderMap[postFormat] || com.composerTitlePlaceholder} className={field} />
        </div>
        <div className="min-w-0">
          <label htmlFor="post-cat" className="mb-1.5 block text-xs font-medium text-primary sm:text-sm">{com.composerCategoryLabel}</label>
          <select id="post-cat" value={cat} onChange={(e) => setCat(e.target.value)} className={field}>
            {[...POSTABLE, ...(canPublishOfficial ? ["news"] : [])].map((k) => <option key={k} value={k}>{com.categories[k] || CATEGORIES[k].label}</option>)}
          </select>
        </div>
      </div>
      <div className="mt-3 min-w-0">
        <label htmlFor="post-body" className="mb-1.5 block text-xs font-medium text-primary sm:text-sm">{com.composerDetailLabel}</label>
        <textarea
          id="post-body"
          rows={3}
          value={body}
          onChange={(e) => { setBody(e.target.value); setError(""); }}
          placeholder={formatPlaceholderMap[postFormat] || com.composerPrompts[cat] || PROMPTS.hardware}
          className={`${field} min-h-[5.5rem] resize-y sm:min-h-[6.75rem]`}
        />
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-secondary">
            <Tag className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span>{isEnglish ? "Quick tags:" : "Tag cepat:"}</span>
          </span>
          {activeFormatMeta.suggestedTags.map((suggestedTag) => {
            const added = body.toLowerCase().includes(suggestedTag.toLowerCase());
            return (
              <button
                key={suggestedTag}
                type="button"
                onClick={() => handleAppendQuickTag(suggestedTag)}
                className={`min-h-8 rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium transition-colors ${focusRing} ${
                  added
                    ? "border-accent-primary/40 bg-accent-subtle text-accent-cta"
                    : "border-default bg-canvas text-secondary hover:border-accent-primary/40 hover:text-primary"
                }`}
              >
                {suggestedTag}
              </button>
            );
          })}
        </div>
        {tags.length > 0 && (
          <p className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-secondary">
            <Tag className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {com.composerTagsDetected}
            {tags.map((tagItem) => <span key={tagItem} className="rounded bg-accent-subtle px-1.5 py-0.5 text-accent-hover">{tagItem}</span>)}
          </p>
        )}
      </div>

      {stagedMedia.length > 0 && (
        <div className="mt-3 space-y-2 rounded-xl border border-default bg-canvas p-3">
          <div className="flex items-center justify-between text-xs font-medium text-secondary">
            <span>
              {stagedMedia[0]?.mediaType === "video"
                ? "Lampiran Video Siap Diunggah"
                : `${stagedMedia.length}/${MAX_IMAGE_ATTACHMENTS} Foto Siap Diunggah`}
            </span>
          </div>
          {stagedMedia[0]?.mediaType === "video" ? (
            <div className="relative overflow-hidden rounded-lg border border-default bg-black">
              <video
                src={stagedMedia[0].previewUrl}
                controls
                muted
                playsInline
                preload="metadata"
                className="max-h-60 w-full object-contain"
              />
              <div className="flex items-center justify-between gap-2 bg-surface px-3 py-2 text-xs text-secondary">
                <span className="truncate font-mono">{stagedMedia[0].name} ({formatMediaFileSize(stagedMedia[0].size)})</span>
                <button
                  type="button"
                  onClick={() => removeStagedMedia(stagedMedia[0].id)}
                  disabled={isPublishing}
                  aria-label="Hapus video lampiran"
                  className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-default text-primary hover:border-status-danger/40 hover:text-status-danger ${focusRing}`}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {stagedMedia.map((item) => (
                <div key={item.id} className="group relative overflow-hidden rounded-lg border border-default bg-surface">
                  <img
                    src={item.previewUrl}
                    alt={item.name}
                    decoding="async"
                    className="aspect-[4/3] w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => removeStagedMedia(item.id)}
                    disabled={isPublishing}
                    aria-label={`Hapus ${item.name}`}
                    className={`absolute right-1.5 top-1.5 inline-flex h-9 w-9 items-center justify-center rounded-full bg-black/80 text-white hover:bg-status-danger ${focusRing}`}
                  >
                    <X className="h-4 w-4" />
                  </button>
                  <p className="truncate px-2 py-1 font-mono text-[10px] text-secondary">
                    {formatMediaFileSize(item.size)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {attachedSpecs && (
        <div className="mt-3 space-y-2.5 rounded-xl border border-default bg-canvas p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-primary">
              <Cpu className="h-4 w-4 text-accent-primary" aria-hidden="true" />
              <span>{isEnglish ? "Attached Setup / Build Specs" : "Lampirkan Spesifikasi Setup / Build"}</span>
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleFillSampleSpecs}
                className={`min-h-9 rounded-lg border border-default bg-surface px-2.5 py-1 text-[11px] font-semibold text-accent-cta hover:bg-subtle ${focusRing}`}
              >
                {isEnglish ? "Fill Example" : "Isi Contoh"}
              </button>
              <button
                type="button"
                aria-label={isEnglish ? "Close spec sheet" : "Hapus spec sheet"}
                onClick={() => setAttachedSpecs(false)}
                className={`inline-flex h-9 w-9 items-center justify-center rounded-lg text-secondary hover:text-primary ${focusRing}`}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input
              type="text"
              value={specDraft.cpu}
              maxLength={80}
              onChange={(e) => setSpecDraft((s) => ({ ...s, cpu: e.target.value }))}
              placeholder="CPU (cth. AMD Ryzen 5 7600)"
              className={`vt-form-control min-h-10 rounded-lg border border-default bg-surface px-2.5 py-1.5 text-xs text-primary ${focusRing}`}
            />
            <input
              type="text"
              value={specDraft.gpu}
              maxLength={80}
              onChange={(e) => setSpecDraft((s) => ({ ...s, gpu: e.target.value }))}
              placeholder="GPU (cth. NVIDIA RTX 4060 8 GB)"
              className={`vt-form-control min-h-10 rounded-lg border border-default bg-surface px-2.5 py-1.5 text-xs text-primary ${focusRing}`}
            />
            <input
              type="text"
              value={specDraft.ram}
              maxLength={80}
              onChange={(e) => setSpecDraft((s) => ({ ...s, ram: e.target.value }))}
              placeholder="RAM (cth. 16 GB DDR5-5600)"
              className={`vt-form-control min-h-10 rounded-lg border border-default bg-surface px-2.5 py-1.5 text-xs text-primary ${focusRing}`}
            />
            <input
              type="text"
              value={specDraft.storage}
              maxLength={80}
              onChange={(e) => setSpecDraft((s) => ({ ...s, storage: e.target.value }))}
              placeholder="Storage (cth. 1 TB NVMe SSD)"
              className={`vt-form-control min-h-10 rounded-lg border border-default bg-surface px-2.5 py-1.5 text-xs text-primary ${focusRing}`}
            />
            <input
              type="text"
              value={specDraft.psu}
              maxLength={80}
              onChange={(e) => setSpecDraft((s) => ({ ...s, psu: e.target.value }))}
              placeholder="PSU (cth. 550 W 80+ Bronze)"
              className={`vt-form-control min-h-10 rounded-lg border border-default bg-surface px-2.5 py-1.5 text-xs text-primary ${focusRing}`}
            />
            <input
              type="text"
              inputMode="numeric"
              value={specDraft.cost}
              maxLength={24}
              onChange={(e) => setSpecDraft((s) => ({ ...s, cost: e.target.value }))}
              placeholder={isEnglish ? "Est. Total (Rp, optional)" : "Est. Harga Total (Rp, opsional)"}
              className={`vt-form-control min-h-10 rounded-lg border border-default bg-surface px-2.5 py-1.5 font-mono text-xs text-primary ${focusRing}`}
            />
          </div>
          {(() => {
            const previewRows = [
              ["CPU", specDraft.cpu.trim()],
              ["GPU", specDraft.gpu.trim()],
              ["RAM", specDraft.ram.trim()],
              ["Storage", specDraft.storage.trim()],
              ["PSU", specDraft.psu.trim()],
            ].filter(([, val]) => Boolean(val));
            const parsedPreviewCost = Number(String(specDraft.cost || "").replace(/[^0-9]/g, ""));
            const hasPreviewCost = Number.isFinite(parsedPreviewCost) && parsedPreviewCost > 0;
            if (previewRows.length === 0 && !hasPreviewCost) return null;
            return (
              <div className="rounded-lg border border-default bg-surface px-3 py-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-default pb-1.5">
                  <span className="font-semibold text-primary">
                    {isEnglish ? "Spec Card Preview" : "Pratinjau Kartu Spek"}
                  </span>
                  {hasPreviewCost && (
                    <span className="font-mono font-semibold tabular-nums text-status-live">
                      {idr(parsedPreviewCost)}
                    </span>
                  )}
                </div>
                {previewRows.length > 0 && (
                  <p className="mt-1.5 truncate font-mono text-[11px] text-secondary">
                    {previewRows.map(([k, v]) => `${k}: ${v}`).join(" · ")}
                  </p>
                )}
              </div>
            );
          })()}
        </div>
      )}

      <div className="mt-3.5 flex flex-col gap-2.5 sm:mt-4 sm:flex-row sm:flex-wrap sm:items-center">
        <input
          ref={fileInputRef}
          type="file"
          accept={MEDIA_ACCEPT_ATTRIBUTE}
          multiple
          onChange={handleFilesSelected}
          className="sr-only"
          aria-label={com.composerMediaBtn}
        />
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isPublishing}
            className={`inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-default bg-canvas px-3.5 py-2 text-xs font-medium text-primary transition hover:border-accent-primary/50 hover:text-accent-hover disabled:cursor-not-allowed disabled:opacity-50 sm:flex-initial sm:text-sm ${focusRing}`}
          >
            <ImageIcon className="h-4 w-4 shrink-0 text-accent-primary" aria-hidden="true" />
            <Video className="h-4 w-4 shrink-0 text-accent-primary" aria-hidden="true" />
            <span>{com.composerMediaBtn}</span>
          </button>

          {(cat === "hardware" || postFormat === "build" || postFormat === "review") && (
            <button
              type="button"
              onClick={() => setAttachedSpecs((v) => !v)}
              disabled={isPublishing}
              className={`inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border px-3.5 py-2 text-xs transition sm:flex-initial sm:text-sm ${focusRing} ${
                attachedSpecs
                  ? "border-accent-primary bg-accent-subtle font-medium text-accent-hover"
                  : "border-default bg-canvas text-secondary hover:text-primary"
              }`}
            >
              <Cpu className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{attachedSpecs ? com.composerAttachedSpecs : com.composerAttachSpecs}</span>
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => void publish()}
          disabled={isPublishing}
          className={`vt-motion-press inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-accent-primary px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60 sm:ml-auto sm:w-auto sm:rounded-full ${focusRing}`}
        >
          {isPublishing ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Send className="h-4 w-4" aria-hidden="true" />}
          <span>
            {publishStage === "uploading"
              ? com.composerUploading
              : publishStage === "saving"
                ? com.composerSaving
                : com.composerPublishBtn}
          </span>
        </button>
      </div>
      <p className="mt-2.5 break-words text-[11px] leading-relaxed text-secondary">
        {com.composerAttachmentHint}
      </p>
      <div aria-live="polite">
        {error && (
          <p role="alert" className="mt-3 flex items-start gap-2 rounded-xl border border-status-danger/30 bg-red-50 p-3 text-sm text-status-danger">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </p>
        )}
        {notice && <p className="mt-3 flex items-center gap-2 text-sm text-status-live"><CheckCircle2 className="h-4 w-4" /> {notice}</p>}
      </div>
    </section>
  );
}

/* ───────────────────────── Post card ───────────────────────── */

const PostCard = memo(function PostCard({
  post,
  onLike,
  onComment,
  onTag,
  resolve,
  onOpenMedia,
  bookmarked = false,
  onBookmark,
  isSolved = false,
  reactions = EMPTY_POST_REACTIONS,
  onReact,
}) {
  const router = useRouter();
  const { t, isEnglish } = useLanguage();
  const com = t.routes.community;
  const postHref = resolveCommunityPostHref(post.id);
  const [open, setOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [mediaUnavailable, setMediaUnavailable] = useState(false);
  const [draft, setDraft] = useState("");
  const [selectedGif, setSelectedGif] = useState(null);
  const [submittingComment, setSubmittingComment] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [gifOpen, setGifOpen] = useState(false);
  const [shareNote, setShareNote] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const commentInputRef = useRef(null);
  const commentEmojiTriggerRef = useRef(null);
  const commentGifTriggerRef = useRef(null);
  const menuRef = useRef(null);
  const commentSelectionRef = useRef({ start: 0, end: 0 });

  useEffect(() => {
    if (!menuOpen) return undefined;
    const handleOutside = (event) => {
      if (menuRef.current && event.target instanceof Node && !menuRef.current.contains(event.target)) {
        setMenuOpen(false);
      }
    };
    const handleEsc = (event) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [menuOpen]);
  const canSubmitComment = (draft.trim().length > 0 || Boolean(selectedGif)) && !submittingComment;
  const author = resolve(post.by);
  const cat = CATEGORIES[post.cat] || CATEGORIES.guide;
  const CatIcon = cat.icon;
  const authorProfile = author.href;
  const mediaUrls = Array.isArray(post.mediaUrls) ? post.mediaUrls : [];
  const isVideoPost =
    post.mediaType === "video" || mediaUrls.some((url) => /\.(mp4|webm)(\?|$)/i.test(url));
  const postFormat = resolveCommunityPostFormat(post);
  const formatMeta = COMMUNITY_POST_FORMAT_META[postFormat] || COMMUNITY_POST_FORMAT_META.discussion;
  const FormatIcon = FORMAT_ICONS[postFormat] || MessageSquare;
  const canLoadInToolkit = Array.isArray(post.specs) && hasLoadableToolkitSpecs(post.specs);
  const toolkitHref = canLoadInToolkit
    ? buildToolkitUrlFromPost({
        id: post.id,
        title: post.title,
        specs: post.specs,
        cost: post.cost ?? null,
      })
    : null;
  const extraTags = (post.tags || []).filter((tag) => !post.body.includes(tag));
  const { isTruncatable, preview: truncatedBody } = useMemo(
    () => getTruncatedPostBody(post.body),
    [post.body],
  );
  const displayedBody = isTruncatable && !isExpanded ? truncatedBody : post.body;
  const bodyId = `post-body-${post.id}`;
  const inlineReplyPlaceholder =
    postFormat === "build"
      ? isEnglish
        ? "Comment on airflow, GPU headroom, or value…"
        : "Komentari airflow, headroom GPU, atau value…"
      : postFormat === "help"
        ? isEnglish
          ? "Share a fix, PSU tip, or diagnostic step…"
          : "Bagikan solusi, saran PSU, atau langkah cek…"
        : postFormat === "review"
          ? isEnglish
            ? "Ask about battery life, thermals, or QC wear…"
            : "Tanya daya tahan baterai, suhu, atau kondisi unit…"
          : com.replyPlaceholder;

  useEffect(() => {
    if (!shareNote) return;
    const t = setTimeout(() => setShareNote(""), 2200);
    return () => clearTimeout(t);
  }, [shareNote]);

  const share = async () => {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const postUrl = `${origin}${postHref}`;
    const text = post.specs
      ? `${post.title}\n${post.specs.map(([k, v]) => `${k}: ${v}`).join("\n")}${post.cost ? `\nTotal: ${idr(post.cost)}` : ""}\n${postUrl}`
      : `${post.title}\n${postUrl}`;
    try {
      await navigator.clipboard.writeText(text);
      setShareNote(isEnglish ? "Link copied to clipboard" : "Tautan disalin ke papan klip");
    } catch {
      setShareNote(isEnglish ? "Copy unavailable in this browser" : "Fitur salin tidak tersedia di browser ini");
    }
  };

  const handleCardClick = (event) => {
    if (event.defaultPrevented) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const selection = typeof window !== "undefined" ? window.getSelection()?.toString() : "";
    if (selection && selection.trim().length > 0) return;
    const target = event.target;
    if (
      target instanceof Element &&
      target.closest("a, button, input, textarea, select, video, audio, label, [role='button'], [role='dialog'], [role='menu'], [role='menuitem']")
    ) {
      return;
    }
    router.push(postHref);
  };

  const submitComment = async (e) => {
    e.preventDefault();
    if (!canSubmitComment) return;
    setSubmittingComment(true);
    try {
      const ok = await onComment(post.id, {
        text: draft.trim(),
        gifUrl: selectedGif?.url || null,
      });
      if (ok) {
        setDraft("");
        setSelectedGif(null);
        setEmojiOpen(false);
        setGifOpen(false);
        commentSelectionRef.current = { start: 0, end: 0 };
      }
    } finally {
      setSubmittingComment(false);
    }
  };

  const syncCommentSelection = (target) => {
    if (!target) return;
    commentSelectionRef.current = {
      start: typeof target.selectionStart === "number" ? target.selectionStart : draft.length,
      end: typeof target.selectionEnd === "number" ? target.selectionEnd : draft.length,
    };
  };

  const handleInsertCommentEmoji = (emoji) => {
    const inputEl = commentInputRef.current;
    const rawStart =
      inputEl && document.activeElement === inputEl
        ? inputEl.selectionStart
        : commentSelectionRef.current.start;
    const rawEnd =
      inputEl && document.activeElement === inputEl
        ? inputEl.selectionEnd
        : commentSelectionRef.current.end;

    const { nextValue, nextCursor } = insertTextAtCursor({
      value: draft,
      selectionStart: rawStart,
      selectionEnd: rawEnd,
      insertText: emoji,
      maxLength: 1000,
    });
    commentSelectionRef.current = { start: nextCursor, end: nextCursor };
    setDraft(nextValue);

    if (
      inputEl &&
      typeof window !== "undefined" &&
      !window.matchMedia("(max-width: 767px)").matches
    ) {
      window.requestAnimationFrame(() => {
        inputEl.focus();
        inputEl.setSelectionRange(nextCursor, nextCursor);
      });
    }
  };

  const [reportOpen, setReportOpen] = useState(false);
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [reportDone, setReportDone] = useState("");
  const isOfficialAnnouncement = post.cat === "news";

  const handleReportPost = async (reason) => {
    if (reportSubmitting) return;
    setReportSubmitting(true);
    try {
      if (isSupabaseAuthConfigured) {
        const supabase = getSupabaseBrowserClient();
        await supabase.from("user_feedback").insert({
          category: "Lainnya",
          rating: 3,
          page_module: "Moderasi Komunitas (/community)",
          message: `[LAPORAN KONTEN KOMUNITAS] Postingan "${post.title}" (ID: ${post.id}) dilaporkan dengan alasan: ${reason}.`,
        });
      }
      setReportDone(`Laporan (${reason}) telah dikirim ke tim moderasi ViciTech.`);
      setReportOpen(false);
    } catch {
      setReportDone("Laporan dicatat. Anda juga dapat melaporkannya melalui /feedback.");
      setReportOpen(false);
    } finally {
      setReportSubmitting(false);
    }
  };

  const action = `vt-motion-press inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors sm:min-h-10 sm:px-3 sm:text-sm ${focusRing}`;
  return (
    <article
      onClick={handleCardClick}
      style={
        author.accentColor && !isOfficialAnnouncement
          ? { borderTopWidth: "3px", borderTopColor: author.accentColor }
          : undefined
      }
      className={`vt-card-lift box-border w-full max-w-full min-w-0 cursor-pointer overflow-visible rounded-2xl border bg-surface p-4 shadow-sm transition-colors hover:border-strong sm:p-5 ${
        isOfficialAnnouncement
          ? "border-accent-primary/40 border-l-4 border-l-accent-primary"
          : "border-default"
      }`}
    >
      <header className="flex flex-wrap items-start justify-between gap-2 sm:flex-nowrap sm:gap-3">
        <div className="flex min-w-0 flex-1 items-start gap-2.5 sm:gap-3">
          <Avatar author={author} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              {authorProfile
                ? <Link href={authorProfile} className="break-words font-semibold text-primary hover:text-accent-hover">{author.name}</Link>
                : <span className="break-words font-semibold text-primary">{author.name}</span>}
              <RoleBadge role={author.role} />
              <ProfileIdentityBadges
                visualStyle={author.visualStyle}
                accentColor={author.accentColor}
                compact
              />
              {post.isLfg && (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-600/30 bg-emerald-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                  <Gamepad2 className="h-3 w-3" aria-hidden="true" />
                  LFG
                </span>
              )}
            </div>
            <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-secondary">
              <span>{timeAgo(post.createdAt, isEnglish)}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                <CatIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span className="truncate">{com.categories[post.cat] || cat.label}</span>
              </span>
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-1.5 sm:shrink-0">
          <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide ${formatMeta.badgeClass}`}>
            <FormatIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span>{isEnglish ? formatMeta.en : formatMeta.id}</span>
          </span>
          {isSolved && (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>{isEnglish ? "Solved" : "Terjawab"}</span>
            </span>
          )}
        </div>
      </header>

      <h3 className="tracking-tight mt-3 break-words font-sans text-base font-bold leading-snug text-primary sm:mt-4 sm:text-lg">
        <Link
          href={postHref}
          className={`block rounded transition-colors hover:text-accent-primary ${focusRing}`}
        >
          {post.title}
        </Link>
      </h3>
      <p
        id={bodyId}
        className={`mt-2.5 max-w-[68ch] min-w-0 break-words whitespace-pre-line text-sm leading-relaxed text-secondary ${
          isTruncatable && !isExpanded ? "line-clamp-3" : ""
        }`}
      >
        <RichText text={displayedBody} onTag={onTag} />
      </p>
      {isTruncatable && (
        <button
          type="button"
          aria-expanded={isExpanded}
          aria-controls={bodyId}
          onClick={() => setIsExpanded((prev) => !prev)}
          className={`${communityStyles.readMoreToggle} vt-motion-press mt-2.5 inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-lg border px-3 py-2 text-left text-xs font-semibold sm:min-h-9 sm:py-1.5 sm:text-sm ${focusRing}`}
        >
          <span>{isExpanded ? com.showLessBtn : com.readMoreBtn}</span>
          {isExpanded ? (
            <ChevronUp className={`${communityStyles.readMoreIcon} h-4 w-4 shrink-0`} aria-hidden="true" />
          ) : (
            <ChevronDown className={`${communityStyles.readMoreIcon} h-4 w-4 shrink-0`} aria-hidden="true" />
          )}
        </button>
      )}

      {post.isLfg && post.lfgDetails && (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/15 px-3 py-2 text-xs text-primary">
          <Gamepad2 className="h-4 w-4 text-status-live" aria-hidden="true" />
          <span className="font-semibold">Mabar LFG{post.lfgDetails.game ? ` · ${post.lfgDetails.game}` : ""}</span>
          {post.lfgDetails.rank && <span>· Rank: {post.lfgDetails.rank}</span>}
          {post.lfgDetails.slots_needed && <span>· Sisa {post.lfgDetails.slots_needed} slot</span>}
          {authorProfile && (
            <Link href={authorProfile} className="ml-auto font-semibold text-accent-cta hover:underline">
              Hubungi Host
            </Link>
          )}
        </div>
      )}

      {extraTags.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {extraTags.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => onTag(tag)}
              className={`rounded bg-accent-subtle px-2 py-0.5 text-xs font-medium text-accent-hover hover:bg-accent-primary/15 ${focusRing}`}
            >
              {tag}
            </button>
          ))}
        </div>
      )}

      {(mediaUrls.length > 0 || post.mediaType) && (mediaUnavailable || mediaUrls.length === 0 ? (
        <div role="status" className="vt-grid-bg mt-3 flex aspect-video flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-default bg-canvas px-4 text-center text-xs text-secondary">
          <ImageIcon className="h-7 w-7 text-secondary/80" strokeWidth={1.5} aria-hidden="true" />
          <span>
            {isEnglish
              ? "Media preview unavailable. Post content remains readable."
              : "Pratinjau media tidak tersedia. Isi postingan tetap dapat dibaca."}
          </span>
        </div>
      ) : (
        isVideoPost ? (
          <div className="mt-3 aspect-video w-full overflow-hidden rounded-lg border border-default bg-black">
            <video
              src={mediaUrls[0]}
              controls
              playsInline
              preload="metadata"
              onError={() => setMediaUnavailable(true)}
              className="h-full w-full object-contain"
            />
          </div>
        ) : mediaUrls.length === 1 ? (
          <button
            type="button"
            onClick={() => onOpenMedia?.(mediaUrls, 0, post.title)}
            aria-label={isEnglish ? `Zoom image from ${post.title}` : `Perbesar gambar dari ${post.title}`}
            className={`group mt-3 block aspect-video w-full overflow-hidden rounded-lg border border-default bg-canvas ${focusRing}`}
          >
            <img
              src={mediaUrls[0]}
              alt={post.title}
              width={800}
              height={450}
              loading="lazy"
              decoding="async"
              onError={() => setMediaUnavailable(true)}
              className="vt-media-zoom h-full w-full object-cover transition-opacity hover:opacity-95"
            />
          </button>
        ) : (
          <div className="mt-3 grid grid-cols-2 gap-2">
            {mediaUrls.map((url, idx) => (
              <button
                key={`${url}-${idx}`}
                type="button"
                onClick={() => onOpenMedia?.(mediaUrls, idx, post.title)}
                aria-label={
                  isEnglish
                    ? `Zoom image ${idx + 1} from ${post.title}`
                    : `Perbesar gambar ${idx + 1} dari ${post.title}`
                }
                className={`group overflow-hidden rounded-lg border border-default bg-canvas ${focusRing}`}
              >
                <img
                  src={url}
                  alt={`${post.title} (${idx + 1})`}
                  width={480}
                  height={270}
                  loading="lazy"
                  decoding="async"
                  onError={() => setMediaUnavailable(true)}
                  className="vt-media-zoom aspect-video w-full object-cover transition-opacity hover:opacity-95"
                />
              </button>
            ))}
          </div>
        )
      ))}

      {post.attachment && (
        <p className="mt-3 inline-flex max-w-full items-center gap-2 break-all rounded-lg border border-default bg-canvas px-3 py-1.5 text-xs text-secondary"><ImageIcon className="h-3.5 w-3.5 shrink-0" /> {post.attachment}</p>
      )}

      {post.specs && (
        <div className="mt-3 min-w-0 overflow-hidden rounded-lg border border-default bg-canvas">
          <div className="flex items-center justify-between gap-2 border-b border-default px-3 py-2 text-xs text-secondary">
            <p className="flex items-center gap-1.5">
              <Cpu className="h-3.5 w-3.5 shrink-0 text-accent-primary" aria-hidden="true" />
              <span>{com.specsHeader}</span>
            </p>
            {post.specs.length > 4 && (
              <Link
                href={postHref}
                className="font-mono text-[11px] font-semibold tabular-nums text-accent-cta hover:underline"
              >
                +{post.specs.length - 4} {isEnglish ? "more" : "lainnya"}
              </Link>
            )}
          </div>
          <dl className="grid gap-x-6 px-3 py-2 text-sm sm:grid-cols-2">
            {post.specs.slice(0, 4).map(([k, v]) => (
              <div key={k} className="flex min-w-0 justify-between gap-3 py-1"><dt className="min-w-0 break-words text-secondary">{k}</dt><dd className="min-w-0 break-words text-right font-mono text-xs text-primary sm:text-sm">{v}</dd></div>
            ))}
          </dl>
          {post.cost && (
            <div className="flex items-center justify-between gap-2 border-t border-default px-3 py-2 text-xs sm:text-sm">
              <span className="text-secondary">{com.specsTotalLabel}</span>
              <span className="font-mono font-semibold tabular-nums text-status-live">{idr(post.cost)}</span>
            </div>
          )}
        </div>
      )}

      {onReact && (
        <div
          aria-label={isEnglish ? "Quick build reactions" : "Reaksi cepat"}
          className="mt-3 flex flex-wrap items-center gap-1.5"
        >
          {COMMUNITY_POST_REACTIONS.map((reaction) => {
            const count = reactions?.counts?.[reaction.id] ?? 0;
            const active = Array.isArray(reactions?.viewerReactions)
              ? reactions.viewerReactions.includes(reaction.id)
              : false;
            return (
              <button
                key={reaction.id}
                type="button"
                aria-pressed={active}
                onClick={() => onReact(post.id, reaction.id)}
                className={`vt-motion-press inline-flex min-h-11 items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors sm:min-h-8 ${focusRing} ${
                  active
                    ? "border-accent-primary/40 bg-accent-subtle text-accent-cta font-semibold"
                    : "border-default bg-canvas text-secondary hover:border-strong hover:text-primary"
                }`}
              >
                <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>{isEnglish ? reaction.enLabel : reaction.idLabel}</span>
                {count > 0 && (
                  <span className="font-mono text-[10px] tabular-nums opacity-85">{count}</span>
                )}
              </button>
            );
          })}
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-default pt-3">
        <button type="button" aria-pressed={post.liked} onClick={() => onLike(post.id)} className={`${action} ${post.liked ? "bg-accent-subtle text-accent-hover" : "text-secondary hover:bg-subtle hover:text-primary"}`}>
          <ThumbsUp key={post.liked ? "liked" : "idle"} className={`h-4 w-4 ${post.liked ? "vt-motion-pop" : ""}`} fill={post.liked ? "currentColor" : "none"} aria-hidden="true" /> <span key={post.likes} className="vt-motion-pop font-mono tabular-nums">{post.likes}</span>
          <span className="sr-only">{post.liked ? (isEnglish ? "like, liked" : "suka, Anda menyukai postingan ini") : (isEnglish ? "like" : "suka")}</span>
        </button>

        <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className={`${action} ${open ? "bg-subtle text-primary" : "text-secondary hover:bg-subtle hover:text-primary"}`}>
          <MessageSquare className="h-4 w-4" aria-hidden="true" /> <span className="font-mono tabular-nums">{post.comments.length}</span>
          <span className="hidden sm:inline">{isEnglish ? "Reply" : "Balas"}</span>
        </button>

        <button
          type="button"
          aria-pressed={bookmarked}
          aria-label={
            bookmarked
              ? isEnglish
                ? `Remove bookmark for ${post.title}`
                : `Hapus simpanan ${post.title}`
              : isEnglish
                ? `Bookmark ${post.title}`
                : `Simpan ${post.title}`
          }
          onClick={() => onBookmark?.(post.id)}
          className={`${action} ${bookmarked ? "bg-accent-subtle text-accent-hover" : "text-secondary hover:bg-subtle hover:text-primary"}`}
        >
          <Bookmark className="h-4 w-4" fill={bookmarked ? "currentColor" : "none"} aria-hidden="true" />
          <span className="hidden sm:inline">{bookmarked ? (isEnglish ? "Saved" : "Disimpan") : (isEnglish ? "Save" : "Simpan")}</span>
        </button>

        <div className="ml-auto flex items-center gap-1.5">
          {toolkitHref && (
            <Link
              href={toolkitHref}
              className={`vt-btn-tactile inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-accent-primary/35 bg-accent-subtle px-3 py-1.5 text-xs font-semibold text-accent-cta hover:bg-accent-primary/15 sm:min-h-10 ${focusRing}`}
            >
              <Sliders className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{isEnglish ? "Test in Toolkit" : "Uji di Toolkit"}</span>
            </Link>
          )}

          <div ref={menuRef} className="relative">
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              aria-label={isEnglish ? `More actions for ${post.title}` : `Opsi lainnya untuk ${post.title}`}
              onClick={() => setMenuOpen((v) => !v)}
              className={`vt-motion-press inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-default bg-canvas text-secondary transition-colors hover:border-strong hover:text-primary sm:min-h-10 sm:min-w-10 ${focusRing}`}
            >
              <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
            </button>

            {menuOpen && (
              <div
                role="menu"
                className="vt-panel-enter absolute bottom-full right-0 z-30 mb-1.5 min-w-[11.5rem] rounded-xl border border-default bg-surface p-1.5 shadow-floating"
              >
                <Link
                  href={postHref}
                  role="menuitem"
                  onClick={() => setMenuOpen(false)}
                  className={`flex min-h-11 items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-primary hover:bg-subtle ${focusRing}`}
                >
                  <ArrowUpRight className="h-3.5 w-3.5 text-accent-cta" aria-hidden="true" />
                  <span>{isEnglish ? "Open Detail" : "Buka Detail"}</span>
                </Link>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    void share();
                    setMenuOpen(false);
                  }}
                  className={`flex min-h-11 w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-primary hover:bg-subtle ${focusRing}`}
                >
                  <Share2 className="h-3.5 w-3.5 text-accent-cta" aria-hidden="true" />
                  <span>{isEnglish ? "Copy Link" : "Salin Tautan"}</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setReportOpen((v) => !v);
                    setMenuOpen(false);
                  }}
                  className={`flex min-h-11 w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-rose-700 hover:bg-rose-500/15 dark:text-rose-300 ${focusRing}`}
                >
                  <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{com.reportBtn}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {reportOpen && (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/30 bg-rose-500/15 px-3.5 py-2.5 text-xs">
          <span className="font-semibold text-rose-800 dark:text-rose-200">{com.reportPrompt}</span>
          <div className="flex flex-wrap gap-1.5">
            {(isEnglish
              ? ["Spam / Scam", "Personal Data (UU PDP)", "Inappropriate Content"]
              : ["Spam / Penipuan", "Data Pribadi (UU PDP)", "Konten Tidak Pantas"]
            ).map((reason) => (
              <button
                key={reason}
                type="button"
                disabled={reportSubmitting}
                onClick={() => void handleReportPost(reason)}
                className="min-h-9 rounded-full border border-rose-500/35 bg-surface px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-500/20 disabled:opacity-50 dark:text-rose-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/60"
              >
                {reason}
              </button>
            ))}
          </div>
        </div>
      )}

      {reportDone && (
        <p role="status" className="mt-2 text-xs font-medium text-emerald-700 dark:text-emerald-300">
          {reportDone}
        </p>
      )}
      <p role="status" className="min-h-0 text-right text-xs text-status-live">{shareNote}</p>

      {open && (
        <div className="mt-2 min-w-0 space-y-3 rounded-lg border border-default bg-canvas p-3">
          {post.comments.length === 0 && <p className="text-sm text-secondary">{com.noComments}</p>}
          {post.comments.map((c) => {
            const commenter = resolve(c.by);
            const { text: commentText, gifUrl: commentGifUrl } = parseCommentBody(c.text, c.gifUrl);
            const { replyToName, cleanText } = parseReplyCommentMeta(commentText);
            return (
              <div key={c.id} className="flex min-w-0 gap-2.5">
                <Avatar author={commenter} size="h-8 w-8" />
                <div className="min-w-0 flex-1">
                  {replyToName && (
                    <p className="mb-0.5 inline-flex items-center gap-1 font-mono text-[11px] font-medium text-accent-cta">
                      <CornerDownRight className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span>{isEnglish ? `Replying to ${replyToName}` : `Membalas ${replyToName}`}</span>
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                    {commenter.href
                      ? <Link href={commenter.href} className="font-medium text-primary hover:text-accent-hover">{commenter.name}</Link>
                      : <span className="font-medium text-primary">{commenter.name}</span>}
                    <ProfileIdentityBadges
                      visualStyle={commenter.visualStyle}
                      accentColor={commenter.accentColor}
                      compact
                    />
                    <span className="text-xs text-secondary">{com.roles[commenter.role] || com.roles.member} · {timeAgo(c.createdAt, isEnglish)}</span>
                  </div>
                  {cleanText ? (
                    <p className="break-words whitespace-pre-line text-sm text-secondary">{cleanText}</p>
                  ) : null}
                  {commentGifUrl ? (
                    <CommentGifDisplay src={commentGifUrl} alt={cleanText || "GIF komentar"} />
                  ) : null}
                </div>
              </div>
            );
          })}
          {selectedGif && (
            <div className="flex min-w-0 items-center gap-3 rounded-xl border border-default bg-surface p-2">
              <img
                src={selectedGif.url}
                alt={selectedGif.title}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                className="h-14 w-20 shrink-0 rounded-lg border border-default bg-subtle object-cover"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-primary">{selectedGif.title}</p>
                <p className="text-[11px] text-secondary">GIF siap dikirim bersama komentar</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedGif(null)}
                aria-label="Hapus GIF terpilih"
                className={`grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-default text-secondary transition-colors hover:border-red-200 hover:bg-red-50 hover:text-status-danger ${focusRing}`}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}
          <form onSubmit={submitComment} className="relative flex w-full max-w-full min-w-0 items-center gap-1.5 sm:gap-2">
            <ChatMediaPicker
              isOpen={emojiOpen}
              onClose={() => setEmojiOpen(false)}
              onSelectEmoji={handleInsertCommentEmoji}
              enabledTabs={["emoji"]}
              restoreFocusTo={commentEmojiTriggerRef}
              align="left"
            />
            <CommunityGifPicker
              isOpen={gifOpen}
              onClose={() => setGifOpen(false)}
              onSelectGif={(gif) => {
                setSelectedGif(gif);
                setGifOpen(false);
              }}
              triggerRef={commentGifTriggerRef}
              disabled={submittingComment}
            />
            <button
              ref={commentEmojiTriggerRef}
              type="button"
              onClick={() => {
                setGifOpen(false);
                setEmojiOpen((current) => !current);
              }}
              aria-expanded={emojiOpen}
              aria-haspopup="dialog"
              aria-label="Sisipkan emoji ke balasan"
              className={`grid h-11 w-10 shrink-0 place-items-center rounded-lg border transition active:scale-[0.95] sm:w-11 ${focusRing} ${
                emojiOpen
                  ? "border-accent-primary bg-accent-subtle text-accent-hover"
                  : "border-default bg-surface text-secondary hover:border-accent-primary/50 hover:text-primary"
              }`}
            >
              <Smile className="h-4 w-4" strokeWidth={1.75} />
            </button>
            <button
              ref={commentGifTriggerRef}
              type="button"
              disabled={submittingComment}
              onClick={() => {
                setEmojiOpen(false);
                setGifOpen((current) => !current);
              }}
              aria-expanded={gifOpen}
              aria-haspopup="dialog"
              aria-label="Pilih GIF untuk komentar"
              className={`inline-flex h-11 shrink-0 items-center justify-center rounded-lg border px-2 font-mono text-[11px] font-bold tracking-wider transition active:scale-[0.95] sm:px-2.5 ${focusRing} ${
                gifOpen
                  ? "border-accent-primary bg-accent-subtle text-accent-hover"
                  : "border-default bg-surface text-secondary hover:border-accent-primary/50 hover:text-primary"
              }`}
            >
              GIF
            </button>
            <label htmlFor={`reply-${post.id}`} className="sr-only">{inlineReplyPlaceholder}</label>
            <input
              ref={commentInputRef}
              id={`reply-${post.id}`}
              value={draft}
              disabled={submittingComment}
              onChange={(e) => {
                setDraft(e.target.value);
                syncCommentSelection(e.currentTarget);
              }}
              onClick={(e) => syncCommentSelection(e.currentTarget)}
              onKeyUp={(e) => syncCommentSelection(e.currentTarget)}
              onSelect={(e) => syncCommentSelection(e.currentTarget)}
              placeholder={inlineReplyPlaceholder}
              className={`box-border min-h-11 w-full min-w-0 flex-1 rounded-lg border border-default bg-surface px-3 py-2 text-sm text-primary placeholder:text-secondary ${focusRing}`}
            />
            <button
              type="submit"
              disabled={!canSubmitComment}
              aria-label={com.replySendAria}
              className={`grid h-11 w-11 shrink-0 place-items-center rounded-full bg-accent-primary text-white hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-40 ${focusRing}`}
            >
              {submittingComment ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            </button>
          </form>
        </div>
      )}
    </article>
  );
});

function buildMemberMessageHref(member) {
  if (!member) return "/messages";
  const cleanUsername = typeof member.username === "string" ? member.username.trim().toLowerCase() : "";
  if (cleanUsername && USERNAME_RE.test(cleanUsername)) {
    return `/messages?to=${encodeURIComponent(cleanUsername)}`;
  }
  if (isUuid(member.id)) {
    return `/messages?peer=${encodeURIComponent(member.id)}`;
  }
  return "/messages";
}

function normalizeProfileMember(row, currentUserId = "") {
  const rawUsername = typeof row?.username === "string" ? row.username.trim().toLowerCase() : "";
  const fullName =
    row?.full_name?.trim() ||
    row?.display_name?.trim() ||
    (rawUsername ? `@${rawUsername}` : "Anggota ViciTech");
  const roleKey =
    row?.role === "admin" || row?.role === "team"
      ? "team"
      : ROLES[row?.role]
        ? row.role
        : "fan";
  const isSelf = Boolean(currentUserId && row?.id === currentUserId);
  const visualStyle = resolveProfileVisualStyleFromRow(row, {
    allowLocalFallback: isSelf,
    userId: row?.id || "",
  });
  return {
    id: row?.id || rawUsername || fullName,
    authorKey: row?.id || rawUsername || fullName,
    name: fullName,
    username: rawUsername,
    role: roleKey,
    avatarUrl: row?.avatar_url || "",
    accentColor: row?.accent_color || visualStyle.accentColor || null,
    visualStyle,
    bio: typeof row?.bio === "string" ? row.bio.trim() : "",
    statusText: typeof row?.status_text === "string" ? row.status_text.trim() : "",
    featuredRig: typeof row?.featured_rig === "string" ? row.featured_rig.trim() : "",
    href: usernameHref(rawUsername) || (isUuid(row?.id) ? `/profile/${encodeURIComponent(row.id)}` : ""),
    messageHref: buildMemberMessageHref({ id: row?.id, username: rawUsername }),
    isSelf,
  };
}

const SAMPLE_DIRECTORY_SEEDS = {
  rizky: {
    status_text: "Bench QC & SFF thermal tuning",
    featured_rig: "Ryzen 7 7700X · RTX 4070 Super",
  },
  dewi: {
    status_text: "Docker & ThinkPad Grade A QC",
    featured_rig: "ThinkPad T14 Gen 4 · 16 GB DDR5",
  },
  hendra: {
    status_text: "Maintaining 36-PC CBT school lab",
    featured_rig: "Lab CBT Rig · Core i5-12400",
  },
  sari: {
    status_text: "Networking & lab imaging",
    featured_rig: "MicroServer Proxmox · 64 GB ECC",
  },
  bagas: {
    status_text: "1080p esports & clean cable builds",
    featured_rig: "Ryzen 5 7600 · RTX 4060 8 GB",
  },
  nadia: {
    status_text: "Color-calibrated 4K editing rig",
    featured_rig: "Ryzen 7 7800X3D · 32 GB DDR5",
  },
  fajar: {
    status_text: "IT procurement & office PC rollout",
    featured_rig: "Office Fleet · i5-12400 / GTX 1650",
  },
};

const SAMPLE_DIRECTORY_MEMBERS = Object.entries(AUTHORS)
  .filter(([key]) => key !== "you" && key !== "team")
  .map(([key, info]) =>
    normalizeProfileMember({
      id: key,
      username: key,
      full_name: info.name,
      display_name: info.name,
      role: info.role,
      ...(SAMPLE_DIRECTORY_SEEDS[key] || {}),
    }),
  );

function MemberSearchCard({ member, postCount = 0, primaryRig = "", onViewPosts }) {
  const { t, isEnglish } = useLanguage();
  const com = t.routes.community;
  const resolvedRig = member.featuredRig || primaryRig;
  const summaryLine = member.bio || member.statusText;
  return (
    <article
      style={
        member.accentColor
          ? { borderLeftWidth: "3px", borderLeftColor: member.accentColor }
          : undefined
      }
      className="vt-card-lift box-border flex w-full max-w-full min-w-0 flex-col justify-between gap-2.5 rounded-xl border border-default bg-surface px-3 py-2.5 shadow-card sm:flex-row sm:items-center sm:gap-3 sm:px-3.5"
    >
      <div className="flex min-w-0 flex-1 items-start gap-2.5 sm:items-center">
        <Avatar
          author={{
            userId: member.id,
            name: member.name,
            avatarUrl: member.avatarUrl,
            accentColor: member.accentColor,
            visualStyle: member.visualStyle,
            href: member.href,
            isSelf: member.isSelf,
          }}
          size="h-10 w-10"
        />
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
            {member.href ? (
              <Link
                href={member.href}
                className="truncate text-sm font-semibold text-primary hover:text-accent-primary"
              >
                {member.name}
              </Link>
            ) : (
              <span className="truncate text-sm font-semibold text-primary">{member.name}</span>
            )}
            <RoleBadge role={member.role} />
            <ProfileIdentityBadges
              visualStyle={member.visualStyle}
              accentColor={member.accentColor}
              compact
            />
            {member.isSelf && (
              <span className="rounded-md border border-default bg-canvas px-1.5 py-0.5 text-[10px] font-medium text-secondary">
                {isEnglish ? "You" : "Anda"}
              </span>
            )}
          </div>

          <div className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-secondary">
            {member.username && (
              <span className="shrink-0 font-mono text-secondary">@{member.username}</span>
            )}
            {postCount > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => onViewPosts(member)}
                  className="shrink-0 font-medium tabular-nums text-secondary underline-offset-2 hover:text-accent-cta hover:underline"
                >
                  {postCount} {com.sidebarPostsUnit}
                </button>
              </>
            )}
            {resolvedRig && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex min-w-0 max-w-full items-center gap-1 font-mono text-primary">
                  <Cpu className="h-3 w-3 shrink-0 text-accent-cta" aria-hidden="true" />
                  <span className="truncate">{resolvedRig}</span>
                </span>
              </>
            )}
          </div>

          {summaryLine && (
            <p className="mt-0.5 line-clamp-1 text-xs text-secondary">{summaryLine}</p>
          )}
        </div>
      </div>

      <div className="flex w-full items-center gap-2 sm:w-auto sm:shrink-0">
        {member.href && (
          <Link
            href={member.href}
            className={`vt-motion-press vt-btn-tactile inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg border border-default bg-canvas px-3 py-1.5 text-xs font-semibold text-primary transition-colors hover:border-strong hover:bg-subtle sm:min-h-9 sm:flex-initial ${focusRing}`}
          >
            <User className="h-3.5 w-3.5 text-secondary" aria-hidden="true" />
            <span>{com.memberProfile}</span>
          </Link>
        )}

        {!member.isSelf && (
          <Link
            href={member.messageHref}
            className={`vt-motion-press vt-btn-tactile inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg bg-accent-primary px-3 py-1.5 text-xs font-semibold text-white shadow-card transition-colors hover:bg-accent-hover sm:min-h-9 sm:flex-initial ${focusRing}`}
          >
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{com.memberSendDm}</span>
          </Link>
        )}
      </div>
    </article>
  );
}

/* ───────────────────────── Sidebar ───────────────────────── */

function Sidebar({ topTags, contributors, onTag, onGuide, resolve }) {
  const { t } = useLanguage();
  const com = t.routes.community;
  return (
    <aside className="w-full max-w-full min-w-0 space-y-3 sm:space-y-4 lg:sticky lg:top-24 lg:self-start" aria-label="Sorotan komunitas">
      <section className="box-border w-full max-w-full min-w-0 rounded-xl border border-default bg-surface p-4 shadow-sm sm:p-5">
        <h2 className="tracking-tight flex items-center gap-2 font-sans text-base font-bold text-primary">
          <Award className="h-5 w-5 shrink-0 text-status-live" aria-hidden="true" />
          <span>{com.sidebarContributors}</span>
        </h2>
        {contributors.length > 0 ? (
          <ol className="mt-3 space-y-3">
            {contributors.map(([key, postCount, likeTotal], i) => {
              const author = resolve(key);
              return (
                <li key={key} className="flex min-w-0 items-center gap-3">
                  <span className={`w-5 shrink-0 text-center font-mono text-sm font-semibold tabular-nums ${i === 0 ? "text-status-live" : "text-secondary"}`}>{i + 1}</span>
                  <Avatar author={author} size="h-9 w-9" />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1 truncate text-sm font-medium text-primary">
                      {author.href
                        ? <Link href={author.href} className="truncate hover:text-accent-hover">{author.name}</Link>
                        : <span className="truncate">{author.name}</span>}
                      {i === 0 && <Award className="h-3.5 w-3.5 shrink-0 text-status-live" aria-label="Kontributor teraktif" />}
                    </p>
                    <p className="truncate text-xs text-secondary">{com.roles[author.role] || com.roles.member}</p>
                  </div>
                  <div className="shrink-0 text-right font-mono text-xs tabular-nums">
                    <p className="font-medium text-accent-cta">{num(likeTotal)} {com.sidebarLikesUnit}</p>
                    <p className="text-secondary">{postCount} {com.sidebarPostsUnit}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="mt-3 text-xs text-secondary">{com.sidebarNoContributors}</p>
        )}
      </section>

      <section className="box-border w-full max-w-full min-w-0 rounded-xl border border-default bg-surface p-4 shadow-sm sm:p-5">
        <h2 className="tracking-tight flex items-center gap-2 font-sans text-base font-bold text-primary">
          <BookOpen className="h-5 w-5 shrink-0 text-accent-primary" aria-hidden="true" />
          <span>{com.sidebarGuides}</span>
        </h2>
        <ul className="mt-3 divide-y divide-default">
          {TOPIC_GUIDES.map((g) => (
            <li key={g.title}>
              <button type="button" onClick={() => onGuide(g.q)} className={`min-h-11 w-full py-2.5 text-left text-sm text-primary hover:text-accent-hover ${focusRing}`}>
                {g.title}
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="box-border w-full max-w-full min-w-0 rounded-xl border border-default bg-surface p-4 shadow-sm sm:p-5">
        <h2 className="tracking-tight flex items-center gap-2 font-sans text-base font-bold text-primary">
          <Tag className="h-5 w-5 shrink-0 text-accent-primary" aria-hidden="true" />
          <span>{com.sidebarTopTags}</span>
        </h2>
        {topTags.length > 0 ? (
          <div className="mt-3 flex flex-wrap gap-2">
            {topTags.map(([tag, count]) => (
              <button key={tag} type="button" onClick={() => onTag(tag)} className={`min-h-9 rounded-md border border-default bg-canvas px-2.5 py-1 text-xs text-primary hover:border-accent-primary/40 hover:text-accent-hover ${focusRing}`}>
                {tag} <span className="font-mono tabular-nums text-secondary">{count}</span>
              </button>
            ))}
          </div>
        ) : (
          <p className="mt-3 text-xs text-secondary">{com.sidebarNoTags}</p>
        )}
      </section>
    </aside>
  );
}

/* ───────────────────────── Page ───────────────────────── */

function useCurrentUser() {
  const [currentUser, setCurrentUser] = useState(null);
  useEffect(() => {
    if (!isSupabaseAuthConfigured) return undefined;
    let supabase;
    try {
      supabase = getSupabaseBrowserClient();
    } catch {
      return undefined;
    }
    let isActive = true;
    void supabase.auth.getUser().then(({ data }) => {
      if (isActive) setCurrentUser(data?.user ?? null);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (isActive) setCurrentUser(session?.user ?? null);
    });
    return () => {
      isActive = false;
      listener.subscription.unsubscribe();
    };
  }, []);
  return [currentUser, setCurrentUser];
}

const FEED_PAGE_SIZE = 6;
const SUPABASE_FETCH_STEP = 24;

export default function CommunityHub() {
  const { t, isEnglish } = useLanguage();
  const com = t.routes.community;
  const [posts, setPosts] = useState([]);
  const [isLoadingPosts, setIsLoadingPosts] = useState(true);
  const [isSampleFallback, setIsSampleFallback] = useState(false);
  const [formatFilter, setFormatFilter] = useState("all");
  const [sortBy, setSortBy] = useState("latest");
  const [category, setCategory] = useState("all");
  const [searchMode, setSearchMode] = useState("posts");
  const [authorFilter, setAuthorFilter] = useState(null);
  const [query, setQuery] = useState("");
  const debouncedQuery = useDebouncedValue(query, 300);
  const [userResults, setUserResults] = useState([]);
  const [isSearchingUsers, setIsSearchingUsers] = useState(false);
  const [userSearchError, setUserSearchError] = useState("");
  const [visibleLimit, setVisibleLimit] = useState(FEED_PAGE_SIZE);
  const [dbFetchLimit, setDbFetchLimit] = useState(SUPABASE_FETCH_STEP);
  const [publishError, setPublishError] = useState("");
  const [currentUser, setCurrentUser] = useCurrentUser();
  const [profiles, setProfiles] = useState({});
  const profilesRef = useRef(profiles);
  profilesRef.current = profiles;
  const userSearchReqIdRef = useRef(0);
  const [lightbox, setLightbox] = useState(null);
  const [bookmarkedIds, setBookmarkedIds] = useState(() => new Set());
  const [threadSignalsMap, setThreadSignalsMap] = useState(() => ({}));
  const [postReactionsMap, setPostReactionsMap] = useState(() => ({}));
  const requestedProfiles = useRef(new Set());
  const likingIdsRef = useRef(new Set());
  const composerSectionRef = useRef(null);
  const composerTitleInputRef = useRef(null);
  const feedSectionRef = useRef(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [requestedFormat, setRequestedFormat] = useState(null);

  useEffect(() => {
    const syncBookmarks = () => setBookmarkedIds(loadCommunityBookmarks());
    syncBookmarks();
    const handleStorage = (event) => {
      if (event.key === COMMUNITY_BOOKMARKS_STORAGE_KEY) syncBookmarks();
    };
    window.addEventListener(COMMUNITY_BOOKMARKS_UPDATED_EVENT, syncBookmarks);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener(COMMUNITY_BOOKMARKS_UPDATED_EVENT, syncBookmarks);
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  useEffect(() => {
    const syncSignals = () => setThreadSignalsMap(loadAllThreadSignals());
    const syncReactions = () => setPostReactionsMap(loadAllPostReactions());
    syncSignals();
    syncReactions();
    const handleStorage = (event) => {
      if (event.key === COMMUNITY_THREAD_SIGNALS_STORAGE_KEY) syncSignals();
      if (event.key === COMMUNITY_POST_REACTIONS_STORAGE_KEY) syncReactions();
    };
    window.addEventListener(COMMUNITY_THREAD_SIGNALS_UPDATED_EVENT, syncSignals);
    window.addEventListener(COMMUNITY_POST_REACTIONS_UPDATED_EVENT, syncReactions);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener(COMMUNITY_THREAD_SIGNALS_UPDATED_EVENT, syncSignals);
      window.removeEventListener(COMMUNITY_POST_REACTIONS_UPDATED_EVENT, syncReactions);
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  const handleTogglePostReaction = useCallback((postId, reactionId) => {
    const next = togglePostReaction(postId, reactionId);
    setPostReactionsMap((prev) => ({
      ...prev,
      [postId]: next,
    }));
  }, []);

  const handleToggleBookmark = useCallback((postId) => {
    const res = toggleCommunityBookmark(postId);
    setBookmarkedIds(new Set(res.all));
  }, []);

  useEffect(() => {
    setVisibleLimit(FEED_PAGE_SIZE);
  }, [category, formatFilter, sortBy, debouncedQuery, authorFilter]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const qParam = params.get("q");
    const formatParam = params.get("format");
    const catParam = params.get("cat");
    const sortParam = params.get("sort");
    if (qParam && qParam.trim()) {
      setSearchMode("posts");
      setQuery(qParam.trim());
    }
    if (formatParam && FORMAT_ORDER.includes(formatParam)) {
      setFormatFilter(formatParam);
    }
    if (catParam && CAT_ORDER.includes(catParam)) {
      setCategory(catParam);
    }
    if (sortParam && ["latest", "discussed", "with_specs", "top"].includes(sortParam)) {
      setSortBy(sortParam);
    }
  }, []);

  // Pencarian pengguna dari tabel profiles di Supabase dengan debounce 300ms
  useEffect(() => {
    if (searchMode !== "users") {
      setIsSearchingUsers(false);
      setUserSearchError("");
      return undefined;
    }

    const rawKeyword = debouncedQuery.trim().replace(/^@/, "");
    const safeKeyword = rawKeyword.replace(/[%_,()]/g, " ").trim();

    const getKnownLocalMembers = () => {
      const merged = [
        ...Object.values(profilesRef.current || {}).map((row) =>
          normalizeProfileMember(row, currentUser?.id),
        ),
        ...SAMPLE_DIRECTORY_MEMBERS,
      ];
      const seen = new Set();
      return merged.filter((item) => {
        const key = String(item.username || item.id || item.name || "").toLowerCase();
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    };

    const filterLocalMembers = (list) => {
      if (!safeKeyword) return list.slice(0, 8);
      const q = safeKeyword.toLowerCase();
      return list
        .filter(
          (m) =>
            m.name.toLowerCase().includes(q) ||
            m.username.toLowerCase().includes(q) ||
            (ROLES[m.role]?.label || "").toLowerCase().includes(q),
        )
        .slice(0, 10);
    };

    if (!isSupabaseAuthConfigured) {
      setUserResults(filterLocalMembers(getKnownLocalMembers()));
      setIsSearchingUsers(false);
      return undefined;
    }

    let supabase;
    try {
      supabase = getSupabaseBrowserClient();
    } catch {
      setUserResults(filterLocalMembers(getKnownLocalMembers()));
      setIsSearchingUsers(false);
      return undefined;
    }

    const requestId = ++userSearchReqIdRef.current;

    // Jika input kosong, tampilkan daftar anggota awal (limit 8) secara instan sambil menyegarkan dari Supabase
    if (!safeKeyword) {
      const initialLocal = filterLocalMembers(getKnownLocalMembers());
      if (initialLocal.length > 0) {
        setUserResults(initialLocal);
      }
    }

    const runUserSearch = async () => {
      setIsSearchingUsers(true);
      setUserSearchError("");
      try {
        const buildSearchQuery = (columns) => {
          let req = supabase
            .from("profiles")
            .select(columns)
            .limit(safeKeyword ? 10 : 8);
          if (safeKeyword) {
            req = req.or(
              `full_name.ilike.%${safeKeyword}%,username.ilike.%${safeKeyword}%,display_name.ilike.%${safeKeyword}%`,
            );
          }
          return req;
        };

        let { data, error } = await buildSearchQuery(COMMUNITY_PROFILE_COLUMNS_VISUAL);
        if (error && isMissingProfileColumn(error)) {
          const settingsRes = await buildSearchQuery(COMMUNITY_PROFILE_COLUMNS_SETTINGS);
          data = settingsRes.data;
          error = settingsRes.error;
        }
        if (error && isMissingProfileColumn(error)) {
          const fallbackRes = await buildSearchQuery(COMMUNITY_PROFILE_BASE_COLUMNS);
          data = fallbackRes.data;
          error = fallbackRes.error;
        }
        if (requestId !== userSearchReqIdRef.current) return;

        if (error) {
          setUserSearchError("Menampilkan direktori anggota lokal karena pencarian server sedang terkendala.");
          setUserResults(filterLocalMembers(getKnownLocalMembers()));
          return;
        }

        const rows = Array.isArray(data) ? data : [];
        seedCommunityProfileStyles(rows);
        const remoteMembers = rows.map((row) =>
          normalizeProfileMember(row, currentUser?.id),
        );

        if (rows.length > 0) {
          setProfiles((current) => {
            const next = { ...current };
            for (const row of rows) {
              if (row?.id) {
                next[row.id] = row;
              }
            }
            return next;
          });
          setUserResults(remoteMembers.slice(0, safeKeyword ? 10 : 8));
        } else if (!safeKeyword || isSampleFallback) {
          setUserResults(filterLocalMembers(getKnownLocalMembers()));
        } else {
          setUserResults([]);
        }
      } catch {
        if (requestId !== userSearchReqIdRef.current) return;
        setUserResults(filterLocalMembers(getKnownLocalMembers()));
      } finally {
        if (requestId === userSearchReqIdRef.current) {
          setIsSearchingUsers(false);
        }
      }
    };

    void runUserSearch();
    return undefined;
  }, [searchMode, debouncedQuery, currentUser?.id, isSampleFallback]);

  const loadProfiles = useCallback(async (supabase, userIds) => {
    const ids = [...new Set(userIds)].filter((id) => id && isUuid(id) && !requestedProfiles.current.has(id));
    if (!ids.length) return;
    ids.forEach((id) => requestedProfiles.current.add(id));
    let { data, error } = await supabase
      .from("profiles")
      .select(COMMUNITY_PROFILE_COLUMNS_VISUAL)
      .in("id", ids);
    if (error && isMissingProfileColumn(error)) {
      const settingsRes = await supabase
        .from("profiles")
        .select(COMMUNITY_PROFILE_COLUMNS_SETTINGS)
        .in("id", ids);
      data = settingsRes.data;
      error = settingsRes.error;
    }
    if (error && isMissingProfileColumn(error)) {
      const fallbackRes = await supabase
        .from("profiles")
        .select(COMMUNITY_PROFILE_BASE_COLUMNS)
        .in("id", ids);
      data = fallbackRes.data;
      error = fallbackRes.error;
    }
    if (error || !data) {
      ids.forEach((id) => requestedProfiles.current.delete(id));
      return;
    }
    seedCommunityProfileStyles(data);
    setProfiles((current) => ({ ...current, ...Object.fromEntries(data.map((p) => [p.id, p])) }));
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const handleStyleUpdated = (event) => {
      if (!(event instanceof CustomEvent) || !event.detail || typeof event.detail !== "object") return;
      const targetUserId = typeof event.detail.userId === "string" ? event.detail.userId.trim() : "";
      if (!targetUserId || !event.detail.style) return;
      setProfiles((current) => {
        const existing = current[targetUserId];
        if (!existing) return current;
        return {
          ...current,
          [targetUserId]: {
            ...existing,
            accent_color: event.detail.style.accentColor || existing.accent_color,
            visual_customization: event.detail.style,
          },
        };
      });
    };
    window.addEventListener(PROFILE_STYLE_UPDATED_EVENT, handleStyleUpdated);
    return () => window.removeEventListener(PROFILE_STYLE_UPDATED_EVENT, handleStyleUpdated);
  }, []);

  const resolve = useMemo(() => (key) => resolveAuthor(key, { currentUser, profiles }), [currentUser, profiles]);
  const canPublishOfficial = hasAdminRole(
    profiles[currentUser?.id]?.role,
    currentUser?.app_metadata?.role,
  );

  useEffect(() => {
    if (!currentUser?.id || !isSupabaseAuthConfigured) return;
    try {
      void loadProfiles(getSupabaseBrowserClient(), [currentUser.id]);
    } catch {
      /* feed tetap berjalan tanpa link profil */
    }
  }, [currentUser?.id, loadProfiles]);

  // Muat feed postingan, komentar persisten, dan status like user dari Supabase
  useEffect(() => {
    if (!isSupabaseAuthConfigured) {
      setPosts(FALLBACK_SAMPLE_POSTS);
      setIsSampleFallback(true);
      setIsLoadingPosts(false);
      return undefined;
    }

    let supabase;
    try {
      supabase = getSupabaseBrowserClient();
    } catch (clientError) {
      setPublishError(clientError instanceof Error ? clientError.message : "Feed komunitas sedang tidak tersedia.");
      setPosts(FALLBACK_SAMPLE_POSTS);
      setIsSampleFallback(true);
      setIsLoadingPosts(false);
      return undefined;
    }

    let isActive = true;
    const loadPosts = async () => {
      setIsLoadingPosts(true);
      const { data, error } = await supabase
        .from("community_posts")
        .select("id, user_id, title, content, category, tags, is_lfg, lfg_details, media_urls, media_type, hardware_specs, likes_count, created_at")
        .order("created_at", { ascending: false })
        .range(0, dbFetchLimit - 1);

      if (!isActive) return;

      if (error) {
        setPublishError(`Gagal memuat postingan komunitas: ${error.message}`);
        setPosts(FALLBACK_SAMPLE_POSTS);
        setIsSampleFallback(true);
        setIsLoadingPosts(false);
        return;
      }

      if (!data || data.length === 0) {
        setPosts(FALLBACK_SAMPLE_POSTS);
        setIsSampleFallback(true);
        setIsLoadingPosts(false);
        return;
      }

      setIsSampleFallback(false);
      const persistedPosts = data.map(mapDatabasePost);
      const postIds = persistedPosts.map((p) => p.id).filter(isUuid);
      const authorIds = data.map((row) => row.user_id);

      let commentsByPost = new Map();
      let likedSet = new Set();

      if (postIds.length > 0) {
        let [commentsRes, likesRes] = await Promise.all([
          supabase
            .from("community_comments")
            .select("id, post_id, user_id, content, gif_url, created_at")
            .in("post_id", postIds)
            .order("created_at", { ascending: true }),
          currentUser?.id
            ? supabase
                .from("community_post_likes")
                .select("post_id")
                .eq("user_id", currentUser.id)
                .in("post_id", postIds)
            : Promise.resolve({ data: [], error: null }),
        ]);

        if (
          commentsRes.error &&
          (commentsRes.error.code === "42703" ||
            commentsRes.error.code === "PGRST204" ||
            /gif_url/i.test(commentsRes.error.message || ""))
        ) {
          commentsRes = await supabase
            .from("community_comments")
            .select("id, post_id, user_id, content, created_at")
            .in("post_id", postIds)
            .order("created_at", { ascending: true });
        }

        if (!isActive) return;

        if (!commentsRes.error && Array.isArray(commentsRes.data)) {
          commentsByPost = new Map();
          for (const row of commentsRes.data) {
            authorIds.push(row.user_id);
            const parsedComment = parseCommentBody(row.content, row.gif_url);
            const list = commentsByPost.get(row.post_id) || [];
            list.push({
              id: row.id,
              by: row.user_id,
              text: parsedComment.text,
              gifUrl: parsedComment.gifUrl,
              createdAt: new Date(row.created_at).getTime(),
            });
            commentsByPost.set(row.post_id, list);
          }
        }

        if (!likesRes.error && Array.isArray(likesRes.data)) {
          likedSet = new Set(likesRes.data.map((row) => row.post_id));
        }
      }

      void loadProfiles(supabase, authorIds);
      setPosts(
        persistedPosts.map((post) => ({
          ...post,
          liked: likedSet.has(post.id),
          comments: commentsByPost.get(post.id) || [],
        })),
      );
      setIsLoadingPosts(false);
    };

    void loadPosts();
    return () => {
      isActive = false;
    };
  }, [loadProfiles, dbFetchLimit, currentUser?.id]);

  useEffect(() => {
    if (!isSupabaseAuthConfigured) return undefined;
    let supabase;
    try {
      supabase = getSupabaseBrowserClient();
    } catch {
      return undefined;
    }

    const channel = supabase
      .channel("community-posts-feed")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "community_posts" }, ({ new: row }) => {
        if (!row?.id || !row?.title || !row?.content) return;
        const post = mapDatabasePost(row);
        void loadProfiles(supabase, [row.user_id]);
        setIsSampleFallback(false);
        setPosts((current) => {
          const filtered = current.filter((existing) => isUuid(existing.id) && existing.id !== post.id);
          return [post, ...filtered];
        });
      })
      .subscribe((status) => {
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          setPublishError("Pembaruan realtime komunitas terputus. Muat ulang halaman untuk menyegarkan feed.");
        }
      });

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [loadProfiles]);

  const counts = useMemo(
    () => Object.fromEntries(CAT_ORDER.map((k) => [k, k === "all" ? posts.length : posts.filter((p) => p.cat === k).length])),
    [posts],
  );

  const formatCounts = useMemo(
    () =>
      Object.fromEntries(
        FORMAT_ORDER.map((key) => {
          if (key === "all") return [key, posts.length];
          if (key === "saved") return [key, posts.filter((p) => bookmarkedIds.has(p.id)).length];
          return [key, posts.filter((p) => resolveCommunityPostFormat(p) === key).length];
        }),
      ),
    [posts, bookmarkedIds],
  );

  const postCountByAuthor = useMemo(() => {
    const countsMap = new Map();
    for (const p of posts) {
      if (!p.by) continue;
      countsMap.set(p.by, (countsMap.get(p.by) || 0) + 1);
      const authorMeta = resolve(p.by);
      if (authorMeta?.name) {
        const lowerName = authorMeta.name.toLowerCase();
        countsMap.set(lowerName, (countsMap.get(lowerName) || 0) + 1);
      }
    }
    return countsMap;
  }, [posts, resolve]);

  const rigByAuthor = useMemo(() => {
    const map = new Map();
    for (const p of posts) {
      if (!p.by || !Array.isArray(p.specs) || p.specs.length === 0) continue;
      const summary = p.specs
        .slice(0, 2)
        .map(([, val]) => val)
        .filter(Boolean)
        .join(" · ");
      if (!summary) continue;
      if (!map.has(p.by)) map.set(p.by, summary);
      const authorMeta = resolve(p.by);
      if (authorMeta?.name && !map.has(authorMeta.name.toLowerCase())) {
        map.set(authorMeta.name.toLowerCase(), summary);
      }
    }
    return map;
  }, [posts, resolve]);

  const spotlight = useMemo(
    () => computeCommunitySpotlight(posts, threadSignalsMap),
    [posts, threadSignalsMap],
  );

  const withSpecsCount = useMemo(
    () => posts.filter((p) => Array.isArray(p.specs) && p.specs.length > 0).length,
    [posts],
  );

  const hasActiveFilters =
    formatFilter !== "all" ||
    category !== "all" ||
    sortBy !== "latest" ||
    Boolean(authorFilter) ||
    (searchMode === "posts" && query.trim().length > 0);

  const visible = useMemo(() => {
    const q = searchMode === "posts" ? debouncedQuery.trim().toLowerCase().replace(/^#/, "") : "";
    return posts
      .filter((p) => {
        if (formatFilter === "all") return true;
        if (formatFilter === "saved") return bookmarkedIds.has(p.id);
        return resolveCommunityPostFormat(p) === formatFilter;
      })
      .filter((p) => category === "all" || p.cat === category)
      .filter((p) => {
        if (!authorFilter) return true;
        const postAuthor = resolve(p.by);
        const matchesId = Boolean(authorFilter.id && p.by === authorFilter.id);
        const matchesUsername = Boolean(
          authorFilter.username &&
            (String(p.by).toLowerCase() === authorFilter.username.toLowerCase() ||
              postAuthor.href === `/profile/${encodeURIComponent(authorFilter.username.toLowerCase())}`),
        );
        const matchesName = Boolean(
          authorFilter.name &&
            postAuthor.name.toLowerCase() === authorFilter.name.toLowerCase(),
        );
        return matchesId || matchesUsername || matchesName;
      })
      .filter((p) => {
        if (!q) return true;
        const hay = `${p.title} ${p.body} ${(p.tags ?? []).join(" ")} ${resolve(p.by).name} ${(CATEGORIES[p.cat] || CATEGORIES.guide).label} ${(p.specs ?? []).flat().join(" ")}`.toLowerCase();
        return hay.includes(q);
      })
      .sort((a, b) => {
        if (sortBy === "top") {
          return (b.likes - a.likes) || (b.createdAt - a.createdAt);
        }
        if (sortBy === "discussed") {
          return (
            ((b.comments?.length ?? 0) - (a.comments?.length ?? 0)) ||
            (b.likes - a.likes) ||
            (b.createdAt - a.createdAt)
          );
        }
        if (sortBy === "with_specs") {
          const aSpecs = Array.isArray(a.specs) ? a.specs.length : 0;
          const bSpecs = Array.isArray(b.specs) ? b.specs.length : 0;
          const aHas = aSpecs > 0 ? 1 : 0;
          const bHas = bSpecs > 0 ? 1 : 0;
          return (bHas - aHas) || (bSpecs - aSpecs) || (b.createdAt - a.createdAt);
        }
        return b.createdAt - a.createdAt;
      });
  }, [posts, category, formatFilter, sortBy, bookmarkedIds, debouncedQuery, resolve, searchMode, authorFilter]);

  const paginatedPosts = useMemo(
    () => visible.slice(0, visibleLimit),
    [visible, visibleLimit],
  );

  const topTags = useMemo(() => {
    const tally = {};
    posts.forEach((p) => {
      const merged = new Set([...(p.body.match(TAG_RE) ?? []), ...(p.tags ?? [])]);
      merged.forEach((t) => { tally[t] = (tally[t] || 0) + 1; });
    });
    return Object.entries(tally).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 8);
  }, [posts]);

  const activeContributors = useMemo(() => {
    const stats = new Map();
    for (const post of posts) {
      if (!post.by) continue;
      const cur = stats.get(post.by) || { count: 0, likes: 0 };
      cur.count += 1;
      cur.likes += Number(post.likes) || 0;
      stats.set(post.by, cur);
    }
    return [...stats.entries()]
      .sort((a, b) => b[1].likes - a[1].likes || b[1].count - a[1].count)
      .slice(0, 5)
      .map(([key, stat]) => [key, stat.count, stat.likes]);
  }, [posts]);

  const patch = useCallback((id, fn) => setPosts((list) => list.map((p) => (p.id === id ? fn(p) : p))), []);

  const like = useCallback(async (id) => {
    setPublishError("");
    if (!isUuid(id)) {
      patch(id, (p) => ({ ...p, liked: !p.liked, likes: p.likes + (p.liked ? -1 : 1) }));
      return;
    }

    if (!currentUser?.id) {
      setPublishError("Silakan masuk ke akun Anda terlebih dahulu untuk menyukai postingan.");
      return;
    }
    if (likingIdsRef.current.has(id)) return;

    const targetPost = posts.find((p) => p.id === id);
    if (!targetPost) return;
    const nextLiked = !targetPost.liked;

    likingIdsRef.current.add(id);
    patch(id, (p) => ({
      ...p,
      liked: nextLiked,
      likes: Math.max(0, p.likes + (nextLiked ? 1 : -1)),
    }));

    try {
      const supabase = getSupabaseBrowserClient();
      if (nextLiked) {
        const { error } = await supabase
          .from("community_post_likes")
          .insert({ post_id: id, user_id: currentUser.id });
        if (error && error.code !== "23505") throw error;
      } else {
        const { error } = await supabase
          .from("community_post_likes")
          .delete()
          .eq("post_id", id)
          .eq("user_id", currentUser.id);
        if (error) throw error;
      }
    } catch (likeError) {
      patch(id, (p) => ({
        ...p,
        liked: !nextLiked,
        likes: Math.max(0, p.likes + (nextLiked ? -1 : 1)),
      }));
      const msg = likeError instanceof Error ? likeError.message : "Gagal menyimpan tanda suka.";
      setPublishError(`Gagal menyimpan tanda suka: ${msg}`);
    } finally {
      likingIdsRef.current.delete(id);
    }
  }, [currentUser?.id, patch, posts]);

  const addComment = useCallback(async (id, payload) => {
    setPublishError("");
    const rawText = typeof payload === "string" ? payload : (payload?.text ?? "");
    const rawGifUrl = typeof payload === "string" ? null : (payload?.gifUrl ?? null);
    const cleanText = sanitizeUserText(rawText, 1000);
    const cleanGifUrl = sanitizeCommentGifUrl(rawGifUrl);
    if (!cleanText && !cleanGifUrl) return false;

    if (!isUuid(id)) {
      patch(id, (p) => ({
        ...p,
        comments: [
          ...p.comments,
          {
            id: `${id}-c${p.comments.length + 1}`,
            by: currentUser?.id ?? "you",
            text: cleanText,
            gifUrl: cleanGifUrl,
            createdAt: Date.now(),
          },
        ],
      }));
      return true;
    }

    if (!currentUser?.id) {
      setPublishError("Silakan masuk ke akun Anda terlebih dahulu untuk mengirim komentar.");
      return false;
    }

    try {
      const supabase = getSupabaseBrowserClient();
      const insertRow = {
        post_id: id,
        user_id: currentUser.id,
        content: cleanText,
        ...(cleanGifUrl ? { gif_url: cleanGifUrl } : {}),
      };

      let { data, error } = await supabase
        .from("community_comments")
        .insert(insertRow)
        .select("id, post_id, user_id, content, gif_url, created_at")
        .single();

      const needsLegacyFallback =
        Boolean(error) &&
        (error.code === "42703" ||
          error.code === "PGRST204" ||
          error.code === "23514" ||
          /gif_url/i.test(error.message || ""));

      if (needsLegacyFallback) {
        const fallbackContent = cleanGifUrl
          ? encodeCommentGifFallback(cleanText, cleanGifUrl)
          : cleanText;
        const retryRes = await supabase
          .from("community_comments")
          .insert({
            post_id: id,
            user_id: currentUser.id,
            content: fallbackContent,
          })
          .select("id, post_id, user_id, content, created_at")
          .single();
        data = retryRes.data;
        error = retryRes.error;
      }

      if (error) throw error;

      const parsedComment = parseCommentBody(data.content, data.gif_url);
      void loadProfiles(supabase, [currentUser.id]);
      patch(id, (p) => ({
        ...p,
        comments: [
          ...p.comments,
          {
            id: data.id,
            by: data.user_id,
            text: parsedComment.text,
            gifUrl: parsedComment.gifUrl ?? cleanGifUrl,
            createdAt: new Date(data.created_at).getTime(),
          },
        ],
      }));
      return true;
    } catch (commentError) {
      const msg = commentError instanceof Error ? commentError.message : "Gagal menyimpan komentar.";
      setPublishError(`Komentar gagal dikirim: ${msg}`);
      return false;
    }
  }, [currentUser?.id, loadProfiles, patch]);

  const publish = async ({ title, body, cat, tags = [], attachedSpecs, hardwareSpecs = null, mediaFiles = [], onStageChange }) => {
    setPublishError("");
    const cleanTitle = sanitizeSingleLineText(title, 200);
    const cleanBody = sanitizeUserText(body, 4000);
    if (!cleanTitle || !cleanBody) {
      setPublishError("Masukkan judul dan isi postingan yang valid sebelum menerbitkan.");
      return false;
    }
    try {
      const client = getSupabaseBrowserClient();
      const { data: { user: activeUser }, error: authError } = await client.auth.getUser();
      if (authError) throw new Error(authError.message);
      if (!activeUser) throw new Error("Silakan masuk terlebih dahulu sebelum menerbitkan postingan.");
      setCurrentUser(activeUser);

      if (cat === "news") {
        const { data: profile, error: profileError } = await client
          .from("profiles")
          .select("role")
          .eq("id", activeUser.id)
          .maybeSingle();
        if (profileError) throw new Error(profileError.message);
        if (!hasAdminRole(profile?.role, activeUser.app_metadata?.role)) {
          throw new Error("Hanya admin yang dapat menerbitkan Pengumuman Resmi.");
        }
      }

      let mediaUrls = [];
      let mediaType = null;
      if (Array.isArray(mediaFiles) && mediaFiles.length > 0) {
        onStageChange?.("uploading");
        const uploaded = await Promise.all(
          mediaFiles.map((item) =>
            uploadMediaFile({ file: item.file, userId: activeUser.id, context: "community" }),
          ),
        );
        mediaUrls = uploaded.map((item) => item.url);
        mediaType = uploaded[0]?.mediaType ?? null;
      }

      onStageChange?.("saving");
      const dbCat = databaseCategory[cat] || "general";
      const cleanTags = tags.map((t) => t.replace(/^#/, ""));
      const cleanSpecs =
        hardwareSpecs && typeof hardwareSpecs === "object" && Object.keys(hardwareSpecs).length > 0
          ? hardwareSpecs
          : null;
      let savedRow = null;
      const { data: rpcData, error: rpcError } = await client.rpc("publish_community_post", {
        p_title: cleanTitle,
        p_content: cleanBody,
        p_category: dbCat,
        p_record_shared_build: cat === "hardware" || Boolean(cleanSpecs),
        p_media_urls: mediaUrls,
        p_media_type: mediaType,
      });

      if (!rpcError && rpcData) {
        savedRow = Array.isArray(rpcData) ? rpcData[0] : rpcData;
        if (savedRow?.id && (cleanTags.length > 0 || cleanSpecs)) {
          const updatePayload = {
            ...(cleanTags.length > 0 ? { tags: cleanTags } : {}),
            ...(cleanSpecs ? { hardware_specs: cleanSpecs } : {}),
          };
          const { error: patchError } = await client
            .from("community_posts")
            .update(updatePayload)
            .eq("id", savedRow.id)
            .eq("user_id", activeUser.id);
          if (patchError && isMissingProfileColumn(patchError) && cleanTags.length > 0) {
            await client
              .from("community_posts")
              .update({ tags: cleanTags })
              .eq("id", savedRow.id)
              .eq("user_id", activeUser.id);
          }
          savedRow = {
            ...savedRow,
            ...(cleanTags.length > 0 ? { tags: cleanTags } : {}),
            ...(cleanSpecs ? { hardware_specs: cleanSpecs } : {}),
          };
        }
      } else if (rpcError && rpcError.code !== "PGRST202" && rpcError.code !== "42883") {
        throw new Error(rpcError.message);
      } else {
        const { data, error } = await client.from("community_posts").insert({
          user_id: activeUser.id,
          title: cleanTitle,
          content: cleanBody,
          category: dbCat,
          tags: cleanTags,
          ...(cleanSpecs ? { hardware_specs: cleanSpecs } : {}),
          media_urls: mediaUrls,
          media_type: mediaType,
        }).select("id, user_id, title, content, category, tags, is_lfg, lfg_details, media_urls, media_type, hardware_specs, likes_count, created_at").single();
        if (error) throw new Error(error.message);
        savedRow = data;

        if (cat === "hardware" || cleanSpecs) {
          const { error: buildError } = await client.from("shared_builds").insert({ user_id: activeUser.id, title: cleanTitle });
          if (buildError) setPublishError(`Postingan terbit, tetapi ringkasan build gagal disimpan: ${buildError.message}`);
        }
      }

      const post = mapDatabasePost(savedRow);
      void loadProfiles(client, [activeUser.id]);
      if (attachedSpecs && !post.specs && cat === "hardware") {
        post.specs = ATTACH_SPECS;
      }
      setIsSampleFallback(false);
      setPosts((list) => [post, ...list.filter((existing) => isUuid(existing.id) && existing.id !== post.id)]);
      setFormatFilter("all");
      setCategory("all");
      setQuery("");
      setComposerOpen(false);
      return true;
    } catch (publishError) {
      setPublishError(publishError instanceof Error ? publishError.message : "Gagal menerbitkan postingan.");
      return false;
    }
  };

  const searchTag = useCallback((tag) => {
    setSearchMode("posts");
    setAuthorFilter(null);
    setFormatFilter("all");
    setCategory("all");
    setQuery((prev) => (prev.trim().toLowerCase() === tag.toLowerCase() ? "" : tag));
  }, []);
  const clearFilters = useCallback(() => {
    setSearchMode("posts");
    setAuthorFilter(null);
    setFormatFilter("all");
    setCategory("all");
    setSortBy("latest");
    setQuery("");
  }, []);
  const handleViewMemberPosts = useCallback((member) => {
    setAuthorFilter({
      id: member.id,
      username: member.username,
      name: member.name,
    });
    setCategory("all");
    setQuery("");
    setSearchMode("posts");
  }, []);
  const handleOpenMedia = useCallback((images, index, title) => {
    setLightbox({ images, index, title });
  }, []);
  const closeLightbox = useCallback(() => setLightbox(null), []);
  const isReducedMotionEnabled = () =>
    typeof window !== "undefined" &&
    (document.documentElement.dataset.reducedMotion === "true" ||
      Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches));
  const handleFocusComposer = useCallback((preferredFormat = null) => {
    if (preferredFormat) {
      setRequestedFormat({ format: preferredFormat, nonce: Date.now() });
    }
    setComposerOpen(true);
    const reduced = isReducedMotionEnabled();
    composerSectionRef.current?.scrollIntoView({
      behavior: reduced ? "auto" : "smooth",
      block: "start",
    });
    if (typeof window !== "undefined") {
      window.requestAnimationFrame(() => {
        composerTitleInputRef.current?.focus({ preventScroll: true });
      });
    }
  }, []);
  const handleJumpToFeed = useCallback(() => {
    const reduced = isReducedMotionEnabled();
    setSearchMode("posts");
    feedSectionRef.current?.scrollIntoView({
      behavior: reduced ? "auto" : "smooth",
      block: "start",
    });
  }, []);

  return (
    <div className={`${communityStyles.communityShell ?? ""} w-full max-w-full min-w-0 overflow-x-clip bg-canvas text-primary antialiased`}>
      <div className="box-border mx-auto w-full max-w-6xl min-w-0 px-4 pb-28 pt-5 sm:px-6 sm:pb-24 sm:pt-9 lg:px-8">
        <header className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className={isSampleFallback ? "vt-badge-sample" : "vt-badge-live"}>
              {isSampleFallback ? com.sampleBadge : com.liveBadge}
            </span>
            <PixelGearAccent count={2} size="sm" active={!isSampleFallback} variant="inline" />
            <span className="text-xs font-semibold uppercase tracking-[0.18em] text-accent-cta">
              {com.eyebrow}
            </span>
          </div>
          <h1 className="mt-2.5 flex min-w-0 items-center gap-2 font-sans text-xl font-bold tracking-tight text-primary sm:mt-3 sm:gap-3 sm:text-5xl">
            <MessageSquare className="h-6 w-6 shrink-0 text-accent-primary sm:h-8 sm:w-8" /> <span className="min-w-0 break-words">{com.title}</span>
          </h1>
          <p className="mt-2 max-w-2xl break-words text-xs leading-relaxed text-secondary sm:mt-3 sm:text-base">
            {com.desc}
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-2 sm:mt-5">
            <button
              type="button"
              onClick={() => handleFocusComposer()}
              className={`vt-btn-tactile inline-flex min-h-11 items-center gap-2 rounded-[2px] border-2 border-[var(--border-pixel)] bg-accent-cta px-4 py-2 text-xs font-semibold text-white shadow-[3px_3px_0px_var(--border-pixel)] transition hover:bg-accent-cta-hover active:translate-x-[2px] active:translate-y-[2px] active:shadow-none sm:px-5 sm:py-2.5 sm:text-sm ${focusRing}`}
            >
              <PenSquare className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{com.createPostBtn}</span>
            </button>

            <button
              type="button"
              aria-pressed={formatFilter === "saved"}
              onClick={() => {
                setSearchMode("posts");
                setFormatFilter((prev) => (prev === "saved" ? "all" : "saved"));
              }}
              className={`vt-btn-tactile inline-flex min-h-11 items-center gap-1.5 rounded-[2px] border-2 px-4 py-2 text-xs font-semibold shadow-[2px_2px_0px_var(--border-pixel)] transition active:translate-x-[2px] active:translate-y-[2px] active:shadow-none sm:text-sm ${focusRing} ${
                formatFilter === "saved"
                  ? "border-accent-primary bg-accent-subtle text-accent-cta"
                  : "border-[var(--border-pixel)] bg-surface text-primary hover:border-accent-primary hover:bg-subtle"
              }`}
            >
              <Bookmark
                className="h-4 w-4 shrink-0"
                fill={formatFilter === "saved" ? "currentColor" : "none"}
                aria-hidden="true"
              />
              <span>{isEnglish ? "Saved" : "Tersimpan"}</span>
              <span className="font-mono text-[11px] tabular-nums opacity-85">
                {bookmarkedIds.size}
              </span>
            </button>

            <button
              type="button"
              onClick={handleJumpToFeed}
              className={`vt-btn-tactile inline-flex min-h-11 items-center gap-1.5 rounded-[2px] border-2 border-[var(--border-pixel)] bg-surface px-4 py-2 text-xs font-medium text-secondary shadow-[2px_2px_0px_var(--border-pixel)] transition hover:border-accent-primary hover:text-primary active:translate-x-[2px] active:translate-y-[2px] active:shadow-none sm:text-sm ${focusRing}`}
            >
              <MessageSquare className="h-4 w-4 shrink-0 text-accent-cta" aria-hidden="true" />
              <span>{isEnglish ? "Jump to Feed" : "Ke Feed"}</span>
            </button>
          </div>
        </header>

        <LiveCableConnector
          pulseOnHover
          active={!isSampleFallback}
          label={isEnglish ? "COMMUNITY BENCH SYNC" : "SINKRONISASI BENCH KOMUNITAS"}
          className="my-4"
        />

        <div className="mt-2 grid w-full max-w-full min-w-0 grid-cols-1 gap-4 sm:mt-4 sm:gap-6 lg:grid-cols-3">
          <div className="w-full max-w-full min-w-0 space-y-3.5 sm:space-y-5 lg:col-span-2">
            <Composer
              onPublish={publish}
              canPublishOfficial={canPublishOfficial}
              sectionRef={composerSectionRef}
              titleInputRef={composerTitleInputRef}
              isOpen={composerOpen}
              onToggleOpen={(openState) => {
                setComposerOpen(openState);
                if (openState && typeof window !== "undefined") {
                  window.requestAnimationFrame(() => {
                    composerTitleInputRef.current?.focus({ preventScroll: true });
                  });
                }
              }}
              requestedFormat={requestedFormat}
              viewerAuthor={resolve("you")}
            />
            {publishError && <p role="alert" className="break-words rounded-lg border border-amber-500/35 bg-amber-500/15 p-3 text-sm text-amber-800 dark:text-amber-300">{publishError}</p>}

            {!isLoadingPosts && (spotlight.featuredRig || spotlight.topHelper) && (
              <section
                aria-label={isEnglish ? "Community highlights" : "Sorotan komunitas"}
                className="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
              >
                {spotlight.featuredRig && (() => {
                  const rigAuthor = resolve(spotlight.featuredRig.by);
                  return (
                    <Link
                      href={resolveCommunityPostHref(spotlight.featuredRig.postId)}
                      className={`vt-card-lift group flex min-w-0 flex-col justify-between gap-2 rounded-xl border border-default bg-surface p-3.5 shadow-sm transition hover:border-accent-primary/45 ${focusRing}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 rounded-full border border-accent-primary/30 bg-accent-subtle px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-accent-cta">
                          <Cpu className="h-3 w-3 shrink-0" aria-hidden="true" />
                          <span>{isEnglish ? "Featured Rig" : "Rakitan Pilihan"}</span>
                        </span>
                        <span className="font-mono text-[11px] font-semibold tabular-nums text-secondary">
                          {spotlight.featuredRig.likes} {isEnglish ? "likes" : "suka"}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <p className="line-clamp-1 font-sans text-sm font-bold text-primary group-hover:text-accent-cta">
                          {spotlight.featuredRig.title}
                        </p>
                        {spotlight.featuredRig.specSummary && (
                          <p className="mt-0.5 truncate font-mono text-[11px] text-secondary">
                            {spotlight.featuredRig.specSummary}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[11px] text-secondary">
                        <span className="truncate font-medium">
                          {isEnglish ? "By" : "Oleh"} {rigAuthor.name}
                        </span>
                        {spotlight.featuredRig.cost && (
                          <span className="shrink-0 font-mono font-semibold tabular-nums text-status-live">
                            {idr(spotlight.featuredRig.cost)}
                          </span>
                        )}
                      </div>
                    </Link>
                  );
                })()}

                {spotlight.topHelper && (() => {
                  const helperAuthor = resolve(spotlight.topHelper.authorKey);
                  const helperProfile = helperAuthor.href;
                  return (
                    <div className="box-border flex min-w-0 flex-col justify-between gap-2 rounded-xl border border-default bg-surface p-3.5 shadow-sm">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                          <Award className="h-3 w-3 shrink-0" aria-hidden="true" />
                          <span>{isEnglish ? "Top Helper" : "Helper Teraktif"}</span>
                        </span>
                        <span className="font-mono text-[11px] tabular-nums text-secondary">
                          {spotlight.topHelper.solvedCount > 0
                            ? `${spotlight.topHelper.solvedCount} ${isEnglish ? "solved" : "solusi"}`
                            : `${spotlight.topHelper.replyCount} ${isEnglish ? "replies" : "balasan"}`}
                        </span>
                      </div>

                      <div className="flex min-w-0 items-center gap-2.5">
                        <Avatar author={helperAuthor} size="h-9 w-9" />
                        <div className="min-w-0 flex-1">
                          <div className="flex min-w-0 items-center gap-1.5">
                            {helperProfile ? (
                              <Link
                                href={helperProfile}
                                className="truncate font-sans text-sm font-bold text-primary hover:text-accent-cta"
                              >
                                {helperAuthor.name}
                              </Link>
                            ) : (
                              <span className="truncate font-sans text-sm font-bold text-primary">
                                {helperAuthor.name}
                              </span>
                            )}
                            <ProfileIdentityBadges
                              visualStyle={helperAuthor.visualStyle}
                              accentColor={helperAuthor.accentColor}
                              compact
                            />
                          </div>
                          <p className="truncate text-[11px] text-secondary">
                            {com.roles[helperAuthor.role] || helperAuthor.role}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-mono tabular-nums text-secondary">
                          {num(spotlight.topHelper.likesTotal)} {com.sidebarLikesUnit}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            handleViewMemberPosts({
                              id: helperAuthor.userId || spotlight.topHelper.authorKey,
                              username: helperAuthor.userId ? "" : spotlight.topHelper.authorKey,
                              name: helperAuthor.name,
                            })
                          }
                          className="min-h-8 font-semibold text-accent-cta hover:underline"
                        >
                          {isEnglish ? "Filter posts" : "Lihat postingan"}
                        </button>
                      </div>
                    </div>
                  );
                })()}
              </section>
            )}

            <div className="box-border w-full max-w-full min-w-0 space-y-3 rounded-xl border border-default bg-surface p-3.5 shadow-card sm:p-4">
              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                <div
                  role="tablist"
                  aria-label="Mode pencarian komunitas"
                  className="grid w-full grid-cols-2 rounded-lg border border-default bg-subtle p-1 sm:inline-flex sm:w-auto"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={searchMode === "posts"}
                    onClick={() => setSearchMode("posts")}
                    className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-all duration-200 ease-smooth sm:min-h-9 sm:text-sm ${focusRing} ${
                      searchMode === "posts"
                        ? "bg-accent-primary text-white shadow-card"
                        : "text-secondary hover:text-primary"
                    }`}
                  >
                    <MessageSquare className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{com.searchTabPosts}</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={searchMode === "users"}
                    onClick={() => setSearchMode("users")}
                    className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-all duration-200 ease-smooth sm:min-h-9 sm:text-sm ${focusRing} ${
                      searchMode === "users"
                        ? "bg-accent-primary text-white shadow-card"
                        : "text-secondary hover:text-primary"
                    }`}
                  >
                    <Users className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{com.searchTabUsers}</span>
                  </button>
                </div>

                <span className="text-xs leading-relaxed text-secondary">
                  {searchMode === "users" ? com.searchHintUsers : com.searchHintPosts}
                </span>
              </div>

              <div className="relative w-full max-w-full min-w-0">
                <label htmlFor="feed-search" className="sr-only">
                  {searchMode === "users" ? com.searchPlaceholderUsers : com.searchPlaceholderPosts}
                </label>
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary sm:left-4 sm:h-5 sm:w-5" />
                <input
                  id="feed-search"
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={
                    searchMode === "users" ? com.searchPlaceholderUsers : com.searchPlaceholderPosts
                  }
                  className={`vt-form-control box-border min-h-11 w-full max-w-full min-w-0 rounded-lg border border-default bg-subtle py-2.5 pl-10 pr-11 text-sm text-primary placeholder:text-secondary focus:bg-surface sm:py-3 sm:pl-12 ${focusRing}`}
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery("")}
                    aria-label={com.searchClearAria}
                    className={`absolute right-1.5 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-secondary hover:bg-subtle hover:text-primary ${focusRing}`}
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              {searchMode === "posts" && (
                <div className="grid grid-cols-2 gap-2.5 border-t border-default pt-3 sm:grid-cols-3">
                  <div className="min-w-0">
                    <label
                      htmlFor="community-filter-type"
                      className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-secondary"
                    >
                      {isEnglish ? "Type" : "Format"}
                    </label>
                    <select
                      id="community-filter-type"
                      value={formatFilter}
                      onChange={(e) => setFormatFilter(e.target.value)}
                      className={`vt-form-control box-border min-h-11 w-full min-w-0 rounded-lg border border-default bg-canvas px-2.5 py-2 text-xs font-medium text-primary sm:px-3 sm:text-sm ${focusRing}`}
                    >
                      {FORMAT_ORDER.map((fmt) => {
                        const label =
                          fmt === "all"
                            ? isEnglish
                              ? "All Types"
                              : "Semua Format"
                            : fmt === "saved"
                              ? isEnglish
                                ? "Saved"
                                : "Tersimpan"
                              : isEnglish
                                ? COMMUNITY_POST_FORMAT_META[fmt].en
                                : COMMUNITY_POST_FORMAT_META[fmt].id;
                        return (
                          <option key={fmt} value={fmt}>
                            {`${label} (${formatCounts[fmt] ?? 0})`}
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  <div className="min-w-0">
                    <label
                      htmlFor="community-filter-category"
                      className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-secondary"
                    >
                      {isEnglish ? "Category" : "Kategori"}
                    </label>
                    <select
                      id="community-filter-category"
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className={`vt-form-control box-border min-h-11 w-full min-w-0 rounded-lg border border-default bg-canvas px-2.5 py-2 text-xs font-medium text-primary sm:px-3 sm:text-sm ${focusRing}`}
                    >
                      {CAT_ORDER.map((k) => (
                        <option key={k} value={k}>
                          {`${com.categories[k] || CATEGORIES[k].label} (${counts[k] ?? 0})`}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="col-span-2 min-w-0 sm:col-span-1">
                    <label
                      htmlFor="community-filter-sort"
                      className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-secondary"
                    >
                      {isEnglish ? "Sort" : "Urutkan"}
                    </label>
                    <select
                      id="community-filter-sort"
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value)}
                      className={`vt-form-control box-border min-h-11 w-full min-w-0 rounded-lg border border-default bg-canvas px-2.5 py-2 text-xs font-medium text-primary sm:px-3 sm:text-sm ${focusRing}`}
                    >
                      <option value="latest">{isEnglish ? "Latest" : "Terbaru"}</option>
                      <option value="top">{isEnglish ? "Top" : "Populer"}</option>
                      <option value="discussed">{isEnglish ? "Discussed" : "Teramai"}</option>
                      <option value="with_specs">
                        {isEnglish ? `With Specs (${withSpecsCount})` : `Ada Spek (${withSpecsCount})`}
                      </option>
                    </select>
                  </div>
                </div>
              )}

              {searchMode === "users" && (
                <div className="mt-1 min-w-0 border-t border-default pt-3" aria-live="polite">
                  {userSearchError && (
                    <p className="mb-2.5 break-words rounded-lg border border-amber-500/35 bg-amber-500/15 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
                      {userSearchError}
                    </p>
                  )}

                  {isSearchingUsers ? (
                    <div className="flex items-center justify-center gap-2.5 rounded-xl border border-default bg-canvas p-5 text-sm text-secondary">
                      <LoaderCircle className="h-4 w-4 animate-spin text-accent-primary" aria-hidden="true" />
                      <span>{com.searchingUsers}</span>
                    </div>
                  ) : userResults.length > 0 ? (
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-0.5 text-xs text-secondary">
                        <span className="break-words font-medium">
                          {query.trim()
                            ? `${com.showingPrefix} ${userResults.length} · “${query.trim()}”`
                            : `${com.searchTabUsers} (${userResults.length})`}
                        </span>
                        <button
                          type="button"
                          onClick={() => setSearchMode("posts")}
                          className={`vt-motion-press inline-flex min-h-11 items-center gap-1 rounded-lg border border-default bg-canvas px-3 py-1.5 text-xs font-semibold text-accent-cta transition-colors hover:border-accent-primary/40 hover:bg-subtle sm:min-h-9 ${focusRing}`}
                        >
                          <span>{com.backToPosts}</span>
                        </button>
                      </div>
                      <div className="space-y-2">
                        {userResults.map((member) => {
                          const count =
                            postCountByAuthor.get(member.id) ||
                            postCountByAuthor.get(member.username) ||
                            postCountByAuthor.get(member.name.toLowerCase()) ||
                            0;
                          const primaryRig =
                            member.featuredRig ||
                            rigByAuthor.get(member.id) ||
                            rigByAuthor.get(member.username) ||
                            rigByAuthor.get(member.name.toLowerCase()) ||
                            "";
                          return (
                            <MemberSearchCard
                              key={member.id}
                              member={member}
                              postCount={count}
                              primaryRig={primaryRig}
                              onViewPosts={handleViewMemberPosts}
                            />
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-dashed border-default bg-canvas p-6 text-center">
                      <Users className="mx-auto h-7 w-7 text-secondary" strokeWidth={1.6} aria-hidden="true" />
                      <p className="mt-2 font-medium text-primary">{com.usersNotFoundTitle}</p>
                      <p className="mt-1 break-words text-xs text-secondary">
                        “{query.trim()}”
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>

            {authorFilter && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-accent-primary/30 bg-accent-subtle px-3.5 py-2.5 text-xs text-primary sm:text-sm">
                <span className="flex min-w-0 items-center gap-2">
                  <User className="h-4 w-4 shrink-0 text-accent-primary" aria-hidden="true" />
                  <span className="break-words">
                    {com.authorFilterPrefix} <strong>{authorFilter.name}</strong>
                    {authorFilter.username ? ` (@${authorFilter.username})` : ""}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setAuthorFilter(null)}
                  className={`inline-flex min-h-10 items-center gap-1 rounded-md border border-accent-primary/30 bg-surface px-2.5 py-1 text-xs font-semibold text-accent-primary hover:bg-canvas sm:min-h-9 ${focusRing}`}
                >
                  <X className="h-3.5 w-3.5" />
                  <span>{com.showAllBtn}</span>
                </button>
              </div>
            )}

            {searchMode === "posts" && topTags.length > 0 && (
              <div
                aria-label={isEnglish ? "Quick topic tags" : "Tag topik cepat"}
                className="no-scrollbar flex w-full max-w-full flex-nowrap items-center gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap sm:overflow-visible"
              >
                <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-secondary">
                  <Tag className="h-3 w-3 text-accent-cta" aria-hidden="true" />
                  <span>{isEnglish ? "Topics:" : "Topik:"}</span>
                </span>
                {topTags.slice(0, 6).map(([tagItem, tagCount]) => {
                  const tagActive = query.trim().toLowerCase() === tagItem.toLowerCase();
                  return (
                    <button
                      key={tagItem}
                      type="button"
                      aria-pressed={tagActive}
                      onClick={() => searchTag(tagItem)}
                      className={`vt-motion-press inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 font-mono text-[11px] font-medium transition-colors ${focusRing} ${
                        tagActive
                          ? "border-accent-primary bg-accent-subtle font-semibold text-accent-cta"
                          : "border-default bg-surface text-secondary hover:border-accent-primary/40 hover:text-primary"
                      }`}
                    >
                      <span>{tagItem}</span>
                      <span className="tabular-nums opacity-75">{tagCount}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <div id="community-feed-list" ref={feedSectionRef} className="scroll-mt-24 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <p className="break-words text-xs text-secondary sm:text-sm" aria-live="polite">
                  {com.showingPrefix} <span className="font-mono font-semibold tabular-nums text-primary">{visible.length}</span> {com.showingUnit}
                  {authorFilter ? ` · ${authorFilter.name}` : ""}
                </p>
                {searchMode === "posts" && query.trim() && (
                  <button
                    type="button"
                    onClick={() => setQuery("")}
                    aria-label={isEnglish ? `Clear search ${query.trim()}` : `Hapus filter ${query.trim()}`}
                    className={`vt-motion-press inline-flex min-h-8 items-center gap-1 rounded-full border border-accent-primary/35 bg-accent-subtle px-2.5 py-0.5 font-mono text-[11px] font-semibold text-accent-cta hover:bg-accent-primary/15 ${focusRing}`}
                  >
                    <span>{query.trim()}</span>
                    <X className="h-3 w-3 shrink-0" aria-hidden="true" />
                  </button>
                )}
              </div>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className={`vt-motion-press vt-btn-tactile inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-default bg-surface px-3 py-1.5 text-xs font-semibold text-secondary transition-colors hover:border-accent-primary/40 hover:text-accent-cta sm:min-h-9 ${focusRing}`}
                >
                  <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Reset</span>
                </button>
              )}
            </div>

            {isLoadingPosts ? (
              <div
                className="space-y-3 sm:space-y-4"
                role="status"
                aria-label={isEnglish ? "Loading community posts" : "Memuat postingan komunitas"}
              >
                {[0, 1, 2].map((skeletonIdx) => (
                  <div
                    key={skeletonIdx}
                    className="space-y-4 rounded-2xl border border-default bg-surface p-4 shadow-sm sm:p-6"
                  >
                    <div className="flex items-center gap-3">
                      <div className="skeleton-metallic h-10 w-10 shrink-0 rounded-full" />
                      <div className="flex-1 space-y-2">
                        <div className="skeleton-metallic h-3.5 w-36" />
                        <div className="skeleton-metallic h-3 w-20" />
                      </div>
                      <div className="skeleton-metallic h-6 w-28 rounded-full" />
                    </div>
                    <div className="space-y-2">
                      <div className="skeleton-metallic h-5 w-3/4" />
                      <div className="skeleton-metallic h-3.5 w-full" />
                      <div className="skeleton-metallic h-3.5 w-5/6" />
                    </div>
                    <div className="skeleton-metallic aspect-video w-full rounded-xl" />
                    <div className="flex items-center gap-3 border-t border-default pt-3">
                      <div className="skeleton-metallic h-8 w-16 rounded-lg" />
                      <div className="skeleton-metallic h-8 w-24 rounded-lg" />
                      <div className="skeleton-metallic ml-auto h-8 w-20 rounded-lg" />
                    </div>
                  </div>
                ))}
              </div>
            ) : paginatedPosts.length ? (
              <RevealOnScroll className="min-w-0 space-y-4 sm:space-y-5">
                {paginatedPosts.map((p) => {
                  const fmt = resolveCommunityPostFormat(p);
                  const isSolved = fmt === "help" && Boolean(threadSignalsMap[p.id]?.helpfulAnswerId);
                  return (
                    <PostCard
                      key={p.id}
                      post={p}
                      onLike={like}
                      onComment={addComment}
                      onTag={searchTag}
                      resolve={resolve}
                      onOpenMedia={handleOpenMedia}
                      bookmarked={bookmarkedIds.has(p.id)}
                      onBookmark={handleToggleBookmark}
                      isSolved={isSolved}
                      reactions={postReactionsMap[p.id] || EMPTY_POST_REACTIONS}
                      onReact={handleTogglePostReaction}
                    />
                  );
                })}
                {visible.length > visibleLimit && (
                  <div className="flex justify-center pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        const nextVisible = visibleLimit + FEED_PAGE_SIZE;
                        setVisibleLimit(nextVisible);
                        if (nextVisible >= dbFetchLimit - 4) {
                          setDbFetchLimit((current) => current + SUPABASE_FETCH_STEP);
                        }
                      }}
                      className={`inline-flex min-h-11 items-center gap-2 rounded-lg border border-default bg-surface px-5 py-2.5 text-sm font-medium text-primary transition hover:border-accent-primary/40 hover:bg-accent-subtle ${focusRing}`}
                    >
                      {com.loadMoreBtn} (<span className="font-mono tabular-nums">{paginatedPosts.length}/{visible.length}</span>)
                    </button>
                  </div>
                )}
              </RevealOnScroll>
            ) : (
              <div className="rounded-2xl border border-default bg-surface p-6 text-center shadow-card sm:p-10">
                <div className="mx-auto grid h-12 w-12 place-items-center rounded-xl border border-default bg-canvas text-accent-cta">
                  <Search className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                </div>
                <p className="mt-4 font-sans text-lg font-bold tracking-tight text-primary sm:text-xl">
                  {com.emptyTitle}
                </p>
                <p className="mx-auto mt-1.5 max-w-[52ch] text-sm leading-relaxed text-secondary">
                  {searchMode === "posts" && query.trim()
                    ? isEnglish
                      ? `No discussions matched "${query.trim()}" with the active filters.`
                      : `Belum ada diskusi yang cocok dengan “${query.trim()}” pada filter aktif.`
                    : com.emptyDesc}
                </p>
                <button
                  type="button"
                  onClick={clearFilters}
                  className={`vt-motion-press vt-btn-tactile mt-5 inline-flex min-h-11 items-center gap-2 rounded-lg bg-accent-cta px-4 py-2 text-sm font-semibold text-white hover:bg-accent-cta-hover ${focusRing}`}
                >
                  <RotateCcw className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  <span>{com.resetFilterBtn}</span>
                </button>
              </div>
            )}
          </div>

          <Sidebar
            topTags={topTags}
            contributors={activeContributors}
            onTag={searchTag}
            onGuide={searchTag}
            resolve={resolve}
          />
        </div>
      </div>

      {lightbox && (
        <MediaLightbox
          images={lightbox.images}
          initialIndex={lightbox.index}
          altPrefix={lightbox.title || "Foto postingan komunitas"}
          onClose={closeLightbox}
        />
      )}
    </div>
  );
}
