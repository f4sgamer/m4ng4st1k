/** Liste yüklenirken anında görünen dergi iskeleti */
export const ListSkeleton = () => (
  <div aria-busy="true" aria-label="Yükleniyor">
    <div className="mag-subhero mag-pk">
      <div className="mag-in space-y-3">
        <div className="h-4 w-36 bg-black/15" />
        <div className="h-10 w-64 max-w-full bg-black/15" />
        <div className="h-12 max-w-2xl rounded-2xl border border-[var(--glass-border)] bg-white/60" />
      </div>
    </div>
    <div className="mag-band mag-wh">
      <div className="mag-in lg:grid lg:grid-cols-[16rem_1fr] lg:gap-8">
        <div className="hidden h-96 rounded-2xl border border-[var(--glass-border)] bg-card lg:block" />
        <div>
          <div className="mb-5 flex gap-2">
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="h-10 w-24 rounded-2xl border border-[var(--glass-border)] bg-card" />
            ))}
          </div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 xl:grid-cols-5">
            {Array.from({ length: 10 }, (_, i) => (
              <div key={i} className="space-y-2">
                <div className="aspect-[2/3] rounded-2xl border border-[var(--glass-border)] bg-card" />
                <div className="h-4 w-4/5 bg-line" />
                <div className="h-5 w-1/2 bg-line" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  </div>
);
