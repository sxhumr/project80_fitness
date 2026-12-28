import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { RouterProvider, createMemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { PasswordForm } from './PasswordForm'

const sent = vi.fn()
beforeEach(() => {
  sent.mockClear()
  vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
    sent(url, init.method, init.body)
    return Promise.resolve(new Response(JSON.stringify({ username: 'ann' }), { status: 200 }))
  })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider
        router={createMemoryRouter([{ path: '/', element: <PasswordForm username="ann" /> }])}
      />
    </QueryClientProvider>,
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const fill = (current: string, next: string, repeat: string) => {
  fireEvent.change(screen.getByLabelText('Current password'), { target: { value: current } })
  fireEvent.change(screen.getByLabelText('New password'), { target: { value: next } })
  fireEvent.change(screen.getByLabelText('Repeat new password'), { target: { value: repeat } })
  fireEvent.click(screen.getByRole('button', { name: 'Change password' }))
}

it('does not send a short password or a mistyped one', () => {
  fill('old password', 'short', 'short')
  expect(screen.getByRole('alert').textContent).toContain('at least 12')
  fill('old password', 'long enough password', 'long enough passwrod')
  expect(screen.getByRole('alert').textContent).toContain('do not match')
  expect(sent).not.toHaveBeenCalled()
})

it('sends the change in the request body and clears the fields', async () => {
  fill('old password', 'long enough password', 'long enough password')
  expect(await screen.findByText('Password changed.')).toBeTruthy()
  expect(sent).toHaveBeenCalledExactlyOnceWith(
    '/api/auth/password',
    'PUT',
    JSON.stringify({ currentPassword: 'old password', newPassword: 'long enough password' }),
  )
  expect(screen.getByLabelText<HTMLInputElement>('New password').value).toBe('')
})
