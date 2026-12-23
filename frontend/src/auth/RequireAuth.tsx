import { Navigate, Outlet, useLocation } from 'react-router'
import { useLogout, useMe } from '../api/queries'
import { ConsentDialog } from '../components/ConsentDialog'
import { ErrorState, Loading, Page } from '../components/ui'

/** Every screen except sign-in sits behind this. The server enforces the same rule on every endpoint. */
export function RequireAuth() {
  const me = useMe()
  const location = useLocation()
  if (me.isPending)
    return (
      <Page>
        <Loading />
      </Page>
    )
  if (me.isError)
    return (
      <Page>
        <ErrorState error={me.error} onRetry={() => void me.refetch()} />
      </Page>
    )
  if (!me.data) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  return (
    <>
      {me.data.readOnly && <DemoBanner />}
      <Outlet />
      {me.data.consent.required && <ConsentDialog version={me.data.consent.version} />}
    </>
  )
}

function DemoBanner() {
  const logout = useLogout()
  return (
    <div role="note" className="on-dark sticky top-0 z-10 bg-ink text-white">
      <div className="mx-auto flex max-w-[480px] items-center justify-between gap-3 px-5 py-2 text-[15px]">
        <span>
          <b className="text-gold">Demo, read-only.</b> A fictional player on day 21.
        </span>
        <button
          type="button"
          className="min-h-12 shrink-0 font-semibold text-gold underline"
          onClick={() => logout.mutate()}
        >
          Leave demo
        </button>
      </div>
    </div>
  )
}

/** True in the public demo. Screens disable their save buttons; the server refuses the writes regardless. */
export function useReadOnly(): boolean {
  return useMe().data?.readOnly ?? false
}
