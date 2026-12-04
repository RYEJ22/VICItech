import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import type { ReactElement } from 'react';
import { CommunityPostDetailView } from '@/components/features/community/community-post-detail-view';
import { SiteFooter } from '@/components/features/footer/site-footer';
import { getCommunityPostDetailById } from '@/lib/community/community-post-server';
import { resolveCommunityPostHref } from '@/lib/community/community-posts';

export const dynamic = 'force-dynamic';

interface CommunityPostPageProps {
  readonly params: Promise<{ readonly id: string }> | { readonly id: string };
}

export async function generateMetadata({
  params,
}: CommunityPostPageProps): Promise<Metadata> {
  const resolved = await Promise.resolve(params);
  try {
    const detail = await getCommunityPostDetailById(resolved.id);
    if (!detail) {
      return {
        title: 'Postingan Tidak Ditemukan | Komunitas ViciTech',
        description:
          'Postingan komunitas yang Anda cari tidak tersedia atau telah dihapus oleh pemiliknya.',
      };
    }

    const summary = detail.post.body.replace(/\s+/g, ' ').trim().slice(0, 155);
    const canonical = resolveCommunityPostHref(detail.post.id);
    const ogImage =
      detail.post.mediaType === 'image' && detail.post.mediaUrls[0]
        ? detail.post.mediaUrls[0]
        : '/images/hero/pc-rig.jpg';

    return {
      title: `${detail.post.title} | Komunitas ViciTech`,
      description: summary || `Diskusi oleh ${detail.author.name} di Komunitas ViciTech.`,
      alternates: {
        canonical,
      },
      openGraph: {
        title: `${detail.post.title} | Komunitas ViciTech`,
        description: summary || `Diskusi oleh ${detail.author.name} di Komunitas ViciTech.`,
        url: canonical,
        images: [ogImage],
      },
    };
  } catch {
    return {
      title: 'Detail Diskusi | Komunitas ViciTech',
      description: 'Baca showcase rakitan, diskusi teknis, dan komentar anggota ViciTech.',
    };
  }
}

export default async function CommunityPostDetailPage({
  params,
}: CommunityPostPageProps): Promise<ReactElement> {
  const resolved = await Promise.resolve(params);
  const data = await getCommunityPostDetailById(resolved.id);

  if (!data) {
    notFound();
  }

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-primary antialiased">
      <main className="min-w-0 flex-1 overflow-x-clip">
        <CommunityPostDetailView initialData={data} />
      </main>
      <SiteFooter />
    </div>
  );
}
