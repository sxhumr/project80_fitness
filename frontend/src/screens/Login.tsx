import { useState, type SubmitEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router'
import { errorMessage } from '../api/client'
import { useLogin, useMe, useStartDemo } from '../api/queries'
import { Hills } from '../art/Hills'
import { Button, Field, H1, Page, Status } from '../components/ui'

export function Login() {
  const me = useMe()
  const login = useLogin()
  const demo = useStartDemo()
  const navigate = useNavigate()
  const location = useLocation()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const from = (location.state as { from?: string } | null)?.from ?? '/'

  if (me.data) return <Navigate to={from} replace />

  const submit = (e: SubmitEvent) => {
    e.preventDefault()
    login.mutate({ username, password }, { onSuccess: () => void navigate(from, { replace: true }) })
  }
  const error = login.error ?? demo.error

  return (
    <Page>
      <div className="relative h-[220px] overflow-hidden">
        <Hills className="absolute inset-0 h-full w-full" />
      </div>
      <div className="flex flex-col gap-5 p-5">
        <div>
          <H1>Project 80</H1>
          <p className="mt-2 text-[17px] text-muted">
            A 40-day fitness campaign. Consistency beats the scale.
          </p>
        </div>
        <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
          <Field
            id="username"
            label="Username"
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
          />
          <Field
            id="password"
            label="Password"
            type="password"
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
        <div className="rounded-[20px] bg-lilac p-4">
          <p className="text-[15px]">
            <b>Just looking?</b> Explore a read-only demo with a fictional player. Nothing you do there is
            saved.
          </p>
          <Button
            variant="ink"
            className="mt-3 w-full"
            busy={demo.isPending}
            onClick={() => demo.mutate({}, { onSuccess: () => void navigate('/') })}
          >
            Try the demo
          </Button>
        </div>
      </div>
    </Page>
  )
}
