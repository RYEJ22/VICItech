import { listUserPresets } from '@/lib/supabase';
import { getSupabaseBrowserClient, isSupabaseAuthConfigured } from '@/lib/supabase/client';
import { sanitizeUserText } from '@/lib/validation/sanitize-text';

// ── Types ──

export type ServiceConsultationGoal = 'bench_qc' | 'upgrade_repaste' | 'repair_diagnostic';

export interface ServicePresetOption {
  readonly id: string;
  readonly name: string;
  readonly role: string;
  readonly unitTotal: number;
  readonly partsSummary: string;
  readonly partsLines: readonly string[];
  readonly source: 'supabase' | 'local';
}

export interface ServiceGoalMeta {
  readonly id: ServiceConsultationGoal;
  readonly idLabel: string;
  readonly enLabel: string;
}

export interface QcMilestoneMeta {
  readonly id: 'submitted' | 'bench_qc' | 'verified' | 'completed';
  readonly stepNumber: number;
  readonly idLabel: string;
  readonly enLabel: string;
  readonly idNote: string;
  readonly enNote: string;
}

// ── Constants ──

export const SERVICE_GOAL_OPTIONS: readonly ServiceGoalMeta[] = [
  {
    id: 'bench_qc',
    idLabel: 'Rakit & Uji Bench QC',
    enLabel: 'Build & Bench QC',
  },
  {
    id: 'upgrade_repaste',
    idLabel: 'Upgrade RAM/SSD & Repaste',
    enLabel: 'RAM/SSD Upgrade & Repaste',
  },
  {
    id: 'repair_diagnostic',
    idLabel: 'Diagnostik & Servis Hardware',
    enLabel: 'Hardware Diagnostic & Repair',
  },
];

export const QC_MILESTONES: readonly QcMilestoneMeta[] = [
  {
    id: 'submitted',
    stepNumber: 1,
    idLabel: 'Pesanan Masuk',
    enLabel: 'Submitted',
    idNote: 'Unit terdaftar di antrean perakitan',
    enNote: 'Unit queued for intake & build',
  },
  {
    id: 'bench_qc',
    stepNumber: 2,
    idLabel: 'Uji Bench QC',
    enLabel: 'Bench QC',
    idNote: 'Inspeksi termal & beban daya 4 jam',
    enNote: '4h thermal & power load inspection',
  },
  {
    id: 'verified',
    stepNumber: 3,
    idLabel: 'Terverifikasi QC',
    enLabel: 'Verified',
    idNote: 'Lolos 15 titik cek & terbit serial',
    enNote: 'Passed 15-point QC & serial issued',
  },
  {
    id: 'completed',
    stepNumber: 4,
    idLabel: 'Selesai / Dikirim',
    enLabel: 'Completed',
    idNote: 'Siap diambil atau dikirim kurir',
    enNote: 'Delivered or ready for pickup',
  },
];

export const SIMULATED_DEMO_QC_RECORD = {
  order_id: 'VT-PO-2026-DEMO',
  serial_number: 'VICI-SRV-2026-DEMO',
  device_name: 'ViciTech Creator & Esports Demo Rig (Ryzen 5 7600 + RTX 4060)',
  status: 'Pass',
  stress_test_status: 'Complete',
  shipping_status: 'Ready to ship',
  burnin_hours: 4,
  source: 'admin_simulation',
} as const;

export const SIMULATED_DEMO_QC_TELEMETRY = {
  id: 'demo-telemetry-1',
  serial_number: 'VICI-SRV-2026-DEMO',
  order_id: 'VT-PO-2026-DEMO',
  cpu_temp_c: 64.2,
  gpu_temp_c: 67.5,
  fan_rpm: 1420,
  voltage_stability: 99.4,
  stability_score: 98,
  stress_test_status: 'Complete',
  burnin_hours: 4,
  source: 'admin_simulation',
  created_at: new Date().toISOString(),
} as const;

// ── Milestone Resolver ──

export function resolveQcMilestoneIndex(
  record: {
    readonly status?: string | null;
    readonly stress_test_status?: string | null;
    readonly shipping_status?: string | null;
    readonly burnin_hours?: number | null;
  } | null,
): 0 | 1 | 2 | 3 {
  if (!record) return 0;
  const shipping = String(record.shipping_status ?? '').trim().toLowerCase();
  const stress = String(record.stress_test_status ?? '').trim().toLowerCase();
  const status = String(record.status ?? '').trim().toLowerCase();
  const burnin = Number(record.burnin_hours ?? 0);

  if (
    shipping === 'shipped' ||
    shipping === 'dikirim' ||
    shipping === 'completed' ||
    shipping === 'selesai' ||
    status === 'completed'
  ) {
    return 3;
  }
  if (stress === 'complete' || status === 'pass' || shipping === 'ready to ship') {
    return 2;
  }
  if (stress === 'running' || status === 'in progress' || burnin > 0) {
    return 1;
  }
  return 0;
}

// ── Preset Normalization & Loading ──

function normalizePartsToLines(rawParts: unknown): readonly string[] {
  if (Array.isArray(rawParts)) {
    const lines: string[] = [];
    for (const entry of rawParts) {
      if (!Array.isArray(entry) || entry.length < 2) continue;
      const slot = String(entry[0] ?? '').trim();
      const name = String(entry[1] ?? '').trim();
      if (slot && name) lines.push(`${slot}: ${name}`);
      else if (name) lines.push(name);
    }
    return lines;
  }
  if (rawParts && typeof rawParts === 'object') {
    const lines: string[] = [];
    for (const [k, v] of Object.entries(rawParts)) {
      const cleanVal = typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '';
      if (cleanVal) lines.push(`${k.toUpperCase()}: ${cleanVal}`);
    }
    return lines;
  }
  return [];
}

