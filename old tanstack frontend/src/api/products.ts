import { api } from "./client"
import type { Page, Product } from "./types"

// The backend's Literal whitelist, mirrored as a union — a THIRD lock on the
// sort door: TS compile-time here, Literal 422 at the API. Defense in depth.
export type ProductSort = "id" | "name" | "price" | "created_at" | "rating"
export type SortOrder = "asc" | "desc"

export interface ProductFilters {
  search?: string
  min_price?: string
  max_price?: string
  sort: ProductSort
  order: SortOrder
  limit: number
  offset: number
}

export async function fetchProducts(filters: ProductFilters): Promise<Page<Product>> {
  const params = new URLSearchParams({
    sort: filters.sort,
    order: filters.order,
    limit: String(filters.limit),
    offset: String(filters.offset),
  })
  if (filters.search) params.set("search", filters.search)
  if (filters.min_price) params.set("min_price", filters.min_price)
  if (filters.max_price) params.set("max_price", filters.max_price)
  return api<Page<Product>>(`/products?${params}`)
}

export async function fetchProduct(id: number): Promise<Product> {
  return api<Product>(`/products/${id}`)
}