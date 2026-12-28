import { Handoff } from '../components/motion/Handoff'
import { SettingsSkeleton } from '../components/skeletons'
import { useRef, useState, type ChangeEvent, type SubmitEvent } from 'react'
import { useNavigate } from 'react-router'
import type { Me, RestoreResult, Settings as SettingsValues } from '@project80/shared'
import { errorMessage } from '../api/client'
import {
  fetchBackup,
  useLogout,
  useMe,
  useRestore,
  useSaveProfile,
  useSaveSettings,
  useSettings,
} from '../api/queries'
import { useReadOnly } from '../auth/RequireAuth'
import { HoldToConfirm } from '../components/motion/HoldToConfirm'
import { PasswordForm } from '../components/PasswordForm'
import { Button, ButtonLink, Card, Field, H1, H2, Page, Status } from '../components/ui'
import { formatLong } from '../lib/format'

export function Settings() {
  const q = useSettings()
  return (
    <Page nav>
      <Handoff
        data={q.data}
        error={q.error}
        onRetry={() => void q.refetch()}
        skeleton={<SettingsSkeleton />}
        label="settings"
      >
        {(s) => <View settings={s} />}
      </Handoff>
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
      {me && <LeaderboardForm me={me} />}
      <Card>
        <H2>Baseline</H2>
        <p className="mt-1 text-[15px] text-muted">Day 1 weight, waist, plank and push-ups.</p>
        <ButtonLink to="/baseline" variant="ghost" className="mt-3 w-full">
          Edit baseline
        </ButtonLink>
      </Card>
      <BackupCard />
      {me && !me.readOnly && <PasswordForm username={me.username} />}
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

function LeaderboardForm({ me }: { me: Me }) {
  const save = useSaveProfile()
  const [name, setName] = useState(me.displayName ?? '')
  const [show, setShow] = useState(me.showOnLeaderboard)

  const submit = (e: SubmitEvent) => {
    e.preventDefault()
    save.mutate(
      { displayName: name.trim() === '' ? null : name, showOnLeaderboard: show },
      { onSuccess: (saved) => setName(saved.displayName ?? '') },
    )
  }

  return (
    <Card>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <H2>Leaderboard</H2>
        <Field
          id="display-name"
          label="Display name"
          value={name}
          maxLength={30}
          onChange={(e) => setName(e.target.value)}
          hint="Must be different from your username."
          autoComplete="nickname"
          spellCheck={false}
        />
        <label className="flex min-h-12 cursor-pointer items-center gap-3 text-[16px]">
          <input
            type="checkbox"
            className="h-6 w-6 shrink-0 accent-jacaranda"
            checked={show}
            disabled={me.readOnly}
            onChange={(e) => setShow(e.target.checked)}
          />
          Show me on the leaderboard
        </label>
        <p className="text-[14px] text-muted">
          Other signed-in users then see your display name, status and XP, and nothing else.
        </p>
        {save.error && <Status kind="error">{errorMessage(save.error)}</Status>}
        {save.isSuccess && <Status kind="ok">Saved.</Status>}
        <Button
          type="submit"
          variant="ink"
          disabled={me.readOnly || (show && name.trim() === '')}
          busy={save.isPending}
        >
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
  // A chosen backup waiting for a held confirmation. The server validates its contents on restore.
  const [pending, setPending] = useState<{ name: string; when: string | null; data: unknown } | null>(null)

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
    const exportedAt =
      typeof parsed === 'object' &&
      parsed !== null &&
      'exportedAt' in parsed &&
      typeof parsed.exportedAt === 'string'
        ? parsed.exportedAt.slice(0, 10)
        : null
    setPending({ name: file.name, when: exportedAt, data: parsed })
  }

  const confirmRestore = () => {
    if (!pending) return
    restore.mutate(pending.data, {
      onSuccess: (r) => {
        setRestored(r)
        setPending(null)
      },
      onError: (err) => setError(errorMessage(err)),
    })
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
        <Button variant="ghost" disabled={readOnly} onClick={() => fileInput.current?.click()}>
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
      {pending && (
        <div className="mt-3 flex flex-col gap-2 rounded-2xl border-2 border-ember/30 p-3">
          <p className="text-[15px]">
            Restore <b>{pending.name}</b>
            {pending.when ? `, made on ${formatLong(pending.when)}` : ''}? It replaces everything in your
            account.
          </p>
          <HoldToConfirm
            label="Hold to restore"
            confirmPrompt="Restoring replaces everything in your account with this backup. Continue?"
            busy={restore.isPending}
            onConfirm={confirmRestore}
          />
          <Button variant="ghost" disabled={restore.isPending} onClick={() => setPending(null)}>
            Cancel
          </Button>
        </div>
      )}
      {error && <Status kind="error">{error}</Status>}
      {restored && (
        <Status kind="ok">
          Restored {restored.restored.logs} sessions and {restored.restored.body} measurements.
        </Status>
      )}
    </Card>
  )
}
