import type { ProductSort, SortOrder } from "../../types"

// One selection sets BOTH params — sort and order travel as a pair
const OPTIONS: { key: string; label: string; sort: ProductSort; order: SortOrder }[] = [
  { key: "created_at:desc", label: "Newest first", sort: "created_at", order: "desc" },
  { key: "price:asc", label: "Price: low to high", sort: "price", order: "asc" },
  { key: "price:desc", label: "Price: high to low", sort: "price", order: "desc" },
  { key: "rating:desc", label: "Top rated", sort: "rating", order: "desc" },
  { key: "name:asc", label: "Name: A–Z", sort: "name", order: "asc" },
]

export default function SortSelect({
  sort,
  order,
  onChange,
}: {
  sort: ProductSort
  order: SortOrder
  onChange: (sort: ProductSort, order: SortOrder) => void
}) {
  // If the URL holds a combo the dropdown doesn't offer (e.g. ?sort=id),
  // show the default rather than a blank select — degrade gracefully
  const current = OPTIONS.some((o) => o.key === `${sort}:${order}`)
    ? `${sort}:${order}`
    : "created_at:desc"

  return (
    <label className="flex items-center gap-2 text-sm text-ink-soft">
      Sort
      <select
        value={current}
        onChange={(e) => {
          const opt = OPTIONS.find((o) => o.key === e.target.value)
          if (opt) onChange(opt.sort, opt.order)
        }}
        className="rounded-xl border border-ink/15 bg-cream px-3 py-2 text-sm text-ink outline-none transition focus:border-clay focus:ring-2 focus:ring-clay/20"
      >
        {OPTIONS.map((o) => (
          <option key={o.key} value={o.key}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  )
}