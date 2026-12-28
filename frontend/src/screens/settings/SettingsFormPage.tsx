import type { ReactNode } from 'react'
import type { Settings } from '@project80/shared'
import { useSettings } from '../../api/queries'
import { Handoff } from '../../components/motion/Handoff'
import { FormSkeleton } from '../../components/skeletons'
import { H1, Page, TopBar } from '../../components/ui'

/** The frame of a settings page with a form for one of the campaign settings. */
export function SettingsFormPage({
  title,
  children,
}: {
  title: string
  children: (settings: Settings) => ReactNode
}) {
  const q = useSettings()
  return (
    <Page>
      <TopBar back="/settings" />
      <Handoff
        data={q.data}
        error={q.error}
        onRetry={() => void q.refetch()}
        skeleton={<FormSkeleton />}
        label={title.toLowerCase()}
      >
        {(settings) => (
          <div className="flex flex-col gap-4 px-5 pt-2 pb-8">
            <H1>{title}</H1>
            {children(settings)}
          </div>
        )}
      </Handoff>
    </Page>
  )
}
