import type { ApiError as ApiErrorBody } from '@project80/shared'

/** An error the API returned, or a network failure (status 0). */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly issues: { path: string; message: string }[] = [],
  ) {
    super(message)
  }
}

function isErrorBody(body: unknown): body is ApiErrorBody {
  return typeof body === 'object' && body !== null && 'error' in body
}

type Method = 'GET' | 'POST' | 'PUT' | 'DELETE'

/** The only way the app talks to the backend: same-origin requests to /api, with the session cookie. */
export async function api<T>(path: string, method: Method = 'GET', body?: unknown): Promise<T> {
  let res: Response
  try {
    res = await fetch(`/api${path}`, {
      method,
      credentials: 'same-origin',
      headers: {
        Accept: 'application/json',
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError(0, 'network', 'Could not reach the server. Check your connection and try again.')
  }
  if (res.status === 204) return undefined as T
  const data: unknown = await res.json().catch(() => null)
  if (!res.ok) {
    if (isErrorBody(data))
      throw new ApiError(res.status, data.error.code, data.error.message, data.error.issues)
    throw new ApiError(res.status, 'unknown', `The server answered ${res.status}`)
  }
  return data as T
}

/** A readable message for any error, with the first field problem when there is one. */
export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    const issue = err.issues[0]
    return issue ? `${err.message}: ${issue.path ? `${issue.path} ` : ''}${issue.message}` : err.message
  }
  return 'Something went wrong. Try again.'
}
