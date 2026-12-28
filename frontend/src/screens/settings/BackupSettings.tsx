import { useRef, useState, type ChangeEvent } from 'react'
import type { RestoreResult } from '@project80/shared'
import { errorMessage } from '../../api/client'
import { fetchBackup, useRestore } from '../../api/queries'
import { useReadOnly } from '../../auth/RequireAuth'
import { HoldToConfirm } from '../../components/motion/HoldToConfirm'
import { Button, H1, H2, Page, Status, TopBar } from '../../components/ui'
import { formatLong } from '../../lib/format'

export function BackupSettings() {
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
    <Page>
      <TopBar back="/settings" />
      <div className="flex flex-col gap-4 px-5 pt-2 pb-8">
        <H1>Backup and restore</H1>
        <p className="text-[16px] text-muted">Download everything as a JSON file after each check-in.</p>
        <Button variant="ink" busy={downloading} onClick={() => void download()}>
          Download backup
        </Button>
        <H2 className="mt-4">Restore</H2>
        <p className="text-[16px] text-muted">Restoring replaces all your data with the backup's.</p>
        <Button variant="danger" disabled={readOnly} onClick={() => fileInput.current?.click()}>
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
      </div>
    </Page>
  )
}
