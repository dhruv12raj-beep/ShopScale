import { Link } from "react-router-dom"
import { useQuery } from "@tanstack/react-query"
import { fetchOrders } from "../api/orders"
import { ApiError } from "../api/client"
import StatusBadge from "../components/StatusBadge"

export default function OrdersPage() {
  const { data, isPending, isError, error } = useQuery({
    queryKey: ["orders"],
    queryFn: fetchOrders,
  })

  if (isPending) return <p className="p-8 text-gray-500">Loading orders…</p>
  if (isError || !data) {
    return (
      <p className="p-8 text-red-600">
        {error instanceof ApiError ? error.detail : "Failed to load orders"}
      </p>
    )
  }

  return (
    <div className="mx-auto max-w-3xl p-6">
      <h1 className="mb-6 text-2xl font-bold">Your orders</h1>
      {data.items.length === 0 ? (
        <p className="text-gray-500">No orders yet — your cart is waiting. 😉</p>
      ) : (
        <ul className="space-y-3">
          {data.items.map((order) => {
            const itemCount = order.items.reduce((sum, i) => sum + i.quantity, 0)
            return (
              <li key={order.id}>
                <Link
                  to={`/orders/${order.id}`}
                  className="flex items-center justify-between rounded-xl border border-gray-200 bg-white p-4 hover:shadow-md"
                >
                  <div>
                    <p className="font-medium">Order #{order.id}</p>
                    <p className="text-sm text-gray-500">
                      {new Date(order.created_at).toLocaleString()} · {itemCount} item
                      {itemCount === 1 ? "" : "s"}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <StatusBadge status={order.status} />
                    <span className="font-semibold">
                      ₹{Number(order.total).toFixed(2)}
                    </span>
                  </div>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
  // If your list endpoint returns orders WITHOUT items[], drop the itemCount
  // line and just show date + status + total.
}