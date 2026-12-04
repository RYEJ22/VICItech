import { createHash } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { PartnerRow } from '@/lib/admin/partners-validation';
import { normalizeProductRecord } from '@/lib/admin/products-validation';
import type { ProductRow } from '@/lib/admin/products-validation';
import type { Database } from '@/types/database.types';
import {
  computePartnerFinancialSummaries,
  extractPartnerAttribution,
  productRowToPartnerListing,
  toLivePartnerProfiles,
} from './partner-commerce';
import type {
  PartnerAccountProfile,
  PartnerAuditSnapshot,
  PartnerLedgerEntry,
  PartnerListingRecord,
  PartnerSettlementStatus,
} from './partner-commerce';

// ── Constants ──

const CANCELLED_STATUSES = new Set(['cancelled', 'canceled', 'dibatalkan', 'batal']);
const PARTNER_COLUMNS_EXTENDED =
  'id, name, type, address, city, gmaps_url, latitude, longitude, is_verified, whatsapp_number, commission_rate, owner_user_id, created_at, updated_at';
const PARTNER_COLUMNS_BASE =
  'id, name, type, address, city, gmaps_url, latitude, longitude, is_verified, whatsapp_number, created_at, updated_at';
const ORDER_AUDIT_COLUMNS =
  'id, order_number, product_name, items, order_summary, total_price, status, payment_status, cash_status, paid_amount, created_at';
const ORDER_AUDIT_BASE_COLUMNS =
  'id, order_number, product_name, items, order_summary, total_price, status, created_at';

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

function readStr(rec: Record<string, unknown>, key: string): string {
  const val = rec[key];
  return typeof val === 'string' ? val.trim() : '';
}

