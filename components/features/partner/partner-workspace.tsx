'use client';

import Link from 'next/link';
import { useCallback, useMemo, useState } from 'react';
import type { FormEvent, ReactElement } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  BadgeCheck,
  LoaderCircle,
  Lock,
  PackagePlus,
  RefreshCw,
  ShieldCheck,
  Store,
  Trash2,
} from 'lucide-react';
import { useLanguage } from '@/components/providers/LanguageProvider';
import {
  PRODUCT_CATEGORIES,
  PRODUCT_CATEGORY_LABELS,
} from '@/lib/admin/products-validation';
import type { ProductCategory, ProductStockStatus } from '@/lib/admin/products-validation';
import {
  PARTNER_CONDITION_GRADES,
  formatIdr,
  formatLedgerDate,
} from '@/lib/partners/partner-commerce';
import type {
  PartnerAuditSnapshot,
  PartnerConditionGrade,
  PartnerListingRecord,
  PartnerSettlementStatus,
} from '@/lib/partners/partner-commerce';

interface PartnerWorkspaceProps {
  readonly initialAudit: PartnerAuditSnapshot;
  readonly currentUserId: string | null;
  readonly isAdmin: boolean;
}

const focusRing =
  'vt-motion-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/60 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas';
const fieldClass =
  'vt-form-control box-border min-h-11 w-full max-w-full min-w-0 rounded-lg border border-default bg-canvas px-3.5 py-2.5 text-sm text-primary placeholder:text-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/60';

function settlementMeta(
  status: PartnerSettlementStatus,
  isEnglish: boolean,
): { readonly label: string; readonly cls: string } {
  if (status === 'settled') {
    return { label: isEnglish ? 'Settled' : 'Tercairkan', cls: 'vt-badge-live' };
  }
  if (status === 'pending_escrow') {
    return {
      label: isEnglish ? 'Pending Escrow' : 'Escrow Tertahan',
      cls: 'vt-badge-simulated',
    };
  }
  return { label: isEnglish ? 'QC Hold' : 'Ditahan QC', cls: 'vt-badge-sample' };
}

