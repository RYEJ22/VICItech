'use client';

import Link from 'next/link';
import type { ReactElement } from 'react';
import { ArrowLeft, MessageSquare } from 'lucide-react';
import { useLanguage } from '@/components/providers/LanguageProvider';

export default function CommunityPostNotFound(): ReactElement {
  const { isEnglish } = useLanguage();

  return (
    <main className="grid min-h-[65vh] place-items-center bg-canvas px-4 pb-24 pt-12 text-primary sm:pb-16">
      <section className="w-full max-w-lg rounded-2xl border border-default bg-surface p-6 text-center shadow-sm sm:p-8">
        <MessageSquare
          className="mx-auto h-10 w-10 text-accent-cta"
          strokeWidth={1.75}
          aria-hidden="true"
        />
        <h1 className="mt-4 font-sans text-2xl font-bold tracking-tight text-primary sm:text-3xl">
          {isEnglish ? 'Community post not found' : 'Postingan komunitas tidak ditemukan'}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-secondary">
          {isEnglish
            ? 'This showcase or thread may have been removed or the URL is incomplete.'
            : 'Showcase atau diskusi ini mungkin telah dihapus atau tautannya tidak lengkap.'}
        </p>
        <Link
          href="/community"
          className="vt-motion-press vt-btn-tactile mt-6 inline-flex min-h-11 items-center gap-2 rounded-lg bg-accent-cta px-5 py-2.5 text-sm font-semibold text-white hover:bg-accent-cta-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/60"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          <span>{isEnglish ? 'Back to Community' : 'Kembali ke Komunitas'}</span>
        </Link>
      </section>
    </main>
  );
}
