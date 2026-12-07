import { useAuthStore } from "../stores/auth"

const BASE_URL = "http://localhost:8000/api/v1"

export class ApiError extends Error {
  public status: number
  public detail: string

  constructor(status: number, detail: string) {
    super(detail)
    this.status = status
    this.detail = detail
  }
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const { token, logout } = useAuthStore.getState()
  const headers: Record<string, string> = {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  }
  // OAuth2 login expects form data — everything else is JSON
  headers["Content-Type"] =
    options.body instanceof URLSearchParams
      ? "application/x-www-form-urlencoded"
      : "application/json"

  const res = await fetch(`${BASE_URL}${path}`, { ...options, headers })

  if (res.status === 401) {
    logout() // dead or expired token — no point keeping it around
  }
  if (res.status === 204) return undefined as T // DELETEs return no body

  if (!res.ok) {
    const body = await res.json().catch(() => null)
    const detail =
      typeof body?.detail === "string" ? body.detail : `Request failed (${res.status})`
    throw new ApiError(res.status, detail)
  }
  return res.json() as Promise<T>
}