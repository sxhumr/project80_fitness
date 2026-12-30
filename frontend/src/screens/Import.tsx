import { useEffect, useState, type ChangeEvent, type ReactNode } from 'react'
import {
  describeTarget,
  isSameTarget,
  type ImportItem,
  type ImportPreview,
  type ImportResult,
  type ImportTarget,
  type NormalisedImport,
} from '@project80/shared'
import { errorMessage } from '../api/client'
import { useGameState, useImportApply, useImportPreview } from '../api/queries'
import { useReadOnly } from '../auth/RequireAuth'
import { useExportReader } from '../health/useExportReader'
import { Button, ButtonLink, Card, H1, H2, Page, Status, TopBar } from '../components/ui'
import { eventLabel, formatLong } from '../lib/format'

/**
 * Import from Apple Health. The export is read on this device in a Web Worker; only the normalised entries are
 * sent, first for a preview and then, with the player's ticks, to be saved.
 */
export function Import() {
  const readOnly = useReadOnly()
  const campaign = useGameState().data?.campaign
  const reader = useExportReader()
  const preview = useImportPreview()
  const [result, setResult] = useState<(ImportResult & { strength: boolean }) | null>(null)

  const onFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || !campaign) return
    setResult(null)
    preview.reset()
    reader.read(file, campaign)
  }

  // Once the worker is done, ask the server for the preview.
  const { mutate: requestPreview } = preview
  const normalised: NormalisedImport | null = reader.state.phase === 'done' ? reader.state.result : null
  useEffect(() => {
    if (normalised) requestPreview({ provider: normalised.provider, entries: normalised.entries })
  }, [normalised, requestPreview])

  const startOver = () => {
    reader.reset()
    preview.reset()
    setResult(null)
  }

  return (
    <Page>
      <TopBar back="/" />
      <div className="flex flex-col gap-4 px-5 pt-2 pb-10">
        <H1>Import health data</H1>
        {readOnly ? (
          <Status kind="error">The demo is read-only, so it cannot import anything.</Status>
        ) : result ? (
          <Done result={result} onAgain={startOver} />
        ) : reader.state.phase === 'reading' ? (
          <Reading read={reader.state.read} total={reader.state.total} />
        ) : reader.state.phase === 'error' ? (
          <>
            <Status kind="error">{reader.state.message}</Status>
            <Button variant="ghost" onClick={startOver}>
              Choose another file
            </Button>
          </>
        ) : preview.isPending ? (
          <p role="status" className="text-[16px] text-muted">
            Matching entries to your campaign…
          </p>
        ) : preview.error ? (
          <>
            <Status kind="error">{errorMessage(preview.error)}</Status>
            <Button variant="ghost" onClick={startOver}>
              Start again
            </Button>
          </>
        ) : preview.data && normalised ? (
          <Review preview={preview.data} normalised={normalised} onDone={setResult} onCancel={startOver} />
        ) : (
          <Choose onFile={onFile} disabled={!campaign} />
        )}
      </div>
    </Page>
  )
}

function Choose({
  onFile,
  disabled,
}: {
  onFile: (e: ChangeEvent<HTMLInputElement>) => void
  disabled: boolean
}) {
  return (
    <>
      <p className="text-[16px] text-muted">
        Bring in workouts, weight, waist, steps and sleep from Apple Health. Nothing is saved until you have
        checked the preview.
      </p>
      <Card>
        <H2>Export from your iPhone</H2>
        <ol className="mt-2 list-decimal pl-5 text-[16px] leading-relaxed">
          <li>Open the Health app and tap your picture or initials.</li>
          <li>Tap Export All Health Data, then Export.</li>
          <li>Save the zip to Files, then choose it here.</li>
        </ol>
      </Card>
      <label className="pressable inline-flex min-h-12 cursor-pointer items-center justify-center rounded-2xl bg-gold px-5 text-[17px] font-bold text-ink focus-within:outline-3 focus-within:outline-jacaranda">
        Choose export file
        <input
          type="file"
          accept=".zip,.xml,application/zip,text/xml"
          className="sr-only"
          disabled={disabled}
          onChange={onFile}
        />
      </label>
      <p className="text-[14px] text-muted">
        The file is read on this device. Only the entries that matter to your campaign are sent to the app.
      </p>
    </>
  )
}

