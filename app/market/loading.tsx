import type { ReactElement } from 'react';

const SKELETON_CARDS = Array.from({ length: 8 }, (_, index) => index);
const SKELETON_PILLS = Array.from({ length: 7 }, (_, index) => index);

export default function MarketLoading(): ReactElement {
  return (
    <main
      aria-label="Memuat etalase market"
      aria-busy="true"
      className="mx-auto min-h-[75vh] w-full max-w-7xl space-y-5 overflow-x-clip px-4 pb-24 pt-6 sm:px-6 sm:pt-8 lg:px-8"
    >
      {/* Sticky Filter & Category Bar Shimmer */}
      <div className="space-y-3 rounded-xl border border-default bg-surface p-3 shadow-card sm:p-4">
        <div className="flex flex-col gap-2.5 xl:flex-row xl:items-center">
          <div className="skeleton-metallic h-11 flex-1 rounded-lg" />
          <div className="flex flex-wrap items-center gap-2">
            <div className="skeleton-metallic h-11 w-48 rounded-lg sm:h-10" />
            <div className="skeleton-metallic h-11 w-28 rounded-lg sm:h-10" />
            <div className="skeleton-metallic h-11 w-32 rounded-lg sm:h-10" />
          </div>
        </div>
        <div className="flex gap-2 overflow-hidden border-t border-default pt-2.5">
          {SKELETON_PILLS.map((pill) => (
            <div key={pill} className="skeleton-metallic h-10 w-24 shrink-0 rounded-full" />
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-default pt-2.5">
          <div className="flex gap-2">
            <div className="skeleton-metallic h-9 w-24 rounded-lg" />
            <div className="skeleton-metallic h-9 w-28 rounded-lg" />
            <div className="skeleton-metallic h-9 w-28 rounded-lg" />
          </div>
          <div className="skeleton-metallic h-9 w-48 rounded-lg" />
        </div>
      </div>

      {/* Product Card Grid Shimmer matching 1 / 2 / 3 / 4 columns */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4">
        {SKELETON_CARDS.map((card) => (
          <div
            key={card}
            className="flex flex-col overflow-hidden rounded-xl border border-default bg-surface shadow-card"
          >
            <div className="skeleton-metallic aspect-[16/10] w-full rounded-none sm:aspect-[4/3]" />
            <div className="flex flex-1 flex-col space-y-2.5 p-3.5 sm:p-4">
              <div className="flex justify-between gap-2">
                <div className="skeleton-metallic h-3.5 w-24" />
                <div className="skeleton-metallic h-4 w-16 rounded" />
              </div>
              <div className="skeleton-metallic h-5 w-28 rounded" />
              <div className="space-y-1.5">
                <div className="skeleton-metallic h-4 w-11/12" />
                <div className="skeleton-metallic h-4 w-2/3" />
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                <div className="skeleton-metallic h-6 w-24 rounded-md" />
                <div className="skeleton-metallic h-6 w-20 rounded-md" />
              </div>
              <div className="mt-auto space-y-2.5 border-t border-default pt-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="space-y-1">
                    <div className="skeleton-metallic h-3 w-10" />
                    <div className="skeleton-metallic h-5 w-28" />
                  </div>
                  <div className="skeleton-metallic h-11 w-24 rounded-lg" />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="skeleton-metallic h-11 rounded-lg" />
                  <div className="skeleton-metallic h-11 rounded-lg" />
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}
