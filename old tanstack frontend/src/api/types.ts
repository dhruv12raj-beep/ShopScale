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
  price: string // Decimal arrives as a STRING — money is never a float, on either side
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


export interface User {
  id: number
  email: string
  role: "user" | "admin"
}

export type OrderStatus =
  | "pending"
  | "paid"
  | "shipped"
  | "delivered"
  | "cancelled"
  | "expired"

export interface OrderItem {
  id: number
  product_id: number
  product_name: string
  price: string
  size: string | null
  quantity: number
}

export interface Order {
  id: number
  status: OrderStatus
  total: string
  created_at: string
  items: OrderItem[]
}