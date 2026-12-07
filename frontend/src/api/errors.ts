const FALLBACK = "Something went wrong — please try again."

export function getApiErrorDetail(error: unknown): string {
  if (typeof error !== "object" || error === null) return FALLBACK
  if (!("status" in error)) return FALLBACK

  const { status, data } = error as { status: unknown; data: unknown }

  // fetch itself failed — server unreachable
  if (status === "FETCH_ERROR") return "Cannot reach the server — is the backend running?"

  if (typeof data === "object" && data !== null && "detail" in data) {
    const detail = (data as { detail: unknown }).detail
    if (typeof detail === "string") return detail // FastAPI's exact message
    if (Array.isArray(detail)) return "Please check the highlighted fields and try again."
  }
  if (typeof data === "string") return data
  if (typeof status === "number") return `Request failed (${status})`
  return FALLBACK
}