function normalizeTitleKey(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function deriveSettlementStatus(order: Record<string, unknown>): PartnerSettlementStatus {
  const status = readStr(order, 'status').toLowerCase();
  const paymentStatus = readStr(order, 'payment_status').toLowerCase();
  const cashStatus = readStr(order, 'cash_status').toLowerCase();

  if (
    cashStatus === 'settled' ||
    (paymentStatus === 'paid' &&
      (status === 'completed' ||
        status === 'delivered' ||
        status === 'done' ||
        status === 'selesai'))
  ) {
    return 'settled';
  }

  if (
    status.includes('qc') ||
    status.includes('testing') ||
    status.includes('burn') ||
    status === 'pending_qc'
  ) {
    return 'qc_hold';
  }

  return 'pending_escrow';
}

function buildAuditFingerprint(parts: readonly (string | number)[]): string {
  const digest = createHash('sha256').update(parts.join('|')).digest('hex');
  return `0x${digest.slice(0, 8)}...${digest.slice(-6)}`;
}

interface MatchedOrderLine {
  readonly partnerId: string;
  readonly partnerName: string;
  readonly partnerCity: string;
  readonly commissionRate: number;
  readonly productTitle: string;
  readonly grossAmount: number;
}

function resolveOrderPartnerLines(
  order: Record<string, unknown>,
  partnersById: ReadonlyMap<string, PartnerAccountProfile>,
  partnersByName: ReadonlyMap<string, PartnerAccountProfile>,
  partnerProductsById: ReadonlyMap<string, ProductRow>,
  partnerProductsByTitle: ReadonlyMap<string, ProductRow>,
): readonly MatchedOrderLine[] {
  const totalOrderPrice = Math.max(0, Math.round(Number(order.total_price) || 0));
  const summary = isRecord(order.order_summary) ? order.order_summary : {};
  const rawItems = Array.isArray(order.items)
    ? order.items
    : Array.isArray(summary.items)
      ? summary.items
      : [];

  const matches: MatchedOrderLine[] = [];

  const resolvePartnerInfo = (
    candidatePartnerId: string,
    candidatePartnerName: string,
    matchedProduct?: ProductRow,
  ): {
    readonly partnerId: string;
    readonly partnerName: string;
    readonly partnerCity: string;
    readonly commissionRate: number;
  } | null => {
    const productAttr = matchedProduct ? extractPartnerAttribution(matchedProduct) : null;
    const resolvedId = candidatePartnerId || productAttr?.partnerId || '';
    const resolvedName = candidatePartnerName || productAttr?.partnerName || '';

    const byId = resolvedId ? partnersById.get(resolvedId) : undefined;
    if (byId) {
      return {
        partnerId: byId.id,
        partnerName: byId.name,
        partnerCity: byId.city,
        commissionRate: byId.commissionRate,
      };
    }

    const byName = resolvedName ? partnersByName.get(normalizeTitleKey(resolvedName)) : undefined;
    if (byName) {
      return {
        partnerId: byName.id,
        partnerName: byName.name,
        partnerCity: byName.city,
        commissionRate: byName.commissionRate,
      };
    }

    if (resolvedName || productAttr?.isPartnerListing) {
      const safeName = resolvedName || 'Mitra Resmi ViciTech';
      return {
        partnerId: resolvedId || `partner:${normalizeTitleKey(safeName)}`,
        partnerName: safeName,
        partnerCity: productAttr?.partnerCity || 'Indonesia',
        commissionRate: 0.065,
      };
    }

    return null;
  };

  for (const rawItem of rawItems) {
    if (!isRecord(rawItem)) continue;
    const itemId = readStr(rawItem, 'id');
    const itemName = readStr(rawItem, 'name') || readStr(rawItem, 'title');
    const explicitPartnerId = readStr(rawItem, 'partnerId') || readStr(rawItem, 'partner_id');
    const explicitPartnerName = readStr(rawItem, 'partnerName') || readStr(rawItem, 'partner_name');
    const explicitSellerType = readStr(rawItem, 'sellerType') || readStr(rawItem, 'seller_type');

    const matchedProduct =
      (itemId ? partnerProductsById.get(itemId) : undefined) ??
      (itemName ? partnerProductsByTitle.get(normalizeTitleKey(itemName)) : undefined);

    if (!matchedProduct && !explicitPartnerId && !explicitPartnerName && explicitSellerType !== 'partner') {
      continue;
    }

    const partner = resolvePartnerInfo(explicitPartnerId, explicitPartnerName, matchedProduct);
    if (!partner) continue;

    const unitPrice = Math.max(0, Math.round(Number(rawItem.unitPrice ?? rawItem.price) || 0));
    const quantity = Math.max(1, Math.round(Number(rawItem.quantity) || 1));
    const lineGross =
      unitPrice > 0
        ? unitPrice * quantity
        : rawItems.length === 1
          ? totalOrderPrice
          : 0;

    if (lineGross <= 0) continue;

    matches.push({
      partnerId: partner.partnerId,
      partnerName: partner.partnerName,
      partnerCity: partner.partnerCity,
      commissionRate: partner.commissionRate,
      productTitle: itemName || matchedProduct?.title || readStr(order, 'product_name') || 'Produk Mitra',
      grossAmount: lineGross,
    });
  }

  // Fallback for direct single-product orders where line items weren't populated
  if (matches.length === 0 && totalOrderPrice > 0) {
    const productName = readStr(order, 'product_name');
    const summaryPartnerId = readStr(summary, 'partner_id') || readStr(summary, 'partnerId');
    const summaryPartnerName = readStr(summary, 'partner_name') || readStr(summary, 'partnerName');
    const matchedProduct = productName
      ? partnerProductsByTitle.get(normalizeTitleKey(productName))
      : undefined;

    if (matchedProduct || summaryPartnerId || summaryPartnerName) {
      const partner = resolvePartnerInfo(summaryPartnerId, summaryPartnerName, matchedProduct);
      if (partner) {
        matches.push({
          partnerId: partner.partnerId,
          partnerName: partner.partnerName,
          partnerCity: partner.partnerCity,
          commissionRate: partner.commissionRate,
          productTitle: productName || matchedProduct?.title || 'Produk Mitra',
          grossAmount: totalOrderPrice,
        });
      }
    }
  }

  return matches;
}

// ── Live Supabase Read-Only Audit Query ──

export async function fetchLivePartnerAudit(
  supabase: SupabaseClient<Database>,
  options?: {
    readonly includeOrders?: boolean | undefined;
    readonly ordersClient?: SupabaseClient<Database> | undefined;
  },
): Promise<PartnerAuditSnapshot> {
  const fetchedAt = new Date().toISOString();
  const db = supabase as unknown as SupabaseClient;
  const orderDb = (options?.ordersClient ?? supabase) as unknown as SupabaseClient;

  // 1. Load live partners (fallback gracefully if commission_rate/owner_user_id not migrated yet)
  const primaryPartnersRes = await db
    .from('partners')
    .select(PARTNER_COLUMNS_EXTENDED)
    .order('is_verified', { ascending: false })
    .order('city', { ascending: true })
    .order('name', { ascending: true })
    .limit(200);

  let partnersData: readonly unknown[] | null = primaryPartnersRes.data;
  let partnersError = primaryPartnersRes.error;

  if (partnersError && isMissingColumnError(partnersError)) {
    const fallbackPartnersRes = await db
      .from('partners')
      .select(PARTNER_COLUMNS_BASE)
      .order('is_verified', { ascending: false })
      .order('city', { ascending: true })
      .order('name', { ascending: true })
      .limit(200);
    partnersData = fallbackPartnersRes.data;
    partnersError = fallbackPartnersRes.error;
  }

  // 2. Load live partner products from public.products
  const productsRes = await db
    .from('products')
    .select('*')
    .eq('seller_type', 'partner')
    .order('created_at', { ascending: false })
    .limit(500);

  if (partnersError && productsRes.error) {
    return {
      partners: [],
      listings: [],
      summaries: [],
      ledger: [],
      dataSource: 'unavailable',
      hasTransactions: false,
      fetchedAt,
      warning: 'Gagal memuat data mitra dan katalog dari Supabase.',
    };
  }

  const rawPartners = (partnersData ?? []) as readonly (PartnerRow & {
    readonly commission_rate?: number | null;
  })[];
  const partnerProfiles = toLivePartnerProfiles(rawPartners);
  const partnersById = new Map<string, PartnerAccountProfile>();
  const partnersByName = new Map<string, PartnerAccountProfile>();
  for (const partner of partnerProfiles) {
    partnersById.set(partner.id, partner);
    partnersByName.set(normalizeTitleKey(partner.name), partner);
  }

  const normalizedPartnerProducts: ProductRow[] = (productsRes.data ?? []).map((row) =>
    normalizeProductRecord(row as Database['public']['Tables']['products']['Row']),
  );
  const listings: PartnerListingRecord[] = normalizedPartnerProducts.map((product) =>
    productRowToPartnerListing(product, partnersById),
  );

  const partnerProductsById = new Map<string, ProductRow>();
  const partnerProductsByTitle = new Map<string, ProductRow>();
  for (const product of normalizedPartnerProducts) {
    partnerProductsById.set(product.id, product);
    partnerProductsByTitle.set(normalizeTitleKey(product.title), product);
  }

  // 3. Load live orders (strictly read-only) when requested
  const ledger: PartnerLedgerEntry[] = [];
  let warning: string | undefined;

  if (options?.includeOrders !== false) {
    const primaryOrdersRes = await orderDb
      .from('orders')
      .select(ORDER_AUDIT_COLUMNS)
      .order('created_at', { ascending: false })
      .limit(5000);

    let ordersData: readonly unknown[] | null = primaryOrdersRes.data;
    let ordersError = primaryOrdersRes.error;

    if (ordersError && isMissingColumnError(ordersError)) {
      const fallbackOrdersRes = await orderDb
        .from('orders')
        .select(ORDER_AUDIT_BASE_COLUMNS)
        .order('created_at', { ascending: false })
        .limit(5000);
      ordersData = fallbackOrdersRes.data;
      ordersError = fallbackOrdersRes.error;
    }

    if (ordersError) {
      warning = 'Daftar pesanan belum dapat diaudit saat ini; menampilkan katalog mitra aktif.';
    } else {
      const orderRows = (ordersData ?? []) as readonly Record<string, unknown>[];
      for (const order of orderRows) {
        const statusLower = readStr(order, 'status').toLowerCase();
        if (CANCELLED_STATUSES.has(statusLower)) continue;

        const lines = resolveOrderPartnerLines(
          order,
          partnersById,
          partnersByName,
          partnerProductsById,
          partnerProductsByTitle,
        );
        if (lines.length === 0) continue;

        const orderId = readStr(order, 'id');
        const orderRef = readStr(order, 'order_number') || orderId.slice(0, 12).toUpperCase();
        const recordedAt = readStr(order, 'created_at') || fetchedAt;
        const settlementStatus = deriveSettlementStatus(order);

        lines.forEach((line, index) => {
          const platformFee = Math.round(line.grossAmount * line.commissionRate);
          const netPartnerAmount = Math.max(0, line.grossAmount - platformFee);
          const shortOrderCode = orderId.replace(/-/g, '').slice(0, 6).toUpperCase() || '000000';
          const entryId =
            lines.length > 1
              ? `LDG-${shortOrderCode}-${index + 1}`
              : `LDG-${shortOrderCode}`;

          ledger.push({
            id: entryId,
            orderRef,
            partnerId: line.partnerId,
            partnerName: line.partnerName,
            partnerCity: line.partnerCity,
            productTitle: line.productTitle,
            grossAmount: line.grossAmount,
            commissionRate: line.commissionRate,
            platformFee,
            netPartnerAmount,
            settlementStatus,
            recordedAt,
            auditHash: buildAuditFingerprint([
              orderId,
              line.partnerId,
              line.grossAmount,
              platformFee,
              settlementStatus,
              recordedAt,
            ]),
            dataSource: 'live',
          });
        });
      }
    }
  }

  const summaries = computePartnerFinancialSummaries(ledger, partnerProfiles, listings);

  return {
    partners: partnerProfiles,
    listings,
    summaries,
    ledger,
    dataSource: 'live',
    hasTransactions: ledger.length > 0,
    fetchedAt,
    warning,
  };
}
