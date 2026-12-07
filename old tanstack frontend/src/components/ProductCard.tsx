import type { Product } from "../api/types"
import { Link } from "react-router-dom"

export default function ProductCard({ product }: { product: Product }) {
  return (
    <Link
      to={`/products/${product.id}`}
      className="flex flex-col rounded-xl border border-gray-200 bg-white p-4 shadow-sm transition hover:shadow-md"
    >
      <h3 className="text-lg font-semibold">{product.name}</h3>
      {product.description && (
        <p className="mt-1 line-clamp-2 text-sm text-gray-500">{product.description}</p>
      )}
      <p className="mt-2 text-xl font-bold">₹{Number(product.price).toFixed(2)}</p>
      <div className="mt-2 flex items-center justify-between text-sm">
        {product.stock === 0 ? (
          <span className="font-medium text-red-600">Out of stock</span>
        ) : (
          <span className="text-green-700">{product.stock} in stock</span>
        )}
        {product.rating_count > 0 ? (
          <span className="text-amber-600">
            ★ {Number(product.rating_avg).toFixed(1)} ({product.rating_count})
          </span>
        ) : (
          <span className="text-gray-400">No reviews</span>
        )}
      </div>
    </Link>
  )
}