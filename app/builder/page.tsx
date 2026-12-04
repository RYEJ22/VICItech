import type { Metadata } from 'next';
import { BuilderRouteView } from '@/components/vicitech/StandaloneModuleHost';
import { listMarketProducts } from '@/lib/market/products';
import { TOOLKIT_SLOT_KEYS } from '@/lib/toolkit/build-handoff';
import type { ToolkitBuildHints } from '@/lib/toolkit/build-handoff';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Preset Builder | ViciTech',
  description:
    'Rakit PC otomatis untuk kebutuhan kreator, kantor, dan lab CBT lengkap dengan cek kompatibilitas soket, estimasi beban daya PSU, dan buffer pasar JIT 5%.',
  alternates: {
    canonical: '/builder',
  },
};

type SearchParamRecord = Record<string, string | string[] | undefined>;

interface BuilderPageProps {
  readonly searchParams?: Promise<SearchParamRecord> | SearchParamRecord;
}

function readSingleParam(value: string | string[] | undefined): string {
  return typeof value === 'string' ? value.trim() : Array.isArray(value) ? (value[0] ?? '').trim() : '';
}

export default async function BuilderPage({ searchParams }: BuilderPageProps) {
  const resolvedSearchParams = await Promise.resolve(searchParams ?? {});
  const productId = readSingleParam(resolvedSearchParams.productId);
  const presetId = readSingleParam(resolvedSearchParams.preset);
  const fromPostId = readSingleParam(resolvedSearchParams.fromPost);
  const titleHint = readSingleParam(resolvedSearchParams.title);

  const collectedHints: Record<string, string> = {};
  for (const slot of TOOLKIT_SLOT_KEYS) {
    const val = readSingleParam(resolvedSearchParams[slot]);
    if (val) collectedHints[slot] = val;
  }
  if (titleHint) collectedHints.title = titleHint;
  if (fromPostId) collectedHints.fromPost = fromPostId;

  const hasInitialBuildHints = Object.keys(collectedHints).length > 0;
  const initialBuildHints: ToolkitBuildHints | null = hasInitialBuildHints
    ? (collectedHints as ToolkitBuildHints)
    : null;

  const { products } = await listMarketProducts();

  return (
    <BuilderRouteView
      initialProductId={productId}
      initialPresetId={presetId}
      initialFromPostId={fromPostId}
      initialBuildHints={initialBuildHints}
      marketProducts={products}
    />
  );
}
