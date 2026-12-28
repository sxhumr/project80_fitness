import type { PartnerLink, PartnersData } from '@project80/shared'
import { errorMessage } from '../../api/client'
import { useCancelInvitation, useEndPartnership, usePartners } from '../../api/queries'
import { useReadOnly } from '../../auth/RequireAuth'
import { InvitationButtons } from '../../components/InvitationButtons'
import { Handoff } from '../../components/motion/Handoff'
import { HoldToConfirm } from '../../components/motion/HoldToConfirm'
import { FormSkeleton } from '../../components/skeletons'
import { Button, ButtonLink, Card, H1, H2, Page, Status, TopBar } from '../../components/ui'

export function PartnerSettings() {
  const q = usePartners()
  return (
    <Page>
      <TopBar back="/settings" />
      <Handoff
        data={q.data}
        error={q.error}
        onRetry={() => void q.refetch()}
        skeleton={<FormSkeleton />}
        label="accountability partner"
      >
        {(d) => <View d={d} />}
      </Handoff>
    </Page>
  )
}

function View({ d }: { d: PartnersData }) {
  const readOnly = useReadOnly()
  const cancel = useCancelInvitation()
  return (
    <div className="flex flex-col gap-4 px-5 pt-2 pb-8">
      <H1>Accountability partner</H1>
      <p className="text-[16px] text-muted">
        Your partner reviews the reasons for your missed workouts. They see the workout, date, reason and
        note, and nothing else.
      </p>
      {d.invitations.map((i) => (
        <Card key={i.id}>
          <p className="font-semibold wrap-anywhere">
            {i.name} has invited you to be their accountability partner
          </p>
          <InvitationButtons id={i.id} name={i.name} />
        </Card>
      ))}
      <H2>Reviews my workouts</H2>
      {d.partner ? (
        <Person link={d.partner} />
      ) : d.invited ? (
        <Card>
          <p className="font-semibold wrap-anywhere">Invitation sent to {d.invited.name}</p>
          <Button
            variant="ghost"
            className="mt-3 w-full"
            disabled={readOnly}
            busy={cancel.isPending}
            onClick={() => d.invited && cancel.mutate(d.invited.id)}
          >
            Cancel invitation
          </Button>
          {cancel.error && <Status kind="error">{errorMessage(cancel.error)}</Status>}
        </Card>
      ) : (
        <Card>
          <p className="text-[16px]">Nobody yet. Invite someone from the leaderboard.</p>
          <ButtonLink to="/?view=leaderboard" variant="ghost" className="mt-3 w-full">
            Open the leaderboard
          </ButtonLink>
        </Card>
      )}
      {d.reviewing.length > 0 && <H2>I review</H2>}
      {d.reviewing.map((r) => (
        <Person key={r.id} link={r} />
      ))}
    </div>
  )
}

function Person({ link }: { link: PartnerLink }) {
  const readOnly = useReadOnly()
  const end = useEndPartnership()
  return (
    <Card>
      <p className="mb-3 font-display text-[22px] font-bold wrap-anywhere">{link.name}</p>
      <HoldToConfirm
        label="Hold to end partnership"
        accessibleLabel={`End partnership with ${link.name}`}
        confirmPrompt={`End your partnership with ${link.name}? Excuses still waiting close at R0.`}
        disabled={readOnly}
        busy={end.isPending}
        onConfirm={() => end.mutate(link.id)}
      />
      <p className="mt-2 text-[14px] text-muted">Excuses still waiting close at R0.</p>
      {end.error && <Status kind="error">{errorMessage(end.error)}</Status>}
    </Card>
  )
}
