import type { Metadata } from 'next';
import type { ReactElement } from 'react';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { SiteFooter } from '@/components/features/footer/site-footer';
import { PartnerWorkspace } from '@/components/features/partner/partner-workspace';
import { fetchLivePartnerAudit } from '@/lib/partners/partner-audit-server';
import type { PartnerAuditSnapshot } from '@/lib/partners/partner-commerce';
import { verifyAdminRole } from '@/lib/supabase/admin-auth';
import { createClient } from '@/lib/supabase/server';
import type { Database } from '@/types/database.types';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Portal Mitra & Katalog Partner | ViciTech OS',
  description:
    'Tambah produk mitra dengan atribusi otomatis ke Market ViciTech dan pantau status keuangan mitra secara read-only.',
};

const EMPTY_AUDIT: PartnerAuditSnapshot = {
  partners: [],
  listings: [],
  summaries: [],
  ledger: [],
  dataSource: 'unavailable',
  hasTransactions: false,
  fetchedAt: '',
};

export default async function PartnerWorkspacePage(): Promise<ReactElement> {
  let initialAudit: PartnerAuditSnapshot = EMPTY_AUDIT;
  let currentUserId: string | null = null;
  let isAdmin = false;

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    currentUserId = user?.id ?? null;

    if (user) {
      const roleCheck = await verifyAdminRole(supabase, user);
      isAdmin = roleCheck.isAdmin === true;
    }

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const serviceOrderClient =
      user && !isAdmin && url && serviceKey && !url.includes('your-project')
        ? createSupabaseClient<Database>(url, serviceKey, {
            auth: { persistSession: false, autoRefreshToken: false },
          })
        : undefined;

    initialAudit = await fetchLivePartnerAudit(supabase, {
      includeOrders: Boolean(user && (isAdmin || serviceOrderClient)),
      ordersClient: serviceOrderClient ?? supabase,
    });
  } catch {
    initialAudit = {
      ...EMPTY_AUDIT,
      fetchedAt: new Date().toISOString(),
      warning: 'Koneksi Supabase belum aktif. Periksa konfigurasi environment Anda.',
    };
  }

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-primary antialiased">
      <main className="min-w-0 flex-1 overflow-x-clip">
        <PartnerWorkspace
          initialAudit={initialAudit}
          currentUserId={currentUserId}
          isAdmin={isAdmin}
        />
      </main>
      <SiteFooter />
    </div>
  );
}
