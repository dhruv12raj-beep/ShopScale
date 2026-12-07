import { useState } from "react"
import { Link, useParams } from "react-router-dom"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { addToCart } from "../api/cart"
import { ApiError } from "../api/client"
import { fetchProduct } from "../api/products"
import Reviews from "../components/Reviews"
import { useAuthStore } from "../stores/auth"
import { useCartDrawer } from "../stores/cartDrawer"

export default function ProductDetailPage() {
  const { id } = useParams()
  const productId = Number(id)
  const [selectedSize, setSelectedSize] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const token = useAuthStore((s) => s.token)
  const openCart = useCartDrawer((s) => s.open)
  const queryClient = useQueryClient()

  const { data: product, isPending, isError, error: queryError } = useQuery({
    queryKey: ["product", productId],
    queryFn: () => fetchProduct(productId),
    enabled: !Number.isNaN(productId),
  })

  // The size rides along as the mutation's argument — the backend's
  // resolve_variant logic, mirrored as a clickable choice
  const addToCartMutation = useMutation({
    mutationFn: (size: string | undefined) => addToCart(productId, 1, size),
    onSuccess: () => {
      setError(null)
      queryClient.invalidateQueries({ queryKey: ["cart"] })
      openCart() // show the user it worked
    },
    onError: (err) =>
      setError(err instanceof ApiError ? err.detail : "Could not add to cart"),
  })

  if (Number.isNaN(productId)) {
    return <p className="p-8 text-red-600">Invalid product id.</p>
  }
  if (isPending) return <p className="p-8 text-gray-500">Loading product…</p>
  if (isError || !product) {
    return (
      <p className="p-8 text-red-600">
        {queryError instanceof ApiError ? queryError.detail : "Failed to load product"}
      </p>
    )
  }

  const variants = product.variants
  const isMultiSize = variants.length > 1
    const sizeToSend: string | undefined = isMultiSize
  ? (selectedSize ?? undefined)
  : variants[0]?.size  
  const allSizes = variants.every((v) => v.stock === 0)
  const canAdd = !!token && !!sizeToSend && !allSizes

  return (  
    <div className="mx-auto max-w-4xl p-6">
      <Link to="/" className="mb-4 inline-block text-sm text-blue-600 hover:underline">
        ← Back to products
      </Link>

      <div className="rounded-xl border border-gray-200 bg-white p-6">
        <h1 className="text-3xl font-bold">{product.name}</h1>
        {product.description && (
          <p className="mt-2 text-gray-600">{product.description}</p>
        )}
        <p className="mt-3 text-2xl font-bold">₹{Number(product.price).toFixed(2)}</p>

        <div className="mt-2 flex items-center gap-3 text-sm">
          {product.rating_count > 0 ? (
            <span className="text-amber-600">
              ★ {Number(product.rating_avg).toFixed(1)} · {product.rating_count} review
              {product.rating_count === 1 ? "" : "s"}
            </span>
          ) : (
            <span className="text-gray-400">No reviews yet</span>
          )}
          {allSizes ? (
            <span className="text-red-600">Out of stock</span>
          ) : (
            <span className="text-green-700">
              {variants.reduce((sum, v) => sum + v.stock, 0)} in stock
            </span>
          )}
        </div>

        {isMultiSize && (
          <div className="mt-4">
            <p className="mb-2 text-sm font-medium">Choose a size</p>
            <div className="flex flex-wrap gap-2">
              {variants.map((v) => (
                <button
                  key={v.id}
                  disabled={v.stock === 0}
                  onClick={() => setSelectedSize(v.size)}
                  className={`min-w-12 rounded-lg border px-3 py-2 ${
                    selectedSize === v.size
                      ? "border-blue-600 bg-blue-50 font-semibold"
                      : "border-gray-300 hover:bg-gray-50"
                  } ${v.stock === 0 ? "cursor-not-allowed text-gray-300 line-through" : ""}`}
                >
                  {v.size}
                </button>
              ))}
            </div>
          </div>
        )}

        {error && <p className="mt-4 text-sm text-red-600">{error}</p>}

        <div className="mt-6">
          {!token ? (
            <Link
              to="/auth"
              className="inline-block rounded-lg bg-blue-600 px-6 py-2.5 font-medium text-white hover:bg-blue-700"
            >
              Log in to add to cart
            </Link>
          ) : (
            <button
              disabled={!canAdd || addToCartMutation.isPending}
              onClick={() => addToCartMutation.mutate(sizeToSend)}
              className="rounded-lg bg-blue-600 px-6 py-2.5 font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {addToCartMutation.isPending
                ? "Adding…"
                : allSizes
                  ? "Out of stock"
                  : isMultiSize && !selectedSize
                    ? "Select a size"
                    : "Add to cart"}
            </button>
          )}
        </div>
      </div>

      <Reviews productId={productId} />
    </div>
  )
}