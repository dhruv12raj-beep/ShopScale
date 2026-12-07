// Windowed page numbers: always show 1, the last page, and current ±1 —
// with "…" for gaps. Works for 3 pages or 300.
function pageWindow(current: number, total: number): (number | "…")[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1)
  const pages = new Set([1, total, current - 1, current, current + 1])
  const sorted = [...pages].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b)
  const out: (number | "…")[] = []
  let prev = 0
  for (const p of sorted) {
    if (p - prev > 1) out.push("…")
    out.push(p)
    prev = p
  }
  return out
}

export default function Pagination({
  page,
  total,
  onPage,
}: {
  page: number
  total: number
  onPage: (p: number) => void
}) {
  if (total <= 1) return null

  return (
    <nav className="mt-12 flex flex-wrap items-center justify-center gap-1.5" aria-label="Pagination">
      <button
        onClick={() => onPage(page - 1)}
        disabled={page <= 1}
        className="rounded-full border border-ink/15 px-4 py-2 text-sm font-medium transition hover:border-ink disabled:pointer-events-none disabled:opacity-40"
      >
        ← Prev
      </button>

      {pageWindow(page, total).map((p, i) =>
        p === "…" ? (
          <span key={`gap-${i}`} className="px-1.5 text-sm text-ink-soft">
            …
          </span>
        ) : (
          <button
            key={p}
            onClick={() => onPage(p)}
            aria-current={p === page ? "page" : undefined}
            className={
              p === page
                ? "rounded-full bg-ink px-3.5 py-2 text-sm font-medium text-cream"
                : "rounded-full border border-ink/15 px-3.5 py-2 text-sm font-medium transition hover:border-ink"
            }
          >
            {p}
          </button>
        ),
      )}

      <button
        onClick={() => onPage(page + 1)}
        disabled={page >= total}
        className="rounded-full border border-ink/15 px-4 py-2 text-sm font-medium transition hover:border-ink disabled:pointer-events-none disabled:opacity-40"
      >
        Next →
      </button>
    </nav>
  )
}