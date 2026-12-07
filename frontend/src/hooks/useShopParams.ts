import { useCallback } from "react"
import { useSearchParams } from "react-router-dom"
import type { ProductFilters, ProductSort, SortOrder } from "../types"

const SORTS: ProductSort[] = ["id", "name", "price", "created_at", "rating"]
const ORDERS: SortOrder[] = ["asc", "desc"]
export const PAGE_SIZE = 12

// The URL is the state container for shop browsing. This hook is the ONLY
// code in the app that reads or writes these params — components talk to
// it, never to URLSearchParams directly.
export function useShopParams() {
  const [params, setParams] = useSearchParams()

  // Parse with safe fallbacks — .find() over the union, never `as` casts.
  // A hand-edited ?sort=banana in a shared link degrades to the default
  // instead of 422-ing the backend. The third lock, URL edition.
  const search = params.get("search")?.trim() || undefined
  const minPrice = params.get("min_price")?.trim() || undefined
  const maxPrice = params.get("max_price")?.trim() || undefined
  const sort = SORTS.find((s) => s === params.get("sort")) ?? "created_at"
  const order = ORDERS.find((o) => o === params.get("order")) ?? "desc"
  const page = Math.max(1, Number(params.get("page")) || 1)

  const filters: ProductFilters = {
    search,
    min_price: minPrice,
    max_price: maxPrice,
    sort,
    order,
    limit: PAGE_SIZE,
    offset: (page - 1) * PAGE_SIZE,
  }

  // Single writer. `changes` maps param → value; undefined deletes it.
  // Filter/sort changes ALWAYS reset page — your position is meaningless
  // once the list beneath it changes.
  const update = useCallback(
    (changes: Record<string, string | undefined>) => {
      setParams((prev) => {
        const next = new URLSearchParams(prev)
        for (const [key, value] of Object.entries(changes)) {
          if (value === undefined || value === "") next.delete(key)
          else next.set(key, value)
        }
        next.delete("page")
        return next
      })
    },
    [setParams],
  )

  // Page moves keep every other param — only the position changes.
  // Page 1 is the default, so we DELETE the param instead of setting it —
  // clean URLs: /shop, not /shop?page=1
  const setPage = useCallback(
    (p: number) => {
      setParams((prev) => {
        const next = new URLSearchParams(prev)
        if (p <= 1) next.delete("page")
        else next.set("page", String(p))
        return next
      })
    },
    [setParams],
  )

  const clearAll = useCallback(() => setParams(new URLSearchParams()), [setParams])

  return { filters, page, update, setPage, clearAll }
}