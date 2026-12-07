import { useState } from "react"

export default function FilterSidebar({
  minPrice,
  maxPrice,
  onApplyPrice,
}: {
  minPrice?: string
  maxPrice?: string
  onApplyPrice: (min?: string, max?: string) => void
}) {
  // Inputs hold DRAFTS in local state — typing "1", "12", "120" must not
  // fire three queries. We commit to the URL only on Apply / Enter.
  const [min, setMin] = useState(minPrice ?? "")
  const [max, setMax] = useState(maxPrice ?? "")

  function apply() {
    let lo = min.trim()
    let hi = max.trim()
    // Guard: min > max → swap silently, don't punish with an empty grid
    if (lo && hi && Number(lo) > Number(hi)) [lo, hi] = [hi, lo]
    onApplyPrice(lo || undefined, hi || undefined)
  }

  const inputClass =
    "w-full rounded-xl border border-ink/15 bg-cream px-3 py-2 text-sm outline-none transition focus:border-clay focus:ring-2 focus:ring-clay/20"

  return (
    <div className="space-y-8">
      <div>
        <h3 className="font-display text-lg font-semibold">Price</h3>
        <p className="mt-1 text-xs text-ink-soft">Set a range in ₹</p>
        <div className="mt-3 flex items-center gap-2">
          <input
            type="number"
            min={0}
            placeholder="Min"
            value={min}
            onChange={(e) => setMin(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && apply()}
            className={inputClass}
          />
          <span className="text-ink-soft">–</span>
          <input
            type="number"
            min={0}
            placeholder="Max"
            value={max}
            onChange={(e) => setMax(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && apply()}
            className={inputClass}
          />
        </div>
        <button
          onClick={apply}
          className="mt-3 w-full rounded-full border border-ink/20 px-4 py-2 text-sm font-medium transition hover:border-ink"
        >
          Apply
        </button>
      </div>

      {/* Phase 2.5: category filters land here — after the /docs check */}
      <p className="text-xs text-ink-soft">More filters coming soon.</p>
    </div>
  )
}