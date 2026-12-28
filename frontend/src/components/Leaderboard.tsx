import { useState } from 'react'
import { Link } from 'react-router'
import type { LeaderboardRow } from '@project80/shared'
import { errorMessage } from '../api/client'
import {
  useCancelInvitation,
  useInvite,
  useLeaderboard,
  useMe,
  useNotifications,
  usePartners,
} from '../api/queries'
import { positions } from '../lib/positions'
import { ConfirmDialog } from './ConfirmDialog'
import { CountBadge } from './CountBadge'
import { Bone, Handoff } from './motion/Handoff'
import { Empty, H2, Status } from './ui'

export function Leaderboard() {
  const q = useLeaderboard()
  const me = useMe().data
  const partners = usePartners().data
  const [inviting, setInviting] = useState<string | null>(null)
  // One invitation or partner at a time, so the icons only show while there is room for one.
  const canInvite = !me?.readOnly && partners?.partner === null && partners.invited === null
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <H2>Leaderboard</H2>
        <Bell />
      </div>
      {partners?.invited && <Invited {...partners.invited} />}
      <Handoff
        data={q.data}
        error={q.error}
        onRetry={() => void q.refetch()}
        skeleton={<RowsSkeleton />}
        label="leaderboard"
      >
        {(rows) => (
          <Rows
            rows={rows}
            myName={me?.showOnLeaderboard ? me.displayName : null}
            partnerName={partners?.partner?.name ?? null}
            onInvite={canInvite ? setInviting : null}
          />
        )}
      </Handoff>
      {q.data && q.isError && <Status kind="error">Could not refresh. Trying again.</Status>}
      {me && !me.showOnLeaderboard && (
        <p className="text-[15px] text-muted">
          You are not on the leaderboard.{' '}
          <Link to="/settings" className="font-semibold text-jacaranda underline">
            Join in Settings
          </Link>
        </p>
      )}
      {inviting !== null && <InviteDialog name={inviting} onClose={() => setInviting(null)} />}
    </section>
  )
}

function Bell() {
  const unread = useNotifications(5000).data?.unread ?? 0
  return (
    <Link
      to="/notifications"
      className="pressable relative flex h-12 w-12 items-center justify-center rounded-full text-jacaranda"
    >
      <span className="sr-only">Notifications</span>
      <svg
        aria-hidden="true"
        width="26"
        height="26"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M6 9a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7M10 20a2 2 0 0 0 4 0" />
      </svg>
      <CountBadge count={unread} className="top-1 right-0.5" />
    </Link>
  )
}

function Invited({ id, name }: { id: string; name: string }) {
  const cancel = useCancelInvitation()
  return (
    <div role="status" className="rounded-2xl bg-lilac py-1 pr-2 pl-4">
      <div className="flex min-h-12 items-center justify-between gap-2">
        <span className="min-w-0 text-[15px] wrap-anywhere">
          <b>Invitation sent</b> to {name}
        </span>
        <button
          type="button"
          disabled={cancel.isPending}
          onClick={() => cancel.mutate(id)}
          className="min-h-12 shrink-0 px-2 font-semibold text-jacaranda underline disabled:opacity-50"
        >
          Cancel <span className="sr-only">invitation to {name}</span>
        </button>
      </div>
      {cancel.error && <Status kind="error">{errorMessage(cancel.error)}</Status>}
    </div>
  )
}

function InviteDialog({ name, onClose }: { name: string; onClose: () => void }) {
  const invite = useInvite()
  return (
    <ConfirmDialog
      title={`Invite ${name}?`}
      confirmLabel="Send invitation"
      busy={invite.isPending}
      error={invite.error}
      onConfirm={() => invite.mutate(name, { onSuccess: onClose })}
      onClose={onClose}
    >
      <p>
        If they accept, they review your missed workouts. They will see your display name and each missed
        workout's date, reason and note, and nothing else.
      </p>
    </ConfirmDialog>
  )
}

function Rows({
  rows,
  myName,
  partnerName,
  onInvite,
}: {
  rows: LeaderboardRow[]
  myName: string | null
  partnerName: string | null
  /** Null while there is no room for another invitation. */
  onInvite: ((name: string) => void) | null
}) {
  if (rows.length === 0) return <Empty title="Nobody here yet">Players choose to appear in Settings.</Empty>
  const places = positions(rows)
  return (
    // Names are unique, so they key the rows. Scroll anchoring is off: it would follow a row that moves.
    <ol className="flex flex-col gap-2 [overflow-anchor:none]" aria-label="Players by XP">
      {rows.map((row, i) => {
        const mine = row.name === myName
        return (
          <li
            key={row.name}
            aria-current={mine || undefined}
            className={`flex h-16 items-center gap-3 rounded-2xl border-2 px-3 ${
              mine ? 'border-jacaranda bg-lilac' : 'border-line bg-white'
            }`}
          >
            <span className="w-8 shrink-0 text-center font-display text-[24px] font-extrabold">
              <span className="sr-only">Position </span>
              {places[i]}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[17px] leading-tight font-bold">{row.name}</span>
              <span className="block truncate text-[14px] text-muted">
                {row.status}
                {row.name === partnerName && ', your partner'}
              </span>
            </span>
            <span className="shrink-0 font-semibold tabular-nums">{row.xp} XP</span>
            {onInvite && !mine && (
              <button
                type="button"
                aria-label={`Invite ${row.name} to be your accountability partner`}
                onClick={() => onInvite(row.name)}
                className="pressable -mr-2 flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-jacaranda"
              >
                <svg
                  aria-hidden="true"
                  width="24"
                  height="24"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <circle cx="9" cy="8" r="4" />
                  <path d="M2 21a7 7 0 0 1 14 0M19 8v6M16 11h6" />
                </svg>
              </button>
            )}
          </li>
        )
      })}
    </ol>
  )
}

function RowsSkeleton() {
  return (
    <div className="flex flex-col gap-2">
      {Array.from({ length: 5 }, (_, i) => (
        <Bone key={i} className="h-16 w-full rounded-2xl" />
      ))}
    </div>
  )
}
