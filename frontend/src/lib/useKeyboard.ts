import { useEffect } from 'react'

const NOT_TEXT = new Set([
  'checkbox',
  'radio',
  'button',
  'submit',
  'reset',
  'range',
  'file',
  'color',
  'image',
])

/** True for elements that bring up the on-screen keyboard. */
export function isTextEntry(el: Element | null): boolean {
  if (!(el instanceof HTMLElement)) return false
  if (el.isContentEditable || el instanceof HTMLTextAreaElement) return true
  return el instanceof HTMLInputElement && !NOT_TEXT.has(el.type)
}

/**
 * Marks <html data-keyboard="open"> while the on-screen keyboard is up, so the tab bar can step aside, and
 * puts the window back at the top when it closes. iPhone Safari scrolls the window to reveal a focused
 * field and does not always scroll it back, which left the bar stranded mid-screen.
 * Only touch devices are affected: on a laptop, focusing a field changes nothing.
 */
export function useKeyboard() {
  useEffect(() => {
    if (!window.matchMedia('(pointer: coarse)').matches) return
    const root = document.documentElement
    const set = (open: boolean) => {
      root.dataset.keyboard = open ? 'open' : 'closed'
      if (!open) window.scrollTo(0, 0)
    }
    const onFocusIn = (e: FocusEvent) => {
      if (isTextEntry(e.target as Element | null)) set(true)
    }
    // Focus may move straight to another field, so wait a moment before deciding the keyboard closed.
    const onFocusOut = () => {
      window.setTimeout(() => {
        if (!isTextEntry(document.activeElement)) set(false)
      }, 50)
    }
    const vv = window.visualViewport
    const onResize = () => {
      if (!vv) return
      const covered = window.innerHeight - vv.height > 120
      if (!covered && !isTextEntry(document.activeElement)) set(false)
    }
    document.addEventListener('focusin', onFocusIn)
    document.addEventListener('focusout', onFocusOut)
    vv?.addEventListener('resize', onResize)
    return () => {
      document.removeEventListener('focusin', onFocusIn)
      document.removeEventListener('focusout', onFocusOut)
      vv?.removeEventListener('resize', onResize)
      delete root.dataset.keyboard
    }
  }, [])
}
