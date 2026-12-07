import { baseApi } from "../../api/baseApi"
import type { User } from "../../types"

interface TokenResponse {
  access_token: string
  token_type: string
}

export const authApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    register: builder.mutation<User, { email: string; password: string }>({
      query: (body) => ({
        url: "/auth/register",
        method: "POST",
        body, // plain object → fetchBaseQuery JSON-stringifies it automatically
      }),
    }),

    // OAuth2 password flow quirk: FastAPI's /auth/login demands FORM encoding,
    // not JSON — and the field is "username" because the spec predates email
    // logins. That's why your backend tests used data= instead of json=.
    login: builder.mutation<TokenResponse, { email: string; password: string }>({
      query: ({ email, password }) => ({
        url: "/auth/login",
        method: "POST",
        body: new URLSearchParams({ username: email, password }),
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
      }),
    }),

    // No tags needed: this query's lifecycle is governed by skip, not
    // invalidation. It exists exactly when a token exists.
    getMe: builder.query<User, void>({
      query: () => "/auth/me",
    }),
  }),
})

export const { useRegisterMutation, useLoginMutation, useGetMeQuery } = authApi