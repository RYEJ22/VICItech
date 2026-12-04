import { randomBytes } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  isProductCategory,
  isProductStockStatus,
  isValidMediaUrl,
  normalizeProductRecord,
  slugifyProductTitle,
} from '@/lib/admin/products-validation';
import { fetchLivePartnerAudit } from '@/lib/partners/partner-audit-server';
import {
  PARTNER_CONDITION_GRADES,
  getPartnerCategoryFallbackImage,
  parsePartnerSpecsSummary,
  productRowToPartnerListing,
} from '@/lib/partners/partner-commerce';
import type { PartnerConditionGrade } from '@/lib/partners/partner-commerce';
import { verifyAdminRole } from '@/lib/supabase/admin-auth';
import { createClient } from '@/lib/supabase/server';
import type { Database, Json } from '@/types/database.types';

export const dynamic = 'force-dynamic';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FORBIDDEN_FINANCIAL_KEYS = new Set([
  'cost_price',
  'commission_rate',
  'platform_fee',
  'settled_payout',
  'pending_escrow',
  'cash_status',
  'paid_amount',
  'cogs_amount',
  'gateway_fee',
]);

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

function createReadOnlyOrderAuditClient(): SupabaseClient<Database> | undefined {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey || url.includes('your-project')) {
    return undefined;
  }
  return createSupabaseClient<Database>(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function revalidatePartnerCatalogPaths(slug?: string): void {
  revalidatePath('/partner');
  revalidatePath('/market');
  revalidatePath('/admin');
  revalidatePath('/admin/products');
  revalidatePath('/market/[id]', 'page');
  if (slug) {
    revalidatePath(`/market/${encodeURIComponent(slug)}`);
  }
}

export async function GET(): Promise<NextResponse> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    let isAdmin = false;
    if (user) {
      const check = await verifyAdminRole(supabase, user);
      isAdmin = check.isAdmin === true;
    }

    const ordersClient = user
      ? isAdmin
        ? supabase
        : createReadOnlyOrderAuditClient()
      : undefined;

    const audit = await fetchLivePartnerAudit(supabase, {
      includeOrders: Boolean(user && (isAdmin || ordersClient)),
      ordersClient: ordersClient ?? supabase,
    });

    return NextResponse.json(
      {
        ...audit,
        currentUserId: user?.id ?? null,
        isAdmin,
        canAuditOrders: Boolean(user && (isAdmin || ordersClient)),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error: unknown) {
    console.error('[ViciTech] Partner products GET failed:', error);
    return NextResponse.json(
      { error: 'Gagal memuat data produk dan status mitra dari Supabase.' },
      { status: 500 },
    );
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: 'Silakan masuk terlebih dahulu untuk menerbitkan produk mitra.' },
        { status: 401 },
      );
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: 'Format data produk tidak valid.' }, { status: 400 });
    }
    if (!isRecord(body)) {
      return NextResponse.json({ error: 'Payload produk harus berupa objek JSON.' }, { status: 400 });
    }

    // Explicitly block any attempt to inject financial or settlement fields from the client
    for (const forbiddenKey of FORBIDDEN_FINANCIAL_KEYS) {
      if (forbiddenKey in body) {
        return NextResponse.json(
          { error: 'Kolom finansial dan komisi bersifat hanya baca dan tidak dapat diubah mitra.' },
          { status: 403 },
        );
      }
    }

    const partnerId = typeof body.partnerId === 'string' ? body.partnerId.trim() : '';
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const rawCategory = typeof body.category === 'string' ? body.category.trim() : '';
    const rawStockStatus = typeof body.stockStatus === 'string' ? body.stockStatus.trim() : 'ready';
    const rawCondition = typeof body.conditionGrade === 'string' ? body.conditionGrade.trim() : '';
    const specsSummary = typeof body.specsSummary === 'string' ? body.specsSummary.trim().slice(0, 240) : '';
    const partnerNotes = typeof body.partnerNotes === 'string' ? body.partnerNotes.trim().slice(0, 280) : '';
    const rawImageUrl = typeof body.imageUrl === 'string' ? body.imageUrl.trim() : '';
    const price = Number(body.price);
    const stockQuantity = Number(body.stockQuantity);

    if (!UUID_RE.test(partnerId)) {
      return NextResponse.json(
        { error: 'Pilih akun mitra resmi dari direktori Supabase sebelum menerbitkan produk.' },
        { status: 400 },
      );
    }
    if (title.length < 4 || title.length > 120) {
      return NextResponse.json({ error: 'Judul produk harus 4–120 karakter.' }, { status: 400 });
    }
    if (!isProductCategory(rawCategory)) {
      return NextResponse.json({ error: 'Kategori produk tidak valid.' }, { status: 400 });
    }
    if (!isProductStockStatus(rawStockStatus)) {
      return NextResponse.json({ error: 'Status ketersediaan stok tidak valid.' }, { status: 400 });
    }
    if (!Number.isFinite(price) || price < 10_000 || price > 2_000_000_000) {
      return NextResponse.json({ error: 'Harga produk minimal Rp 10.000.' }, { status: 400 });
    }
    if (!Number.isInteger(stockQuantity) || stockQuantity < 0 || stockQuantity > 999) {
      return NextResponse.json({ error: 'Jumlah stok harus bilangan bulat 0–999.' }, { status: 400 });
    }

    const conditionGrade: PartnerConditionGrade = (
      PARTNER_CONDITION_GRADES as readonly string[]
    ).includes(rawCondition)
      ? (rawCondition as PartnerConditionGrade)
      : 'New Sealed';

    const db = supabase as unknown as SupabaseClient;
    let partnerLookup = await db
      .from('partners')
      .select('id, name, city, is_verified, owner_user_id')
      .eq('id', partnerId)
      .maybeSingle();

    if (partnerLookup.error && isMissingColumnError(partnerLookup.error)) {
      partnerLookup = await db
        .from('partners')
        .select('id, name, city, is_verified')
        .eq('id', partnerId)
        .maybeSingle();
    }

    if (partnerLookup.error || !partnerLookup.data) {
      return NextResponse.json(
        { error: 'Profil mitra tidak ditemukan di database Supabase.' },
        { status: 404 },
      );
    }

    const partnerRow = partnerLookup.data as Record<string, unknown>;
    const partnerName = typeof partnerRow.name === 'string' ? partnerRow.name.trim() : 'Mitra ViciTech';
    const partnerCity = typeof partnerRow.city === 'string' ? partnerRow.city.trim() : 'Indonesia';
    const partnerVerified = Boolean(partnerRow.is_verified);
    const ownerUserId =
      typeof partnerRow.owner_user_id === 'string' ? partnerRow.owner_user_id.trim() : '';

    const { isAdmin } = await verifyAdminRole(supabase, user);
    if (ownerUserId && ownerUserId !== user.id && !isAdmin) {
      return NextResponse.json(
        { error: 'Akun Anda tidak terdaftar sebagai pengelola mitra ini.' },
        { status: 403 },
      );
    }

    const effectiveStockStatus = stockQuantity === 0 ? 'sold_out' : rawStockStatus;
    const imageUrl =
      rawImageUrl && isValidMediaUrl(rawImageUrl)
        ? rawImageUrl
        : getPartnerCategoryFallbackImage(rawCategory);
    const suffix = randomBytes(3).toString('hex');
    const slug = `${slugifyProductTitle(title) || 'partner-product'}-${suffix}`;
    const specs = parsePartnerSpecsSummary(specsSummary, conditionGrade);
    const metadata: Record<string, Json> = {
      partner_id: partnerId,
      partner_name: partnerName,
      partner_city: partnerCity,
      partner_verified: partnerVerified,
      partner_notes: partnerNotes,
      condition_grade: conditionGrade,
      listing_source: 'partner_supabase',
      stock_quantity: stockQuantity,
      created_by_user_id: user.id,
    };

    const descriptionParts = [
      partnerNotes,
      specsSummary ? `Spesifikasi: ${specsSummary}.` : '',
      `Disediakan oleh mitra resmi ${partnerName} (${partnerCity}).`,
    ].filter(Boolean);

    const nowIso = new Date().toISOString();
    const baseInsert = {
      slug,
      title,
      description: descriptionParts.join(' '),
      price: Math.round(price),
      category: rawCategory,
      seller_type: 'partner' as const,
      specs,
      metadata,
      images: [imageUrl],
      stock_status: effectiveStockStatus,
      is_preset: false,
      preset_components: [],
      reviewed_by_name: partnerName,
      reviewed_by_avatar: null,
      review_quote: partnerNotes || null,
      review_video_url: null,
      updated_at: nowIso,
    };

    const extendedInsert = {
      ...baseInsert,
      partner_id: partnerId,
      created_by_user_id: user.id,
      stock_quantity: stockQuantity,
      image_url: imageUrl,
      gallery_urls: [imageUrl],
    };

    let insertRes = await db.from('products').insert(extendedInsert).select('*').single();

    if (insertRes.error && isMissingColumnError(insertRes.error)) {
      insertRes = await db.from('products').insert(baseInsert).select('*').single();
    }

    if (insertRes.error || !insertRes.data) {
      if (insertRes.error?.code === '42501') {
        return NextResponse.json(
          {
            error:
              'Izin RLS penyimpanan produk mitra belum aktif. Terapkan migrasi SQL 20261204_partner_products_and_audit.sql atau masuk sebagai admin.',
          },
          { status: 403 },
        );
      }
      return NextResponse.json(
        {
          error: insertRes.error?.message
            ? `Gagal menerbitkan produk mitra: ${insertRes.error.message}`
            : 'Gagal menerbitkan produk mitra ke Supabase.',
        },
        { status: 500 },
      );
    }

    const normalizedProduct = normalizeProductRecord(
      insertRes.data as Database['public']['Tables']['products']['Row'],
    );
    const listing = productRowToPartnerListing(normalizedProduct);
    revalidatePartnerCatalogPaths(normalizedProduct.slug);

    return NextResponse.json(
      { product: normalizedProduct, listing },
      { status: 201 },
    );
  } catch (error: unknown) {
    console.error('[ViciTech] Partner products POST failed:', error);
    return NextResponse.json(
      { error: 'Terjadi kesalahan saat menerbitkan produk mitra.' },
      { status: 500 },
    );
  }
}

