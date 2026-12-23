import { useState, type SubmitEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import { errorMessage } from '../api/client'
import { useLogin, useMe, useStartDemo } from '../api/queries'
import { Logo } from '../art/Logo'
import { PasswordField } from '../components/PasswordField'
import { Button, Field, Page, Status } from '../components/ui'

export function Login() {
  const me = useMe()
  const login = useLogin()
  const demo = useStartDemo()
  const navigate = useNavigate()
  const location = useLocation()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const state = location.state as { from?: string; declined?: boolean } | null
  const from = state?.from ?? '/'

  if (me.data) return <Navigate to={from} replace />

  const submit = (e: SubmitEvent) => {
    e.preventDefault()
    login.mutate({ username, password }, { onSuccess: () => void navigate(from, { replace: true }) })
  }
  const error = login.error ?? demo.error

  return (
    <Page>
      <div className="mx-auto flex w-full flex-1 flex-col justify-center gap-6 p-5">
        <div className="flex flex-col items-start gap-4 pt-4">
          <h1>
            <Logo />
          </h1>
          <div>
            <p className="font-display text-[26px] leading-tight font-bold">40-day fitness campaign</p>
            <p className="text-[17px] text-muted">Consistency beats the scale</p>
          </div>
        </div>
        {state?.declined && (
          <Status kind="ok">
            You declined the cookie and data policy, so you are signed out. The app needs its one sign-in
            cookie to work.
          </Status>
        )}
        <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
          <Field
            id="username"
            label="Username"
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
          />
          <PasswordField
            id="password"
            label="Password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          {error && <Status kind="error">{errorMessage(error)}</Status>}
          <Button type="submit" busy={login.isPending} disabled={!username || !password}>
            Sign in
          </Button>
        </form>
        {/* About 10% smaller than a full-width card; the text stays readable and the button 48px tall. */}
        <div className="mx-auto w-[90%] rounded-[18px] bg-lilac p-[14px]">
          <p className="text-[14px] leading-snug">
            <b>Just looking?</b> Explore a read-only demo with a fictional player.
          </p>
          <Button
            variant="ink"
            className="mt-2.5 w-full text-[16px]"
            busy={demo.isPending}
            onClick={() => demo.mutate({}, { onSuccess: () => void navigate('/') })}
          >
            Try the demo
          </Button>
        </div>
        <Link
          to="/privacy"
          className="inline-flex min-h-12 items-center self-center text-center text-[15px] font-semibold text-jacaranda underline"
        >
          Cookie and data policy
        </Link>
      </div>
    </Page>
  )
}
