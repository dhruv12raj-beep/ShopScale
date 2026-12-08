import { Link } from "react-router-dom"
import {
  useGetCartQuery,
  useUpdateQuantityMutation,
  useRemoveFromCartMutation,
  useClearCartMutation,
} from "../features/cart/cartApi"
import { useAppSelector } from "../app/hooks" // NEW

// Prices arrive as STRINGS ("1899.00") — Number() before any display.
const rupee = (s: string) => `₹${Number(s).toLocaleString("en-IN")}`

export default function CartPage() {
  const token = useAppSelector((s) => s.auth.token) // NEW

  // NEW: No token → the query doesn't exist. No request, no 401, no loop.
  const { data: cart, isLoading, isError, error } = useGetCartQuery(undefined, { skip: !token })
  const [updateQuantity, { isLoading: updating, error: updateError }] = useUpdateQuantityMutation()
  const [removeFromCart] = useRemoveFromCartMutation()
  const [clearCart] = useClearCartMutation()

  // NEW: Logged out — decided from client state alone. Zero server requests.
  // Must come BEFORE isLoading: a skipped query never loads, so without this
  // check it would fall through to "The cart didn't load" — wrong message.
  if (!token) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-24 text-center">
        <p className="font-display text-3xl font-semibold">Your cart lives behind the door.</p>
        <p className="mt-2 text-sm text-ink-soft">
          <Link to="/auth" className="underline underline-offset-4">Log in</Link> to see what you've saved.
        </p>
      </div>
    )
  }

  // Expired/invalid token: request fired once, server said 401 — still a door.
  const authError = error != null && "status" in error && error.status === 401

  if (isLoading) return <CartSkeleton />

  if (authError) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-24 text-center">
        <p className="font-display text-3xl font-semibold">Your cart lives behind the door.</p>
        <p className="mt-2 text-sm text-ink-soft">
          <Link to="/auth" className="underline underline-offset-4">Log in</Link> to see what you've saved.
        </p>
      </div>
    )
  }

  if (isError || !cart) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-24 text-center">
        <p className="font-display text-3xl font-semibold">The cart didn't load.</p>
        <p className="mt-2 text-sm text-ink-soft">Refresh once — if it persists, the console names it.</p>
      </div>
    )
  }

  if (cart.items.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-24 text-center">
        <p className="font-display text-3xl font-semibold">Nothing here yet.</p>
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
    <div className="mx-auto max-w-6xl px-4 py-12">
      <div className="flex items-baseline justify-between">
        <h1 className="font-display text-4xl font-semibold tracking-tight">Cart</h1>
        <button
          onClick={() => clearCart()}
          className="text-sm text-ink-soft underline underline-offset-4 transition hover:text-clay"
        >
          Clear all
        </button>
      </div>
      <p className="mt-1 text-sm text-ink-soft">
        {cart.items.length} line{cart.items.length === 1 ? "" : "s"} saved on the server
      </p>

      <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_20rem]">
        <ul className="divide-y divide-ink/10">
          {cart.items.map((line) => (
            <li key={line.variant_id} className="flex items-center gap-5 py-6">
              {/* Typographic tile — the same language as the PDP "gallery" */}
              <div className="flex h-24 w-24 shrink-0 flex-col justify-between rounded-2xl bg-sand p-3">
                <span className="text-[10px] font-medium uppercase tracking-[0.2em] text-ink-soft">Mitti</span>
                <span className="font-display text-sm font-semibold leading-tight">{line.name}</span>
                <span className="text-[10px] font-medium uppercase tracking-[0.2em] text-ink-soft">{line.size}</span>
              </div>

              <div className="min-w-0 flex-1">
                <Link
                  to={`/products/${line.product_id}`}
                  className="font-display text-lg font-semibold transition hover:text-clay"
                >
                  {line.name}
                </Link>
                <p className="mt-0.5 text-sm text-ink-soft">
                  Size {line.size} · {rupee(line.price)} each
                </p>

                <div className="mt-3 flex flex-wrap items-center gap-4">
                  <div className="flex items-center rounded-full border border-ink/20">
                    {/* Minus never goes below 1 — PATCH {quantity: 0} is
                        undocumented, so removal routes through DELETE. */}
                    <button
                      onClick={() =>
                        updateQuantity({ variant_id: line.variant_id, quantity: line.quantity - 1 })
                      }
                      disabled={updating || line.quantity <= 1}
                      aria-label={`Decrease quantity of ${line.name}`}
                      className="px-3.5 py-2 text-sm transition hover:text-clay disabled:opacity-40"
                    >
                      −
                    </button>
                    <span className="w-8 text-center text-sm">{line.quantity}</span>
                    {/* No stock field on cart lines — the server is the
                        authority. Exceed it and the PATCH fails loudly below. */}
                    <button
                      onClick={() =>
                        updateQuantity({ variant_id: line.variant_id, quantity: line.quantity + 1 })
                      }
                      disabled={updating}
                      aria-label={`Increase quantity of ${line.name}`}
                      className="px-3.5 py-2 text-sm transition hover:text-clay disabled:opacity-40"
                    >
                      +
                    </button>
                  </div>

                  <button
                    onClick={() => removeFromCart(line.variant_id)}
                    className="text-sm text-ink-soft underline underline-offset-4 transition hover:text-clay"
                  >
                    Remove
                  </button>
                </div>
              </div>

              <p className="font-display text-lg font-semibold">{rupee(line.line_total)}</p>
            </li>
          ))}
        </ul>

        {/* Summary — the server does ALL the math (line_total, total).
            The frontend only renders. No client-side arithmetic to drift. */}
        <aside className="h-fit rounded-3xl bg-sand p-6 lg:sticky lg:top-24">
          <p className="text-xs font-medium uppercase tracking-[0.25em] text-ink-soft">Summary</p>
          <div className="mt-4 flex items-baseline justify-between">
            <span className="text-sm text-ink-soft">Subtotal</span>
            <span className="font-display text-2xl font-semibold">{rupee(cart.total)}</span>
          </div>
          <p className="mt-2 text-xs text-ink-soft">Shipping and taxes settle at checkout.</p>

          <Link
            to="/checkout"
            className="mt-6 block w-full rounded-full bg-ink px-8 py-3 text-center text-sm font-medium text-cream transition hover:bg-clay"
          >
            Proceed to checkout
          </Link>
          <p className="mt-3 text-center text-xs text-ink-soft">
            No address or payment yet — pre-launch places a pending order.
          </p>
        </aside>
      </div>

      {updateError && (
        <p className="mt-4 text-sm text-clay">
          Couldn't update that — likely more than stock allows. The console names it.
        </p>
      )}
    </div>
  )
}

function CartSkeleton() {
  return (
    <div className="mx-auto max-w-6xl animate-pulse px-4 py-12">
      <div className="h-10 w-32 rounded bg-ink/10" />
      <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-6">
          <div className="h-24 rounded-2xl bg-sand" />
          <div className="h-24 rounded-2xl bg-sand" />
        </div>
        <div className="h-48 rounded-3xl bg-sand" />
      </div>
    </div>
  )
}