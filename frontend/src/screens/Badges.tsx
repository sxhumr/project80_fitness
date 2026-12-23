import { Handoff } from '../components/motion/Handoff'
import { ListSkeleton } from '../components/skeletons'
import type { BadgesData, BadgeStatus } from '@project80/shared'
import { useBadges } from '../api/queries'
import { H1, Page, TopBar } from '../components/ui'
import { formatLong } from '../lib/format'

export function Badges() {
  const q = useBadges()
  return (
    <Page>
      <TopBar />
      <Handoff
        data={q.data}
        error={q.error}
        onRetry={() => void q.refetch()}
        skeleton={<ListSkeleton rows={7} rowHeight={86} />}
        label="badges"
      >
        {(d) => <BadgeList data={d} />}
      </Handoff>
    </Page>
  )
}

function BadgeList({ data }: { data: BadgesData }) {
  return (
    <div className="flex flex-col gap-4 px-5 pt-2 pb-8">
      <H1>
        {data.badges.filter((b) => b.earned).length} of {data.badges.length} badges earned
      </H1>
      <ul className="flex flex-col gap-3">
        {data.badges.map((b) => (
          <Badge key={b.id} b={b} />
        ))}
      </ul>
    </div>
  )
}

function Badge({ b }: { b: BadgeStatus }) {
  const stat = b.earned
    ? b.earnedOn
      ? `Earned ${formatLong(b.earnedOn)}`
      : 'Earned'
    : b.progress
      ? `${b.progress.current} of ${b.progress.target}`
      : 'Not yet'
  return (
    <li
      className={`flex items-center gap-4 rounded-[20px] p-4 ${b.earned ? 'bg-ink text-white' : 'border border-line bg-white'}`}
    >
      <svg aria-hidden="true" width="48" height="54" viewBox="0 0 60 66" className="shrink-0">
        <path
          d="M30 2 L56 12 V34 C56 50 44 60 30 64 C16 60 4 50 4 34 V12Z"
          fill={b.earned ? '#FFC233' : '#ECE7FA'}
        />
        <path
          d="M30 14 L36 28 L50 28 L39 37 L43 51 L30 42 L17 51 L21 37 L10 28 L24 28Z"
          fill={b.earned ? '#1F1645' : '#E2DCF3'}
        />
      </svg>
      <div className="min-w-0 flex-1">
        <h2 className="font-display text-[22px] leading-tight font-bold">{b.name}</h2>
        <p className={`text-[14px] ${b.earned ? 'text-[#ddd6f6]' : 'text-muted'}`}>{b.rule}</p>
        <p className={`mt-0.5 text-[14px] font-semibold ${b.earned ? 'text-gold' : 'text-jacaranda'}`}>
          {stat}
        </p>
      </div>
    </li>
  )
}
