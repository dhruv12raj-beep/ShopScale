export default function ProductGridSkeleton({ count = 4 }: { count?: number }) {
  return (
    <>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="animate-pulse">
          <div className="aspect-square rounded-2xl bg-sand" />
          <div className="mt-3 h-4 w-3/4 rounded bg-sand" />
          <div className="mt-2 h-3 w-1/2 rounded bg-sand" />
        </div>
      ))}
    </>
  )
}