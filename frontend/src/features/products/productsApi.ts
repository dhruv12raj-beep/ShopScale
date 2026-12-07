import { baseApi } from "../../api/baseApi"
import type { Page, Product, ProductFilters } from "../../types"

export const productsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getProducts: builder.query<Page<Product>, ProductFilters>({
      query: (filters) => {
        const params: Record<string, string> = {
          sort: filters.sort,
          order: filters.order,
          limit: String(filters.limit),
          offset: String(filters.offset),
        }
        if (filters.search) params.search = filters.search
        if (filters.min_price) params.min_price = filters.min_price
        if (filters.max_price) params.max_price = filters.max_price
        return { url: "/products", params }
      },
      // The LIST tag + one tag per product: a future mutation can invalidate
      // the whole list, or exactly one product, or both [3]
      providesTags: (result) =>
        result
          ? [
              { type: "Product", id: "LIST" },
              ...result.items.map((p) => ({ type: "Product" as const, id: p.id })),
            ]
          : [{ type: "Product", id: "LIST" }],
    }),
    getProduct: builder.query<Product, number>({
      query: (id) => `/products/${id}`,
      providesTags: (_result, _error, id) => [{ type: "Product", id }],
    }),
  }),
})

// Auto-generated hooks — the entire component-facing API of this feature
export const { useGetProductsQuery, useGetProductQuery } = productsApi