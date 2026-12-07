import { configureStore, createListenerMiddleware } from "@reduxjs/toolkit"
import { setupListeners } from "@reduxjs/toolkit/query"
import { baseApi } from "../api/baseApi"
import authReducer, { logout } from "../features/auth/authSlice"

// ONE logout action, TWO trigger paths (manual click + 401 auto-logout),
// ONE required side effect: wipe the cache. The cache is keyed by query,
// not by user — without this, bob's session could open with alice's data.
// The listener watches for the action and does the cleanup, no matter
// who dispatched it or from where.
const authListener = createListenerMiddleware()
authListener.startListening({
  actionCreator: logout,
  effect: async (_action, listenerApi) => {
    listenerApi.dispatch(baseApi.util.resetApiState())
  },
})

export const store = configureStore({
  reducer: {
    [baseApi.reducerPath]: baseApi.reducer,
    auth: authReducer,
  },
  middleware: (getDefault) =>
    getDefault().concat(baseApi.middleware, authListener.middleware),
})

setupListeners(store.dispatch)

// Token persistence — the store is the source of truth, localStorage a mirror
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