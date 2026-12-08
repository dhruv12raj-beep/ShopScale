import { Link } from "react-router-dom"
import { useGetCartQuery } from "../features/cart/cartApi"
import { useAppSelector } from "../app/hooks"

export default function CartBadge() {
  const token = useAppSelector((s) => s.auth.token) // ← adjust to your slice

  // Server cart → no session, no cart, no query. `skip` stops the badge
  // from firing a guaranteed-401 request on every page for logged-out users.
  const { data } = useGetCartQuery(undefined, { skip: !token })
  const count = data?.items.reduce((sum, i) => sum + i.quantity, 0) ?? 0

  if (!token) return null

  return (
    <Link
      to="/cart"
      className="relative rounded-full border border-ink/20 px-4 py-2 text-sm font-medium transition hover:border-ink"
    >
      Cart
      {count > 0 && (
        <span className="absolute -right-1.5 -top-1.5 flex size-5 items-center justify-center rounded-full bg-clay text-[11px] font-semibold text-cream">
          {count}
        </span>
      )}
    </Link>
  )
}