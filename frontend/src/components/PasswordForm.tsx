import { useState, type SubmitEvent } from 'react'
import { MIN_PASSWORD_LENGTH } from '@project80/shared'
import { errorMessage } from '../api/client'
import { useChangePassword } from '../api/queries'
import { PasswordField } from './PasswordField'
import { useUnsavedChanges } from '../lib/useUnsavedChanges'
import { Button, Status } from './ui'

export function PasswordForm({ username }: { username: string }) {
  const change = useChangePassword()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [repeat, setRepeat] = useState('')
  const [problem, setProblem] = useState<string | null>(null)

  const { dialog } = useUnsavedChanges(Boolean(current || next || repeat))

  const submit = (e: SubmitEvent) => {
    e.preventDefault()
    change.reset()
    if (next.length < MIN_PASSWORD_LENGTH) {
      setProblem(`Use at least ${MIN_PASSWORD_LENGTH} characters for the new password.`)
      return
    }
    if (next !== repeat) {
      setProblem('The new passwords do not match.')
      return
    }
    setProblem(null)
    change.mutate(
      { currentPassword: current, newPassword: next },
      {
        onSuccess: () => {
          setCurrent('')
          setNext('')
          setRepeat('')
        },
      },
    )
  }

  return (
    <>
      {dialog}
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        {/* Tells password managers which account to update. */}
        <input type="text" autoComplete="username" value={username} readOnly hidden />
        <PasswordField
          id="current-password"
          label="Current password"
          autoComplete="current-password"
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
        />
        <PasswordField
          id="new-password"
          label="New password"
          autoComplete="new-password"
          aria-describedby="new-password-hint"
          value={next}
          onChange={(e) => setNext(e.target.value)}
        />
        <PasswordField
          id="repeat-password"
          label="Repeat new password"
          autoComplete="new-password"
          value={repeat}
          onChange={(e) => setRepeat(e.target.value)}
        />
        <p id="new-password-hint" className="text-[14px] text-muted">
          At least {MIN_PASSWORD_LENGTH} characters. Your other devices will be signed out.
        </p>
        {problem && <Status kind="error">{problem}</Status>}
        {change.error && <Status kind="error">{errorMessage(change.error)}</Status>}
        {change.isSuccess && !problem && <Status kind="ok">Password changed.</Status>}
        <Button type="submit" variant="ink" disabled={!current || !next || !repeat} busy={change.isPending}>
          Change password
        </Button>
      </form>
    </>
  )
}
