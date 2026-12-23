/**
 * A short, stable id from an entry's identifying fields. FNV-1a over the joined text, twice with different
 * seeds, gives 64 bits: plenty to keep one person's few hundred entries apart. Not for security.
 */
export function stableId(...parts: (string | number | null | undefined)[]): string {
  const text = parts.map((p) => (p === null || p === undefined ? '' : String(p))).join('\u001f')
  const hash = (seed: number) => {
    let h = seed >>> 0
    for (let i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i)
      h = Math.imul(h, 0x01000193) >>> 0
    }
    return h.toString(16).padStart(8, '0')
  }
  return hash(0x811c9dc5) + hash(0x01000193)
}
