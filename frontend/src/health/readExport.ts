import { Unzip, UnzipInflate, type UnzipFile } from 'fflate'
import {
  END,
  START,
  appleAttributeFilter,
  createAppleCollector,
  createXmlReader,
  detectProvider,
  type NormalisedImport,
} from '@project80/shared'

/** How much of a file to look at before deciding what it is. */
const SNIFF_BYTES = 64 * 1024

/** Entries outside these days are dropped while reading. */
export interface CampaignDates {
  start: string
  end: string
}

export interface ReadProgress {
  read: number
  total: number
}

/** Files in an Apple export that are never the main data: clinical records, routes, ECGs. */
const isIgnorable = (name: string) =>
  /_cda\.xml$/i.test(name) ||
  /workout-routes\//i.test(name) ||
  /electrocardiograms\//i.test(name) ||
  !/\.xml$/i.test(name)

/**
 * Reads a health export (a .zip, or the bare .xml) as a stream, a chunk at a time, so even a file of several
 * gigabytes never has to fit in memory. The main file is found by its contents, because Apple translates its
 * name on non-English phones. Only the normalised entries come back; the export itself goes nowhere.
 */
export async function readExport(
  file: Blob & { name: string },
  onProgress: (p: ReadProgress) => void = () => undefined,
  { start, end }: CampaignDates = { start: START, end: END },
): Promise<NormalisedImport> {
  const head = new Uint8Array(await file.slice(0, 4).arrayBuffer())
  const isZip = head[0] === 0x50 && head[1] === 0x4b // "PK"
  const collector = createAppleCollector({ since: start, until: end })
  const reader = createXmlReader(collector, appleAttributeFilter)
  // Kept in one object: the zip callbacks below change it, which TypeScript cannot follow for plain variables.
  const st: {
    decoder: TextDecoder
    sniffed: string
    decided: 'apple' | 'other' | null
    found: boolean
    failure: Error | null
  } = {
    decoder: new TextDecoder(),
    sniffed: '',
    decided: null,
    found: false,
    failure: null,
  }

  /** Feeds bytes of a candidate XML file; returns false once the file turns out not to be a health export. */
  const feed = (bytes: Uint8Array, final: boolean): boolean => {
    const text = st.decoder.decode(bytes, { stream: !final })
    if (st.decided === null) {
      st.sniffed += text
      if (st.sniffed.length < SNIFF_BYTES && !final) return true
      st.decided = detectProvider(st.sniffed) === 'apple' ? 'apple' : 'other'
      if (st.decided === 'other') return false
      reader.push(st.sniffed)
      st.sniffed = ''
    } else {
      reader.push(text)
    }
    if (final) reader.end()
    return true
  }

  const source = file.stream().getReader()
  let read = 0

  if (!isZip) {
    for (;;) {
      const { done, value } = await source.read()
      if (done) break
      read += value.length
      onProgress({ read, total: file.size })
      if (!feed(value, false)) break
    }
    if (st.decided === null) feed(new Uint8Array(), true)
    else if (st.decided === 'apple') reader.end()
    if (st.decided !== 'apple') throw new Error('This file is not an Apple Health export.')
    return collector.result()
  }

  const unzip = new Unzip()
  unzip.register(UnzipInflate)
  unzip.onfile = (entry: UnzipFile) => {
    if (st.found || isIgnorable(entry.name)) return
    let active = true
    entry.ondata = (err, data, final) => {
      if (!active) return
      if (err) {
        st.failure = new Error(`The zip could not be read: ${err.message}`)
        active = false
        return
      }
      try {
        if (!feed(data, final)) {
          // Not the export: reset and keep looking at the other files.
          active = false
          entry.terminate()
          st.decided = null
          st.sniffed = ''
          st.decoder = new TextDecoder()
          return
        }
        if (st.decided === 'apple') st.found = true
      } catch (e) {
        st.failure = e instanceof Error ? e : new Error(String(e))
        active = false
        entry.terminate()
      }
    }
    entry.start()
  }

  for (;;) {
    const { done, value } = await source.read()
    if (done) {
      unzip.push(new Uint8Array(), true)
      break
    }
    read += value.length
    onProgress({ read, total: file.size })
    unzip.push(value)
    if (st.failure) break
  }
  if (st.failure) throw st.failure
  if (!st.found) throw new Error('No Apple Health export was found in this zip.')
  return collector.result()
}
