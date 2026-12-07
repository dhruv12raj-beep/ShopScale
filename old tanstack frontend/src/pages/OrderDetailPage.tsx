import { useState } from "react"
import { useParams } from "react-router-dom"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { cancelOrder, fetchOrder } from "../api/orders"
import { ApiError } from "../api/client"
import StatusBadge from "../components/StatusBadge"

export default function OrderDetailPage() {
  const { id } = useParams()
  const orderId = Number(id)
  const [error, setError] = useState<string | null>(null)
  const queryClient = useQueryClient()

  const { data: order, isPending, isError, error: queryError } = useQuery({
    queryKey: ["orders", orderId],
    queryFn: () => fetchOrder(orderId),
    enabled: !Number.isNaN(orderId),
    // Poll every 5s ONLY while pending. The instant status leaves "pending"
    // (reaper expiry, admin marks paid), polling stops — a query that
    // retires itself once its question is answered.
    refetchInterval: (query) =>
      query.state.data?.status === "pending" ? 5000 : false,
  })

  const cancel = useMutation({
    mutationFn: () => cancelOrder(orderId),
    onSuccess: () => {
      setError(null)
      // Prefix match: refetches ["orders"] (the list) AND ["orders", orderId]
      // (this page) — one line, two caches, because of key hierarchy
      queryClient.invalidateQueries({ queryKey: ["orders"] })
    },
    onError: (err) =>
      setError(err instanceof ApiError ? err.detail : "Could not cancel order"),
  })

  if (Number.isNaN(orderId)) {
    return <p className="p-8 text-red-600">Invalid order id.</p>
  }
  if (isPending) return <p className="p-8 text-gray-500">Loading order…</p>
  if (isError || !order) {
    return (
      <p className="p-8 text-red-600">
        {queryError instanceof ApiError ? queryError.detail : "Failed to load order"}
      </p>
    )
  }

  return (
    <div className="mx-auto max-w-2xl p-6">
      <h1 className="mb-2 flex items-center gap-3 text-2xl font-bold">
        Order #{order.id}
        <StatusBadge status={order.status} />
      </h1>
      <p className="mb-6 text-sm text-gray-500">
        Placed {new Date(order.created_at).toLocaleString()}
      </p>

      <ul className="mb-4 space-y-2">
        {order.items.map((item) => (
          <li
            key={item.id}
            className="flex items-center justify-between rounded-xl border border-gray-200 bg-white p-4"
          >
            <div>
              <p className="font-medium">{item.product_name}</p>
              <p className="text-sm text-gray-500">
                Qty {item.quantity}
                {item.size && ` · Size ${item.size}`}
              </p>
            </div>
            <p className="font-semibold">
              ₹{(Number(item.price) * item.quantity).toFixed(2)}
            </p>
          </li>
        ))}
      </ul>

      <div className="mb-6 flex justify-between rounded-xl border border-gray-200 bg-white p-4 text-lg font-semibold">
        <span>Total</span>
        <span>₹{Number(order.total).toFixed(2)}</span>
      </div>

      {error && <p className="mb-4 text-sm text-red-600">{error}</p>}

      {/* The state machine, mirrored in UI: these buttons only EXIST while
          pending. The backend would 400/409 anyway — the UI just makes the
          illegal state invisible instead of clickable. */}
      {order.status === "pending" && (
        <div className="flex gap-3">
          <button
            disabled
            className="flex-1 cursor-not-allowed rounded-lg bg-gray-300 px-4 py-2 font-medium text-white"
          >
            Pay — Phase 4
          </button>
          <button
            onClick={() => cancel.mutate()}
            disabled={cancel.isPending}
            className="flex-1 rounded-lg border border-red-300 px-4 py-2 font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
          >
            {cancel.isPending ? "Cancelling…" : "Cancel order"}
          </button>
        </div>
      )}
    </div>
  )
}