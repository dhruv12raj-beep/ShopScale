import type { ReactNode } from "react"
import { Navigate } from "react-router-dom"
import { useAuthStore } from "../stores/auth"

export default function RequireAuth({ children }: { children: ReactNode }) {
  const token = useAuthStore((s) => s.token)
  if (!token) return <Navigate to="/auth" replace />
  return <>{children}</>
}