import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { Link, RouterProvider, createMemoryRouter, useNavigate } from 'react-router'
import { afterEach, describe, expect, it } from 'vitest'
import { TopBar } from '../components/ui'
import { useOpenSections } from './useOpenSections'

afterEach(() => {
  cleanup()
  sessionStorage.clear()
})

function Campaign() {
  return (
    <div>
      <h1>Campaign</h1>
      <Link to="/strength/w1-strengthA">Open workout</Link>
    </div>
  )
}

function Workout() {
  const navigate = useNavigate()
  return (
    <div>
      <TopBar back="/" backLabel="Close" />
      <h1>Workout</h1>
      {/* What saving does: show the XP screen in place of the workout. */}
      <button type="button" onClick={() => void navigate('/done/w1-strengthA', { replace: true })}>
        Save
      </button>
    </div>
  )
}

function Done() {
  return (
    <div>
      <TopBar back="/" backLabel="Continue" />
      <h1>Done</h1>
    </div>
  )
}

const routes = [
  { path: '/', element: <h1>Today</h1> },
  { path: '/campaign', element: <Campaign /> },
  { path: '/strength/:id', element: <Workout /> },
  { path: '/done/:id', element: <Done /> },
]

const heading = () => screen.getByRole('heading', { level: 1 }).textContent

describe('back navigation', () => {
  it('returns to Campaign, not Today, from a workout opened there', async () => {
    const router = createMemoryRouter(routes, { initialEntries: ['/campaign'] })
    render(<RouterProvider router={router} />)
    fireEvent.click(screen.getByText('Open workout'))
    expect(heading()).toBe('Workout')
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: '← Close' }))
      await Promise.resolve()
    })
    expect(heading()).toBe('Campaign')
  })

  it('goes to the fallback when the page was opened directly', async () => {
    const router = createMemoryRouter(routes, { initialEntries: ['/strength/w1-strengthA'] })
    render(<RouterProvider router={router} />)
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: '← Close' }))
      await Promise.resolve()
    })
    expect(heading()).toBe('Today')
  })

  it('skips the finished workout: Continue on the XP screen returns to where it was opened', async () => {
    const router = createMemoryRouter(routes, { initialEntries: ['/campaign'] })
    render(<RouterProvider router={router} />)
    fireEvent.click(screen.getByText('Open workout'))
    await act(async () => {
      fireEvent.click(screen.getByText('Save'))
      await Promise.resolve()
    })
    expect(heading()).toBe('Done')
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: '← Continue' }))
      await Promise.resolve()
    })
    expect(heading()).toBe('Campaign')
  })
})

describe('open sections', () => {
  function Sections() {
    const s = useOpenSections<number>('test-open', [3])
    return (
      <div>
        {[1, 2, 3].map((w) => (
          <button key={w} type="button" aria-expanded={s.isOpen(w)} onClick={() => s.toggle(w)}>
            Week {w}
          </button>
        ))}
      </div>
    )
  }
  const expanded = () => screen.getAllByRole('button').map((b) => b.getAttribute('aria-expanded'))

  it('opens the default first, then keeps what the user opened when they come back', () => {
    const first = render(<Sections />)
    expect(expanded()).toEqual(['false', 'false', 'true'])
    fireEvent.click(screen.getByText('Week 1'))
    first.unmount()
    render(<Sections />)
    expect(expanded()).toEqual(['true', 'false', 'true'])
  })
})
