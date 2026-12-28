/**
 * Placeholders shaped like each screen's first view, so the handoff to real content moves nothing. Sizes
 * follow the real layout: the same paddings, gaps, radii and line heights.
 */
import { Bone } from './motion/Handoff'

const Title = ({ dark = false }: { dark?: boolean }) => <Bone dark={dark} className="h-10 w-3/4 rounded-lg" />
const Line = ({ w = 'w-full', dark = false }: { w?: string; dark?: boolean }) => (
  <Bone dark={dark} className={`h-4 rounded ${w}`} />
)

export function TodaySkeleton() {
  return (
    <>
      <Bone className="aspect-video w-full" />
      <div className="flex flex-col gap-4 px-5 pt-4 pb-6">
        <div className="flex flex-col gap-2">
          <Bone className="h-6 w-2/3 rounded-lg" />
          <Bone className="h-3 w-full rounded-full" />
        </div>
        <Bone className="h-[340px] w-full rounded-[20px]" />
        <div className="grid grid-cols-7 gap-1.5">
          {Array.from({ length: 7 }, (_, i) => (
            <Bone key={i} className="h-[38px] rounded-xl" />
          ))}
        </div>
      </div>
    </>
  )
}

export function CampaignSkeleton() {
  return (
    <div className="flex flex-col gap-4 px-5 pt-6 pb-8">
      <div className="flex flex-col gap-2">
        <Title />
        <Line w="w-5/6" />
      </div>
      {[260, 84, 84, 84].map((h, i) => (
        <Bone key={i} className="w-full rounded-[20px]" height={h} />
      ))}
    </div>
  )
}

export function ProgressSkeleton() {
  return (
    <div className="flex flex-col gap-4 px-5 pt-6 pb-8">
      <div className="flex flex-col gap-2">
        <Title />
        <Line w="w-5/6" />
      </div>
      <Bone className="aspect-[350/214] w-full rounded-2xl" />
      <Bone className="h-[360px] w-full rounded-[20px]" />
    </div>
  )
}

export function ListSkeleton({ rows, rowHeight }: { rows: number; rowHeight: number }) {
  return (
    <div className="flex flex-col gap-4 px-5 pt-2 pb-8">
      <Title />
      {Array.from({ length: rows }, (_, i) => (
        <Bone key={i} className="w-full rounded-[20px]" height={rowHeight} />
      ))}
    </div>
  )
}

export function SettingsSkeleton() {
  return (
    <div className="flex flex-col gap-5 px-5 pt-6 pb-8">
      <Title />
      {[84, 82, 196, 139, 139, 139].map((h, i) => (
        <Bone key={i} className="w-full rounded-[20px]" height={h} />
      ))}
    </div>
  )
}

/** A settings page with one form. */
export function FormSkeleton() {
  return (
    <div className="flex flex-col gap-4 px-5 pt-2 pb-8">
      <Title />
      <Bone className="h-[76px] w-full rounded-xl" />
      <Bone className="h-12 w-full rounded-2xl" />
    </div>
  )
}

/** Session screens: the title block and the first cards, under the top bar. */
export function SessionSkeleton() {
  return (
    <div className="flex flex-col gap-4 px-5 pt-2 pb-8">
      <div className="flex flex-col gap-2">
        <Title />
        <Line />
        <Line w="w-1/2" />
      </div>
      <Bone className="h-[200px] w-full rounded-[20px]" />
      <Bone className="h-[200px] w-full rounded-[20px]" />
    </div>
  )
}

export function BossSkeleton() {
  return (
    <div className="flex flex-col gap-4 px-5 pt-2 pb-8">
      <Bone dark className="h-11 w-4/5 rounded-lg" />
      <Line dark />
      <Line dark w="w-1/2" />
      <Bone dark className="mt-4 h-[240px] w-full rounded-[20px]" />
    </div>
  )
}

export function CheckInSkeleton() {
  return (
    <div className="flex flex-col gap-4 px-5 pt-2 pb-8">
      <Title />
      <Line w="w-1/3" />
      <div className="grid grid-cols-3 gap-2">
        {[0, 1, 2].map((i) => (
          <Bone key={i} className="h-[76px] rounded-2xl" />
        ))}
      </div>
      <Bone className="h-[180px] w-full rounded-[20px]" />
    </div>
  )
}

export function BaselineSkeleton() {
  return (
    <div className="flex flex-col gap-4 px-5 pt-2 pb-8">
      <Title />
      <Line />
      <Line w="w-2/3" />
      <Bone className="h-[76px] w-full rounded-xl" />
      <div className="grid grid-cols-2 gap-3">
        {[0, 1, 2, 3].map((i) => (
          <Bone key={i} className="h-[76px] rounded-xl" />
        ))}
      </div>
    </div>
  )
}
