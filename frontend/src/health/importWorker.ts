/// <reference lib="webworker" />
import { readExport } from './readExport'

/**
 * Reads the export off the main thread, so the page stays responsive while a large file streams through.
 * Messages back: progress, then either the normalised result or an error message.
 */
self.onmessage = async (event: MessageEvent<File>) => {
  try {
    const result = await readExport(event.data, (progress) => {
      self.postMessage({ type: 'progress', ...progress })
    })
    self.postMessage({ type: 'done', result })
  } catch (err) {
    self.postMessage({
      type: 'error',
      message: err instanceof Error ? err.message : 'The file could not be read.',
    })
  }
}
