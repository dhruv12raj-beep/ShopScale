import { create } from "zustand"
import { persist } from "zustand/middleware"
import type { User } from "../api/types"

interface AuthState {
  token: string | null
  user: User | null
  setAuth: (token: string) => void
  setUser: (user: User | null) => void
  logout: () => void
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      token: null,
      user: null,
      setAuth: (token) => set({ token, user: null }), // token first…
      setUser: (user) => set({ user }), // …identity second
      logout: () => set({ token: null, user: null }),
    }),
    {
      name: "auth-storage",
      // Persist ONLY the token. The user is re-fetched from /me on every
      // load — fresh truth beats cached truth for identity (role changes,
      // deleted accounts). localStorage never holds stale identity.
      partialize: (state) => ({ token: state.token }),
    },
  ),
)