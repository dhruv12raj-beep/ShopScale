import { Link } from "react-router-dom"
import type { Product } from "../types"

// No image field in the backend — so each product gets a deterministic warm
// swatch derived from its id. Same color every render, zero requests, and
// the grid gets visual rhythm without a single stock photo.
const SWATCHES = ["#e9d8c3", "#dcc5ae", "#e3cbb8", "#d6bfa8", "#e8d5c4", "#d9c9b4"]

export default function ProductCard({ product }: { product: Product }) {
  const swatch = SWATCHES[product.id % SWATCHES.length]
  const lowStock = product.stock > 0 && product.stock <= 5

  return (
    <Link to={`/products/${product.id}`} className="group block">
      <div
        className="flex aspect-square items-center justify-center rounded-2xl shadow-soft transition-shadow duration-300 group-hover:shadow-lift"
        style={{ backgroundColor: swatch }}
      >
        <span className="font-display text-7xl font-semibold text-ink/15">
          {product.name.charAt(0).toUpperCase()}
        </span>
      </div>
      <div className="mt-3 space-y-1">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="truncate font-medium">{product.name}</h3>
          <p className="font-display text-lg font-semibold tabular-nums">
            ₹{Number(product.price).toLocaleString("en-IN")}
          </p>
        </div>
        <div className="flex items-center justify-between text-xs text-ink-soft">
          <span className="truncate">
            {product.categories.map((c) => c.name).join(" · ") || "Objects"}
          </span>
          {product.rating_count > 0 ? (
            <span className="whitespace-nowrap">
              ★ {Number(product.rating_avg).toFixed(1)} ({product.rating_count})
            </span>
          ) : (
            <span className="whitespace-nowrap">New</span>
          )}
        </div>
        {product.stock === 0 ? (
          <p className="text-xs font-medium text-clay">Out of stock</p>
        ) : lowStock ? (
          <p className="text-xs font-medium text-clay">Only {product.stock} left</p>
        ) : null}
      </div>
    </Link>
  )
}