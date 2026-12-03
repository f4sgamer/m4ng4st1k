export function SearchForm({ defaultValue, sort, big }: { defaultValue?: string; sort?: string; big?: boolean }) {
  return (
    <form action="/ara" role="search" className="flex w-full">
      <input
        key={defaultValue} name="q" type="search" defaultValue={defaultValue} maxLength={100}
        aria-label="Manga ara" placeholder="Seri, cilt veya yazar ara"
        className={`min-w-0 flex-1 border border-r-0 border-line bg-card px-4 placeholder:text-muted ${big ? "py-3.5 text-base" : "py-2 text-base md:text-sm"}`}
      />
      {sort && <input type="hidden" name="sirala" value={sort} />}
      <button className="cursor-pointer bg-accent px-5 font-semibold text-on-accent hover:opacity-85">Ara</button>
    </form>
  );
}
