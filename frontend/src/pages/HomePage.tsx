import { Link } from "react-router-dom"
import { useGetProductsQuery } from "../features/products/productsApi"
import ProductCard from "../components/ProductCard"
import ProductGridSkeleton from "../components/ProductGridSkeleton"

const BENEFITS = [
  { icon: "✦", label: "Free shipping over ₹999" },
  { icon: "↺", label: "7-day easy returns" },
  { icon: "🔒", label: "UPI, cards & COD" },
  { icon: "★", label: "Verified purchase reviews" },
]

export default function HomePage() {
  // First RTK Query hook: filters in → cached Page<Product> out
  const { data: arrivals, isLoading } = useGetProductsQuery({
    sort: "created_at",
    order: "desc",
    limit: 4,
    offset: 0,
  })

  return (
    <div>
      {/* Hero — static and typographic. Carousels lose to static heroes [2];
          the italic accent word is the signature 2026 type move [5]. */}
      <section className="mx-auto max-w-6xl px-4 pb-16 pt-20 text-center md:pt-28">
        <p className="text-xs font-semibold uppercase tracking-[0.25em] text-clay">
          Objects for slow living
        </p>
        <h1 className="mx-auto mt-4 max-w-3xl font-display text-5xl font-semibold leading-[1.05] tracking-tight md:text-7xl">
          Well-made things,{" "}
          <em className="text-clay">worth keeping.</em>
        </h1>
        <p className="mx-auto mt-6 max-w-xl text-ink-soft">
          Ceramics, textiles and everyday objects from independent Indian makers.
          Each piece picked to age gracefully — not to be replaced.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
          <Link
            to="/shop"
            className="rounded-full bg-ink px-7 py-3 text-sm font-medium text-cream transition hover:bg-clay"
          >
            Shop the collection
          </Link>
          <Link
            to="/shop?sort=created_at&order=desc"
            className="rounded-full border border-ink/20 px-7 py-3 text-sm font-medium transition hover:border-ink"
          >
            What's new
          </Link>
        </div>
      </section>

      {/* Benefits bar — the single highest-impact homepage element [2] */}
      <section className="border-y border-ink/10 bg-sand/60">
        <div className="mx-auto grid max-w-6xl grid-cols-2 gap-4 px-4 py-5 text-sm text-ink-soft md:grid-cols-4">
          {BENEFITS.map((b) => (
            <div key={b.label} className="flex items-center justify-center gap-2">
              <span className="text-clay">{b.icon}</span>
              {b.label}
            </div>
          ))}
        </div>
      </section>

      {/* New arrivals */}
      <section className="mx-auto max-w-6xl px-4 py-16">
        <div className="mb-8 flex items-end justify-between">
          <div>
            <h2 className="font-display text-3xl font-semibold tracking-tight">
              New arrivals
            </h2>
            <p className="mt-1 text-sm text-ink-soft">Fresh from the kiln, added weekly.</p>
          </div>
          <Link
            to="/shop?sort=created_at&order=desc"
            className="text-sm font-medium text-clay underline-offset-4 hover:underline"
          >
            View all →
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-4">
          {isLoading || !arrivals ? (
            <ProductGridSkeleton count={4} />
          ) : arrivals.items.length === 0 ? (
            <p className="col-span-full text-ink-soft">
              The shelves are being stocked — check back soon.
            </p>
          ) : (
            arrivals.items.map((p) => <ProductCard key={p.id} product={p} />)
          )}
        </div>
      </section>
    </div>
  )
}