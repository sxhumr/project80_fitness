import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { RouterProvider, createMemoryRouter } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Me } from '@project80/shared'
import { keys } from '../api/queries'
import { Settings } from './Settings'
import { DisplayNameSettings } from './settings/DisplayNameSettings'
import { TargetWeightSettings } from './settings/TargetWeightSettings'

const settings = { targetWeight: 72, timeZone: 'UTC' }
const GETS: Record<string, unknown> = {
  '/api/settings': settings,
  '/api/notifications': { unread: 0, items: [] },
  '/api/partners': { partner: null, invited: null, invitations: [], reviewing: [] },
}
let answer: (body: unknown) => Response | Promise<Response>
const puts = vi.fn()

beforeAll(() => {
  // jsdom has no modal dialogs.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
})
beforeEach(() => {
  puts.mockClear()
  vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
    if (init.method !== 'PUT') return Promise.resolve(Response.json(GETS[url] ?? {}))
    const body: unknown = JSON.parse(init.body as string)
    puts(url, body)
    return Promise.resolve(answer(body))
  })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function open(me: Partial<Me>, path = '/settings') {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } })
  client.setQueryData(keys.me, { username: 'user-ann', displayName: 'Ann', showOnLeaderboard: false, ...me })
  client.setQueryData(keys.settings, settings)
  client.setQueryData(keys.state, { baselineSaved: true, campaign: { plan: 'standard' } })
  const router = createMemoryRouter(
    [
      { path: '/settings', element: <Settings /> },
      { path: '/settings/profile', element: <DisplayNameSettings /> },
      { path: '/settings/target-weight', element: <TargetWeightSettings /> },
    ],
    { initialEntries: ['/settings', path], initialIndex: path === '/settings' ? 0 : 1 },
  )
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  return router
}
const toggle = () => screen.getByRole('switch', { name: 'Show me on the leaderboard' })
const on = () => toggle().getAttribute('aria-checked')

describe('leaderboard switch', () => {
  it('shows the change at once, and goes back with a message when saving fails', async () => {
    let fail = (_: Response) => {}
    answer = () => new Promise<Response>((resolve) => (fail = resolve))
    open({})
    fireEvent.click(toggle())
    await waitFor(() => expect(on()).toBe('true'))
    expect(puts).toHaveBeenCalledWith('/api/profile', { displayName: 'Ann', showOnLeaderboard: true })
    fail(Response.json({ error: { code: 'x', message: 'Server is down' } }, { status: 500 }))
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Not saved, so this is still off. Server is down',
    )
    expect(on()).toBe('false')
  })

  it('asks for a display name first when there is none', async () => {
    const router = open({ displayName: null })
    fireEvent.click(toggle())
    await screen.findByText(/needs a name to show/)
    expect(router.state.location.pathname).toBe('/settings/profile')
    expect(puts).not.toHaveBeenCalled()
  })

  it('is disabled in the demo, which has no password row', () => {
    open({ readOnly: true })
    expect((toggle() as HTMLButtonElement).disabled).toBe(true)
    expect(screen.queryByRole('link', { name: 'Password' })).toBeNull()
  })
})

describe('form pages', () => {
  it('changes only its own setting', async () => {
    answer = (body) => Response.json(body)
    open({}, '/settings/target-weight')
    fireEvent.change(screen.getByLabelText('Target weight (kg)'), { target: { value: '70' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() =>
      expect(puts).toHaveBeenCalledWith('/api/settings', { targetWeight: 70, timeZone: 'UTC' }),
    )
  })

  it('warns before leaving with unsaved changes', async () => {
    const router = open({}, '/settings/target-weight')
    const back = () => fireEvent.click(screen.getByRole('button', { name: '← Back' }))
    fireEvent.change(screen.getByLabelText('Target weight (kg)'), { target: { value: '65' } })
    back()
    fireEvent.click(await screen.findByRole('button', { name: 'Keep editing' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(router.state.location.pathname).toBe('/settings/target-weight')
    back()
    fireEvent.click(await screen.findByRole('button', { name: 'Leave without saving' }))
    await screen.findByRole('switch')
    expect(router.state.location.pathname).toBe('/settings')
    expect(puts).not.toHaveBeenCalled()
  })
})
