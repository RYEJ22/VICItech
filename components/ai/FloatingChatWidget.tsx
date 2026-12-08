'use client';

import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { Bot, Maximize2, Minus, X } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { OPEN_AI_WIDGET_EVENT } from '@/lib/ai/open-ai-consultation';

const ViciChatInterface = dynamic(
  () => import('@/components/ai/ViciChatInterface').then((module) => module.ViciChatInterface),
  { ssr: false, loading: () => <div className="grid min-h-48 flex-1 place-items-center text-sm text-secondary" role="status">Loading…</div> },
);

export function FloatingChatWidget() {
  const pathname = usePathname();
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const handleOpenRequest = () => {
      setOpen(true);
    };
    window.addEventListener(OPEN_AI_WIDGET_EVENT, handleOpenRequest);
    return () => window.removeEventListener(OPEN_AI_WIDGET_EVENT, handleOpenRequest);
  }, []);

  if (
    pathname.startsWith('/admin') ||
    pathname === '/messages' ||
    pathname.startsWith('/messages/') ||
    pathname === '/toolkit/konsultan-ai' ||
    pathname.startsWith('/toolkit/konsultan-ai/')
  ) {
    return null;
  }

  const positionClass =
    pathname === '/builder'
      ? 'bottom-[calc(8.25rem+env(safe-area-inset-bottom))] right-3 sm:right-4 md:bottom-20 md:right-5 lg:bottom-5'
      : 'bottom-[calc(4.5rem+env(safe-area-inset-bottom))] right-3 sm:right-4 md:bottom-5 md:right-5';

  return <div className={`fixed z-40 ${positionClass}`}>
    {open ? <section className="vt-panel-enter mb-3 flex h-[min(520px,calc(100dvh-10.5rem))] w-[min(380px,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-[2px] border-2 border-[#18181B] bg-surface shadow-[3px_3px_0px_#18181B] dark:border-[#2E3440] dark:shadow-[3px_3px_0px_#07080B] sm:h-[min(570px,calc(100dvh-7rem))]" aria-label={t.routes.aiConsultant.chatAria}>
      <div className="flex items-center justify-end gap-1 border-b-2 border-[#18181B] px-2 py-1.5 dark:border-[#2E3440]">
        <Link href="/toolkit/konsultan-ai" aria-label={t.aiWidget.expandAria} title={t.aiWidget.expandAria} className="vt-motion-press grid h-11 w-11 place-items-center rounded-[2px] text-secondary transition-colors hover:bg-subtle hover:text-accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/50 sm:h-9 sm:w-9"><Maximize2 size={16} aria-hidden="true" /></Link>
        <button type="button" onClick={() => setOpen(false)} aria-label={t.aiWidget.minimizeAria} title={t.aiWidget.minimizeAria} className="vt-motion-press grid h-11 w-11 place-items-center rounded-[2px] text-secondary transition-colors hover:bg-subtle hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/50 sm:h-9 sm:w-9"><Minus size={17} aria-hidden="true" /></button>
        <button type="button" onClick={() => setOpen(false)} aria-label={t.aiWidget.closeWindowAria} title={t.aiWidget.closeWindowAria} className="vt-motion-press grid h-11 w-11 place-items-center rounded-[2px] text-secondary transition-colors hover:bg-subtle hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/50 sm:h-9 sm:w-9"><X size={17} aria-hidden="true" /></button>
      </div>
      <ViciChatInterface variant="widget" />
    </section> : null}
    <button
      type="button"
      onClick={() => setOpen((value) => !value)}
      aria-expanded={open}
      aria-label={open ? t.aiWidget.close : t.aiWidget.ask}
      className="group ml-auto flex h-12 min-w-12 items-center justify-center rounded-[2px] border-2 border-[#18181B] bg-accent-primary px-3.5 text-sm font-semibold text-white shadow-[3px_3px_0px_#18181B] transition-all duration-200 ease-smooth hover:-translate-x-[1px] hover:-translate-y-[1px] hover:bg-accent-hover hover:px-4 hover:shadow-[4px_4px_0px_#18181B] focus-visible:px-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/50 focus-visible:ring-offset-2 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none dark:border-[#2E3440] dark:shadow-[3px_3px_0px_#07080B] dark:hover:shadow-[4px_4px_0px_#07080B] motion-reduce:transition-none motion-reduce:hover:transform-none motion-reduce:active:transform-none"
    >
      <Bot size={20} className="shrink-0" aria-hidden="true" />
      <span className="max-w-0 overflow-hidden whitespace-nowrap opacity-0 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:ml-2 group-hover:max-w-[180px] group-hover:opacity-100 group-focus-visible:ml-2 group-focus-visible:max-w-[180px] group-focus-visible:opacity-100 motion-reduce:transition-none">
        {open ? t.aiWidget.close : t.aiWidget.ask}
      </span>
    </button>
  </div>;
}
