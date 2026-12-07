import { api } from "./client"
import type { Order, Page } from "./types"

export async function checkoutOrder(): Promise<Order> {
  return api<Order>("/orders/checkout", { method: "POST" })
}

export async function fetchOrders(): Promise<Page<Order>> {
  return api<Page<Order>>("/orders?limit=20")
}

export async function fetchOrder(id: number): Promise<Order> {
  return api<Order>(`/orders/${id}`)
}

export async function cancelOrder(id: number): Promise<Order> {
  return api<Order>(`/orders/${id}/cancel`, { method: "POST" })
}