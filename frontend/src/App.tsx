import { createBrowserRouter } from "react-router-dom"
import ProductPage from "./pages/ProductPage"

export const router = createBrowserRouter([
  { path: "/", element: <ProductPage /> },
])