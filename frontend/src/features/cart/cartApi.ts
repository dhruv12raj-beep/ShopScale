import { baseApi } from "../../api/baseApi"
export interface CartLine {
  product_id: number // ← required on POST, so lines almost surely carry it
  variant_id: number
  quantity: number
}

export interface CartResponse {
  items: CartLine[] // ← envelope still assumed — the GET response rewrites this
}

export const cartApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getCart: builder.query<CartResponse, void>({
      query: () => "/cart",
      providesTags: ["Cart"],
    }),
    addToCart: builder.mutation<void, {
      product_id: number
      variant_id: number
      quantity: number
    }>({
      query: (body) => ({
        url: "/cart/items",
        method: "POST",
        body,
      }),

      invalidatesTags: ["Cart"],
    }),
  }),
})

export const { useGetCartQuery, useAddToCartMutation } = cartApi