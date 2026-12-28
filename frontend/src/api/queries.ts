import { queryOptions, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import type {
  Backup,
  BadgesData,
  BaselineRequest,
  BossAttempt,
  BossDetail,
  BossResult,
  ChangePasswordRequest,
  CheckInPreview,
  CheckInRequest,
  CheckInResponse,
  ConsentRequest,
  ConsentResponse,
  GameState,
  ImportApplyRequest,
  ImportPreview,
  ImportRequest,
  ImportResult,
  LogSessionRequest,
  LeaderboardRow,
  Me,
  NotificationsData,
  PartnersData,
  ProfileRequest,
  ProgressData,
  RestoreResult,
  ReviewDecisionRequest,
  ReviewItem,
  SessionDetail,
  Settings,
  Week,
  XpChange,
} from '@project80/shared'
import { ApiError, api } from './client'

export const keys = {
  me: ['me'] as const,
  state: ['state'] as const,
  session: (id: string) => ['session', id] as const,
  boss: (week: Week) => ['boss', week] as const,
  checkIn: (week: Week) => ['check-in', week] as const,
  progress: ['progress'] as const,
  badges: ['badges'] as const,
  settings: ['settings'] as const,
  leaderboard: ['leaderboard'] as const,
  partners: ['partners'] as const,
  reviews: ['reviews'] as const,
  notifications: ['notifications'] as const,
}

/** After any write the server recalculates XP, rank and badges, so every game view is refetched. */
const refreshGame = (qc: QueryClient) => qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'me' })

export function useMe() {
  return useQuery({
    queryKey: keys.me,
    queryFn: async () => {
      try {
        return await api<Me>('/auth/me')
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) return null
        throw err
      }
    },
    staleTime: Infinity,
  })
}

function useSignIn(path: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: object) => api<Me>(path, 'POST', body),
    onSuccess: (me) => {
      qc.removeQueries({ predicate: (q) => q.queryKey[0] !== 'me' })
      qc.setQueryData(keys.me, me)
    },
  })
}
export const useLogin = () => useSignIn('/auth/login')
export const useStartDemo = () => useSignIn('/auth/demo')

/** Records the answer to the cookie and data policy. A decline ends the session on the server. */
export function useConsent() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: ConsentRequest) => api<ConsentResponse>('/auth/consent', 'POST', body),
    onSuccess: (res) => {
      if (res.signedOut) {
        qc.clear()
        qc.setQueryData(keys.me, null)
      } else {
        qc.setQueryData<Me | null>(keys.me, (me) =>
          me ? { ...me, consent: { ...me.consent, required: false } } : me,
        )
      }
    },
  })
}

export function useLogout() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => api<undefined>('/auth/logout', 'POST', {}),
    onSettled: () => {
      qc.clear()
      qc.setQueryData(keys.me, null)
    },
  })
}

export const gameStateOptions = queryOptions({
  queryKey: keys.state,
  queryFn: () => api<GameState>('/state'),
})
export const useGameState = () => useQuery(gameStateOptions)
export const useSession = (id: string) =>
  useQuery({ queryKey: keys.session(id), queryFn: () => api<SessionDetail>(`/sessions/${id}`) })
export const useBoss = (week: Week) =>
  useQuery({ queryKey: keys.boss(week), queryFn: () => api<BossDetail>(`/bosses/${week}`) })
export const useCheckIn = (week: Week) =>
  useQuery({ queryKey: keys.checkIn(week), queryFn: () => api<CheckInPreview>(`/check-ins/${week}`) })
export const useProgress = () =>
  useQuery({ queryKey: keys.progress, queryFn: () => api<ProgressData>('/progress') })
export const useBadges = () => useQuery({ queryKey: keys.badges, queryFn: () => api<BadgesData>('/badges') })
export const useSettings = () =>
  useQuery({ queryKey: keys.settings, queryFn: () => api<Settings>('/settings') })

/**
 * Everyone's XP changes on the server, so this asks again every 5 seconds. React Query pauses that while the
 * browser tab is hidden and stops it when the leaderboard closes. The old rows stay up during a refresh.
 */
export const useLeaderboard = () =>
  useQuery({
    queryKey: keys.leaderboard,
    queryFn: () => api<LeaderboardRow[]>('/leaderboard'),
    staleTime: 0,
    refetchInterval: 5000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: 'always',
  })

/** Every other device is signed out; this one receives a new session cookie with the answer. */
export function useChangePassword() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: ChangePasswordRequest) => api<Me>('/auth/password', 'PUT', body),
    onSuccess: (me) => qc.setQueryData(keys.me, me),
  })
}

/**
 * Asks again while the screen is open and the tab is visible, and when the person comes back to the app.
 * Several components read the same answer, so one that appears just after it arrived does not ask again.
 */
const polled = (every: number) =>
  ({ staleTime: 4000, refetchInterval: every, refetchOnWindowFocus: 'always' }) as const

export const usePartners = () =>
  useQuery({ queryKey: keys.partners, queryFn: () => api<PartnersData>('/partners'), ...polled(5000) })
export const useReviews = () =>
  useQuery({ queryKey: keys.reviews, queryFn: () => api<ReviewItem[]>('/reviews'), ...polled(5000) })
