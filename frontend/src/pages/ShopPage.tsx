import { useState } from "react"
import { useGetProductsQuery } from "../features/products/productsApi"
import { useShopParams, PAGE_SIZE } from "../hooks/useShopParams"
import ProductCard from "../components/ProductCard"
import ProductGridSkeleton from "../components/ProductGridSkeleton"
import FilterSidebar from "../components/shop/FilterSidebar"
import AppliedFilters, { type FilterChip } from "../components/shop/AppliedFilters"
import SortSelect from "../components/shop/SortSelect"
import Pagination from "../components/shop/Pagination"

export default function ShopPage() {
  const { filters, page, update, setPage, clearAll } = useShopParams()

  // Ephemeral UI state → useState, not Redux, not URL. Nobody needs to
  // share "is the mobile drawer open" with anyone, and it must die on
  // unmount. The four-containers decision, in one line.
  const [filtersOpen, setFiltersOpen] = useState(false)

  const { data, isFetching } = useGetProductsQuery(filters)

  const totalPages = data ? Math.ceil(data.total / PAGE_SIZE) : 0

  // Chips mirror the URL — the URL is the truth, this is just a view of it
  const chips: FilterChip[] = []
  if (filters.search)
    chips.push({
      key: "search",
      label: `“${filters.search}”`,
      onRemove: () => update({ search: undefined }),
    })
  if (filters.min_price)
    chips.push({
      key: "min_price",
      label: `₹${filters.min_price}+`,
      onRemove: () => update({ min_price: undefined }),
    })
  if (filters.max_price)
    chips.push({
      key: "max_price",
      label: `Under ₹${filters.max_price}`,
      onRemove: () => update({ max_price: undefined }),
    })

  function applyPrice(min?: string, max?: string) {
    update({ min_price: min, max_price: max })
    setFiltersOpen(false) // no-op on desktop, closes the drawer on mobile
  }

  // Remount the sidebar when URL price params change externally (chip
  // removal) so its draft inputs resync — the key trick beats a useEffect
  const sidebarKey = `${filters.min_price ?? ""}|${filters.max_price ?? ""}`

  const sidebar = (
    <FilterSidebar
      key={sidebarKey}
      minPrice={filters.min_price}
      maxPrice={filters.max_price}
      onApplyPrice={applyPrice}
    />
  )

  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      {/* Header row */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl font-semibold tracking-tight">
            {filters.search ? `“${filters.search}”` : "The Shop"}
          </h1>
          <p className="mt-2 text-sm text-ink-soft">
            {data ? `${data.total} object${data.total === 1 ? "" : "s"}` : "…"}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setFiltersOpen(true)}
            className="rounded-full border border-ink/20 px-4 py-2 text-sm font-medium transition hover:border-ink lg:hidden"
          >
            Filters
          </button>
          <SortSelect
            sort={filters.sort}
            order={filters.order}
            onChange={(s, o) => update({ sort: s, order: o })}
          />
        </div>
      </div>

      {chips.length > 0 && (
        <div className="mt-4">
          <AppliedFilters chips={chips} onClearAll={clearAll} />
        </div>
      )}

      <div className="mt-8 grid gap-10 lg:grid-cols-[240px_1fr]">
        {/* Desktop sidebar — sticky, so filters stay reachable while
            scrolling a long grid (research: disappearing filters = the
            #1 filter abandonment cause) */}
        <aside className="hidden self-start lg:sticky lg:top-24 lg:block">
          {sidebar}
        </aside>

        {/* Mobile drawer — same component, different placement */}
        {filtersOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <div
              className="absolute inset-0 bg-ink/30 backdrop-blur-sm"
              onClick={() => setFiltersOpen(false)}
            />
            <div className="absolute inset-y-0 left-0 w-72 overflow-y-auto bg-cream p-6 shadow-lift">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-xl font-semibold">Filters</h2>
                <button
                  onClick={() => setFiltersOpen(false)}
                  aria-label="Close filters"
                  className="rounded-full border border-ink/15 px-2.5 py-1 text-sm"
                >
                  ✕
                </button>
              </div>
              <div className="mt-6">{sidebar}</div>
            </div>
          </div>
        )}

        {/* Results */}
        <div>
          <div
            className={`grid grid-cols-2 gap-x-4 gap-y-8 transition-opacity md:grid-cols-3 ${
              isFetching ? "opacity-60" : ""
            }`}
          >
            {!data ? (
              <ProductGridSkeleton count={12} />
            ) : data.items.length === 0 ? (
              // Research: empty results must be a recovery point, not a
              // dead end — offer the way out
              <div className="col-span-full py-16 text-center">
                <p className="font-display text-2xl font-semibold">
                  Nothing matches those filters.
                </p>
                <p className="mt-2 text-sm text-ink-soft">
                  Loosen the price range — or start fresh.
                </p>
                <button
                  onClick={clearAll}
                  className="mt-5 rounded-full bg-ink px-6 py-2.5 text-sm font-medium text-cream transition hover:bg-clay"
                >
                  Clear all filters
                </button>
              </div>
            ) : (
              data.items.map((p) => <ProductCard key={p.id} product={p} />)
            )}
          </div>

          <Pagination page={page} total={totalPages} onPage={setPage} />
        </div>
      </div>
    </div>
  )
}