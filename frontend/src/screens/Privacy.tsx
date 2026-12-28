import type { ReactNode } from 'react'
import { POLICY_VERSION, RETENTION } from '@project80/shared'
import { H1, H2, Page, TopBar } from '../components/ui'

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <H2>{title}</H2>
      <div className="flex flex-col gap-2 text-[16px] leading-relaxed">{children}</div>
    </section>
  )
}

const VERSION_DATE = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
}).format(new Date(`${POLICY_VERSION}T00:00:00Z`))

/** The cookie and data policy. Public, so it can be read before signing in. */
export function Privacy({ back = '/' }: { back?: string }) {
  return (
    <Page>
      <TopBar back={back} />
      <article className="flex flex-col gap-6 px-5 pt-2 pb-10">
        <div>
          <H1>Cookie and data policy</H1>
          <p className="mt-2 text-[15px] text-muted">Version of {VERSION_DATE}</p>
        </div>

        <p className="text-[17px]">
          Project 80 is a private fitness app for a small group of players, with a public, read-only demo.
          Accounts are created by the person who runs it; there is no public sign-up. This page lists
          everything it stores, where, and for how long.
        </p>

        <Section title="Cookies">
          <p>
            The app sets one cookie, <code>__Host-p80_session</code>, which keeps you signed in. Your browser
            sends it only to this site, scripts on the page cannot read it, and it travels only over HTTPS. It
            expires after {RETENTION.ownerSessionDays} days for players and {RETENTION.demoSessionHours} hours
            for the demo, or as soon as you sign out.
          </p>
          <p>
            This cookie is essential: the app cannot work without it. That is why declining the policy signs
            you out. There are no analytics, advertising or tracking cookies.
          </p>
        </Section>

        <Section title="Storage on your device">
          <p>
            While a run is in progress, the run timer keeps its state in your browser's local storage, so a
            reload or a locked phone does not lose your place. It is removed when you finish or discard the
            run.
          </p>
        </Section>

        <Section title="What the app stores about you">
          <ul className="list-disc pl-5">
            <li>
              Your username, and your password as an Argon2id hash. The password itself is never stored.
            </li>
            <li>
              A record of each signed-in device. It holds a hash of the cookie, never the cookie itself.
            </li>
            <li>
              Your campaign: sessions, sets and reps, runs, walks, weight, waist, baseline, boss attempts and
              weekly check-ins.
            </li>
            <li>
              Your accountability partners, invitations and notifications, and the reasons, notes and review
              decisions for missed workouts.
            </li>
            <li>Your settings: target weight and time zone.</li>
            <li>Your display name, if you have one, and whether you appear on the leaderboard.</li>
            <li>Your answers to this policy, with the version and the date.</li>
          </ul>
          <p>
            Your measurements live only in the database. They are not part of the app's code or its public
            GitHub repository, which uses fictional numbers for its demo, tests and screenshots.
          </p>
        </Section>

        <Section title="Demo visitors">
          <p>
            The demo shows a fictional player. It is read-only: the server refuses every change, so nothing
            you do there is saved. A demo visit creates a sign-in record for {RETENTION.demoSessionHours}{' '}
            hours and, if you accept this policy, your answer. Both are deleted after the visit expires.
          </p>
        </Section>

        <Section title="Sign-in protection">
          <p>
            To stop password guessing, failed sign-ins are counted per IP address and per username for{' '}
            {RETENTION.loginWindowMinutes} minutes, and demo visits per IP address for{' '}
            {RETENTION.demoWindowMinutes} minutes. Older counters are deleted.
          </p>
        </Section>

        <Section title="Where it is kept">
          <ul className="list-disc pl-5">
            <li>The database runs on Turso, in AWS's Frankfurt region.</li>
            <li>
              The app is hosted on Vercel, and its server runs in Frankfurt. Vercel keeps standard request
              logs, such as IP address, page and time, under its own privacy policy.
            </li>
            <li>
              The app's fonts come from Google Fonts, so Google sees your IP address when your browser loads
              them.
            </li>
          </ul>
        </Section>

        <Section title="Who can see it">
          <p>
            Your training data is shown only to you, after signing in. The person who runs the app can also
            reach the database it is stored in.
          </p>
          <p>
            <b>The leaderboard is off until you turn it on in Settings.</b> While it is on, your display name,
            status (such as Warrior) and XP are visible to other signed-in users. Your username, weight,
            measurements and workouts are never shown. Turn it off at any time and you disappear from it. Demo
            visitors see fictional players only.
          </p>
          <p>
            <b>An accountability partner is someone you invite and who accepts.</b> From then on, they see
            your display name and, for each workout you miss, the workout, its date, your reason and your
            note. That can include that you were ill or injured, so share only what you are happy for them to
            read. They never see your weight, measurements or other workouts. People you invite see your
            display name even if you are not on the leaderboard. Either of you can end it at any time in
            Settings.
          </p>
          <p>Nothing is sold, and nothing is sent to analytics or advertising services.</p>
        </Section>

        <Section title="Your control">
          <ul className="list-disc pl-5">
            <li>Download all your data as a JSON file at any time: Settings, then Backup and restore.</li>
            <li>Change or delete measurements, and undo any session, walk, boss attempt or check-in.</li>
            <li>End a partnership, or cancel an invitation, in Settings.</li>
            <li>Join or leave the leaderboard, or change your display name, in Settings.</li>
            <li>Signing out ends the session and removes its record.</li>
          </ul>
        </Section>

        <Section title="Changes">
          <p>
            When this policy changes, its version date changes too, and you are asked to accept the new
            version at your next sign-in.
          </p>
        </Section>
      </article>
    </Page>
  )
}
