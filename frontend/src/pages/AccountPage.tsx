import { useGetMeQuery } from "../features/auth/authApi"
import { useAppSelector } from "../app/hooks"

export default function AccountPage() {
  const token = useAppSelector((s) => s.auth.token)

  // Same cache entry as the Header subscribes to — dedup means ONE /me
  // request has ever fired, no matter how many components read it.
  const { data: user, isLoading } = useGetMeQuery(undefined, { skip: !token })

  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <h1 className="font-display text-4xl font-semibold tracking-tight">Your account</h1>
      <div className="mt-8 rounded-3xl border border-ink/10 bg-sand/40 p-8 shadow-soft">
        {isLoading || !user ? (
          <div className="animate-pulse space-y-3">
            <div className="h-4 w-1/2 rounded bg-linen" />
            <div className="h-4 w-1/3 rounded bg-linen" />
          </div>
        ) : (
          <dl className="space-y-4">
            <div className="flex justify-between border-b border-ink/10 pb-3">
              <dt className="text-sm text-ink-soft">Email</dt>
              <dd className="font-medium">{user.email}</dd>
            </div>
            <div className="flex justify-between border-b border-ink/10 pb-3">
              <dt className="text-sm text-ink-soft">Role</dt>
              <dd className="font-medium capitalize">{user.is_admin ? "Admin" : "User"}</dd>
            </div>
            <div className="flex justify-between border-b border-ink/10 pb-3">
  <dt className="text-sm text-ink-soft">Member since</dt>
  <dd className="font-medium">
    {new Date(user.created_at).toLocaleDateString("en-IN", {
      month: "long",
      year: "numeric",
    })}
  </dd>
</div>
          </dl>
        )}
        
        <p className="mt-6 text-xs text-ink-soft">
          Orders and wishlist will appear here in later phases.
        </p>
      </div>
    </div>
  )
}