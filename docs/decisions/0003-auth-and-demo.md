# 0003: One owner account, cookie sessions, and a read-only demo account

- Status: accepted; the single owner account is superseded by [0004](0004-seeded-players-and-leaderboard.md)
- Date: 2026-12-23

## Context

The app holds one person's health data on the public internet. Recruiters should still be able to try it.

## Decision

- **One owner, no sign-up.** `npm run owner:create` creates the owner, or resets the password and signs out every device. There is no registration endpoint.
- **Passwords:** Argon2id through `@node-rs/argon2`, at least 12 characters. A login for an unknown user still runs a hash, so timing does not reveal which usernames exist.
- **Sessions:** a random 256-bit token in an `HttpOnly`, `SameSite=Strict` cookie with an expiry (30 days for the owner, 2 hours for the demo). In production it is `Secure` and uses the `__Host-` prefix. The database stores only the SHA-256 of the token.
- **CSRF:** `SameSite=Strict`, plus every request with a body must be `application/json`, which a cross-site form cannot send without a CORS preflight that the API never grants.
- **Rate limits:** five failed logins in 15 minutes lock that address and that username until the window ends. Demo sessions are limited to 20 an hour per address. The counters live in the database.
- **Same origin:** the frontend calls `/api` on its own domain. Locally the Vite proxy forwards it; on Vercel a rewrite does. The cookie therefore never crosses domains and no CORS is configured.
- **Demo:** a separate `demo` account with fictional data and a fixed date (Tue 12 Jan 2027). It has no password; `POST /api/auth/demo` starts a session for it. Middleware refuses every non-GET request from a demo session with 403, and every query is scoped to the session's account, so the demo can neither see nor change the owner's data.

## Consequences

- The username lock lets someone who knows the username keep the owner out for 15 minutes at a time. That is accepted for a single-user app; a second factor or per-device trust would remove it.
- Behind Vercel, `req.ip` comes from `X-Forwarded-For` (`TRUST_PROXY=true`). How Vercel fills it when one Vercel project rewrites to another has not been verified yet, so the per-address limit may see a Vercel address rather than the client's. The per-username limit does not depend on it.
- Passwords travel only over HTTPS: Vercel redirects plain HTTP and sends HSTS, and the server refuses an unencrypted database URL in production. Changing a password in Settings needs the current one, and signs out every other device.
