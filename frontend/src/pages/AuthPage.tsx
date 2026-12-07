import { useState, type FormEvent } from "react"
import { useNavigate } from "react-router-dom"
import { useLoginMutation, useRegisterMutation } from "../features/auth/authApi"
import { getApiErrorDetail } from "../api/errors"
import { setCredentials } from "../features/auth/authSlice"
import { useAppDispatch } from "../app/hooks"

export default function AuthPage() {
  const [mode, setMode] = useState<"login" | "register">("login")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState<string | null>(null)
  const navigate = useNavigate()
  const dispatch = useAppDispatch()

  const [login, { isLoading: isLoggingIn }] = useLoginMutation()
  const [register, { isLoading: isRegistering }] = useRegisterMutation()

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    try {
      if (mode === "register") {
        await register({ email, password }).unwrap() // account created…
      }
      // …so log straight in. unwrap() turns the mutation result into a
      // promise that THROWS on failure — that's what makes try/catch work.
      const { access_token } = await login({ email, password }).unwrap()

      // The entire login "flow" is this one dispatch: token lands in the
      // store → Header's getMe query unskips → identity fetches itself.
      dispatch(setCredentials({ token: access_token }))
      navigate("/")
    } catch (err) {
      setError(getApiErrorDetail(err))
    }
  }

  const isPending = isLoggingIn || isRegistering

  return (
    <div className="mx-auto max-w-md px-4 py-16 md:py-24">
      <div className="rounded-3xl border border-ink/10 bg-sand/40 p-8 shadow-soft">
        <h1 className="font-display text-3xl font-semibold tracking-tight">
          {mode === "login" ? "Welcome back" : "Create your account"}
        </h1>
        <p className="mt-2 text-sm text-ink-soft">
          {mode === "login"
            ? "Log in to check out faster and track your orders."
            : "One account for orders, reviews and wishlists."}
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="email" className="mb-1.5 block text-sm font-medium">
              Email
            </label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-ink/15 bg-cream px-4 py-2.5 text-sm outline-none transition focus:border-clay focus:ring-2 focus:ring-clay/20"
            />
          </div>
          <div>
            <label htmlFor="password" className="mb-1.5 block text-sm font-medium">
              Password
            </label>
            <input
              id="password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-ink/15 bg-cream px-4 py-2.5 text-sm outline-none transition focus:border-clay focus:ring-2 focus:ring-clay/20"
            />
          </div>

          {error && (
            <p className="rounded-xl bg-clay/10 px-4 py-2.5 text-sm text-clay-deep">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={isPending}
            className="w-full rounded-full bg-ink px-6 py-3 text-sm font-medium text-cream transition hover:bg-clay disabled:opacity-50"
          >
            {isPending ? "Please wait…" : mode === "login" ? "Log in" : "Create account"}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-ink-soft">
          {mode === "login" ? "New to Mitti?" : "Already have an account?"}{" "}
          <button
            onClick={() => {
              setMode(mode === "login" ? "register" : "login")
              setError(null)
            }}
            className="font-medium text-clay underline-offset-4 hover:underline"
          >
            {mode === "login" ? "Create one" : "Log in"}
          </button>
        </p>
      </div>
    </div>
  )
}