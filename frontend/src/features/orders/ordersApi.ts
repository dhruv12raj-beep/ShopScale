import { baseApi } from "../../api/baseApi"

// ── CONTRACT LEDGER — orders, verified via /docs ──────────────────────
// ✅ POST /orders/checkout — NO BODY. Builds from the server cart.
//    → 201 Order. This is where the backend's atomic stock decrement fires.
// ✅ GET  /orders → {items: Order[], total: number}
//    ⚠️ total here is a COUNT, not money. Cart's total is the money one.
// ✅ GET  /orders/{id} → Order
// ✅ POST /orders/{id}/cancel → 200 Order (status → "cancelled")
// ❓ Checkout clears the cart? Watch the "Cart" refetch after placing.
// ❓ Cancel restores stock? Watch the PDP after cancelling.
// ❓ Cancel on a non-pending order — undocumented; UI hides the button there.
// ⚠️ No address/payment fields — pre-launch places pending orders.
// ──────────────────────────────────────────────────────────────────────

export type OrderStatus = "pending" | "paid" | "shipped" | "delivered" | "cancelled"

export interface OrderItem {
  product_id: number
  variant_id: number
  name: string
  size: string
  price: string
  quantity: number
  line_total: string
}

export interface Order {
  id: number
  status: OrderStatus
  total: string
  created_at: string
  items: OrderItem[]
}

export interface OrdersListResponse {
  items: Order[]
  total: number // ← COUNT of orders, not money
}

export interface OrdersListParams {
  status?: OrderStatus
  sort?: "id" | "total" | "created_at"
  order?: "asc" | "desc"
  limit?: number
  offset?: number
}

export const ordersApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    checkout: builder.mutation<Order, void>({
      query: () => ({ url: "/orders/checkout", method: "POST" }),
      // Cart presumably empties; an order now exists. Both refetch.
      invalidatesTags: ["Cart", "Order"],
    }),

    // Wired now, page comes with the account phase.
    getOrders: builder.query<OrdersListResponse, OrdersListParams>({
      query: (params) => ({ url: "/orders", params }),
      providesTags: ["Order"],
    }),

    getOrder: builder.query<Order, number>({
      query: (id) => `/orders/${id}`,
      providesTags: ["Order"],
    }),

    cancelOrder: builder.mutation<Order, number>({
      query: (id) => ({ url: `/orders/${id}/cancel`, method: "POST" }),
      invalidatesTags: ["Order"],
    }),
  }),
})

export const {
  useCheckoutMutation,
  useGetOrdersQuery,
  useGetOrderQuery,
  useCancelOrderMutation,
} = ordersApi