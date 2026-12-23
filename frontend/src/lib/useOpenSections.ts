import { useState } from 'react'

/**
 * Which collapsible sections are open, kept for this browser tab so that coming back to a screen shows it
 * the way it was left. Falls back to `initial` the first time.
 */
export function useOpenSections<T extends string | number>(storageKey: string, initial: T[]) {
  const [open, setOpen] = useState<Set<T>>(() => {
    try {
      const saved = sessionStorage.getItem(storageKey)
      if (saved) return new Set(JSON.parse(saved) as T[])
    } catch {
      // Unreadable state is not worth an error; use the default.
    }
    return new Set(initial)
  })
  const toggle = (id: T) => {
    setOpen((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      sessionStorage.setItem(storageKey, JSON.stringify([...next]))
      return next
    })
  }
  return { isOpen: (id: T) => open.has(id), toggle }
}
