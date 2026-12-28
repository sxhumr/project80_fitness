import { createBrowserRouter } from 'react-router'
import { RequireAuth } from './auth/RequireAuth'
import { Adventure } from './screens/Adventure'
import { Badges } from './screens/Badges'
import { Baseline } from './screens/Baseline'
import { Boss } from './screens/Boss'
import { Campaign } from './screens/Campaign'
import { CheckIn } from './screens/CheckIn'
import { Done } from './screens/Done'
import { HomeWorkout } from './screens/HomeWorkout'
import { Import } from './screens/Import'
import { Login } from './screens/Login'
import { Notifications } from './screens/Notifications'
import { NotFound } from './screens/NotFound'
import { Privacy } from './screens/Privacy'
import { Progress } from './screens/Progress'
import { Reviews } from './screens/Reviews'
import { Run } from './screens/Run'
import { Settings } from './screens/Settings'
import { BackupSettings } from './screens/settings/BackupSettings'
import { DisplayNameSettings } from './screens/settings/DisplayNameSettings'
import { PartnerSettings } from './screens/settings/PartnerSettings'
import { PasswordSettings } from './screens/settings/PasswordSettings'
import { TargetWeightSettings } from './screens/settings/TargetWeightSettings'
import { TimeZoneSettings } from './screens/settings/TimeZoneSettings'
import { Strength } from './screens/Strength'
import { Today } from './screens/Today'

export const router = createBrowserRouter([
  { path: '/login', element: <Login /> },
  { path: '/privacy', element: <Privacy /> },
  {
    element: <RequireAuth />,
    children: [
      { path: '/', element: <Today /> },
      { path: '/baseline', element: <Baseline /> },
      { path: '/run/:id', element: <Run /> },
      { path: '/strength/:id', element: <Strength /> },
      { path: '/home/:id', element: <HomeWorkout /> },
      { path: '/adventure/:id', element: <Adventure /> },
      { path: '/boss/:week', element: <Boss /> },
      { path: '/done/:id', element: <Done /> },
      { path: '/campaign', element: <Campaign /> },
      { path: '/badges', element: <Badges /> },
      { path: '/check-in/:week', element: <CheckIn /> },
      { path: '/progress', element: <Progress /> },
      { path: '/notifications', element: <Notifications /> },
      { path: '/reviews', element: <Reviews /> },
      { path: '/settings', element: <Settings /> },
      { path: '/settings/partner', element: <PartnerSettings /> },
      { path: '/settings/profile', element: <DisplayNameSettings /> },
      { path: '/settings/target-weight', element: <TargetWeightSettings /> },
      { path: '/settings/time-zone', element: <TimeZoneSettings /> },
      { path: '/settings/baseline', element: <Baseline inSettings /> },
      { path: '/settings/backup', element: <BackupSettings /> },
      { path: '/settings/privacy', element: <Privacy back="/settings" /> },
      { path: '/settings/password', element: <PasswordSettings /> },
      { path: '/import', element: <Import /> },
    ],
  },
  // A showcase of the shared motion components. Development builds only: the import below is dropped from
  // production bundles, so the page never ships.
  ...(import.meta.env.DEV
    ? [
        {
          path: '/dev/motion',
          lazy: () => import('./dev/MotionDemo').then((m) => ({ Component: m.MotionDemo })),
        },
      ]
    : []),
  { path: '*', element: <NotFound /> },
])
