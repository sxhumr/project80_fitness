import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Handoff } from './Handoff'

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const view = (data: string | undefined, error: unknown = null, onRetry = vi.fn()) => (
  <Handoff data={data} error={error} onRetry={onRetry} skeleton={<p>skeleton</p>} label="things">
    {(d) => <p>content: {d}</p>}
  </Handoff>
)

describe('skeleton handoff', () => {
  it('shows no skeleton when data arrives quickly', () => {
    const { rerender } = render(view(undefined))
    void act(() => vi.advanceTimersByTime(100))
    expect(screen.queryByText('skeleton')).toBeNull()
    expect(screen.getByRole('status', { name: 'Loading things' }).getAttribute('aria-busy')).toBe('true')
    rerender(view('ready'))
    expect(screen.getByText('content: ready')).toBeTruthy()
    void act(() => vi.advanceTimersByTime(500))
    expect(screen.queryByText('skeleton')).toBeNull()
  })

  it('shows the skeleton after the delay, then hands off to the content in the same place', () => {
    const { rerender, container } = render(view(undefined))
    void act(() => vi.advanceTimersByTime(200))
    expect(screen.getByText('skeleton')).toBeTruthy()
    rerender(view('ready'))
    // Both layers share one grid cell during the handoff.
    expect(screen.getByText('content: ready')).toBeTruthy()
    const layers = container.querySelectorAll('.grid > div')
    expect(layers).toHaveLength(2)
    void act(() => vi.advanceTimersByTime(400))
    expect(screen.queryByText('skeleton')).toBeNull()
    expect(screen.getByText('content: ready')).toBeTruthy()
  })

  it('renders cached data at once, with no skeleton', () => {
    render(view('cached'))
    expect(screen.getByText('content: cached')).toBeTruthy()
    expect(screen.queryByText('skeleton')).toBeNull()
  })

  it('shows the error with a retry when loading fails', () => {
    const onRetry = vi.fn()
    render(view(undefined, new Error('offline'), onRetry))
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(onRetry).toHaveBeenCalledOnce()
  })
})
