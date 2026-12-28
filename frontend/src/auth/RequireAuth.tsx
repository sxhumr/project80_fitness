import { usePrefetchQuery } from '@tanstack/react-query'
import { Navigate, Outlet, useLocation } from 'react-router'
import { gameStateOptions, useMe } from '../api/queries'
import { ConsentDialog } from '../components/ConsentDialog'
import { ErrorState, Loading, Page } from '../components/ui'

/** Every screen except sign-in sits behind this. The server enforces the same rule on every endpoint. */
export function RequireAuth() {
  const me = useMe()
  const location = useLocation()
  if (me.isPending) return location.pathname === '/' ? <OpeningToday /> : <Opening />
  if (me.isError)
    return (
      <Page>
        <ErrorState error={me.error} onRetry={() => void me.refetch()} />
      </Page>
    )
  if (!me.data) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  return (
    <>
      <Outlet />
      {me.data.consent.required && <ConsentDialog version={me.data.consent.version} />}
    </>
  )
}

function Opening() {
  return (
    <Page>
      <Loading />
    </Page>
  )
}

/** Fetches Today's data while the session is checked, so the two requests do not wait for each other. */
function OpeningToday() {
  usePrefetchQuery(gameStateOptions)
  return <Opening />
}

/** True in the public demo. Screens disable their save buttons; the server refuses the writes regardless. */
export function useReadOnly(): boolean {
  return useMe().data?.readOnly ?? false
}
