import { ButtonLink, H1, Page } from '../components/ui'

export function NotFound() {
  return (
    <Page className="justify-center gap-4 p-5">
      <H1>Off the map</H1>
      <p className="text-[17px] text-muted">There is no screen at this address.</p>
      <ButtonLink to="/">Back to today</ButtonLink>
    </Page>
  )
}
