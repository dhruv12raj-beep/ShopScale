import { useSearchParams } from "react-router-dom"
import { useGetProductsQuery } from "../features/products/productsApi"
import ProductCard from "../components/ProductCard"
import ProductGridSkeleton from "../components/ProductGridSkeleton"
import type { ProductFilters, ProductSort, SortOrder } from "../types"

const SORTS: ProductSort[] = ["id", "name", "price", "created_at", "rating"]
const ORDERS: SortOrder[] = ["asc", "desc"]

export default function ShopPage() {
  // URL is the state container for shop filters — shareable, bookmarkable
  const [params] = useSearchParams()

  const search = params.get("search")?.trim() || undefined
  // .find() instead of `as` casts — an unknown ?sort= value can't sneak
  // past the union and 422 the backend. The third lock, frontend edition.
  const sort = SORTS.find((s) => s === params.get("sort")) ?? "id"
  const order = ORDERS.find((o) => o === params.get("order")) ?? "asc"

  const filters: ProductFilters = { search, sort, order, limit: 12, offset: 0 }
  const { data, isLoading, isError } = useGetProductsQuery(filters)

  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <h1 className="font-display text-4xl font-semibold tracking-tight">
        {search ? `“${search}”` : "The Shop"}
      </h1>
      <p className="mt-2 text-sm text-ink-soft">
        {isLoading ? "Loading…" : `${data?.total ?? 0} objects`}
      </p>

      <div className="mt-8 grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 xl:grid-cols-4">
        {isLoading ? (
          <ProductGridSkeleton count={8} />
        ) : isError ? (
          <p className="col-span-full py-16 text-center text-ink-soft">
            Something went wrong — is the backend running?
          </p>
        ) : data && data.items.length > 0 ? (
          data.items.map((p) => <ProductCard key={p.id} product={p} />)
        ) : (
          <p className="col-span-full py-16 text-center text-ink-soft">
            Nothing matches — try a different search.
          </p>
        )}
      </div>
    </div>
  )
}