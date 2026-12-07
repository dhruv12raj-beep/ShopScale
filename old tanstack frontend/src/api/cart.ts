import { api } from "./client"
import type { Cart, Order } from "./types"

export async function fetchCart(): Promise<Cart> {
  return api<Cart>("/cart")
}

// The mutations deliberately don't use their responses — the query cache is
// the source of truth. Components invalidate ["cart"] and let the GET re-run.
export async function addToCart(productId: number, quantity: number, size?: string) {
  await api("/cart/items", {
    method: "POST",
    body: JSON.stringify({ product_id: productId, quantity, ...(size ? { size } : {}) }),
  })
}

export async function updateCartItem(itemId: number, quantity: number) {
  await api(`/cart/items/${itemId}`, {
    method: "PATCH",
    body: JSON.stringify({ quantity }),
  })
}

export async function removeFromCart(itemId: number) {
  await api(`/cart/items/${itemId}`, { method: "DELETE" }) // your 204 branch earns its keep
}

// The one mutation that DOES use its response — the drawer navigates straight
// to the receipt. The server validates stock, decrements it, empties the
// cart, and returns the created order.
export async function checkoutOrder(): Promise<Order> {
  return api<Order>("/cart/checkout", { method: "POST" })
}