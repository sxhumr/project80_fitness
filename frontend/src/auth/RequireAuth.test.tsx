import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, waitFor } from '@testing-library/react'
import { RouterProvider, createMemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { RequireAuth } from './RequireAuth'

const asked: string[] = []
beforeEach(() => {
  asked.length = 0
  // Never answers, so anything asked for here did not wait for the session check.
  vi.stubGlobal('fetch', (url: string) => {
    asked.push(url)
    return new Promise(() => undefined)
  })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const open = (path: string) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider
        router={createMemoryRouter([{ path: '*', element: <RequireAuth /> }], { initialEntries: [path] })}
      />
    </QueryClientProvider>,
  )

it("asks for Today's data and the session together", async () => {
  open('/')
  await waitFor(() => {
    expect([...asked].sort()).toEqual(['/api/auth/me', '/api/state'])
  })
})

it('asks only for the session when another screen opens', async () => {
  open('/settings')
  await waitFor(() => {
    expect(asked).toEqual(['/api/auth/me'])
  })
})
