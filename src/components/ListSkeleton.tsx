/** Liste yüklenirken anında görünen iskelet */
export const ListSkeleton = () => (
  <div aria-busy="true" aria-label="Yükleniyor">
    <div className="mb-6 h-9 w-56 bg-card" />
    <div className="mb-6 h-11 bg-card" />
    <div className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 md:gap-x-5 lg:ml-68 xl:grid-cols-5">
      {Array.from({ length: 10 }, (_, i) => <div key={i} className="aspect-[2/3.4] bg-card" />)}
    </div>
  </div>
);
