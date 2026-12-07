import { configureStore } from "@reduxjs/toolkit"
import { setupListeners } from "@reduxjs/toolkit/query"
import { baseApi } from "../api/baseApi"
import authReducer from "../features/auth/authSlice"

export const store = configureStore({
  reducer: {
    [baseApi.reducerPath]: baseApi.reducer,
    auth: authReducer,
  },
  // RTK Query's middleware manages the cache: dedup, aborts, invalidation
  middleware: (getDefault) => getDefault().concat(baseApi.middleware),
})

// Enables refetchOnFocus / refetchOnReconnect when we turn those on later
setupListeners(store.dispatch)

// Token persistence — hand-rolled so you SEE the machinery (redux-persist
// is the packaged version of exactly this). The store is the source of truth;
// localStorage is just a mirror of one field.
let prevToken: string | null = store.getState().auth.token
store.subscribe(() => {
  const token = store.getState().auth.token
  if (token !== prevToken) {
    prevToken = token
    if (token) localStorage.setItem("token", token)
    else localStorage.removeItem("token")
  }
})

export type RootState = ReturnType<typeof store.getState>
export type AppDispatch = typeof store.dispatch