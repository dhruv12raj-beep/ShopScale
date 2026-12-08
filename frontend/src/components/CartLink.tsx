// src/components/CartLink.tsx
import { Link } from "react-router-dom"
import { useGetCartQuery } from "../features/cart/cartApi"

export default function CartLink() {
  // 401s quietly when logged out — RTK Query eats it, count just stays 0.
  const { data: cart } = useGetCartQuery()
  const count = cart?.items.reduce((n, l) => n + l.quantity, 0) ?? 0 // units, not lines

  return (
    <Link
      to="/cart"
      className="rounded-full px-4 py-2 text-sm font-medium transition hover:bg-sand"
    >
      Cart
      {count > 0 && (
        <span className="ml-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-clay px-1 text-[11px] font-semibold text-cream">
          {count}
        </span>
      )}
    </Link>
  )
}