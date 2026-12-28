import { QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MotionConfig } from 'motion/react'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router/dom'
import { ApiError } from './api/client'
import { keys } from './api/queries'
import { router } from './App'
import './index.css'

const queryClient: QueryClient = new QueryClient({
  // A 401 anywhere means the session ended: drop to the sign-in screen.
  queryCache: new QueryCache({
    onError: (err, query) => {
      if (err instanceof ApiError && err.status === 401 && query.queryKey[0] !== 'me') {
        queryClient.setQueryData(keys.me, null)
      }
    },
  }),
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // Not after a timeout either: the person has waited long enough and gets a button to try again.
      retry: (count, err) =>
        !(err instanceof ApiError && (err.code === 'timeout' || (err.status >= 400 && err.status < 500))) &&
        count < 2,
    },
  },
})

const root = document.getElementById('root')
if (!root) throw new Error('Missing #root element')

createRoot(root).render(
  <StrictMode>
    {/* Follows the phone's reduce-motion setting for every Motion animation. Values driven by useSpring are
        not covered, so components that use one also check useReducedMotion themselves. */}
    <MotionConfig reducedMotion="user">
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </MotionConfig>
  </StrictMode>,
)
