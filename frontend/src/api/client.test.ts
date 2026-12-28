import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, api } from './client'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

/** Replaces the timer with one the test controls, and records the limit that was asked for. */
function controlledTimeout() {
  const controller = new AbortController()
  const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(controller.signal)
  return { controller, timeout }
}
const aborted = (signal: AbortSignal) =>
  new Promise<never>((_resolve, reject) => {
    signal.addEventListener('abort', () => {
      reject(new DOMException('Timed out', 'TimeoutError'))
    })
  })

describe('request time limit', () => {
  it('ends a stalled read after 10 seconds with a message to try again', async () => {
    const { controller, timeout } = controlledTimeout()
    vi.stubGlobal('fetch', (_url: string, init: { signal: AbortSignal }) => aborted(init.signal))
    const result = api('/state').catch((err: unknown) => err)
    controller.abort()
    const err = await result
    expect(err).toBeInstanceOf(ApiError)
    expect(err).toMatchObject({ status: 0, code: 'timeout' })
    expect(timeout).toHaveBeenCalledWith(10_000)
  })

  it('also ends an answer that stops halfway', async () => {
    const { controller } = controlledTimeout()
    vi.stubGlobal('fetch', (_url: string, init: { signal: AbortSignal }) =>
      Promise.resolve({ ok: true, status: 200, json: () => aborted(init.signal) }),
    )
    const result = api('/state').catch((err: unknown) => err)
    await Promise.resolve()
    controller.abort()
    expect(await result).toMatchObject({ code: 'timeout' })
  })

  it('gives saves longer, and still reports a lost connection as one', async () => {
    const { timeout } = controlledTimeout()
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')))
    await expect(api('/settings', 'PUT', {})).rejects.toMatchObject({ code: 'network' })
    expect(timeout).toHaveBeenCalledWith(30_000)
  })
})