function Reading({ read, total }: { read: number; total: number }) {
  const pct = total ? Math.min(100, Math.round((read / total) * 100)) : 0
  return (
    <div className="flex flex-col gap-2">
      <p className="text-[16px]">Reading your export… {pct}%</p>
      <div
        className="h-3 overflow-hidden rounded-full bg-lilac"
        role="progressbar"
        aria-label="Reading the export"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
      >
        <div className="h-3 bg-jacaranda" style={{ width: `${pct}%` }} />
      </div>
      <p className="text-[14px] text-muted">
        Large exports can take a minute. You can keep using your phone.
      </p>
    </div>
  )
}

const targetLabel = (t: ImportTarget) => describeTarget(t)

function Review({
  preview,
  normalised,
  onDone,
  onCancel,
}: {
  preview: ImportPreview
  normalised: NormalisedImport
  onDone: (r: ImportResult & { strength: boolean }) => void
  onCancel: () => void
}) {
  const apply = useImportApply()
  const [ticked, setTicked] = useState(
    () => new Set(preview.items.filter((i) => i.selected).map((i) => i.id)),
  )
  const [choice, setChoice] = useState<Record<string, ImportTarget>>({})

  const ready = preview.items.filter((i) => i.status === 'new' || i.status === 'choose')
  const conflicts = preview.items.filter((i) => i.status === 'conflict')
  const skipped = preview.items.filter((i) => i.status === 'skipped' || i.status === 'already')
  const adapterSkips = normalised.skipped.reduce((n, s) => n + s.count, 0)

  const toggle = (id: string) =>
    setTicked((s) => {
      const next = new Set(s)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const submit = () => {
    const decisions = preview.items
      .filter((i) => ticked.has(i.id))
      .map((i) => ({
        id: i.id,
        target: choice[i.id] ?? i.target ?? undefined,
        overwrite: i.status === 'conflict',
      }))
    // Strength sessions are marked done without sets, so the result says where to add them.
    const strength = decisions.some(
      (d) => d.target?.type === 'session' && d.target.sessionId.includes('strength'),
    )
    apply.mutate(
      { provider: preview.provider, entries: normalised.entries, decisions },
      { onSuccess: (r) => onDone({ ...r, strength }) },
    )
  }

  if (preview.items.length === 0) {
    return (
      <>
        <Status kind="ok">Nothing in this export falls within the campaign yet.</Status>
        <Button variant="ghost" onClick={onCancel}>
          Choose another file
        </Button>
      </>
    )
  }

  return (
    <div className="flex flex-col gap-5">
      <p className="text-[16px]">
        Found {preview.items.length} item{preview.items.length === 1 ? '' : 's'} in your Apple Health export.
        Untick anything you don't want.
      </p>

      {ready.length > 0 && (
        <Group title="Ready to add">
          {ready.map((item) => (
            <ItemRow key={item.id} item={item} ticked={ticked.has(item.id)} onToggle={() => toggle(item.id)}>
              {item.status === 'choose' && (
                <fieldset className="mt-2 flex flex-col gap-1">
                  <legend className="text-[14px] font-semibold">Count it as</legend>
                  {item.options.map((o) => {
                    const chosen = choice[item.id] ?? item.target
                    return (
                      <label key={JSON.stringify(o)} className="flex min-h-12 items-center gap-3 text-[15px]">
                        <input
                          type="radio"
                          name={`choice-${item.id}`}
                          className="h-5 w-5 accent-jacaranda"
                          checked={chosen !== null && isSameTarget(chosen, o)}
                          onChange={() => setChoice((c) => ({ ...c, [item.id]: o }))}
                        />
                        {targetLabel(o)}
                      </label>
                    )
                  })}
                </fieldset>
              )}
            </ItemRow>
          ))}
        </Group>
      )}

      {conflicts.length > 0 && (
        <Group title="Needs your OK">
          <p className="text-[15px] text-muted">
            These would replace something you entered by hand. Tick only the ones to replace.
          </p>
          {conflicts.map((item) => (
            <ItemRow
              key={item.id}
              item={item}
              ticked={ticked.has(item.id)}
              onToggle={() => toggle(item.id)}
              tickLabel="Replace my entry"
            />
          ))}
        </Group>
      )}

      {(skipped.length > 0 || adapterSkips > 0) && (
        <details className="rounded-[20px] border border-line p-4">
          <summary className="min-h-12 cursor-pointer py-2 text-[17px] font-semibold">
            Skipped ({skipped.length + adapterSkips})
          </summary>
          <ul className="mt-2 flex flex-col gap-2 text-[15px]">
            {skipped.map((item) => (
              <li key={item.id}>
                <b>{item.label}</b>, {formatLong(item.date)}: <span className="text-muted">{item.note}</span>
              </li>
            ))}
            {normalised.skipped.map((s) => (
              <li key={s.reason} className="text-muted">
                {s.count} record{s.count === 1 ? '' : 's'}: {s.reason}
              </li>
            ))}
          </ul>
        </details>
      )}

      {apply.error && <Status kind="error">{errorMessage(apply.error)}</Status>}
      <Button disabled={ticked.size === 0} busy={apply.isPending} onClick={submit}>
        Add {ticked.size} item{ticked.size === 1 ? '' : 's'}
      </Button>
      <Button variant="ghost" onClick={onCancel}>
        Cancel
      </Button>
    </div>
  )
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <H2>{title}</H2>
      {children}
    </section>
  )
}

function ItemRow({
  item,
  ticked,
  onToggle,
  tickLabel,
  children,
}: {
  item: ImportItem
  ticked: boolean
  onToggle: () => void
  tickLabel?: string
  children?: ReactNode
}) {
  const id = `item-${item.id}`
  return (
    <div className="rounded-2xl border-2 border-line bg-white p-3">
      <label htmlFor={id} className="flex min-h-12 cursor-pointer items-start gap-3">
        <input
          id={id}
          type="checkbox"
          className="mt-1 h-6 w-6 shrink-0 accent-jacaranda"
          checked={ticked}
          onChange={onToggle}
        />
        <span className="min-w-0">
          <span className="block text-[16px] font-semibold">
            {item.label} <span className="font-normal text-muted">· {formatLong(item.date)}</span>
          </span>
          <span className="block text-[14px] text-muted">{item.note}</span>
          {tickLabel && <span className="mt-1 block text-[14px] font-semibold text-ember">{tickLabel}</span>}
        </span>
      </label>
      {children}
    </div>
  )
}

function Done({ result, onAgain }: { result: ImportResult & { strength: boolean }; onAgain: () => void }) {
  return (
    <div className="flex flex-col gap-4">
      <Status kind="ok">
        Added {result.applied} item{result.applied === 1 ? '' : 's'}.
      </Status>
      {result.xp.gained.length > 0 && (
        <Card>
          <ul className="flex flex-col gap-1">
            {result.xp.gained.map((e) => (
              <li key={e.id} className="flex justify-between text-[16px]">
                <span>{eventLabel(e)}</span>
                <b className="text-jacaranda">+{e.xp}</b>
              </li>
            ))}
          </ul>
          <p className="mt-2 border-t border-line pt-2 text-[16px]">Total XP {result.xp.after}</p>
        </Card>
      )}
      {result.refused.length > 0 && (
        <Status kind="error">
          {result.refused.length} item{result.refused.length === 1 ? ' was' : 's were'} not added:{' '}
          {result.refused[0]?.reason}
        </Status>
      )}
      {result.strength && (
        <p className="text-[15px] text-muted">
          Imported strength workouts count as done. Open them to add your sets.
        </p>
      )}
      <ButtonLink to="/">Back to today</ButtonLink>
      <Button variant="ghost" onClick={onAgain}>
        Import another file
      </Button>
    </div>
  )
}
