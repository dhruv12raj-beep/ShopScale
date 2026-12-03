import { useState, type FormEvent } from "react"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import ProductCard from "../components/ProductCard"
import { ApiError } from "../api/client"
import { fetchProducts, type ProductFilters, type ProductSort } from "../api/products"

const DEFAULT_FILTERS: ProductFilters = {
  sort: "id",
  order: "asc",
  limit: 12,
  offset: 0,
}

export default function ProductsPage() {
  // Committed filters drive the query; drafts wait for the Apply button —
  // otherwise every keystroke would fire a request
  const [filters, setFilters] = useState<ProductFilters>(DEFAULT_FILTERS)
  const [searchDraft, setSearchDraft] = useState("")
  const [minDraft, setMinDraft] = useState("")
  const [maxDraft, setMaxDraft] = useState("")

  // THE line: filters live in the queryKey. Change one → new key → new fetch.
  // Same key → cache. `placeholderData` keeps the old page visible (dimmed)
  // while the new one loads — no "Loading…" flash on every page click.
  const { data, isPending, isError, error, isPlaceholderData } = useQuery({
    queryKey: ["products", filters],
    queryFn: () => fetchProducts(filters),
    placeholderData: keepPreviousData,
  })

  const page = filters.offset / filters.limit + 1
  const totalPages = data ? Math.max(1, Math.ceil(data.total / filters.limit)) : 1

  // Any filter change resets to page 1 — page 3 of a NEW search is nonsense
  function update(patch: Partial<ProductFilters>) {
    setFilters((f) => ({ ...f, offset: 0, ...patch }))
  }

  function applyFilters(e: FormEvent) {
    e.preventDefault()
    update({
      search: searchDraft || undefined,
      min_price: minDraft || undefined,
      max_price: maxDraft || undefined,
    })
  }

  if (isPending) return <p className="p-8 text-gray-500">Loading products…</p>
  if (isError || !data) {
    return (
      <p className="p-8 text-red-600">
        Failed to load products: {error instanceof ApiError ? error.detail : "unknown error"}
      </p>
    )
  }

  return (
    <div className="mx-auto max-w-6xl p-6">
      <h1 className="mb-6 text-3xl font-bold">Shop Scale</h1>

      <form onSubmit={applyFilters} className="mb-4 flex flex-wrap gap-2">
        <input
          value={searchDraft}
          onChange={(e) => setSearchDraft(e.target.value)}
          placeholder="Search products…"
          className="w-64 rounded-lg border border-gray-300 px-3 py-2"
        />
        <input
          type="number"
          value={minDraft}
          onChange={(e) => setMinDraft(e.target.value)}
          placeholder="Min ₹"
          className="w-24 rounded-lg border border-gray-300 px-3 py-2"
        />
        <input
          type="number"
          value={maxDraft}
          onChange={(e) => setMaxDraft(e.target.value)}
          placeholder="Max ₹"
          className="w-24 rounded-lg border border-gray-300 px-3 py-2"
        />
        <button
          type="submit"
          className="rounded-lg bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700"
        >
          Apply
        </button>
      </form>

      <div className="mb-4 flex items-center justify-between">
        <span className="text-sm text-gray-600">
          {data.total} product{data.total === 1 ? "" : "s"}
        </span>
        <div className="flex gap-2">
          <select
            value={filters.sort}
            onChange={(e) => update({ sort: e.target.value as ProductSort })}
            className="rounded-lg border border-gray-300 px-3 py-2"
          >
            <option value="id">Default</option>
            <option value="name">Name</option>
            <option value="price">Price</option>
            <option value="created_at">Date added</option>
            <option value="rating">Rating</option>
          </select>
          <button
            onClick={() => update({ order: filters.order === "asc" ? "desc" : "asc" })}
            className="rounded-lg border border-gray-300 px-3 py-2 hover:bg-gray-50"
          >
            {filters.order === "asc" ? "↑ Ascending" : "↓ Descending"}
          </button>
        </div>
      </div>

      {data.items.length === 0 ? (
        <p className="p-12 text-center text-gray-500">No products match your filters.</p>
      ) : (
        <div
          className={`grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 ${
            isPlaceholderData ? "opacity-50" : ""
          }`}
        >
          {data.items.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      )}

      <div className="mt-6 flex items-center justify-center gap-3">
        <button
          disabled={page === 1}
          onClick={() => setFilters((f) => ({ ...f, offset: f.offset - f.limit }))}
          className="rounded-lg border border-gray-300 px-4 py-2 disabled:opacity-30"
        >
          ← Prev
        </button>
        <span className="text-sm text-gray-600">
          Page {page} of {totalPages}
        </span>
        <button
          disabled={page >= totalPages}
          onClick={() => setFilters((f) => ({ ...f, offset: f.offset + f.limit }))}
          className="rounded-lg border border-gray-300 px-4 py-2 disabled:opacity-30"
        >
          Next →
        </button>
      </div>
    </div>
  )
}