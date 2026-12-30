import { useNavigate } from 'react-router'
import type { Me, Settings as SettingsValues } from '@project80/shared'
import { errorMessage } from '../api/client'
import { useGameState, useLogout, useMe, usePartners, useSaveProfile, useSettings } from '../api/queries'
import { Handoff } from '../components/motion/Handoff'
import { SettingsAction, SettingsGroup, SettingsLink, SettingsSwitch } from '../components/SettingsList'
import { SettingsSkeleton } from '../components/skeletons'
import { Card, H1, Page, Status } from '../components/ui'
import { kg } from '../lib/format'

/** The list of settings. Each topic with a form has its own page under /settings. */
export function Settings() {
  const q = useSettings()
  const me = useMe().data
  return (
    <Page nav>
      <Handoff
        data={q.data && me ? { settings: q.data, me } : undefined}
        error={q.error}
        onRetry={() => void q.refetch()}
        skeleton={<SettingsSkeleton />}
        label="settings"
      >
        {(d) => <View {...d} />}
      </Handoff>
    </Page>
  )
}

function View({ settings, me }: { settings: SettingsValues; me: Me }) {
  const game = useGameState().data
  const logout = useLogout()
  const navigate = useNavigate()
  return (
    <div className="flex flex-col gap-5 px-5 pt-6 pb-8">
      <H1>Settings</H1>
      <Card dark>
        <p className="truncate font-display text-[26px] leading-tight font-bold">
          {me.displayName ?? 'No display name yet'}
        </p>
        <p className="mt-1 truncate text-[15px] text-[#cfc4f5]">Signed in as {me.username}</p>
      </Card>

      <SettingsGroup title="Profile">
        <SettingsLink
          to="/settings/profile"
          icon={
            <>
              <circle cx="12" cy="8" r="4" />
              <path d="M4 21a8 8 0 0 1 16 0" />
            </>
          }
          label="Display name"
          value={me.displayName ?? 'Not set'}
        />
      </SettingsGroup>

      <SettingsGroup title="Campaign">
        <SettingsLink
          to="/settings/target-weight"
          icon={
            <>
              <circle cx="12" cy="12" r="9" />
              <circle cx="12" cy="12" r="4" />
            </>
          }
          label="Target weight"
          value={settings.targetWeight === null ? 'Not set' : kg(settings.targetWeight)}
        />
        <SettingsLink
          to="/settings/time-zone"
          icon={
            <>
              <circle cx="12" cy="12" r="9" />
              <path d="M12 7v5l3 2" />
            </>
          }
          label="Time zone"
          value={settings.timeZone}
        />
        {game?.campaign.plan !== 'yoga' && (
          <SettingsLink
            to="/settings/baseline"
            icon={<path d="M5 21V4l13 4-13 5" />}
            label="Baseline"
            value={game && (game.baselineSaved ? 'Saved' : 'Not saved')}
          />
        )}
      </SettingsGroup>

      <LeaderboardSwitch me={me} />

      <SettingsGroup title="Data">
        <SettingsLink
          to="/settings/backup"
          icon={<path d="M12 3v12m-5-5 5 5 5-5M4 20h16" />}
          label="Backup and restore"
        />
        <SettingsLink
          to="/settings/privacy"
          icon={<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6Z" />}
          label="Cookie and data policy"
        />
      </SettingsGroup>

      <SettingsGroup title="Account">
        {!me.readOnly && (
          <SettingsLink
            to="/settings/password"
            icon={
              <>
                <rect x="5" y="11" width="14" height="10" rx="2" />
                <path d="M8 11V7a4 4 0 0 1 8 0v4" />
              </>
            }
            label="Password"
          />
        )}
        <SettingsAction
          icon={<path d="M9 4H5v16h4M15 8l4 4-4 4M19 12H9" />}
          label="Sign out"
          busy={logout.isPending}
          onClick={() => logout.mutate(undefined, { onSettled: () => void navigate('/login') })}
        />
      </SettingsGroup>
    </div>
  )
}

function LeaderboardSwitch({ me }: { me: Me }) {
  const save = useSaveProfile()
  const navigate = useNavigate()
  const partners = usePartners().data
  // Shows the choice at once. If saving fails, this falls back to what the server still has.
  const shown = save.isPending ? save.variables.showOnLeaderboard : me.showOnLeaderboard

  const change = (next: boolean) => {
    if (save.isPending) return
    if (next && me.displayName === null) {
      void navigate('/settings/profile', { state: { nameNeeded: true } })
      return
    }
    save.mutate({ displayName: me.displayName, showOnLeaderboard: next })
  }

  return (
    <div className="flex flex-col gap-1.5">
      <SettingsGroup title="Social">
        <SettingsSwitch
          icon={<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0ZM7 6H4c0 3 1 5 3 5M17 6h3c0 3-1 5-3 5" />}
          label="Show me on the leaderboard"
          checked={shown}
          disabled={me.readOnly}
          onChange={change}
        />
        <SettingsLink
          to="/settings/partner"
          icon={
            <>
              <circle cx="9" cy="8" r="4" />
              <path d="M2 21a7 7 0 0 1 14 0M16 4a4 4 0 0 1 0 8M18 15a7 7 0 0 1 4 6" />
            </>
          }
          label="Partner"
          value={partners && (partners.partner?.name ?? (partners.invited ? 'Invitation sent' : 'None'))}
        />
      </SettingsGroup>
      <p className="px-1 text-[14px] text-muted">
        Other signed-in users then see your display name, status and XP, and nothing else.
      </p>
      {save.error && (
        <Status kind="error">
          Not saved, so this is still {me.showOnLeaderboard ? 'on' : 'off'}. {errorMessage(save.error)}
        </Status>
      )}
    </div>
  )
}
