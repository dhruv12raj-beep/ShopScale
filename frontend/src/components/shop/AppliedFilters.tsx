// Research: 28% of ecommerce sites never show applied filters — users can't
// confirm what's shaping their list or undo one filter without resetting
// everything. Chips with one-tap removal are the fix.
export interface FilterChip {
  key: string
  label: string
  onRemove: () => void
}

export default function AppliedFilters({
  chips,
  onClearAll,
}: {
  chips: FilterChip[]
  onClearAll: () => void
}) {
  if (chips.length === 0) return null

  return (
    <div className="flex flex-wrap items-center gap-2">
      {chips.map((chip) => (
        <button
          key={chip.key}
          onClick={chip.onRemove}
          className="flex items-center gap-1.5 rounded-full border border-ink/15 bg-sand/60 px-3 py-1.5 text-xs font-medium transition hover:border-clay hover:text-clay"
        >
          {chip.label}
          <span aria-hidden>✕</span>
        </button>
      ))}
      {chips.length > 1 && (
        <button
          onClick={onClearAll}
          className="text-xs font-medium text-clay underline-offset-4 hover:underline"
        >
          Clear all
        </button>
      )}
    </div>
  )
}