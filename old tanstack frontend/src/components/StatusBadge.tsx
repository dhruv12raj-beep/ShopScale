import type { OrderStatus } from "../api/types"

const STATUS_STYLES: Record<OrderStatus, { label: string; className: string }> = {
  pending: { label: "Pending", className: "bg-yellow-100 text-yellow-800" },
  paid: { label: "Paid", className: "bg-green-100 text-green-800" },
  shipped: { label: "Shipped", className: "bg-blue-100 text-blue-800" },
  delivered: { label: "Delivered", className: "bg-emerald-100 text-emerald-800" },
  cancelled: { label: "Cancelled", className: "bg-red-100 text-red-700" },
  expired: { label: "Expired", className: "bg-gray-200 text-gray-600" },
}

export default function StatusBadge({ status }: { status: OrderStatus }) {
  // Fallback: if the backend ever sends a status outside the union, the
  // badge degrades gracefully instead of crashing
  const style = STATUS_STYLES[status] ?? {
    label: status,
    className: "bg-gray-100 text-gray-600",
  }
  return (
    <span
      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase ${style.className}`}
    >
      {style.label}
    </span>
  )
}