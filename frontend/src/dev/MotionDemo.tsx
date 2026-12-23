import { useState } from 'react'
import { useReducedMotion } from 'motion/react'
import { Handoff } from '../components/motion/Handoff'
import { HoldToConfirm } from '../components/motion/HoldToConfirm'
import { PillTabs } from '../components/motion/PillTabs'
import { SessionSkeleton } from '../components/skeletons'
import { Button, Card, H1, H2, Page } from '../components/ui'

/**
 * Development-only showcase of the shared motion components, one at a time, away from real data.
 * Registered in App.tsx only when import.meta.env.DEV, so production builds never include it.
 */
export function MotionDemo() {
  const reduced = useReducedMotion()
  return (
    <Page>
      <div className="flex flex-col gap-5 px-5 pt-6 pb-10">
        <div>
          <H1>Motion</H1>
          <p className="mt-1 text-[15px] text-muted">
            Reduced motion is {reduced ? 'on' : 'off'}. Change it in your system settings to compare.
          </p>
        </div>
        <PillDemo />
        <HoldDemo />
        <HandoffDemo />
      </div>
    </Page>
  )
}

const PERIODS = [
  { value: 'day', label: 'Day' },
  { value: 'week', label: 'Week' },
  { value: 'campaign', label: 'Campaign' },
] as const

function PillDemo() {
  const [value, setValue] = useState<(typeof PERIODS)[number]['value']>('day')
  return (
    <Card>
      <H2>Tab pill glide</H2>
      <p className="mb-3 text-[15px] text-muted">
        Tap a far option, then another mid-glide: it redirects without a jump.
      </p>
      <PillTabs label="Period" options={PERIODS} value={value} onChange={setValue} />
    </Card>
  )
}

function HoldDemo() {
  const [count, setCount] = useState(0)
  const [key, setKey] = useState(0)
  return (
    <Card>
      <H2>Hold to confirm</H2>
      <p className="mb-3 text-[15px] text-muted">
        Confirmed {count} time{count === 1 ? '' : 's'}. Release early to see it drain.
      </p>
      <HoldToConfirm
        key={key}
        label="Hold to delete"
        confirmPrompt="Delete the demo item?"
        onConfirm={() => setCount((c) => c + 1)}
      />
      <Button variant="ghost" className="mt-2 w-full" onClick={() => setKey((k) => k + 1)}>
        Reset
      </Button>
    </Card>
  )
}

function HandoffDemo() {
  const [data, setData] = useState<string | undefined>('Loaded')
  const reload = (ms: number) => {
    setData(undefined)
    window.setTimeout(() => setData(`Loaded after ${ms} ms`), ms)
  }
  return (
    <Card>
      <H2>Skeleton handoff</H2>
      <p className="mb-3 text-[15px] text-muted">
        A fast reply shows no skeleton; a slow one hands off without moving.
      </p>
      <div className="mb-3 flex gap-2">
        <Button variant="ghost" className="flex-1" onClick={() => reload(100)}>
          Fast (100 ms)
        </Button>
        <Button variant="ghost" className="flex-1" onClick={() => reload(1500)}>
          Slow (1.5 s)
        </Button>
      </div>
      <div className="overflow-hidden rounded-2xl border border-line">
        <Handoff
          data={data}
          error={null}
          onRetry={() => reload(100)}
          skeleton={<SessionSkeleton />}
          label="the demo"
        >
          {(d) => (
            <div className="flex flex-col gap-4 px-5 pt-2 pb-8">
              <H1>Strength A</H1>
              <p className="text-[15px] text-muted">{d}. Any day this week counts.</p>
              <div className="h-[200px] rounded-[20px] bg-lilac" />
              <div className="h-[200px] rounded-[20px] bg-lilac" />
            </div>
          )}
        </Handoff>
      </div>
    </Card>
  )
}