export function PartnerWorkspace({
  initialAudit,
  currentUserId: initialUserId,
  isAdmin: initialIsAdmin,
}: PartnerWorkspaceProps): ReactElement {
  const { isEnglish } = useLanguage();
  const [audit, setAudit] = useState<PartnerAuditSnapshot>(initialAudit);
  const [currentUserId, setCurrentUserId] = useState<string | null>(initialUserId);
  const [isAdmin, setIsAdmin] = useState<boolean>(initialIsAdmin);
  const [selectedPartnerId, setSelectedPartnerId] = useState<string>(
    () => initialAudit.partners[0]?.id ?? '',
  );

  // Add Product form state (strictly product catalog fields — zero financial/commission inputs)
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ProductCategory>('component');
  const [priceInput, setPriceInput] = useState('');
  const [stockQtyInput, setStockQtyInput] = useState('3');
  const [stockStatus, setStockStatus] = useState<ProductStockStatus>('ready');
  const [conditionGrade, setConditionGrade] = useState<PartnerConditionGrade>('New Sealed');
  const [specsSummary, setSpecsSummary] = useState('');
  const [partnerNotes, setPartnerNotes] = useState('');
  const [isPublishing, setIsPublishing] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [deletingId, setDeletingId] = useState('');
  const [formError, setFormError] = useState('');
  const [formNotice, setFormNotice] = useState('');
  const [publishedSlug, setPublishedSlug] = useState('');

  const refreshFromSupabase = useCallback(async (): Promise<void> => {
    setIsRefreshing(true);
    try {
      const response = await fetch('/api/partner/products', { cache: 'no-store' });
      const data = (await response.json()) as PartnerAuditSnapshot & {
        readonly currentUserId?: string | null;
        readonly isAdmin?: boolean;
        readonly error?: string;
      };
      if (!response.ok) {
        throw new Error(data.error || 'Gagal menyegarkan data mitra.');
      }
      setAudit(data);
      if ('currentUserId' in data) setCurrentUserId(data.currentUserId ?? null);
      if (typeof data.isAdmin === 'boolean') setIsAdmin(data.isAdmin);
      if (data.partners.length > 0 && !data.partners.some((p) => p.id === selectedPartnerId)) {
        setSelectedPartnerId(data.partners[0]!.id);
      }
    } catch (err: unknown) {
      setFormError(
        err instanceof Error
          ? err.message
          : isEnglish
            ? 'Unable to refresh partner data.'
            : 'Gagal memuat ulang data mitra.',
      );
    } finally {
      setIsRefreshing(false);
    }
  }, [isEnglish, selectedPartnerId]);

  const activePartner = useMemo(
    () => audit.partners.find((p) => p.id === selectedPartnerId) ?? audit.partners[0] ?? null,
    [audit.partners, selectedPartnerId],
  );

  const partnerListings = useMemo(() => {
    if (!activePartner) return [];
    return audit.listings.filter(
      (item) =>
        item.partnerId === activePartner.id ||
        item.partnerName.toLowerCase() === activePartner.name.toLowerCase(),
    );
  }, [activePartner, audit.listings]);

  const partnerSummary = useMemo(() => {
    if (!activePartner) return null;
    return (
      audit.summaries.find((item) => item.partnerId === activePartner.id) ?? {
        partnerId: activePartner.id,
        partnerName: activePartner.name,
        partnerCity: activePartner.city,
        isVerified: activePartner.isVerified,
        commissionRate: activePartner.commissionRate,
        activeListings: partnerListings.filter((l) => l.stockStatus !== 'sold_out').length,
        transactionCount: 0,
        grossSales: 0,
        platformFee: 0,
        pendingEscrow: 0,
        settledPayout: 0,
        dataSource: 'live' as const,
      }
    );
  }, [activePartner, audit.summaries, partnerListings]);

  const partnerLedger = useMemo(() => {
    if (!activePartner) return [];
    return audit.ledger.filter(
      (entry) =>
        entry.partnerId === activePartner.id ||
        entry.partnerName.toLowerCase() === activePartner.name.toLowerCase(),
    );
  }, [activePartner, audit.ledger]);

  const handlePublish = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (!activePartner || isPublishing) return;

    setFormError('');
    setFormNotice('');
    setPublishedSlug('');

    const parsedPrice = Number(priceInput.replace(/[^\d]/g, ''));
    const parsedStock = Number(stockQtyInput);

    setIsPublishing(true);
    try {
      const response = await fetch('/api/partner/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          partnerId: activePartner.id,
          title,
          category,
          price: parsedPrice,
          stockQuantity: parsedStock,
          stockStatus,
          conditionGrade,
          specsSummary,
          partnerNotes,
        }),
      });
      const result = (await response.json()) as {
        readonly listing?: PartnerListingRecord;
        readonly error?: string;
      };
      if (!response.ok || !result.listing) {
        setFormError(
          result.error ||
            (isEnglish ? 'Failed to publish partner product.' : 'Gagal menerbitkan produk mitra.'),
        );
        return;
      }

      setTitle('');
      setPriceInput('');
      setStockQtyInput('2');
      setSpecsSummary('');
      setPartnerNotes('');
      setPublishedSlug(result.listing.slug || result.listing.id);
      setFormNotice(
        isEnglish
          ? `Listing "${result.listing.title}" saved to Supabase with Partner attribution (${activePartner.name}) and published to /market.`
          : `Produk "${result.listing.title}" tersimpan di Supabase dengan atribusi Mitra (${activePartner.name}) dan langsung tampil di /market.`,
      );
      await refreshFromSupabase();
    } catch (err: unknown) {
      setFormError(
        err instanceof Error
          ? err.message
          : isEnglish
            ? 'Network error while publishing listing.'
            : 'Kendala jaringan saat menerbitkan produk.',
      );
    } finally {
      setIsPublishing(false);
    }
  };

  const handleDeleteListing = async (listing: PartnerListingRecord): Promise<void> => {
    if (deletingId) return;
    setFormError('');
    setFormNotice('');
    setDeletingId(listing.id);
    try {
      const response = await fetch(
        `/api/partner/products?id=${encodeURIComponent(listing.id)}`,
        { method: 'DELETE' },
      );
      const result = (await response.json()) as { readonly error?: string };
      if (!response.ok) {
        setFormError(result.error || 'Gagal menghapus produk mitra.');
        return;
      }
      await refreshFromSupabase();
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Gagal menghapus produk mitra.');
    } finally {
      setDeletingId('');
    }
  };

  const canDeleteListing = (listing: PartnerListingRecord): boolean =>
    Boolean(
      currentUserId &&
        (isAdmin || (listing.createdByUserId && listing.createdByUserId === currentUserId)),
    );

  const hasPartnerTransactions = partnerLedger.length > 0;

  return (
    <div className="mx-auto w-full max-w-shell min-w-0 space-y-6 px-4 pt-6 pb-24 sm:px-6 sm:pt-10 sm:pb-16">
      {/* Workspace Header & Active Partner Switcher */}
      <header className="box-border w-full max-w-full min-w-0 rounded-xl border border-default bg-surface p-4 shadow-sm sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.16em] text-accent-primary">
                <Store className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                <span>{isEnglish ? 'ViciTech Partner Workspace' : 'Ruang Kerja Mitra ViciTech'}</span>
              </span>
              <span
                className={
                  audit.dataSource === 'live' ? 'vt-badge-live' : 'vt-badge-sample'
                }
              >
                {audit.dataSource === 'live'
                  ? 'Live · Supabase'
                  : isEnglish
                    ? 'Offline'
                    : 'Tidak Terhubung'}
              </span>
            </div>
            <h1 className="font-sans text-2xl font-bold tracking-tight text-primary [text-wrap:balance] sm:text-3xl">
              {isEnglish
                ? 'Partner Product Listing & Read-Only Financial Status'
                : 'Portal Produk Mitra & Status Keuangan Hanya Baca'}
            </h1>
            <p className="max-w-[68ch] text-xs leading-relaxed text-secondary sm:text-sm">
              {isEnglish
                ? 'Publish partner hardware listings directly to Supabase with verified partner attribution on /market while auditing settlement figures on a read-only ledger.'
                : 'Terbitkan produk hardware mitra langsung ke Supabase dengan lencana atribusi Mitra di /market, dan pantau ringkasan pencairan dana pada buku besar hanya-baca.'}
            </p>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            {audit.partners.length > 0 && activePartner && (
              <div className="min-w-0 sm:w-64">
                <label htmlFor="partner-switcher" className="mb-1 block text-xs font-semibold text-secondary">
                  {isEnglish ? 'Active Partner Store' : 'Toko / Mitra Aktif'}
                </label>
                <select
                  id="partner-switcher"
                  value={activePartner.id}
                  onChange={(e) => {
                    setSelectedPartnerId(e.target.value);
                    setFormError('');
                    setFormNotice('');
                    setPublishedSlug('');
                  }}
                  className={fieldClass}
                >
                  {audit.partners.map((partner) => (
                    <option key={partner.id} value={partner.id}>
                      {partner.name} · {partner.city}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isRefreshing}
                onClick={() => void refreshFromSupabase()}
                className={`vt-btn-tactile inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-default bg-canvas px-3.5 py-2 text-xs font-semibold text-primary hover:bg-subtle disabled:opacity-60 sm:text-sm ${focusRing}`}
              >
                <RefreshCw className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
                <span>{isEnglish ? 'Sync' : 'Muat Ulang'}</span>
              </button>
              <Link
                href="/market"
                className={`vt-btn-tactile inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg border border-default bg-canvas px-4 py-2 text-xs font-semibold text-primary hover:bg-subtle sm:text-sm ${focusRing}`}
              >
                <span>{isEnglish ? 'View Market' : 'Lihat Market'}</span>
                <ArrowUpRight className="h-4 w-4 text-accent-cta" strokeWidth={1.75} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </header>

      {audit.warning && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/15 px-4 py-3 text-xs font-medium text-amber-900 dark:text-amber-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" aria-hidden="true" />
          <span>{audit.warning}</span>
        </div>
      )}

      {!activePartner ? (
        <section className="rounded-xl border border-default bg-surface p-6 text-center shadow-sm sm:p-8">
          <Store className="mx-auto h-10 w-10 text-secondary" strokeWidth={1.75} aria-hidden="true" />
          <h2 className="mt-3 font-sans text-xl font-bold text-primary">
            {isEnglish ? 'No Partners Registered Yet' : 'Belum Ada Mitra Terdaftar'}
          </h2>
          <p className="mx-auto mt-1.5 max-w-[56ch] text-xs leading-relaxed text-secondary sm:text-sm">
            {isEnglish
              ? 'Register an official partner store in the Admin Partners directory first before publishing partner listings to ViciTech Market.'
              : 'Daftarkan toko atau bengkel mitra terlebih dahulu melalui Direktori Mitra Admin sebelum menerbitkan produk ke ViciTech Market.'}
          </p>
          <Link
            href="/partners"
            className={`vt-btn-tactile mt-5 inline-flex min-h-11 items-center gap-2 rounded-lg bg-accent-cta px-5 py-2 text-sm font-semibold text-white hover:bg-accent-cta-hover ${focusRing}`}
          >
            <span>{isEnglish ? 'Browse Partner Directory' : 'Buka Direktori Mitra'}</span>
            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </section>
      ) : (
        <div className="grid w-full max-w-full min-w-0 gap-6 lg:grid-cols-12">
          {/* Left: Add Partner Product Form */}
          <form
            onSubmit={handlePublish}
            className="box-border w-full max-w-full min-w-0 space-y-4 rounded-xl border border-default bg-surface p-4 shadow-sm sm:p-6 lg:col-span-5 lg:self-start"
          >
            <div className="border-b border-default pb-3">
              <h2 className="flex items-center gap-2 font-sans text-lg font-bold text-primary">
                <PackagePlus className="h-5 w-5 text-accent-cta" strokeWidth={1.75} aria-hidden="true" />
                <span>{isEnglish ? 'Add Product' : 'Tambah Produk'}</span>
              </h2>
              <p className="mt-1 text-xs text-secondary">
                {isEnglish
                  ? 'Persists directly to Supabase products with locked Partner attribution metadata.'
                  : 'Tersimpan langsung ke tabel products Supabase dengan metadata atribusi Mitra otomatis.'}
              </p>
            </div>

            {!currentUserId && (
              <div
                role="status"
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-accent-primary/35 bg-accent-subtle px-3 py-2.5 text-xs text-primary"
              >
                <span>
                  {isEnglish
                    ? 'Sign in with your partner or admin account to publish listings to Supabase.'
                    : 'Masuk dengan akun mitra atau admin untuk menerbitkan produk ke Supabase.'}
                </span>
                <Link
                  href="/login"
                  className="font-semibold text-accent-cta underline"
                >
                  {isEnglish ? 'Sign In' : 'Masuk'}
                </Link>
              </div>
            )}

            {/* Automatic Attribution Preview Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-default bg-canvas px-3 py-2.5 text-xs">
              <span className="inline-flex min-w-0 items-center gap-1.5 font-semibold text-primary">
                <Store className="h-4 w-4 shrink-0 text-accent-cta" aria-hidden="true" />
                <span className="truncate">
                  {isEnglish ? 'Partner' : 'Mitra'}: {activePartner.name}
                </span>
              </span>
              {activePartner.isVerified ? (
                <span className="vt-badge-live inline-flex items-center gap-1">
                  <BadgeCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>Partner Verified</span>
                </span>
              ) : (
                <span className="rounded border border-accent-primary/35 bg-accent-subtle px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-accent-hover">
                  Partner Listing
                </span>
              )}
            </div>

            <div>
              <label htmlFor="pt-prod-title" className="mb-1.5 block text-xs font-semibold text-primary sm:text-sm">
                {isEnglish ? 'Product Title' : 'Nama Produk'}
              </label>
              <input
                id="pt-prod-title"
                type="text"
                required
                minLength={4}
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  isEnglish ? 'e.g. MSI RTX 4070 Super Ventus 2X OC' : 'Contoh: MSI RTX 4070 Super Ventus 2X OC'
                }
                className={fieldClass}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="pt-prod-category" className="mb-1.5 block text-xs font-semibold text-primary sm:text-sm">
                  {isEnglish ? 'Category' : 'Kategori'}
                </label>
                <select
                  id="pt-prod-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ProductCategory)}
                  className={fieldClass}
                >
                  {PRODUCT_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {PRODUCT_CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="pt-prod-condition" className="mb-1.5 block text-xs font-semibold text-primary sm:text-sm">
                  {isEnglish ? 'Condition Grade' : 'Kondisi Unit'}
                </label>
                <select
                  id="pt-prod-condition"
                  value={conditionGrade}
                  onChange={(e) => setConditionGrade(e.target.value as PartnerConditionGrade)}
                  className={fieldClass}
                >
                  {PARTNER_CONDITION_GRADES.map((grade) => (
                    <option key={grade} value={grade}>
                      {grade}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="pt-prod-price" className="mb-1.5 block text-xs font-semibold text-primary sm:text-sm">
                  {isEnglish ? 'Price (IDR)' : 'Harga (Rp)'}
                </label>
                <input
                  id="pt-prod-price"
                  type="number"
                  min={10000}
                  step={1000}
                  required
                  value={priceInput}
                  onChange={(e) => setPriceInput(e.target.value)}
                  placeholder="4500000"
                  className={`${fieldClass} font-mono tabular-nums`}
                />
              </div>

              <div>
                <label htmlFor="pt-prod-stock" className="mb-1.5 block text-xs font-semibold text-primary sm:text-sm">
                  {isEnglish ? 'Stock Qty' : 'Stok'}
                </label>
                <input
                  id="pt-prod-stock"
                  type="number"
                  min={0}
                  max={999}
                  required
                  value={stockQtyInput}
                  onChange={(e) => setStockQtyInput(e.target.value)}
                  className={`${fieldClass} font-mono tabular-nums`}
                />
              </div>

              <div>
                <label htmlFor="pt-prod-status" className="mb-1.5 block text-xs font-semibold text-primary sm:text-sm">
                  {isEnglish ? 'Availability' : 'Ketersediaan'}
                </label>
                <select
                  id="pt-prod-status"
                  value={stockStatus}
                  onChange={(e) => setStockStatus(e.target.value as ProductStockStatus)}
                  className={fieldClass}
                >
                  <option value="ready">Ready Stock</option>
                  <option value="preorder">Pre-Order</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="pt-prod-specs" className="mb-1.5 block text-xs font-semibold text-primary sm:text-sm">
                {isEnglish ? 'Key Specs (key: value, comma separated)' : 'Spesifikasi Ringkas (kunci: nilai, pisah koma)'}
              </label>
              <input
                id="pt-prod-specs"
                type="text"
                maxLength={240}
                value={specsSummary}
                onChange={(e) => setSpecsSummary(e.target.value)}
                placeholder="gpu: RTX 4070 Super, vram: 12 GB GDDR6X, warranty: 2 Tahun"
                className={`${fieldClass} font-mono text-xs`}
              />
            </div>

            <div>
              <label htmlFor="pt-prod-notes" className="mb-1.5 block text-xs font-semibold text-primary sm:text-sm">
                {isEnglish ? 'Partner Notes & Warranty' : 'Catatan Mitra & Garansi'}
              </label>
              <textarea
                id="pt-prod-notes"
                rows={2}
                maxLength={280}
                value={partnerNotes}
                onChange={(e) => setPartnerNotes(e.target.value)}
                placeholder={
                  isEnglish
                    ? 'Describe QC test results, box completeness, or pickup city...'
                    : 'Cantumkan hasil uji QC, kelengkapan dus, atau lokasi pengambilan...'
                }
                className={`${fieldClass} resize-y`}
              />
            </div>

            {formError && (
              <p role="alert" className="rounded-lg border border-rose-500/35 bg-rose-500/15 px-3 py-2 text-xs font-medium text-rose-800 dark:text-rose-200">
                {formError}
              </p>
            )}

            {formNotice && !formError && (
              <div role="status" className="space-y-2 rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-3 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-200">
                <p>{formNotice}</p>
                <Link
                  href={publishedSlug ? `/market/${encodeURIComponent(publishedSlug)}` : '/market'}
                  className="inline-flex items-center gap-1 font-semibold text-accent-cta underline"
                >
                  <span>{isEnglish ? 'Open Listing in Market' : 'Lihat Produk di Market'}</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            )}

            <button
              type="submit"
              disabled={isPublishing || !currentUserId}
              className={`vt-btn-tactile inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-accent-cta px-4 py-2.5 text-sm font-semibold text-white hover:bg-accent-cta-hover disabled:cursor-not-allowed disabled:opacity-60 ${focusRing}`}
            >
              {isPublishing ? (
                <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <PackagePlus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              )}
              <span>
                {isPublishing
                  ? isEnglish
                    ? 'Publishing…'
                    : 'Menerbitkan…'
                  : isEnglish
                    ? 'Publish Partner Listing'
                    : 'Terbitkan Produk Mitra'}
              </span>
            </button>
          </form>

          {/* Right: Partner Product Queue + Read-Only Financial Summary */}
          <div className="box-border w-full max-w-full min-w-0 space-y-6 lg:col-span-7">
            {/* Active Partner Product Queue */}
            <section className="box-border w-full max-w-full min-w-0 rounded-xl border border-default bg-surface p-4 shadow-sm sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-default pb-3">
                <div>
                  <h2 className="font-sans text-lg font-bold text-primary">
                    {isEnglish ? 'Partner Catalog Queue' : 'Katalog Produk Mitra (Supabase)'}
                  </h2>
                  <p className="mt-0.5 text-xs text-secondary">
                    {activePartner.name} ({partnerListings.length}{' '}
                    {isEnglish ? 'listings' : 'produk'})
                  </p>
                </div>
                <span className="vt-badge-live">Partner Attribution Active</span>
              </div>

              {partnerListings.length === 0 ? (
                <p className="py-6 text-sm text-secondary">
                  {isEnglish
                    ? 'No persisted partner products for this store yet. Publish one from the form to display it on /market.'
                    : 'Belum ada produk mitra tersimpan untuk toko ini. Terbitkan produk baru agar tampil otomatis di /market.'}
                </p>
              ) : (
                <ul className="mt-4 space-y-3">
                  {partnerListings.map((item) => (
                    <li
                      key={item.id}
                      className="box-border flex w-full max-w-full min-w-0 flex-col gap-3 rounded-lg border border-default bg-canvas p-3.5 sm:flex-row sm:items-start sm:justify-between"
                    >
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 rounded border border-accent-primary/35 bg-accent-subtle px-2 py-0.5 text-[11px] font-semibold text-accent-hover">
                            <Store className="h-3 w-3 shrink-0" aria-hidden="true" />
                            <span>
                              {isEnglish ? 'Partner' : 'Mitra'}: {item.partnerName}
                            </span>
                          </span>
                          {item.partnerVerified && (
                            <span className="vt-badge-live inline-flex items-center gap-1 text-[10px]">
                              <BadgeCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
                              <span>Partner Verified</span>
                            </span>
                          )}
                          <span className="rounded border border-default bg-subtle px-2 py-0.5 text-[10px] font-medium text-secondary">
                            {item.conditionGrade}
                          </span>
                        </div>
                        <Link
                          href={`/market/${encodeURIComponent(item.slug || item.id)}`}
                          className="block break-words text-sm font-bold text-primary hover:text-accent-cta"
                        >
                          {item.title}
                        </Link>
                        {item.specsSummary && (
                          <p className="break-words font-mono text-[11px] text-secondary">
                            {item.specsSummary}
                          </p>
                        )}
                        {item.partnerNotes && (
                          <p className="break-words text-xs text-secondary">{item.partnerNotes}</p>
                        )}
                      </div>

                      <div className="flex shrink-0 flex-row items-center justify-between gap-3 sm:flex-col sm:items-end">
                        <div className="text-left sm:text-right">
                          <p className="font-mono text-sm font-bold tabular-nums text-primary">
                            {formatIdr(item.price)}
                          </p>
                          <p className="font-mono text-[11px] tabular-nums text-secondary">
                            {isEnglish ? 'Stock' : 'Stok'}: {item.stockQuantity}
                          </p>
                        </div>
                        {canDeleteListing(item) && (
                          <button
                            type="button"
                            disabled={deletingId === item.id}
                            onClick={() => void handleDeleteListing(item)}
                            aria-label={
                              isEnglish ? `Remove ${item.title}` : `Hapus ${item.title}`
                            }
                            className={`inline-flex min-h-11 items-center gap-1 rounded-lg border border-rose-500/35 bg-surface px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-500/10 disabled:opacity-50 dark:text-rose-300 ${focusRing}`}
                          >
                            {deletingId === item.id ? (
                              <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                            ) : (
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            <span>{isEnglish ? 'Remove' : 'Hapus'}</span>
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Read-Only Partner Financial Status (Strictly Non-Editable) */}
            {partnerSummary && (
              <section
                aria-label={isEnglish ? 'Read-only partner financial status' : 'Status keuangan mitra hanya baca'}
                className="box-border w-full max-w-full min-w-0 space-y-4 rounded-xl border border-default bg-surface p-4 shadow-sm sm:p-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-default pb-3">
                  <div>
                    <h2 className="flex items-center gap-2 font-sans text-lg font-bold text-primary">
                      <ShieldCheck className="h-5 w-5 text-accent-cta" strokeWidth={1.75} aria-hidden="true" />
                      <span>
                        {isEnglish
                          ? 'Partner Financial Status'
                          : 'Ringkasan Keuangan Mitra'}
                      </span>
                    </h2>
                    <p className="mt-0.5 text-xs text-secondary">
                      {isEnglish
                        ? 'Commission rate & settlement figures are locked and derived strictly from live Supabase orders.'
                        : 'Tarif komisi dan pencairan bersifat tetap (hanya baca) dan dihitung langsung dari pesanan Supabase.'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-md border border-default bg-canvas px-2.5 py-1 font-mono text-[11px] font-semibold text-primary">
                      <Lock className="h-3 w-3 text-accent-cta" aria-hidden="true" />
                      <span>Immutable Ledger · Read-Only</span>
                    </span>
                    <span className={hasPartnerTransactions ? 'vt-badge-live' : 'vt-badge-sample'}>
                      {hasPartnerTransactions
                        ? 'Live'
                        : isEnglish
                          ? 'No Transactions Yet'
                          : 'Belum Ada Transaksi'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <div className="rounded-lg border border-default bg-canvas p-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-secondary">
                      {isEnglish ? 'Gross Sales' : 'Omzet Kotor'}
                    </p>
                    <p className="mt-1.5 font-mono text-sm font-bold tabular-nums text-primary sm:text-base">
                      {formatIdr(partnerSummary.grossSales)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-default bg-canvas p-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-secondary">
                      {isEnglish ? 'Platform Fee' : 'Komisi Platform'} (
                      {(partnerSummary.commissionRate * 100).toFixed(1)}%)
                    </p>
                    <p className="mt-1.5 font-mono text-sm font-bold tabular-nums text-primary sm:text-base">
                      {formatIdr(partnerSummary.platformFee)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-default bg-canvas p-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-secondary">
                      {isEnglish ? 'Pending Escrow' : 'Escrow Tertahan'}
                    </p>
                    <p className="mt-1.5 font-mono text-sm font-bold tabular-nums text-primary sm:text-base">
                      {formatIdr(partnerSummary.pendingEscrow)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-default bg-accent-subtle p-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-accent-hover">
                      {isEnglish ? 'Settled Payout' : 'Dana Tersedia'}
                    </p>
                    <p className="mt-1.5 font-mono text-sm font-bold tabular-nums text-primary sm:text-base">
                      {formatIdr(partnerSummary.settledPayout)}
                    </p>
                  </div>
                </div>

                {partnerLedger.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-default bg-canvas p-4 text-xs text-secondary">
                    {isEnglish
                      ? 'No transactions recorded yet for this partner. Completed and escrow orders for your /market listings will appear automatically on this immutable ledger.'
                      : 'Belum ada transaksi tercatat untuk mitra ini. Pesanan yang masuk dari produk mitra Anda di /market akan muncul otomatis pada buku besar ini.'}
                  </p>
                ) : (
                  <ul className="divide-y divide-default rounded-lg border border-default bg-canvas">
                    {partnerLedger.map((entry) => {
                      const status = settlementMeta(entry.settlementStatus, isEnglish);
                      return (
                        <li
                          key={entry.id}
                          className="flex flex-col gap-2 px-3.5 py-3 text-xs sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono font-bold text-primary">{entry.id}</span>
                              <span className="font-mono text-secondary">{entry.orderRef}</span>
                              <span className={status.cls}>{status.label}</span>
                            </div>
                            <p className="mt-1 truncate font-medium text-primary">{entry.productTitle}</p>
                            <p className="mt-0.5 font-mono text-[11px] text-secondary">
                              {formatLedgerDate(entry.recordedAt, isEnglish)} · Hash {entry.auditHash}
                            </p>
                          </div>
                          <div className="shrink-0 text-left font-mono tabular-nums sm:text-right">
                            <p className="text-sm font-bold text-primary">
                              {formatIdr(entry.netPartnerAmount)}
                            </p>
                            <p className="text-[11px] text-secondary">
                              {isEnglish ? 'Gross' : 'Kotor'} {formatIdr(entry.grossAmount)}
                            </p>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
