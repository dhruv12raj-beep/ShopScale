import { Link } from "react-router-dom"
import { useQueryClient } from "@tanstack/react-query"
import { useAuthStore } from "../stores/auth"

export default function Navbar() {
  const token = useAuthStore((s) => s.token)
  const user = useAuthStore((s) => s.user)
  const logout = useAuthStore((s) => s.logout)
  const queryClient = useQueryClient()

  function handleLogout() {
    logout()
    queryClient.clear() // the cache is keyed by query, NOT by user —
    // without this, the next login could see the previous user's cached data
  }

  return (
    <header className="border-b border-gray-200 bg-white">
      <nav className="mx-auto flex max-w-6xl items-center justify-between p-4">
        <Link to="/" className="text-xl font-bold">
          Shop Scale
        </Link>
        <div className="flex items-center gap-4">
          {token ? (
            <>
              <span className="text-sm text-gray-600">{user?.email ?? "…"}</span>
              <Link
                to="/account"
                className="text-sm font-medium text-blue-600 hover:underline"
              >
                Account
              </Link>
              <button
                onClick={handleLogout}
                className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm hover:bg-gray-50"
              >
                Logout
              </button>
            </>
          ) : (
            <Link
              to="/auth"
              className="rounded-lg bg-blue-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-blue-700"
            >
              Login
            </Link>
          )}
        </div>
      </nav>
    </header>
  )
}