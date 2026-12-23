import { useEffect, type RefObject } from 'react'
import { NavigationType, useLocation, useNavigationType } from 'react-router'

// The path is part of the key: every page opened directly shares the location key "default".
const key = (locationKey: string, path: string) => `p80-scroll:${locationKey}:${path}`

/**
 * Remembers where each page was scrolled to, and puts it back when the user returns with Back.
 * The app scrolls an inner element rather than the window, so the router's own scroll restoration
 * cannot do this. New visits start at the top.
 */
export function useScrollMemory(ref: RefObject<HTMLElement | null>) {
  const location = useLocation()
  const navigationType = useNavigationType()

  useEffect(() => {
    const el = ref.current
    if (!el) return
    let frame = 0
    const save = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() =>
        sessionStorage.setItem(key(location.key, location.pathname), String(el.scrollTop)),
      )
    }
    el.addEventListener('scroll', save, { passive: true })

    const saved = Number(sessionStorage.getItem(key(location.key, location.pathname)))
    let observer: ResizeObserver | undefined
    let timeout = 0
    if (navigationType === NavigationType.Pop && saved > 0) {
      // The page may still be loading: wait until it is tall enough, for up to two seconds.
      const restore = () => {
        if (el.scrollHeight - el.clientHeight >= saved) {
          el.scrollTop = saved
          observer?.disconnect()
        }
      }
      restore()
      if (el.scrollTop !== saved && typeof ResizeObserver !== 'undefined') {
        observer = new ResizeObserver(restore)
        if (el.firstElementChild) observer.observe(el.firstElementChild)
        timeout = window.setTimeout(() => observer?.disconnect(), 2000)
      }
    } else {
      el.scrollTop = 0
    }
    return () => {
      el.removeEventListener('scroll', save)
      cancelAnimationFrame(frame)
      observer?.disconnect()
      window.clearTimeout(timeout)
    }
  }, [ref, location.key, location.pathname, navigationType])
}
