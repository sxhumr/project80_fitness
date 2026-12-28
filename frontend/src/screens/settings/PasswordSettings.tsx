import { Navigate } from 'react-router'
import { useMe } from '../../api/queries'
import { PasswordForm } from '../../components/PasswordForm'
import { H1, Page, TopBar } from '../../components/ui'

export function PasswordSettings() {
  const me = useMe().data
  // The demo has no password to change.
  if (!me || me.readOnly) return <Navigate to="/settings" replace />
  return (
    <Page>
      <TopBar back="/settings" />
      <div className="flex flex-col gap-4 px-5 pt-2 pb-8">
        <H1>Password</H1>
        <PasswordForm username={me.username} />
      </div>
    </Page>
  )
}
