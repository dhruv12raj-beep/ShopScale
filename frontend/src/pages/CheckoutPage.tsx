import { Link, useNavigate } from "react-router-dom"
import { useGetCartQuery } from "../features/cart/cartApi"
import { useCheckoutMutation } from "../features/orders/ordersApi"
import { useAppSelector } from "../app/hooks"

const rupee = (s: string) => `₹${Number(s).toLocaleString("en-IN")}`

export default function CheckoutPage() {
  const navigate = useNavigate()
  const token = useAppSelector((s) => s.auth.token)

  // No token → this query doesn't exist. No request, no 401, no loop.
  const { data: cart, isLoading, error } = useGetCartQuery(undefined, { skip: !token })
  const [checkout, { isLoading: placing, error: placeError }] = useCheckoutMutation()

  async function handlePlace() {
    try {
      // Zero bytes of body — the server already knows the cart.
      const order = await checkout().unwrap()
      navigate(`/orders/${order.id}`, { state: { justPlaced: true } })
    } catch (err) {
      console.log("🚨 checkout error:", err)
    }
  }

  // Logged out — rendered from client state alone, no server round trip.
  // Expired token (401) lands on the same door.
  if (!token || (error != null && "status" in error && error.status === 401)) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-24 text-center">
        <p className="font-display text-3xl font-semibold">Checkout lives behind the door.</p>
        <p className="mt-2 text-sm text-ink-soft">
          <Link to="/auth" className="underline underline-offset-4">Log in</Link> to place an order.
        </p>
      </div>
    )
  }

  if (isLoading) return <CheckoutSkeleton />

  if (!cart || cart.items.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-24 text-center">
        <p className="font-display text-3xl font-semibold">Nothing to check out.</p>
        <p className="mt-2 text-sm text-ink-soft">The shop still has plenty.</p>
        <Link
          to="/shop"
          className="mt-6 inline-block rounded-full bg-ink px-6 py-2.5 text-sm font-medium text-cream transition hover:bg-clay"
        >
          Browse the shop
        </Link>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <h1 className="font-display text-4xl font-semibold tracking-tight">Checkout</h1>
      <p className="mt-1 text-sm text-ink-soft">One look, one click — the server does the rest.</p>

      <ul className="mt-8 divide-y divide-ink/10 rounded-3xl bg-sand px-6">
        {cart.items.map((line) => (
          <li key={line.variant_id} className="flex items-center justify-between gap-4 py-5">
            <div>
              <p className="font-display text-lg font-semibold">{line.name}</p>
              <p className="text-sm text-ink-soft">
                Size {line.size} · {line.quantity} × {rupee(line.price)}
              </p>
            </div>
            <p className="font-display text-lg font-semibold">{rupee(line.line_total)}</p>
          </li>
        ))}
        <li className="flex items-center justify-between py-5">
          <span className="text-sm font-medium uppercase tracking-[0.2em] text-ink-soft">Total</span>
          <span className="font-display text-2xl font-semibold">{rupee(cart.total)}</span>
        </li>
      </ul>

      <p className="mt-4 text-xs text-ink-soft">
        No address or payment yet — pre-launch. This places a pending order the shop can see.
      </p>

      <button
        onClick={handlePlace}
        disabled={placing}
        className="mt-6 w-full rounded-full bg-ink px-8 py-3.5 text-sm font-medium text-cream transition hover:bg-clay disabled:opacity-60"
      >
        {placing ? "Placing…" : "Place order"}
      </button>

      {placeError && (
        <p className="mt-4 text-sm text-clay">
          Couldn't place it — the console names it, and your cart is untouched.
        </p>
      )}
    </div>
  )
}

function CheckoutSkeleton() {
  return (
    <div className="mx-auto max-w-2xl animate-pulse px-4 py-12">
      <div className="h-10 w-40 rounded bg-ink/10" />
      <div className="mt-8 h-48 rounded-3xl bg-sand" />
      <div className="mt-6 h-12 w-full rounded-full bg-ink/10" />
    </div>
  )
}