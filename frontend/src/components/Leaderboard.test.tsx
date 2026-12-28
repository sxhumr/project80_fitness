import { QueryClient, QueryClientProvider, focusManager } from '@tanstack/react-query'
import { act, cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { LeaderboardRow } from '@project80/shared'
import { keys } from '../api/queries'
import { positions } from '../lib/positions'
import { Leaderboard } from './Leaderboard'

let rows: LeaderboardRow[]
let status: number
const fetched = vi.fn()

beforeEach(() => {
  vi.useFakeTimers()
  rows = []
  status = 200
  fetched.mockClear()
  vi.stubGlobal('fetch', (url: string) => {
    fetched(url)
    const body = status === 200 ? rows : { error: { code: 'bad', message: 'Broken' } }
    return Promise.resolve(new Response(JSON.stringify(body), { status }))
  })
})
afterEach(() => {
  cleanup()
  focusManager.setFocused(undefined)
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

async function open(showOnLeaderboard = true) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(keys.me, { displayName: 'Ann', showOnLeaderboard })
  const view = render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <Leaderboard />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  await wait(10)
  return view
}

const row = (name: string, xp: number): LeaderboardRow => ({ name, status: 'Rookie', xp })

describe('leaderboard', () => {
  it('gives equal XP the same position', () => {
    expect(positions([{ xp: 50 }, { xp: 50 }, { xp: 20 }])).toEqual([1, 1, 3])
  })

  it('highlights only your own row', async () => {
    rows = [row('Ben', 50), row('Ann', 20)]
    await open()
    const items = screen.getAllByRole('listitem')
    expect(items.map((li) => li.getAttribute('aria-current'))).toEqual([null, 'true'])
  })

  it('shows the empty and error states', async () => {
    await open(false)
    expect(screen.getByText('Nobody here yet')).toBeTruthy()
    expect(screen.getByText('Join in Settings')).toBeTruthy()
    cleanup()
    status = 400
    await open()
    expect(screen.getByRole('alert').textContent).toContain('Broken')
  })

  it('polls every 5 seconds while visible, pauses while hidden, and stops when closed', async () => {
    rows = [row('Ann', 20), row('Ben', 0)]
    const view = await open()
    const ben = screen.getByText('Ben').closest('li')
    expect(fetched).toHaveBeenCalledTimes(1)

    rows = [row('Ben', 45), row('Ann', 20)]
    await wait(5000)
    expect(fetched).toHaveBeenCalledTimes(2)
    // The same element moved: rows are not rebuilt, so they do not flicker.
    expect(screen.getAllByRole('listitem')[0]).toBe(ben)

    act(() => focusManager.setFocused(false))
    await wait(20_000)
    expect(fetched).toHaveBeenCalledTimes(2)
    act(() => focusManager.setFocused(true))
    await wait(10)
    expect(fetched).toHaveBeenCalledTimes(3)

    view.unmount()
    await wait(20_000)
    expect(fetched).toHaveBeenCalledTimes(3)
  })

  it('keeps the rows when a refresh fails', async () => {
    rows = [row('Ann', 20)]
    await open()
    status = 400
    await wait(5010)
    expect(screen.getByText('Ann')).toBeTruthy()
    expect(screen.getByText('Could not refresh. Trying again.')).toBeTruthy()
  })
})
