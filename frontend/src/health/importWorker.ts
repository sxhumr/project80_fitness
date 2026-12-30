/// <reference lib="webworker" />
import { readExport, type CampaignDates } from './readExport'

/**
 * Reads the export off the main thread, so the page stays responsive while a large file streams through.
 * Messages back: progress, then either the normalised result or an error message.
 */
self.onmessage = async (event: MessageEvent<{ file: File; dates: CampaignDates }>) => {
  try {
    const result = await readExport(
      event.data.file,
      (progress) => {
        self.postMessage({ type: 'progress', ...progress })
      },
      event.data.dates,
    )
    self.postMessage({ type: 'done', result })
  } catch (err) {
    self.postMessage({
      type: 'error',
      message: err instanceof Error ? err.message : 'The file could not be read.',
    })
  }
}