export async function DELETE(request: Request): Promise<NextResponse> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Silakan masuk terlebih dahulu.' }, { status: 401 });
    }

    const url = new URL(request.url);
    const productId = url.searchParams.get('id')?.trim() ?? '';
    if (!UUID_RE.test(productId)) {
      return NextResponse.json({ error: 'ID produk tidak valid.' }, { status: 400 });
    }

    const db = supabase as unknown as SupabaseClient;
    const { data: existing, error: fetchError } = await db
      .from('products')
      .select('*')
      .eq('id', productId)
      .maybeSingle();

    if (fetchError || !existing) {
      return NextResponse.json({ error: 'Produk mitra tidak ditemukan.' }, { status: 404 });
    }

    const row = existing as Record<string, unknown>;
    if (row.seller_type !== 'partner') {
      return NextResponse.json(
        { error: 'Hanya produk mitra yang dapat dihapus dari Portal Mitra.' },
        { status: 403 },
      );
    }

    const { isAdmin } = await verifyAdminRole(supabase, user);
    const meta = isRecord(row.metadata) ? row.metadata : {};
    const creatorId =
      (typeof row.created_by_user_id === 'string' && row.created_by_user_id) ||
      (typeof meta.created_by_user_id === 'string' ? meta.created_by_user_id : '');

    if (!isAdmin && creatorId !== user.id) {
      return NextResponse.json(
        { error: 'Anda hanya dapat menghapus produk mitra yang Anda terbitkan.' },
        { status: 403 },
      );
    }

    const { error: deleteError } = await db.from('products').delete().eq('id', productId);
    if (deleteError) {
      return NextResponse.json(
        { error: `Gagal menghapus produk mitra: ${deleteError.message}` },
        { status: deleteError.code === '42501' ? 403 : 500 },
      );
    }

    revalidatePartnerCatalogPaths(typeof row.slug === 'string' ? row.slug : undefined);
    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    console.error('[ViciTech] Partner products DELETE failed:', error);
    return NextResponse.json(
      { error: 'Terjadi kesalahan saat menghapus produk mitra.' },
      { status: 500 },
    );
  }
}
