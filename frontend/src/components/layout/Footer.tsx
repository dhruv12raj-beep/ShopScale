import { Link } from "react-router-dom"

export default function Footer() {
  return (
    <footer className="border-t border-ink/10 bg-sand/60">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 md:grid-cols-4">
        <div className="md:col-span-2">
          <p className="font-display text-2xl font-semibold">
            Mitti<span className="text-clay">.</span>
          </p>
          <p className="mt-3 max-w-sm text-sm text-ink-soft">
            Objects for slow living — ceramics, textiles and everyday tools from
            independent Indian makers. Made to be used, kept, and handed down.
          </p>
        </div>
        <div>
          <p className="text-sm font-semibold">Shop</p>
          <ul className="mt-3 space-y-2 text-sm text-ink-soft">
            <li><Link to="/shop" className="hover:text-ink">All objects</Link></li>
            <li>
              <Link to="/shop?sort=created_at&order=desc" className="hover:text-ink">
                New arrivals
              </Link>
            </li>
            <li>
              <Link to="/shop?sort=rating&order=desc" className="hover:text-ink">
                Top rated
              </Link>
            </li>
          </ul>
        </div>
        <div>
          <p className="text-sm font-semibold">Help</p>
          <ul className="mt-3 space-y-2 text-sm text-ink-soft">
            <li><a href="#" className="hover:text-ink">Shipping</a></li>
            <li><a href="#" className="hover:text-ink">Returns</a></li>
            <li><a href="#" className="hover:text-ink">Contact</a></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-ink/10">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 py-4 text-xs text-ink-soft sm:flex-row">
          <p>© 2026 Mitti. Made in India.</p>
          <p>UPI · Visa · Mastercard · RuPay · COD</p>
        </div>
      </div>
    </footer>
  )
}