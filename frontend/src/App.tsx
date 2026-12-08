import { createBrowserRouter } from "react-router-dom"
import Layout from "./components/layout/Layout"
import HomePage from "./pages/HomePage"
import ShopPage from "./pages/ShopPage"
import AccountPage from "./pages/AccountPage"
import AuthPage from "./pages/AuthPage"
import RequireAuth from "./components/RequireAuth"
import ProductPage from "./pages/ProductPage"
import CartPage from "./pages/CartPage"
import CheckoutPage from "./pages/CheckoutPage"
import OrderPage from "./pages/OrderPage"

export const router = createBrowserRouter([
  {
    path: "/",
    element: <Layout />,
    children: [
      { index: true, element: <HomePage /> },
      { path: "shop", element: <ShopPage /> },
      { path: "auth", element: <AuthPage /> },
      {path: "cart", element: <CartPage />},
      { path: "checkout", element: <CheckoutPage /> },
      { path: "orders/:id", element: <OrderPage /> },


      {
        path: "account",
        element: (
          <RequireAuth>
            <AccountPage />
          </RequireAuth>
        ),
      },

      {/* ↓ NEW — Phase 3 */}
      ,{ path: "products/:id", element: <ProductPage /> },
      {
        path: "cart",
        element: (
          <RequireAuth>
            <CartPage />
          </RequireAuth>  
        ),
      },
    ],
  },
])