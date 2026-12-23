/**
 * A small streaming XML reader for very large, simple exports. It is fed text in chunks and reports each
 * element's start (with its attributes) and end, without ever holding the whole document. It understands
 * what health exports use: elements, attributes in single or double quotes (which may contain '>'), the
 * XML declaration, comments, and a DOCTYPE with an internal subset. It does not build a tree, validate, or
 * resolve external entities, so a hostile file cannot make it fetch anything or expand without limit.
 */

/** An element's attributes. Any of them may be missing, so every read must allow for undefined. */
export type XmlAttributes = Partial<Record<string, string>>

export interface XmlHandlers {
  open: (name: string, attrs: XmlAttributes, selfClosing: boolean) => void
  close?: (name: string) => void
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }

export function decodeEntities(value: string): string {
  if (!value.includes('&')) return value
  return value.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (match, ref: string) => {
    if (ref.startsWith('#x')) return String.fromCodePoint(parseInt(ref.slice(2), 16))
    if (ref.startsWith('#')) return String.fromCodePoint(parseInt(ref.slice(1), 10))
    return ENTITIES[ref] ?? match
  })
}

const ATTR = /([A-Za-z_][\w.:-]*)\s*=\s*("([^"]*)"|'([^']*)')/g

export function parseAttributes(text: string): XmlAttributes {
  const attrs: XmlAttributes = {}
  for (const m of text.matchAll(ATTR)) {
    // Groups that did not take part in the match are undefined at runtime, whatever the array type says.
    const [, name, , double, single] = m as unknown as (string | undefined)[]
    if (name) attrs[name] = decodeEntities(double ?? single ?? '')
  }
  return attrs
}

/** Index just past the end of the tag starting at `from` ('<'), skipping '>' inside quotes; -1 if incomplete. */
function tagEnd(text: string, from: number): number {
  let quote: string | null = null
  for (let i = from + 1; i < text.length; i++) {
    const ch = text[i]
    if (quote) {
      if (ch === quote) quote = null
    } else if (ch === '"' || ch === "'") {
      quote = ch
    } else if (ch === '>') {
      return i + 1
    }
  }
  return -1
}

/**
 * Decides whether an element's attributes are worth parsing, from its name and raw tag text. On a large
 * export this is where the time goes, so cheap checks here (a substring test) skip most elements.
 */
export type AttributeFilter = ReadonlySet<string> | ((name: string, rawTag: string) => boolean)

/** Creates a reader. Elements the filter rejects are still reported, but with no attributes. */
export function createXmlReader(handlers: XmlHandlers, wanted?: AttributeFilter) {
  const want = (name: string, raw: string) =>
    !wanted ? true : typeof wanted === 'function' ? wanted(name, raw) : wanted.has(name)
  let buffer = ''
  let inDoctype = false

  function drain(final: boolean) {
    let pos = 0
    for (;;) {
      if (inDoctype) {
        const end = buffer.indexOf(']>', pos)
        if (end === -1) {
          pos = Math.max(pos, buffer.length - 1)
          break
        }
        pos = end + 2
        inDoctype = false
        continue
      }
      const lt = buffer.indexOf('<', pos)
      if (lt === -1) {
        pos = buffer.length
        break
      }
      if (buffer.startsWith('<!--', lt)) {
        const end = buffer.indexOf('-->', lt + 4)
        if (end === -1) {
          pos = lt
          break
        }
        pos = end + 3
        continue
      }
      if (buffer.startsWith('<!DOCTYPE', lt)) {
        const bracket = buffer.indexOf('[', lt)
        const close = buffer.indexOf('>', lt)
        if (close === -1 && bracket === -1) {
          pos = lt
          break
        }
        if (bracket !== -1 && (close === -1 || bracket < close)) {
          inDoctype = true
          pos = bracket + 1
        } else {
          pos = close + 1
        }
        continue
      }
      const end = tagEnd(buffer, lt)
      if (end === -1) {
        pos = lt
        break
      }
      const raw = buffer.slice(lt + 1, end - 1)
      pos = end
      if (raw.startsWith('?') || raw.startsWith('!')) continue
      if (raw.startsWith('/')) {
        handlers.close?.(raw.slice(1).trim())
        continue
      }
      const selfClosing = raw.endsWith('/')
      const body = selfClosing ? raw.slice(0, -1) : raw
      const space = body.search(/\s/)
      const name = space === -1 ? body : body.slice(0, space)
      const attrs = want(name, body) ? parseAttributes(space === -1 ? '' : body.slice(space)) : {}
      handlers.open(name, attrs, selfClosing)
      if (selfClosing) handlers.close?.(name)
    }
    buffer = buffer.slice(pos)
    if (final && buffer.trim() && !inDoctype) throw new Error('The file ends in the middle of an XML tag.')
  }

  return {
    push(chunk: string) {
      buffer += chunk
      drain(false)
    },
    end() {
      drain(true)
    },
  }
}
