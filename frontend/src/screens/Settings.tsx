import { useRef, useState, type ChangeEvent, type SubmitEvent } from 'react'
import { useNavigate } from 'react-router'
import type { RestoreResult, Settings as SettingsValues } from '@project80/shared'
import { errorMessage } from '../api/client'
import { fetchBackup, useLogout, useMe, useRestore, useSaveSettings, useSettings } from '../api/queries'
import { useReadOnly } from '../auth/RequireAuth'
import { TabBar } from '../components/TabBar'
import { Button, ButtonLink, Card, ErrorState, Field, H1, H2, Loading, Page, Status } from '../components/ui'

export function Settings() {
  const q = useSettings()
  return (
    <Page>
      {q.isPending ? (
        <Loading />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      ) : (
        <View settings={q.data} />
      )}
      <TabBar />
    </Page>
  )
}

function View({ settings }: { settings: SettingsValues }) {
  const me = useMe().data
  const logout = useLogout()
  const navigate = useNavigate()
  return (
    <div className="flex flex-col gap-4 px-5 pt-6 pb-8">
      <H1>Settings</H1>
      <PlayerForm settings={settings} />
      <Card>
        <H2>Baseline</H2>
        <p className="mt-1 text-[15px] text-muted">Day 1 weight, waist, plank and push-ups.</p>
        <ButtonLink to="/baseline" variant="ghost" className="mt-3 w-full">
          Edit baseline
        </ButtonLink>
      </Card>
      <BackupCard />
      <Card>
        <H2>Account</H2>
        <p className="mt-1 text-[15px] text-muted">Signed in as {me?.username}.</p>
        <ButtonLink to="/privacy" variant="ghost" className="mt-3 w-full">
          Cookie and data policy
        </ButtonLink>
        <Button
          variant="ghost"
          className="mt-3 w-full"
          busy={logout.isPending}
          onClick={() => logout.mutate(undefined, { onSettled: () => void navigate('/login') })}
        >
          Sign out
        </Button>
      </Card>
    </div>
  )
}

function PlayerForm({ settings }: { settings: SettingsValues }) {
  const readOnly = useReadOnly()
  const save = useSaveSettings()
  const [target, setTarget] = useState(settings.targetWeight?.toString() ?? '')
  const [timeZone, setTimeZone] = useState(settings.timeZone)

  const submit = (e: SubmitEvent) => {
    e.preventDefault()
    save.mutate({ targetWeight: target === '' ? null : Number(target), timeZone: timeZone.trim() })
  }

  return (
    <Card>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <H2>Your campaign</H2>
        <Field
          id="target"
          label="Target weight (kg)"
          type="number"
          inputMode="decimal"
          min={30}
          max={300}
          step={0.1}
          value={target}
          onChange={(e) => setTarget(e.target.value)}
          hint="Draws the goal line and unlocks the Legendary badge."
        />
        <Field
          id="tz"
          label="Time zone"
          value={timeZone}
          onChange={(e) => setTimeZone(e.target.value)}
          hint="Decides when your day starts, for example Africa/Johannesburg."
          autoCapitalize="off"
          spellCheck={false}
        />
        {save.error && <Status kind="error">{errorMessage(save.error)}</Status>}
        {save.isSuccess && <Status kind="ok">Saved.</Status>}
        <Button type="submit" variant="ink" disabled={readOnly} busy={save.isPending}>
          Save
        </Button>
      </form>
    </Card>
  )
}

function BackupCard() {
  const readOnly = useReadOnly()
  const restore = useRestore()
  const fileInput = useRef<HTMLInputElement>(null)
  const [downloading, setDownloading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [restored, setRestored] = useState<RestoreResult | null>(null)

  const download = async () => {
    setError(null)
    setDownloading(true)
    try {
      const backup = await fetchBackup()
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }),
      )
      const a = document.createElement('a')
      a.href = url
      a.download = `project80-backup-${backup.exportedAt.slice(0, 10)}.json`
      a.click()
      URL.revokeObjectURL(url)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setDownloading(false)
    }
  }

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setError(null)
    setRestored(null)
    let parsed: unknown
    try {
      parsed = JSON.parse(await file.text())
    } catch {
      setError('That file is not a Project 80 backup.')
      return
    }
    if (!window.confirm('Restoring replaces everything in your account with this backup. Continue?')) return
    restore.mutate(parsed, { onSuccess: setRestored, onError: (err) => setError(errorMessage(err)) })
  }

  return (
    <Card>
      <H2>Backup</H2>
      <p className="mt-1 text-[15px] text-muted">
        Download everything as a JSON file after each check-in. Restoring replaces all your data.
      </p>
      <div className="mt-3 flex flex-col gap-2">
        <Button variant="ink" busy={downloading} onClick={() => void download()}>
          Download backup
        </Button>
        <Button
          variant="ghost"
          disabled={readOnly}
          busy={restore.isPending}
          onClick={() => fileInput.current?.click()}
        >
          Restore from a file
        </Button>
        <input
          ref={fileInput}
          type="file"
          accept="application/json,.json"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => void onFile(e)}
        />
      </div>
      {error && <Status kind="error">{error}</Status>}
      {restored && (
        <Status kind="ok">
          Restored {restored.restored.logs} sessions and {restored.restored.body} measurements.
        </Status>
      )}
    </Card>
  )
}
