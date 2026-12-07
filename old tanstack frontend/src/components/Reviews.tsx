import { useState, type FormEvent } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { addReview, fetchReviews } from "../api/reviews"
import { ApiError } from "../api/client"
import { useAuthStore } from "../stores/auth"

export default function Reviews({ productId }: { productId: number }) {
  const token = useAuthStore((s) => s.token)
  const [rating, setRating] = useState(0)
  const [comment, setComment] = useState("")
  const [error, setError] = useState<string | null>(null)
  const queryClient = useQueryClient()

  const { data } = useQuery({
    queryKey: ["reviews", productId],
    queryFn: () => fetchReviews(productId),
  })

  const submitReview = useMutation({
    mutationFn: () => addReview(productId, rating, comment || undefined),
    onSuccess: () => {
      setRating(0)
      setComment("")
      setError(null)
      // One write, three caches — all of them derive from review data:
      queryClient.invalidateQueries({ queryKey: ["reviews", productId] }) // the list
      queryClient.invalidateQueries({ queryKey: ["product", productId] }) // rating on this page
      queryClient.invalidateQueries({ queryKey: ["products"] }) // every card + the rating sort
    },
    onError: (err) =>
      setError(err instanceof ApiError ? err.detail : "Could not submit review"),
  })

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (rating > 0) submitReview.mutate()
  }

  const reviews = data?.items ?? []

  return (
    <section className="mt-8">
      <h2 className="mb-4 text-xl font-bold">Reviews {data ? `(${data.total})` : ""}</h2>

      {token ? (
        <form
          onSubmit={handleSubmit}
          className="mb-6 rounded-xl border border-gray-200 bg-white p-4"
        >
          <div className="flex items-center gap-1">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setRating(n)}
                className={`text-2xl hover:text-amber-400 ${
                  n <= rating ? "text-amber-500" : "text-gray-300"
                }`}
              >
                ★
              </button>
            ))}
            <span className="ml-2 text-sm text-gray-500">
              {rating > 0 ? `${rating} star${rating === 1 ? "" : "s"}` : "Pick a rating"}
            </span>
          </div>
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Optional: tell others what you think…"
            rows={2}
            className="mt-3 w-full rounded-lg border border-gray-300 px-3 py-2"
          />
          {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
          <button
            type="submit"
            disabled={rating === 0 || submitReview.isPending}
            className="mt-3 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {submitReview.isPending ? "Submitting…" : "Submit review"}
          </button>
        </form>
      ) : (
        <p className="mb-6 rounded-xl border border-gray-200 bg-white p-4 text-sm text-gray-500">
          Log in to review this product.
        </p>
      )}

      {reviews.length === 0 ? (
        <p className="text-gray-500">No reviews yet.</p>
      ) : (
        <ul className="space-y-3">
          {reviews.map((review) => (
            <li key={review.id} className="rounded-xl border border-gray-200 bg-white p-4">
              <div className="flex items-center justify-between">
                <span className="font-medium">{review.email}</span>
                <span className="text-amber-500">{"★".repeat(review.rating)}</span>
              </div>
              {review.comment && (
                <p className="mt-1 text-gray-600">{review.comment}</p>
              )}
              <p className="mt-1 text-xs text-gray-400">
                {new Date(review.created_at).toLocaleDateString()}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}