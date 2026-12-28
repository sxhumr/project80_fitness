import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import type { NotificationItem } from '@project80/shared'
import { useMarkRead, useNotifications } from '../api/queries'
import { useReadOnly } from '../auth/RequireAuth'
import { InvitationButtons } from '../components/InvitationButtons'
import { Handoff } from '../components/motion/Handoff'
import { ListSkeleton } from '../components/skeletons'
import { Empty, H1, Page, TopBar } from '../components/ui'

const WHEN = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
})

function message(n: NotificationItem): string {
  const workout = n.workout ?? 'Workout'
  switch (n.type) {
    case 'invitation':
      return `${n.name} has invited you to be their accountability partner`
    case 'invitation-accepted':
      return `${n.name} is now your accountability partner`
    case 'invitation-declined':
      return `${n.name} can't be your accountability partner right now`
    case 'excuses-to-review':
      return `${n.name} checked in for week ${n.week ?? ''} and would like your review`
    case 'second-look':
      return `${n.name} asked for one more look. ${workout}.`
    case 'excuse-approved':
      return `${workout}: ${n.name} approved your reason`
    case 'excuse-declined':
      return `${workout}: ${n.name} said not this time. R100 goes in the pot.`
    case 'excuse-unreviewed':
      return `${workout}: not reviewed, so nothing goes in the pot`
  }
}

function target(n: NotificationItem): { to: string; label: string } | null {
  if (n.type === 'excuses-to-review' || n.type === 'second-look') return { to: '/reviews', label: 'Review' }
  if (n.type.startsWith('excuse-') && n.week) return { to: `/check-in/${n.week}`, label: 'See the check-in' }
  return null
}

export function Notifications() {
  const q = useNotifications(5000)
  return (
    <Page>
      <TopBar back="/" />
      <Handoff
        data={q.data}
        error={q.error}
        onRetry={() => void q.refetch()}
        skeleton={<ListSkeleton rows={4} rowHeight={88} />}
        label="notifications"
      >
        {(d) => <List items={d.items} />}
      </Handoff>
    </Page>
  )
}

function List({ items }: { items: NotificationItem[] }) {
  const readOnly = useReadOnly()
  const { mutate: markRead } = useMarkRead()
  // Opening the list marks everything in it as read, but what was new stays marked until you leave.
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set())
  const unread = items.filter((n) => !n.read).map((n) => n.id)
  if (unread.some((id) => !fresh.has(id))) setFresh(new Set([...fresh, ...unread]))

  const unreadKey = unread.join(',')
  useEffect(() => {
    if (unreadKey !== '' && !readOnly) markRead(unreadKey.split(','))
  }, [unreadKey, readOnly, markRead])

  return (
    <div className="flex flex-col gap-4 px-5 pt-2 pb-8">
      <H1>Notifications</H1>
      {items.length === 0 ? (
        <Empty title="All quiet">Invitations and reviews show up here.</Empty>
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map((n) => {
            const link = target(n)
            const isNew = fresh.has(n.id)
            return (
              <li
                key={n.id}
                className={`rounded-2xl border-2 p-4 ${isNew ? 'border-jacaranda bg-lilac' : 'border-line bg-white'}`}
              >
                <p className="text-[16px] font-semibold wrap-anywhere">
                  {isNew && <span className="sr-only">New: </span>}
                  {message(n)}
                </p>
                <p className="mt-0.5 text-[14px] text-muted">
                  <time dateTime={n.createdAt}>{WHEN.format(new Date(n.createdAt))}</time>
                </p>
                {n.invitationId && <InvitationButtons id={n.invitationId} name={n.name} />}
                {link && (
                  <Link
                    to={link.to}
                    className="mt-1 inline-flex min-h-12 items-center font-semibold text-jacaranda underline"
                  >
                    {link.label}
                  </Link>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
