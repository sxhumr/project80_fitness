import { useCallback, useEffect, useRef, useState } from 'react'
import type { NormalisedImport } from '@project80/shared'
import type { CampaignDates } from './readExport'

export type ReaderState =
  | { phase: 'idle' }
  | { phase: 'reading'; read: number; total: number }
  | { phase: 'done'; result: NormalisedImport }
  | { phase: 'error'; message: string }

type WorkerMessage =
  | { type: 'progress'; read: number; total: number }
  | { type: 'done'; result: NormalisedImport }
  | { type: 'error'; message: string }

/** Reads an export in a Web Worker and reports its progress. The file never leaves the device. */
export function useExportReader() {
  const [state, setState] = useState<ReaderState>({ phase: 'idle' })
  const worker = useRef<Worker | null>(null)

  const stop = useCallback(() => {
    worker.current?.terminate()
    worker.current = null
  }, [])

  useEffect(() => stop, [stop])

  const read = useCallback(
    (file: File, dates: CampaignDates) => {
      stop()
      const w = new Worker(new URL('./importWorker.ts', import.meta.url), { type: 'module' })
      worker.current = w
      setState({ phase: 'reading', read: 0, total: file.size })
      w.onmessage = (event: MessageEvent<WorkerMessage>) => {
        const msg = event.data
        if (msg.type === 'progress') setState({ phase: 'reading', read: msg.read, total: msg.total })
        else {
          setState(
            msg.type === 'done'
              ? { phase: 'done', result: msg.result }
              : { phase: 'error', message: msg.message },
          )
          stop()
        }
      }
      w.onerror = () => {
        setState({ phase: 'error', message: 'The file could not be read.' })
        stop()
      }
      w.postMessage({ file, dates })
    },
    [stop],
  )

  const reset = useCallback(() => {
    stop()
    setState({ phase: 'idle' })
  }, [stop])

  return { state, read, reset }
}
