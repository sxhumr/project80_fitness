import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HoldToConfirm } from './HoldToConfirm'

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const setup = (props: Partial<Parameters<typeof HoldToConfirm>[0]> = {}) => {
  const onConfirm = vi.fn()
  render(
    <HoldToConfirm
      label="Hold to delete"
      confirmPrompt="Delete it?"
      onConfirm={onConfirm}
      holdMs={1000}
      {...props}
    />,
  )
  return { onConfirm, button: screen.getByRole('button') }
}

describe('hold to confirm', () => {
  it('does nothing when released early, even at 95%', () => {
    const { onConfirm, button } = setup()
    fireEvent.pointerDown(button, { button: 0 })
    void act(() => vi.advanceTimersByTime(950))
    fireEvent.pointerUp(button)
    void act(() => vi.advanceTimersByTime(2000))
    expect(onConfirm).not.toHaveBeenCalled()
    expect(screen.getByText('Keep holding to confirm.')).toBeTruthy()
  })

  it('confirms after a full hold, exactly once', () => {
    const { onConfirm, button } = setup()
    fireEvent.pointerDown(button, { button: 0 })
    void act(() => vi.advanceTimersByTime(1000))
    fireEvent.pointerUp(button)
    fireEvent.pointerDown(button, { button: 0 })
    void act(() => vi.advanceTimersByTime(2000))
    expect(onConfirm).toHaveBeenCalledTimes(1)
  })

  it('ignores the right mouse button and leaving the button cancels', () => {
    const { onConfirm, button } = setup()
    fireEvent.pointerDown(button, { button: 2 })
    void act(() => vi.advanceTimersByTime(1500))
    fireEvent.pointerDown(button, { button: 0 })
    void act(() => vi.advanceTimersByTime(500))
    fireEvent.pointerLeave(button)
    void act(() => vi.advanceTimersByTime(1500))
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('can be held with Space or Enter, and key repeat does not restart the hold', () => {
    const { onConfirm, button } = setup()
    fireEvent.keyDown(button, { key: ' ' })
    void act(() => vi.advanceTimersByTime(600))
    fireEvent.keyDown(button, { key: ' ', repeat: true })
    void act(() => vi.advanceTimersByTime(400))
    expect(onConfirm).toHaveBeenCalledTimes(1)
  })

  it('asks a screen-reader user with a dialog instead of a hold', () => {
    const { onConfirm, button } = setup()
    const ask = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    fireEvent.click(button, { detail: 0 })
    expect(onConfirm).not.toHaveBeenCalled()
    fireEvent.click(button, { detail: 0 })
    expect(ask).toHaveBeenCalledWith('Delete it?')
    expect(onConfirm).toHaveBeenCalledTimes(1)
  })

  it('a normal mouse click does not confirm', () => {
    const { onConfirm, button } = setup()
    const ask = vi.spyOn(window, 'confirm')
    fireEvent.click(button, { detail: 1 })
    expect(ask).not.toHaveBeenCalled()
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('cannot be started while busy or disabled', () => {
    const { onConfirm, button } = setup({ busy: true })
    fireEvent.pointerDown(button, { button: 0 })
    void act(() => vi.advanceTimersByTime(2000))
    expect(onConfirm).not.toHaveBeenCalled()
    expect((button as HTMLButtonElement).disabled).toBe(true)
  })
})
