import { useState } from "react"
import { useNavigate } from "react-router-dom"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { checkoutOrder, fetchCart, removeFromCart, updateCartItem } from "../api/cart"
import { ApiError } from "../api/client"
import { useAuthStore } from "../stores/auth"
import { useCartDrawer } from "../stores/cartDrawer"

export default function CartDrawer() {
  const isOpen = useCartDrawer((s) => s.isOpen)
  const close = useCartDrawer((s) => s.close)
  const token = useAuthStore((s) => s.token)
  const queryClient = useQueryClient()
  const [error, setError] = useState<string | null>(null)

  // Same key as the navbar badge → one request feeds both (dedup).
  // enabled: no user, no cart — the query never even asks.
  const { data: cart, isPending } = useQuery({
    queryKey: ["cart"],
    queryFn: fetchCart,
    enabled: !!token,
  })

  const updateQuantity = useMutation({
    mutationFn: ({ itemId, quantity }: { itemId: number; quantity: number }) =>
      updateCartItem(itemId, quantity),
    onSuccess: () => {
      setError(null)
      queryClient.invalidateQueries({ queryKey: ["cart"] })
    },
    onError: (err) => setError(err instanceof ApiError ? err.detail : "Update failed"),
  })

  const removeItem = useMutation({
    mutationFn: (itemId: number) => removeFromCart(itemId),
    onSuccess: () => {
      setError(null)
      queryClient.invalidateQueries({ queryKey: ["cart"] })
    },
    onError: (err) => setError(err instanceof ApiError ? err.detail : "Remove failed"),
  })

  const navigate = useNavigate()

  const checkout = useMutation({
    mutationFn: checkoutOrder,
    onSuccess: (order) => {
      setError(null)
      queryClient.invalidateQueries({ queryKey: ["cart"] }) // emptied server-side → badge drops to 0 on its own
      queryClient.invalidateQueries({ queryKey: ["orders"] }) // the list AND every ["orders", id] detail
      close()
      navigate(`/orders/${order.id}`) // straight to the receipt
    },
    onError: (err) => {
      setError(err instanceof ApiError ? err.detail : "Checkout failed")
      // A 409 means stock moved under us — refetch so the drawer's
      // steppers and "N in stock" labels tell the truth again
      queryClient.invalidateQueries({ queryKey: ["cart"] })
    },
  })

  if (!isOpen) return null

  const items = cart?.items ?? []
  const count = items.reduce((sum, item) => sum + item.quantity, 0)
  // Display-only math — the authoritative total is computed server-side
  // in Decimal at checkout. The browser never does money math that matters.
  const subtotal = items.reduce((sum, item) => sum + Number(item.price) * item.quantity, 0)

  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-black/40" onClick={close} />
      <aside className="absolute right-0 top-0 flex h-full w-96 max-w-[90vw] flex-col bg-white shadow-xl">
        <header className="flex items-center justify-between border-b border-gray-200 p-4">
          <h2 className="text-lg font-bold">Your cart ({count})</h2>
          <button
            onClick={close}
            className="rounded-lg px-2 py-1 text-gray-500 hover:bg-gray-100"
          >
            ✕
          </button>
        </header>

        {error && (
          <p className="border-b border-red-100 bg-red-50 p-3 text-sm text-red-600">
            {error}
          </p>
        )}

        {isPending ? (
          <p className="p-8 text-center text-gray-500">Loading cart…</p>
        ) : items.length === 0 ? (
          <p className="p-8 text-center text-gray-500">Your cart is empty.</p>
        ) : (
          <ul className="flex-1 overflow-y-auto p-4">
            {items.map((item) => (
              <li key={item.id} className="mb-4 rounded-xl border border-gray-200 p-3">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="font-medium">{item.product_name}</p>
                    {item.size && (
                      <p className="text-sm text-gray-500">Size {item.size}</p>
                    )}
                  </div>
                  <p className="font-semibold">
                    ₹{(Number(item.price) * item.quantity).toFixed(2)}
                  </p>
                </div>
                <div className="mt-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <button
                      disabled={item.quantity <= 1 || updateQuantity.isPending}
                      onClick={() =>
                        updateQuantity.mutate({
                          itemId: item.id,
                          quantity: item.quantity - 1,
                        })
                      }
                      className="h-7 w-7 rounded-lg border border-gray-300 hover:bg-gray-50 disabled:opacity-30"
                    >
                      −
                    </button>
                    <span className="w-6 text-center">{item.quantity}</span>
                    <button
                      disabled={
                        item.quantity >= item.stock || updateQuantity.isPending
                      }
                      onClick={() =>
                        updateQuantity.mutate({
                          itemId: item.id,
                          quantity: item.quantity + 1,
                        })
                      }
                      className="h-7 w-7 rounded-lg border border-gray-300 hover:bg-gray-50 disabled:opacity-30"
                    >
                      +
                    </button>
                    <span className="ml-1 text-xs text-gray-400">
                      {item.stock} in stock
                    </span>
                  </div>
                  <button
                    onClick={() => removeItem.mutate(item.id)}
                    className="text-sm text-red-600 hover:underline"
                  >
                    Remove
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}

        {items.length > 0 && (
          <footer className="border-t border-gray-200 p-4">
            <div className="mb-3 flex justify-between text-lg font-semibold">
              <span>Subtotal</span>
              <span>₹{subtotal.toFixed(2)}</span>
            </div>
            <button
              onClick={() => checkout.mutate()}
              disabled={checkout.isPending}
              className="w-full rounded-lg bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {checkout.isPending
                ? "Placing order…"
                : `Checkout · ₹${subtotal.toFixed(2)}`}
            </button>
          </footer>
        )}
      </aside>
    </div>
  )
}