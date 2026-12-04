import { useState, type FormEvent } from "react"
import { useMutation } from "@tanstack/react-query"
import { useNavigate } from "react-router-dom"
import { getMe, loginUser, registerUser } from "../api/auth"
import { ApiError } from "../api/client"
import { useAuthStore } from "../stores/auth"

export default function AuthPage() {
  const [mode, setMode] = useState<"login" | "register">("login")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState<string | null>(null)
  const navigate = useNavigate()
  const setAuth = useAuthStore((s) => s.setAuth)
  const setUser = useAuthStore((s) => s.setUser)

  const loginMutation = useMutation({
    mutationFn: () => loginUser(email, password),
    onSuccess: async ({ access_token }) => {
      setAuth(access_token) // token in store → client is authorized
      setUser(await getMe()) // then ask who it belongs to
      navigate("/")
    },
    onError: (err) =>
      setError(
        err instanceof ApiError ? err.detail : "Login failed — is the backend running?",
      ),
  })

  const registerMutation = useMutation({
    mutationFn: () => registerUser(email, password),
    onSuccess: () => loginMutation.mutate(), // account created → log straight in
    onError: (err) =>
      setError(err instanceof ApiError ? err.detail : "Registration failed"),
  })

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (mode === "login") loginMutation.mutate()
    else registerMutation.mutate()
  }

  const isPending = loginMutation.isPending || registerMutation.isPending

  return (
    <div className="mx-auto max-w-sm p-6">
      <h1 className="mb-6 text-2xl font-bold">
        {mode === "login" ? "Log in" : "Create an account"}
      </h1>
      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Email"
          className="rounded-lg border border-gray-300 px-3 py-2"
        />
        <input
          type="password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Password"
          className="rounded-lg border border-gray-300 px-3 py-2"
        />
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button
          type="submit"
          disabled={isPending}
          className="rounded-lg bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {isPending ? "Please wait…" : mode === "login" ? "Log in" : "Register"}
        </button>
      </form>
      <p className="mt-4 text-sm text-gray-600">
        {mode === "login" ? (
          <>
            New here?{" "}
            <button
              onClick={() => {
                setMode("register")
                setError(null)
              }}
              className="text-blue-600 underline"
            >
              Create an account
            </button>
          </>
        ) : (
          <>
            Already have an account?{" "}
            <button
              onClick={() => {
                setMode("login")
                setError(null)
              }}
              className="text-blue-600 underline"
            >
              Log in
            </button>
          </>
        )}
      </p>
    </div>
  )
}