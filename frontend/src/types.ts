export interface User {
  id: number
  email: string
  role: "user" | "admin"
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
  description: string | null
  price: string // Decimal crosses the wire as a string — money is never a float
  stock: number
  categories: Category[]
  variants: Variant[]
  rating_avg: string | null
  rating_count: number
}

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