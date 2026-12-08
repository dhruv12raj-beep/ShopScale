import { useState } from "react"
import { Link, useParams } from "react-router-dom"
import { useGetProductQuery } from "../features/products/productsApi"
import { useAddToCartMutation } from "../features/cart/cartApi"

export default function ProductPage() {
  const { id } = useParams()
  const productId = Number(id)

  // Route-level degrade: /products/abc → NaN → skip the request entirely.
  // Same discipline as sort=banana — garbage never reaches the server.
  const { data: product, isLoading, isError } = useGetProductQuery(productId, {
    skip: !Number.isInteger(productId),
  })

  const [addToCart, { isLoading: adding, error: cartError }] = useAddToCartMutation()
  const [selectedVariantId, setSelectedVariantId] = useState<number | null>(null)
  const [qty, setQty] = useState(1)
  const [added, setAdded] = useState(false)

  const selectedVariant = product?.variants.find((v) => v.id === selectedVariantId) ?? null

  async function handleAdd() {
    if (!selectedVariant || !product) return
    try {
      // unwrap() — the Login pattern: throws on error, try/catch reads clean
      await addToCart({
        product_id: product.id, // ← the 422 demanded this field
        variant_id: selectedVariant.id,
        quantity: Math.min(qty, selectedVariant.stock), // clamp at the wire
      }).unwrap()
      setAdded(true)
      setTimeout(() => setAdded(false), 1500)
    } catch (err) {
      console.log("🚨 add-to-cart error:", err) // keep until Phase 4 lands
    }
  }

  if (isLoading) return <ProductPageSkeleton />

  if (isError || !product) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-24 text-center">
        <p className="font-display text-3xl font-semibold">This piece doesn't exist.</p>
        <p className="mt-2 text-sm text-ink-soft">
          It may have been removed — the shop still has plenty.
        </p>
        <Link
          to="/shop"
          className="mt-6 inline-block rounded-full bg-ink px-6 py-2.5 text-sm font-medium text-cream transition hover:bg-clay"
        >
          Back to the shop
        </Link>
      </div>
    )
  }

  const category = product.categories[0]
  const authError = cartError != null && "status" in cartError && cartError.status === 401
  const allSoldOut = product.variants.length > 0 && product.variants.every((v) => v.stock === 0)

  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      {/* Breadcrumb — and the category link drops you into the
          ALREADY-FILTERED shop. URL state paying rent again. */}
      <nav className="text-sm text-ink-soft">
        <Link to="/shop" className="transition hover:text-ink">Shop</Link>
        {category && (
          <>
            <span className="mx-1.5">/</span>
            <Link
              to={`/shop?category_ids=${category.id}`}
              className="transition hover:text-ink"
            >
              {category.name}
            </Link>
          </>
        )}
      </nav>

      <div className="mt-6 grid gap-10 lg:grid-cols-2">
        {/* The "gallery" — Mitti is typographic, so the name IS the image */}
        <div className="flex min-h-[26rem] flex-col justify-between rounded-3xl bg-sand p-8 lg:p-10">
          <span className="text-xs font-medium uppercase tracking-[0.25em] text-ink-soft">
            {category?.name ?? "Mitti"}
          </span>
          <h1 className="font-display text-5xl font-semibold leading-tight tracking-tight lg:text-6xl">
            {product.name}
          </h1>
          <div className="flex items-center justify-between text-xs uppercase tracking-[0.2em] text-ink-soft">
            <span>Mitti</span>
            <span>{product.variants.map((v) => v.size).join(" · ") || "—"}</span>
          </div>
        </div>

        {/* Buy box */}
        <div className="flex flex-col">
          <p className="font-display text-3xl font-semibold">
            ₹{Number(product.price).toLocaleString("en-IN")}
          </p>

          {product.rating_avg ? (
            <p className="mt-2 text-sm text-ink-soft">
              ★ {Number(product.rating_avg).toFixed(1)} · {product.rating_count}{" "}
              review{product.rating_count === 1 ? "" : "s"}
            </p>
          ) : (
            <p className="mt-2 text-sm text-ink-soft">No reviews yet</p>
          )}

          <div className="my-6 border-t border-ink/10" />

          <p className="text-sm font-medium">
            Size
            {selectedVariant && (
              <span className="text-ink-soft"> — {selectedVariant.size}</span>
            )}
          </p>

          {product.variants.length === 0 ? (
            <p className="mt-3 text-sm text-clay">
              Currently unavailable — no sizes are listed for this piece yet.
            </p>
          ) : (
            <div className="mt-3 flex flex-wrap gap-2">
              {product.variants.map((v) => (
                <button
                  key={v.id}
                  disabled={v.stock === 0}
                  onClick={() => {
                    setSelectedVariantId(v.id)
                    setQty(1)
                    setAdded(false)
                  }}
                  className={
                    v.id === selectedVariantId
                      ? "min-w-12 rounded-full border border-ink bg-ink px-4 py-2 text-sm font-medium text-cream"
                      : "min-w-12 rounded-full border border-ink/20 px-4 py-2 text-sm font-medium transition hover:border-ink disabled:cursor-not-allowed disabled:border-ink/10 disabled:text-ink/30 disabled:line-through"
                  }
                >
                  {v.size}
                </button>
              ))}
            </div>
          )}
          {allSoldOut && (
            <p className="mt-3 text-sm text-clay">Sold out — every size is gone.</p>
          )}

          {selectedVariant && (
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <div className="flex items-center rounded-full border border-ink/20">
                <button
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  aria-label="Decrease quantity"
                  className="px-3.5 py-2 text-sm transition hover:text-clay"
                >
                  −
                </button>
                <span className="w-8 text-center text-sm">{qty}</span>
                <button
                  onClick={() => setQty((q) => Math.min(selectedVariant.stock, q + 1))}
                  aria-label="Increase quantity"
                  className="px-3.5 py-2 text-sm transition hover:text-clay"
                >
                  +
                </button>
              </div>

              <button
                onClick={handleAdd}
                disabled={adding}
                className="rounded-full bg-ink px-8 py-3 text-sm font-medium text-cream transition hover:bg-clay disabled:opacity-60"
              >
                {adding ? "Adding…" : added ? "Added ✓" : "Add to Cart"}
              </button>
            </div>
          )}

          {/* Kind errors — a 401 gets a door, not a dead end */}
          {authError && (
            <p className="mt-4 text-sm text-clay">
              <Link to="/auth" className="underline underline-offset-4">Log in</Link>{" "}
              to start a cart.
            </p>
          )}
          {cartError && !authError && (
            <p className="mt-4 text-sm text-clay">
              Couldn't add this — the console names the mismatch, and the Phase 4
              homework paste fixes two lines.
            </p>
          )}

          {product.stock > 0 && product.stock <= 5 && (
            <p className="mt-4 text-sm font-medium text-clay">
              Only {product.stock} left
            </p>
          )}

          <p className="mt-auto pt-10 text-xs text-ink-soft">
            Reviews open after a verified purchase — yours, once checkout lands.
          </p>
        </div>
      </div>
    </div>
  )
}

function ProductPageSkeleton() {
  return (
    <div className="mx-auto max-w-6xl animate-pulse px-4 py-12">
      <div className="h-4 w-32 rounded bg-ink/10" />
      <div className="mt-6 grid gap-10 lg:grid-cols-2">
        <div className="h-[26rem] rounded-3xl bg-sand" />
        <div className="space-y-4">
          <div className="h-8 w-24 rounded bg-ink/10" />
          <div className="h-4 w-40 rounded bg-ink/10" />
          <div className="h-10 w-64 rounded bg-ink/10" />
          <div className="h-12 w-48 rounded-full bg-ink/10" />
        </div>
      </div>
    </div>
  )
}