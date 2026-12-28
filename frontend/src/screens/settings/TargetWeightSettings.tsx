import { useState, type SubmitEvent } from 'react'
import type { Settings } from '@project80/shared'
import { errorMessage } from '../../api/client'
import { useSaveSettings } from '../../api/queries'
import { useReadOnly } from '../../auth/RequireAuth'
import { Button, Field, Status } from '../../components/ui'
import { useUnsavedChanges } from '../../lib/useUnsavedChanges'
import { SettingsFormPage } from './SettingsFormPage'

export function TargetWeightSettings() {
  return <SettingsFormPage title="Target weight">{(s) => <Form settings={s} />}</SettingsFormPage>
}

function Form({ settings }: { settings: Settings }) {
  const readOnly = useReadOnly()
  const save = useSaveSettings()
  const [target, setTarget] = useState(settings.targetWeight?.toString() ?? '')
  const value = target === '' ? null : Number(target)
  const dirty = value !== settings.targetWeight
  const { dialog } = useUnsavedChanges(dirty)

  const submit = (e: SubmitEvent) => {
    e.preventDefault()
    save.mutate({ ...settings, targetWeight: value })
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      {dialog}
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
        hint="Draws the goal line and unlocks the Legendary badge. Leave it empty for no target."
      />
      {save.error && <Status kind="error">{errorMessage(save.error)}</Status>}
      {save.isSuccess && !dirty && <Status kind="ok">Saved.</Status>}
      <Button type="submit" variant="ink" disabled={readOnly} busy={save.isPending}>
        Save
      </Button>
    </form>
  )
}
