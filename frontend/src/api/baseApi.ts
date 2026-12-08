import {
  createApi,
  fetchBaseQuery,
  type BaseQueryFn,
  type FetchArgs,
  type FetchBaseQueryError,
} from "@reduxjs/toolkit/query/react"
import { logout } from "../features/auth/authSlice"
import type { RootState } from "../app/store"

const rawBaseQuery = fetchBaseQuery({
  baseUrl: "http://localhost:8000/api/v1",
  // Every request, automatically — the token rides along from the store
  prepareHeaders: (headers, { getState }) => {
    const token = (getState() as RootState).auth.token
    if (token) headers.set("Authorization", `Bearer ${token}`)
    return headers
  },
})

// 401 anywhere = the token is dead = clear it. One place, every endpoint,
// forever — the same cross-cutting move as the reaper owning its sessions.
const baseQueryWithLogout: BaseQueryFn<string | FetchArgs, unknown, FetchBaseQueryError> =
  async (args, api, extraOptions) => {
    const result = await rawBaseQuery(args, api, extraOptions)
    if (result.error?.status === 401) api.dispatch(logout())
    return result
  }

export const baseApi = createApi({
  reducerPath: "api",
  baseQuery: baseQueryWithLogout,
  // Every cache tag in the app, declared ONCE — invalidation is cross-feature.
  // Phase 3 will use {type: "Product", id} to refresh a single product.
  tagTypes: ["Product", "Cart", "Order", "Review"],
  endpoints: () => ({}), // features inject their own — no god-file
})