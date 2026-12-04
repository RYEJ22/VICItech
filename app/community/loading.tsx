import type { ReactElement } from 'react';

const SKELETON_CARDS = Array.from({ length: 3 }, (_, index) => index);

export default function CommunityLoading(): ReactElement {
  return (
    <main
      aria-label="Memuat komunitas ViciTech"
      aria-busy="true"
      className="mx-auto min-h-[75vh] w-full max-w-7xl space-y-5 overflow-x-clip px-4 pb-24 pt-5 sm:px-6 sm:pt-10 lg:px-8"
    >
      <header className="space-y-3">
        <div className="flex items-center gap-2">
          <div className="skeleton-metallic h-6 w-28 rounded-full" />
          <div className="skeleton-metallic h-4 w-36" />
        </div>
        <div className="skeleton-metallic h-9 w-72 max-w-full" />
        <div className="skeleton-metallic h-4 w-96 max-w-full" />
      </header>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <div className="space-y-3 rounded-xl border border-default bg-surface p-4 shadow-sm sm:p-5">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[0, 1, 2, 3].map((idx) => (
                <div key={idx} className="skeleton-metallic h-11 rounded-xl" />
              ))}
            </div>
            <div className="skeleton-metallic h-11 w-full rounded-lg" />
            <div className="skeleton-metallic h-20 w-full rounded-lg" />
          </div>

          <div className="space-y-3 rounded-xl border border-default bg-surface p-4 shadow-card">
            <div className="skeleton-metallic h-11 w-full rounded-lg" />
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              <div className="skeleton-metallic h-11 rounded-lg" />
              <div className="skeleton-metallic h-11 rounded-lg" />
              <div className="skeleton-metallic col-span-2 h-11 rounded-lg sm:col-span-1" />
            </div>
          </div>

          {SKELETON_CARDS.map((card) => (
            <div
              key={card}
              className="space-y-4 rounded-2xl border border-default bg-surface p-4 shadow-sm sm:p-6"
            >
              <div className="flex items-center gap-3">
                <div className="skeleton-metallic h-10 w-10 shrink-0 rounded-full" />
                <div className="flex-1 space-y-2">
                  <div className="skeleton-metallic h-3.5 w-36" />
                  <div className="skeleton-metallic h-3 w-24" />
                </div>
                <div className="skeleton-metallic h-6 w-24 rounded-full" />
              </div>
              <div className="space-y-2">
                <div className="skeleton-metallic h-5 w-3/4" />
                <div className="skeleton-metallic h-3.5 w-full" />
                <div className="skeleton-metallic h-3.5 w-5/6" />
              </div>
              <div className="skeleton-metallic aspect-video w-full rounded-xl" />
              <div className="flex items-center gap-3 border-t border-default pt-3">
                <div className="skeleton-metallic h-9 w-16 rounded-lg" />
                <div className="skeleton-metallic h-9 w-24 rounded-lg" />
                <div className="skeleton-metallic ml-auto h-9 w-20 rounded-lg" />
              </div>
            </div>
          ))}
        </div>

        <aside className="space-y-4">
          <div className="space-y-3 rounded-xl border border-default bg-surface p-5 shadow-sm">
            <div className="skeleton-metallic h-5 w-40" />
            {[0, 1, 2].map((idx) => (
              <div key={idx} className="flex items-center gap-3">
                <div className="skeleton-metallic h-9 w-9 shrink-0 rounded-full" />
                <div className="flex-1 space-y-1.5">
                  <div className="skeleton-metallic h-3.5 w-32" />
                  <div className="skeleton-metallic h-3 w-20" />
                </div>
              </div>
            ))}
          </div>
          <div className="space-y-3 rounded-xl border border-default bg-surface p-5 shadow-sm">
            <div className="skeleton-metallic h-5 w-32" />
            <div className="flex flex-wrap gap-2">
              {[0, 1, 2, 3, 4].map((idx) => (
                <div key={idx} className="skeleton-metallic h-8 w-20 rounded-md" />
              ))}
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
}
