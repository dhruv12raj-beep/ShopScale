import { Link } from "react-router-dom"
import { useGetCartQuery } from "../features/cart/cartApi"

// Lives exactly one phase — Phase 4 replaces it with the real cart page,
// built against the contract you're about to paste me.
export default function CartStubPage() {
  const { data } = useGetCartQuery()
  const count = data?.items.length ?? 0
  return (
    <div className="mx-auto max-w-3xl px-4 py-24 text-center">
      <h1 className="font-display text-4xl font-semibold">Your cart</h1>
      <p className="mt-3 text-sm text-ink-soft">
        {count > 0
          ? `${count} line${count === 1 ? "" : "s"} saved on the server — the full cart page is Phase 4.`
          : "Empty so far — the full cart page is Phase 4."}
      </p>
      <Link
        to="/shop"
        className="mt-6 inline-block rounded-full bg-ink px-6 py-2.5 text-sm font-medium text-cream transition hover:bg-clay"
      >
        Keep browsing
      </Link>
    </div>
  )
}

