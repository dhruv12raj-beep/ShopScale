import { Link, useLocation, useParams } from "react-router-dom"
import { useGetOrderQuery, useCancelOrderMutation, type OrderStatus } from "../features/orders/ordersApi"
import { useAppSelector } from "../app/hooks"

const rupee = (s: string) => `₹${Number(s).toLocaleString("en-IN")}`

function StatusPill({ status }: { status: OrderStatus }) {
  return (
    <span
      className={`rounded-full px-3 py-1 text-xs font-medium uppercase tracking-[0.15em] ${
        status === "cancelled" ? "border border-clay/40 text-clay" : "bg-ink text-cream"
      }`}
    >
      {status}
    </span>
  )
}

export default function OrderPage() {
  const { id } = useParams()
  const orderId = Number(id)
  const location = useLocation()
  const token = useAppSelector((s) => s.auth.token)
  const justPlaced = (location.state as { justPlaced?: boolean } | null)?.justPlaced === true

  // Garbage URL → skip. No token → skip. Either way: no request, no 401.
  const { data: order, isLoading, isError, error } = useGetOrderQuery(orderId, {
    skip: !Number.isInteger(orderId) || !token,
  })
  const [cancelOrder, { isLoading: cancelling, error: cancelError }] = useCancelOrderMutation()

  const authError = error != null && "status" in error && error.status === 401

  async function handleCancel() {
    if (!order) return
    try {
      await cancelOrder(order.id).unwrap()
    } catch (err) {
      console.log("🚨 cancel error:", err)
    }
  }

  if (!Number.isInteger(orderId)) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-24 text-center">
        <p className="font-display text-3xl font-semibold">This order doesn't exist.</p>
        <p className="mt-2 text-sm text-ink-soft">It may belong to another account — or never was.</p>
        <Link
          to="/shop"
          className="mt-6 inline-block rounded-full bg-ink px-6 py-2.5 text-sm font-medium text-cream transition hover:bg-clay"
        >
          Back to the shop
        </Link>
      </div>
    )
  }

  if (!token || authError) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-24 text-center">
        <p className="font-display text-3xl font-semibold">Orders live behind the door.</p>
        <p className="mt-2 text-sm text-ink-soft">
          <Link to="/auth" className="underline underline-offset-4">Log in</Link> to see this order.
        </p>
      </div>
    )
  }

  if (isLoading) return <OrderSkeleton />

  if (isError || !order) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-24 text-center">
        <p className="font-display text-3xl font-semibold">This order doesn't exist.</p>
        <p className="mt-2 text-sm text-ink-soft">It may belong to another account — or never was.</p>
        <Link
          to="/shop"
          className="mt-6 inline-block rounded-full bg-ink px-6 py-2.5 text-sm font-medium text-cream transition hover:bg-clay"
        >
          Back to the shop
        </Link>
      </div>
    )
  }

  const placed = new Date(order.created_at).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  })

  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      {justPlaced && (
        <p className="mb-6 rounded-2xl bg-sand px-6 py-4 text-center text-sm font-medium">
          Order placed ✓ — the shop has it. Status moves from here.
        </p>
      )}

      <div className="flex items-center justify-between">
        <h1 className="font-display text-4xl font-semibold tracking-tight">Order #{order.id}</h1>
        <StatusPill status={order.status} />
      </div>
      <p className="mt-1 text-sm text-ink-soft">Placed {placed}</p>

      <ul className="mt-8 divide-y divide-ink/10 rounded-3xl bg-sand px-6">
        {order.items.map((item) => (
          <li key={item.variant_id} className="flex items-center justify-between gap-4 py-5">
            <div>
              <Link
                to={`/products/${item.product_id}`}
                className="font-display text-lg font-semibold transition hover:text-clay"
              >
                {item.name}
              </Link>
              <p className="text-sm text-ink-soft">
                Size {item.size} · {item.quantity} × {rupee(item.price)}
              </p>
            </div>
            <p className="font-display text-lg font-semibold">{rupee(item.line_total)}</p>
          </li>
        ))}
        <li className="flex items-center justify-between py-5">
          <span className="text-sm font-medium uppercase tracking-[0.2em] text-ink-soft">Total</span>
          <span className="font-display text-2xl font-semibold">{rupee(order.total)}</span>
        </li>
      </ul>

      {order.status === "pending" && (
        <button
          onClick={handleCancel}
          disabled={cancelling}
          className="mt-6 text-sm text-ink-soft underline underline-offset-4 transition hover:text-clay disabled:opacity-60"
        >
          {cancelling ? "Cancelling…" : "Cancel this order"}
        </button>
      )}
      {cancelError && (
        <p className="mt-4 text-sm text-clay">Couldn't cancel — the console names it.</p>
      )}

      <p className="mt-8 text-xs text-ink-soft">
        Status moves as the shop does — paid, shipped, delivered.
      </p>
    </div>
  )
}

function OrderSkeleton() {
  return (
    <div className="mx-auto max-w-2xl animate-pulse px-4 py-12">
      <div className="h-10 w-48 rounded bg-ink/10" />
      <div className="mt-8 h-48 rounded-3xl bg-sand" />
    </div>
  )
}