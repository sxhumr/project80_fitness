import { useLocation, useNavigate } from 'react-router'

/**
 * Back goes to wherever the user came from inside the app. A page opened directly, from a bookmark or a
 * link, has no in-app history (its location key is "default"), so it goes to the fallback instead.
 */
export function useBack(fallback: string) {
  const navigate = useNavigate()
  const location = useLocation()
  return () => {
    if (location.key !== 'default') void navigate(-1)
    else void navigate(fallback, { replace: true })
  }
}
