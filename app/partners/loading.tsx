import type { ReactElement } from 'react';

export default function PartnersLoading(): ReactElement {
  return (
    <main
      aria-label="Memuat direktori mitra"
      aria-busy="true"
      className="mx-auto min-h-[75vh] w-full max-w-7xl space-y-6 overflow-x-clip px-4 pb-24 pt-6 sm:px-6 sm:pt-10 lg:px-8"
    >
      <div className="space-y-4 rounded-xl border border-default bg-surface p-5 shadow-sm sm:p-8">
        <div className="skeleton-metallic h-6 w-52 rounded-full" />
        <div className="skeleton-metallic h-9 w-3/4 max-w-xl" />
        <div className="skeleton-metallic h-4 w-2/3 max-w-2xl" />
        <div className="flex flex-wrap gap-3 pt-2">
          <div className="skeleton-metallic h-11 w-44 rounded-lg" />
          <div className="skeleton-metallic h-11 w-48 rounded-lg" />
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-default bg-surface p-4 shadow-sm lg:flex-row lg:items-center">
        <div className="skeleton-metallic h-11 flex-1 rounded-lg" />
        <div className="flex flex-wrap gap-2">
          <div className="skeleton-metallic h-11 w-28 rounded-lg" />
          <div className="skeleton-metallic h-11 w-28 rounded-lg" />
          <div className="skeleton-metallic h-11 w-28 rounded-lg" />
        </div>
        <div className="skeleton-metallic h-11 w-44 rounded-lg" />
      </div>

      <div className="skeleton-metallic h-56 w-full rounded-xl" />

      <div className="grid gap-4 md:grid-cols-2">
        <div className="skeleton-metallic h-48 w-full rounded-xl" />
        <div className="skeleton-metallic h-48 w-full rounded-xl" />
      </div>
    </main>
  );
}
