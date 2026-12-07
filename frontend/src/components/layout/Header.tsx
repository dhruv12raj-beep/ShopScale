import { useState, type FormEvent } from "react"
import { Link, useNavigate } from "react-router-dom"
import { useGetMeQuery } from "../../features/auth/authApi"
import { logout } from "../../features/auth/authSlice"
import { useAppDispatch, useAppSelector } from "../../app/hooks"

export default function Header() {
  const [q, setQ] = useState("")
  const navigate = useNavigate()
  const dispatch = useAppDispatch()
  const token = useAppSelector((s) => s.auth.token)

  // Identity is server state: owned by the cache, gated by skip. No token →
  // the query doesn't exist → no 401 noise. Token arrives → it wakes up.
  const { data: user } = useGetMeQuery(undefined, { skip: !token })

  function handleSearch(e: FormEvent) {
    e.preventDefault()
    navigate(q.trim() ? `/shop?search=${encodeURIComponent(q.trim())}` : "/shop")
  }

  return (
    <header className="sticky top-0 z-40 border-b border-ink/10 bg-cream/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center gap-8 px-4 py-4">
        <Link to="/" className="font-display text-2xl font-semibold tracking-tight">
          Mitti<span className="text-clay">.</span>
        </Link>
        <nav className="hidden items-center gap-6 text-sm font-medium text-ink-soft md:flex">
          <Link to="/shop" className="transition hover:text-ink">
            Shop
          </Link>
          <Link to="/shop?sort=created_at&order=desc" className="transition hover:text-ink">
            New in
          </Link>
        </nav>
        <form onSubmit={handleSearch} className="ml-auto hidden w-64 sm:block">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search objects…"
            className="w-full rounded-full border border-ink/15 bg-cream px-4 py-2 text-sm outline-none transition focus:border-clay focus:ring-2 focus:ring-clay/20"
          />
        </form>
        <div className="flex items-center gap-3">
          {token ? (
            <>
              <Link
                to="/account"
                className="hidden max-w-40 truncate text-sm font-medium text-ink-soft transition hover:text-ink sm:block"
              >
                {user?.email ?? "…"}
              </Link>
              <button
                onClick={() => dispatch(logout())}
                className="rounded-full border border-ink/20 px-4 py-1.5 text-sm font-medium transition hover:border-ink"
              >
                Logout
              </button>
            </>
          ) : (
            <Link
              to="/auth"
              className="rounded-full bg-ink px-5 py-2 text-sm font-medium text-cream transition hover:bg-clay"
            >
              Login
            </Link>
          )}
        </div>
      </div>
    </header>
  )
}