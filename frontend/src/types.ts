export interface User {
  id: number
  email: string
  is_admin: boolean
  created_at: string
}

export interface Category {
  id: number
  name: string
}

export interface Variant {
  id: number
  size: string
  stock: number
}

export interface Product {
  id: number
  name: string
  price: string
  stock: number
  created_at: string // ← was on the wire all along
  categories: Category[]
  variants: Variant[]
  rating_avg: string | null
  rating_count: number
} // description: gone — nothing ever read it (Phase 3's PDP would have
  // been the first, and it would have rendered blank forever)

export interface Page<T> {
  items: T[]
  total: number
}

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