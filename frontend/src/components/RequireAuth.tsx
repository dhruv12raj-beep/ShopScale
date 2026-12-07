import type { ReactNode } from "react"
import { Navigate } from "react-router-dom"
import { useAppSelector } from "../app/hooks"

export default function RequireAuth({ children }: { children: ReactNode }) {
  const token = useAppSelector((s) => s.auth.token)
  if (!token) return <Navigate to="/auth" replace />
  return <>{children}</>
}