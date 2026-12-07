import { useAuthStore } from "../stores/auth"

export default function AccountPage() {
  const user = useAuthStore((s) => s.user)
  return (
    <div className="mx-auto max-w-2xl p-6">
      <h1 className="mb-6 text-2xl font-bold">Your account</h1>
      {user ? (
        <div className="rounded-xl border border-gray-200 bg-white p-6">
          <p>
            <span className="font-medium">Email:</span> {user.email}
          </p>
          <p>
            <span className="font-medium">Role:</span> {user.role}
          </p>
        </div>
      ) : (
        <p className="text-gray-500">Loading…</p>
      )}
    </div>
  )
}