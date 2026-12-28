import { useState, type SubmitEvent } from 'react'
import type { Settings } from '@project80/shared'
import { errorMessage } from '../../api/client'
import { useSaveSettings } from '../../api/queries'
import { useReadOnly } from '../../auth/RequireAuth'
import { Button, Field, Status } from '../../components/ui'
import { useUnsavedChanges } from '../../lib/useUnsavedChanges'
import { SettingsFormPage } from './SettingsFormPage'

export function TimeZoneSettings() {
  return <SettingsFormPage title="Time zone">{(s) => <Form settings={s} />}</SettingsFormPage>
}

function Form({ settings }: { settings: Settings }) {
  const readOnly = useReadOnly()
  const save = useSaveSettings()
  const [timeZone, setTimeZone] = useState(settings.timeZone)
  const dirty = timeZone.trim() !== settings.timeZone
  const { dialog } = useUnsavedChanges(dirty)

  const submit = (e: SubmitEvent) => {
    e.preventDefault()
    save.mutate({ ...settings, timeZone: timeZone.trim() })
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      {dialog}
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
      {save.isSuccess && !dirty && <Status kind="ok">Saved.</Status>}
      <Button type="submit" variant="ink" disabled={readOnly} busy={save.isPending}>
        Save
      </Button>
    </form>
  )
}
