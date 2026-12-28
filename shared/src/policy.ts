/**
 * The cookie and data policy's version and the retention periods it quotes. The backend enforces these
 * same numbers, so the policy cannot drift from what the server does. Change POLICY_VERSION whenever the
 * policy's meaning changes: every account is asked to accept the new version at its next sign-in.
 */
export const POLICY_VERSION = '2026-12-29'

export const RETENTION = {
  ownerSessionDays: 30,
  demoSessionHours: 2,
  /** Failed sign-ins are counted per address and per username for this long. */
  loginWindowMinutes: 15,
  /** Demo sign-ins are counted per address for this long. */
  demoWindowMinutes: 60,
} as const

/** Checked by the server; the password form shows the same number. */
export const MIN_PASSWORD_LENGTH = 12

export type ConsentDecision = 'accepted' | 'declined'