export const useNotifications = (every: number) =>
  useQuery({
    queryKey: keys.notifications,
    queryFn: () => api<NotificationsData>('/notifications'),
    ...polled(every),
  })

/** The unread count for badges. News can mean a partner changed the pot or XP, so it refreshes the game. */
export function useUnreadCount(every: number): number {
  const qc = useQueryClient()
  const { data } = useNotifications(every)
  const latest = data?.items[0]?.id
  const seen = useRef(latest)
  useEffect(() => {
    if (latest !== undefined && seen.current !== undefined && latest !== seen.current)
      void qc.invalidateQueries({
        predicate: (q) => !['me', 'notifications'].includes(String(q.queryKey[0])),
      })
    seen.current = latest ?? seen.current
  }, [latest, qc])
  return data?.unread ?? 0
}

export function useMarkRead() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (ids: string[]) => api<undefined>('/notifications/read', 'POST', { ids }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.notifications }),
  })
}

/** Saves the display name and leaderboard choice, which are part of who is signed in. */
export function useSaveProfile() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: ProfileRequest) => api<Me>('/profile', 'PUT', body),
    onSuccess: (me) => {
      qc.setQueryData(keys.me, me)
      return qc.invalidateQueries({ queryKey: keys.leaderboard })
    },
  })
}

/** A write that refreshes every game view when it succeeds. */
function useGameMutation<TVars, TResult>(fn: (vars: TVars) => Promise<TResult>) {
  const qc = useQueryClient()
  return useMutation({ mutationFn: fn, onSuccess: () => refreshGame(qc) })
}

export const useLogSession = (id: string) =>
  useGameMutation((body: LogSessionRequest) => api<XpChange>(`/sessions/${id}/log`, 'PUT', body))
export const useUndoLog = () =>
  useGameMutation((id: string) => api<XpChange>(`/sessions/${id}/log`, 'DELETE'))
export const useSaveBaseline = () =>
  useGameMutation((body: BaselineRequest) => api<XpChange>('/baseline', 'PUT', body))
export const useSaveBody = () =>
  useGameMutation((v: { type: 'weight' | 'waist'; date: string; value: number }) =>
    api<XpChange>(`/body/${v.type}/${v.date}`, 'PUT', { value: v.value }),
  )
export const useDeleteBody = () =>
  useGameMutation((v: { type: 'weight' | 'waist'; date: string }) =>
    api<XpChange>(`/body/${v.type}/${v.date}`, 'DELETE'),
  )
export const useSaveWalk = () =>
  useGameMutation((v: { date: string; minutes: number }) =>
    api<XpChange>(`/walks/${v.date}`, 'PUT', { minutes: v.minutes }),
  )
export const useDeleteWalk = () =>
  useGameMutation((date: string) => api<XpChange>(`/walks/${date}`, 'DELETE'))
export const useFightBoss = (week: Week) =>
  useGameMutation((v: { date: string; attempt: BossAttempt }) =>
    api<BossResult>(`/bosses/${week}`, 'POST', v),
  )
export const useUndoBoss = (week: Week) => useGameMutation(() => api<XpChange>(`/bosses/${week}`, 'DELETE'))
export const useSubmitCheckIn = (week: Week) =>
  useGameMutation((body: CheckInRequest) => api<CheckInResponse>(`/check-ins/${week}`, 'POST', body))
export const useUndoCheckIn = (week: Week) =>
  useGameMutation(() => api<XpChange>(`/check-ins/${week}`, 'DELETE'))
export const useSaveSettings = () =>
  useGameMutation((body: Settings) => api<Settings>('/settings', 'PUT', body))
export const useRestore = () =>
  useGameMutation((backup: unknown) => api<RestoreResult>('/restore', 'POST', backup))
export const fetchBackup = () => api<Backup>('/backup')

/** Asks the server what an import would do. It writes nothing, so it does not refresh the game views. */
export const useImportPreview = () =>
  useMutation({ mutationFn: (body: ImportRequest) => api<ImportPreview>('/import/preview', 'POST', body) })
export const useImportApply = () =>
  useGameMutation((body: ImportApplyRequest) => api<ImportResult>('/import/apply', 'POST', body))

export const useInvite = () =>
  useGameMutation((name: string) => api<undefined>('/partners/invitations', 'POST', { name }))
export const useAnswerInvitation = () =>
  useGameMutation((v: { id: string; answer: 'accept' | 'decline' }) =>
    api<undefined>(`/partners/invitations/${v.id}/${v.answer}`, 'POST', {}),
  )
export const useCancelInvitation = () =>
  useGameMutation((id: string) => api<undefined>(`/partners/invitations/${id}/cancel`, 'POST', {}))
export const useEndPartnership = () =>
  useGameMutation((id: string) => api<undefined>(`/partners/${id}/end`, 'POST', {}))
export const useDecideReview = () =>
  useGameMutation(({ id, ...body }: ReviewDecisionRequest & { id: string }) =>
    api<undefined>(`/reviews/${id}/decision`, 'POST', body),
  )
export const useAskAgain = () =>
  useGameMutation((id: string) => api<undefined>(`/reviews/${id}/second-look`, 'POST', {}))