function normalizePresetRecord(
  raw: unknown,
  source: 'supabase' | 'local',
): ServicePresetOption | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const rec = raw as Record<string, unknown>;
  const id = typeof rec.id === 'string' && rec.id.trim() ? rec.id.trim() : '';
  const name = typeof rec.name === 'string' && rec.name.trim() ? rec.name.trim() : '';
  if (!id || !name) return null;

  const partsLines = normalizePartsToLines(rec.parts);
  const partsSummary = partsLines
    .slice(0, 3)
    .map((line) => line.replace(/^[^:]+:\s*/, ''))
    .join(' · ');

  return {
    id,
    name,
    role: typeof rec.role === 'string' && rec.role.trim() ? rec.role.trim() : 'b2c',
    unitTotal: Math.max(0, Math.round(Number(rec.unit_total ?? rec.unitTotal ?? 0) || 0)),
    partsSummary,
    partsLines,
    source,
  };
}

export async function loadAvailableServicePresets(): Promise<readonly ServicePresetOption[]> {
  if (typeof window === 'undefined') return [];

  const merged = new Map<string, ServicePresetOption>();

  if (isSupabaseAuthConfigured) {
    try {
      const supabase = getSupabaseBrowserClient();
      const { data } = await supabase.auth.getUser();
      const uid = data?.user?.id;
      if (uid) {
        const remoteRows: unknown = await listUserPresets(uid);
        if (Array.isArray(remoteRows)) {
          for (const row of remoteRows) {
            const normalized = normalizePresetRecord(row, 'supabase');
            if (normalized) merged.set(normalized.id, normalized);
          }
        }
      }
    } catch {
      // Non-blocking: fall back to local session presets
    }
  }

  try {
    const rawLocal = window.localStorage.getItem('vicitech_local_presets');
    if (rawLocal) {
      const parsed: unknown = JSON.parse(rawLocal);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          const normalized = normalizePresetRecord(item, 'local');
          if (normalized && !merged.has(normalized.id)) {
            merged.set(normalized.id, normalized);
          }
        }
      }
    }
  } catch {
    // Ignore restricted localStorage access
  }

  return [...merged.values()].slice(0, 20);
}

// ── Consultation Brief Helpers ──

function formatServiceIdr(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(Math.max(0, Math.round(amount)));
}

export function buildServiceConsultationBrief(input: {
  readonly preset: ServicePresetOption | null;
  readonly customSpec?: string | undefined;
  readonly goal: ServiceConsultationGoal;
  readonly partnerName?: string | undefined;
  readonly isEnglish?: boolean | undefined;
}): string {
  const isEn = Boolean(input.isEnglish);
  const goalMeta =
    SERVICE_GOAL_OPTIONS.find((item) => item.id === input.goal) ?? SERVICE_GOAL_OPTIONS[0]!;
  const goalLabel = isEn ? goalMeta.enLabel : goalMeta.idLabel;
  const cleanPartner = sanitizeUserText(input.partnerName ?? '', 80);
  const cleanCustom = sanitizeUserText(input.customSpec ?? '', 400);

  const lines: string[] = [];
  if (isEn) {
    lines.push(
      cleanPartner
        ? `Hello ${cleanPartner} / ViciTech Service Team, I would like to book ${goalLabel}.`
        : `Hello ViciTech Technician, I would like to request ${goalLabel}.`,
    );
  } else {
    lines.push(
      cleanPartner
        ? `Halo Tim ${cleanPartner} / ViciTech, saya ingin menjadwalkan layanan ${goalLabel}.`
        : `Halo Teknisi ViciTech, saya ingin berkonsultasi untuk layanan ${goalLabel}.`,
    );
  }

  if (input.preset) {
    const priceSuffix =
      input.preset.unitTotal > 0 ? ` (${formatServiceIdr(input.preset.unitTotal)})` : '';
    lines.push(
      isEn
        ? `- Toolkit Preset: ${input.preset.name}${priceSuffix}`
        : `- Preset Toolkit: ${input.preset.name}${priceSuffix}`,
    );
    for (const partLine of input.preset.partsLines.slice(0, 9)) {
      lines.push(`  • ${partLine}`);
    }
  } else if (cleanCustom) {
    lines.push(
      isEn ? `- Device / Specs: ${cleanCustom}` : `- Perangkat / Spesifikasi: ${cleanCustom}`,
    );
  } else {
    lines.push(
      isEn
        ? '- Specs: Need component inspection & bench QC recommendation.'
        : '- Spesifikasi: Mohon saran inspeksi komponen & estimasi pengerjaan Bench QC.',
    );
  }

  lines.push(
    isEn
      ? 'Please confirm available bench slots, part compatibility, and service timeline.'
      : 'Mohon konfirmasi jadwal slot bench servis, kesiapan komponen, dan estimasi waktu pengerjaan.',
  );

  return lines.join('\n');
}

export function buildPartnerWhatsappPrefillUrl(
  baseWhatsappUrl: string | null | undefined,
  brief: string,
): string | null {
  if (!baseWhatsappUrl || !baseWhatsappUrl.trim()) return null;
  const cleanUrl = baseWhatsappUrl.trim();
  const cleanBrief = brief.trim();
  if (!cleanBrief) return cleanUrl;
  const separator = cleanUrl.includes('?') ? '&' : '?';
  return `${cleanUrl}${separator}text=${encodeURIComponent(cleanBrief)}`;
}
