import { NextResponse } from 'next/server';
import { fetchLivePartnerAudit } from '@/lib/partners/partner-audit-server';
import { verifyAdminRole } from '@/lib/supabase/admin-auth';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

/**
 * Strictly read-only admin endpoint for Partner Financial Status & Settlement Ledger.
 * Mutations (POST/PUT/PATCH/DELETE) are intentionally unsupported to preserve ledger immutability.
 */
export async function GET(): Promise<NextResponse> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Sesi admin tidak tersedia.' }, { status: 401 });
    }

    const { isAdmin } = await verifyAdminRole(supabase, user);
    if (!isAdmin) {
      return NextResponse.json({ error: 'Akses admin diperlukan.' }, { status: 403 });
    }

    const audit = await fetchLivePartnerAudit(supabase, { includeOrders: true });
    return NextResponse.json(audit, {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error: unknown) {
    console.error('[ViciTech] Admin partner audit GET failed:', error);
    return NextResponse.json(
      { error: 'Gagal memuat audit keuangan mitra dari Supabase.' },
      { status: 500 },
    );
  }
}
