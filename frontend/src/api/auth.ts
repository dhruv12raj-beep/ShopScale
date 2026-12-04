import { api } from "./client"
import type { User } from "./types"

interface TokenResponse {
  access_token: string
  token_type: string
}

export async function registerUser(email: string, password: string): Promise<User> {
  return api<User>("/auth/register", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  })
}

export async function loginUser(email: string, password: string): Promise<TokenResponse> {
  return api<TokenResponse>("/auth/login", {
    method: "POST",
    body: new URLSearchParams({ username: email, password }), // form data, not JSON!
  })
}

export async function getMe(): Promise<User> {
  return api<User>("/auth/me")
}