import { useState, type SubmitEvent } from 'react'
import { useLocation } from 'react-router'
import type { Me } from '@project80/shared'
import { errorMessage } from '../../api/client'
import { useMe, useSaveProfile } from '../../api/queries'
import { Button, Field, H1, Page, Status, TopBar } from '../../components/ui'
import { useUnsavedChanges } from '../../lib/useUnsavedChanges'

export function DisplayNameSettings() {
  const me = useMe().data
  const nameNeeded = (useLocation().state as { nameNeeded?: boolean } | null)?.nameNeeded
  return (
    <Page>
      <TopBar back="/settings" />
      <div className="flex flex-col gap-4 px-5 pt-2 pb-8">
        <H1>Display name</H1>
        {nameNeeded && me?.displayName === null && (
          <p role="status" className="rounded-2xl bg-lilac p-4 text-[16px]">
            The leaderboard needs a name to show. Save one here, then go back and turn the switch on.
          </p>
        )}
        {me && <Form me={me} />}
      </div>
    </Page>
  )
}

function Form({ me }: { me: Me }) {
  const save = useSaveProfile()
  const [name, setName] = useState(me.displayName ?? '')
  const dirty = name.trim() !== (me.displayName ?? '')
  const { dialog } = useUnsavedChanges(dirty)
  const missing = me.showOnLeaderboard && name.trim() === ''

  const submit = (e: SubmitEvent) => {
    e.preventDefault()
    save.mutate(
      { displayName: name.trim() === '' ? null : name, showOnLeaderboard: me.showOnLeaderboard },
      { onSuccess: (saved) => setName(saved.displayName ?? '') },
    )
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      {dialog}
      <Field
        id="display-name"
        label="Display name"
        value={name}
        maxLength={30}
        onChange={(e) => setName(e.target.value)}
        hint="The name on the leaderboard. Must be different from your username."
        autoComplete="nickname"
        spellCheck={false}
      />
      {missing && <Status kind="error">You are on the leaderboard, so you need a name.</Status>}
      {save.error && <Status kind="error">{errorMessage(save.error)}</Status>}
      {save.isSuccess && !dirty && <Status kind="ok">Saved.</Status>}
      <Button type="submit" variant="ink" disabled={me.readOnly || missing} busy={save.isPending}>
        Save
      </Button>
    </form>
  )
}
