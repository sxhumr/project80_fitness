import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { PillTabs } from './PillTabs'

afterEach(cleanup)

const OPTIONS = [
  { value: 'easy', label: 'Easy' },
  { value: 'right', label: 'About right' },
  { value: 'hard', label: 'Too hard' },
] as const

function Harness({ start = null }: { start?: 'easy' | 'right' | 'hard' | null }) {
  const [value, setValue] = useState<'easy' | 'right' | 'hard' | null>(start)
  return <PillTabs label="How did the week feel?" options={OPTIONS} value={value} onChange={setValue} />
}

const pressed = () => screen.getAllByRole('button').map((b) => b.getAttribute('aria-pressed'))

describe('pill tabs', () => {
  it('is a named group of toggle buttons, with exactly one pressed', () => {
    render(<Harness start="easy" />)
    expect(screen.getByRole('group', { name: 'How did the week feel?' })).toBeTruthy()
    expect(pressed()).toEqual(['true', 'false', 'false'])
    fireEvent.click(screen.getByRole('button', { name: 'Too hard' }))
    fireEvent.click(screen.getByRole('button', { name: 'About right' }))
    expect(pressed()).toEqual(['false', 'true', 'false'])
  })

  it('starts with nothing chosen and the pill hidden', () => {
    const { container } = render(<Harness />)
    expect(pressed()).toEqual(['false', 'false', 'false'])
    const pill = container.querySelector('span[aria-hidden="true"]') as HTMLElement
    expect(pill.style.opacity).toBe('0')
    fireEvent.click(screen.getByRole('button', { name: 'Easy' }))
    expect(pill.style.opacity).toBe('1')
  })
})
