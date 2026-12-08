import { baseApi } from "../../api/baseApi"

// ── CONTRACT LEDGER — cart, FULLY VERIFIED via /docs + live GET ──────
// ✅ GET    /cart                    → {items: CartLine[], total: string}
// ✅ DELETE /cart                    → 204 (clear)
// ✅ POST   /cart/items              → body {product_id, size, quantity}
//                                      → 201, returns the full cart
// ✅ PATCH  /cart/items/{variant_id} → body {quantity} → 200, full cart
// ✅ DELETE /cart/items/{variant_id} → 204
// ⚠️  POST resolves by SIZE — variant_id was silently ignored (Pydantic
//    drops unknown fields). The 201 was real; the size choice wasn't ours.
// ⚠️  Prices arrive as STRINGS ("1899.00") — Number() before display.
// ❓  PATCH {quantity: 0} — undocumented; removal routes through DELETE.
// ❓  Orders/checkout — next homework paste.
// ──────────────────────────────────────────────────────────────────────

export interface CartLine {
  variant_id: number
  product_id: number
  name: string
  size: string
  price: string       // string from the server — Number() before display
  quantity: number
  line_total: string  // string too
}

export interface CartResponse {
  items: CartLine[]
  total: string
}

export const cartApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getCart: builder.query<CartResponse, void>({
      query: () => "/cart",
      providesTags: ["Cart"],
    }),

    addToCart: builder.mutation<CartResponse, {
      product_id: number
      size: string // ← the documented field — variant_id was silently ignored
      quantity: number
    }>({
      query: (body) => ({
        url: "/cart/items",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Cart"],
    }),

    updateQuantity: builder.mutation<CartResponse, { variant_id: number; quantity: number }>({
      query: ({ variant_id, quantity }) => ({
        url: `/cart/items/${variant_id}`,
        method: "PATCH",
        body: { quantity },
      }),
      invalidatesTags: ["Cart"],
    }),

    removeFromCart: builder.mutation<void, number>({
      query: (variant_id) => ({
        url: `/cart/items/${variant_id}`,
        method: "DELETE",
      }),
      invalidatesTags: ["Cart"],
    }),

    clearCart: builder.mutation<void, void>({
      query: () => ({ url: "/cart", method: "DELETE" }),
      invalidatesTags: ["Cart"],
    }),
  }),
})

export const {
  useGetCartQuery,
  useAddToCartMutation,
  useUpdateQuantityMutation,
  useRemoveFromCartMutation,
  useClearCartMutation,
} = cartApi