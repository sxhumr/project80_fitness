import { MISS_REASONS, type ReviewItem } from '@project80/shared'
import { errorMessage } from '../api/client'
import { useDecideReview, useReviews } from '../api/queries'
import { useReadOnly } from '../auth/RequireAuth'
import { Handoff } from '../components/motion/Handoff'
import { ListSkeleton } from '../components/skeletons'
import { Button, Card, Empty, H1, Page, Status, TopBar } from '../components/ui'
import { formatLong } from '../lib/format'

/** Missed workouts waiting for this person's review, as someone's accountability partner. */
export function Reviews() {
  const q = useReviews()
  return (
    <Page>
      <TopBar back="/notifications" />
      <Handoff
        data={q.data}
        error={q.error}
        onRetry={() => void q.refetch()}
        skeleton={<ListSkeleton rows={2} rowHeight={220} />}
        label="reviews"
      >
        {(items) => (
          <div className="flex flex-col gap-4 px-5 pt-2 pb-8">
            <H1>Reviews</H1>
            {items.length === 0 ? (
              <Empty title="Nothing to review">You are all caught up.</Empty>
            ) : (
              <>
                <p className="text-[16px] text-muted">
                  You know them best. Approving costs nothing; “Not this time” puts R100 in their pot.
                </p>
                {items.map((item) => (
                  <Review key={`${item.id}:${item.round}`} item={item} />
                ))}
              </>
            )}
          </div>
        )}
      </Handoff>
    </Page>
  )
}

function Review({ item }: { item: ReviewItem }) {
  const readOnly = useReadOnly()
  const decide = useDecideReview()
  const { id, round } = item
  const subject = `${item.name}'s ${item.workout} on ${formatLong(item.date)}`
  return (
    <Card>
      <p className="text-[15px] font-semibold text-muted wrap-anywhere">{item.name}</p>
      <h2 className="font-display text-[26px] leading-tight font-bold">{item.workout}</h2>
      <p className="text-[15px] text-muted">{formatLong(item.date)}</p>
      <p className="mt-3 text-[17px] font-semibold">{MISS_REASONS[item.reason].label}</p>
      {item.note && <p className="mt-1 text-[16px] wrap-anywhere">“{item.note}”</p>}
      {round === 2 && (
        <p className="mt-3 text-[15px] text-jacaranda">
          {item.name} asked for one more look. This answer is final.
        </p>
      )}
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Button
          className="px-3"
          aria-label={`Approve ${subject}`}
          disabled={readOnly || decide.isPending}
          onClick={() => decide.mutate({ id, round, decision: 'approved' })}
        >
          Approve
        </Button>
        <Button
          variant="ghost"
          className="px-3"
          aria-label={`Not this time: ${subject}`}
          disabled={readOnly || decide.isPending}
          onClick={() => decide.mutate({ id, round, decision: 'declined' })}
        >
          Not this time
        </Button>
      </div>
      {decide.error && <Status kind="error">{errorMessage(decide.error)}</Status>}
    </Card>
  )
}
