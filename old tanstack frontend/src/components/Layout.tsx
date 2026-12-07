import { useEffect } from "react"
import { Outlet } from "react-router-dom"
import Navbar from "./Navbar"
import CartDrawer from "./CartDrawer"
import { getMe } from "../api/auth"
import { useAuthStore } from "../stores/auth"

export default function Layout() {
  // On app load: token survived the refresh (localStorage), identity didn't.
  // Fetch the fresh truth. A 401 (expired token) → client already logged out.
  useEffect(() => {
    const { token, user, setUser } = useAuthStore.getState()
    if (token && !user) {
      getMe()
        .then(setUser)
        .catch(() => {})
    }
  }, [])

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <Outlet />
      <CartDrawer />
    </div>
  )
}