import { api } from "./client"
import type { Page, Review } from "./types"

export async function fetchReviews(productId: number): Promise<Page<Review>> {
  return api<Page<Review>>(`/products/${productId}/reviews?limit=20`)
}

export async function addReview(
  productId: number,
  rating: number,
  comment?: string,
): Promise<Review> {
  return api<Review>(`/products/${productId}/reviews`, {
    method: "POST",
    body: JSON.stringify({ rating, ...(comment ? { comment } : {}) }),
  })
}