# Secure authentication implementation notes

## Required behavior

- Sign in/up with email + password, Google, or Facebook.
- Passwords remain BCrypt hashes; provider accounts must be linked by verified provider subject, not by an unverified email claim.
- Access credentials are opaque, server-managed sessions delivered only in HttpOnly cookies. Do not put access or refresh credentials in localStorage.
- Idle timeout: 30 minutes, measured by backend activity timestamps (not a browser-only timer). Each authenticated request updates last activity; once idle expiry is reached the session is revoked and the API returns 401.
- A random browser identity cookie identifies one browser profile. An active browser identity can be bound to only one account. A second account login in that same profile must be rejected with a clear message; separate browser profiles remain separate.
- Logout revokes the server session and clears cookies. Password reset, account blocking, and admin session revocation should revoke sessions too.
- Cookie settings in production: Secure, HttpOnly, SameSite=Lax (or Strict where compatible), Path=/, no Domain; use __Host- cookie names. Since cookies are ambient credentials, enable CSRF protection for state-changing requests and validate Origin/Referer.
- OAuth callback state must be one-time, short-lived, bound to the initiating browser, and compared in constant time. Verify Google ID tokens against Google's signing keys/audience and Facebook access tokens through Meta's token-debugging endpoint; never trust client-submitted profile JSON.

## Database

Apply `database/migrations/2026-11-07-auth-sessions.sql` before deploying a backend that reads/writes `dbo.auth_sessions`. The table stores only hashes of session and browser secrets. A filtered unique index enforces one active account session per browser identity.

## OAuth provider configuration

Create OAuth apps in Google Cloud Console and Meta for Developers. Register the exact backend callback URLs for each environment, then configure these server-side environment variables (never commit real secrets):

- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`
- `FACEBOOK_APP_ID`
- `FACEBOOK_APP_SECRET`
- `AUTH_COOKIE_SECURE=true` in production
- `AUTH_IDLE_TIMEOUT_SECONDS=1800`

Use separate development and production OAuth applications. Do not enable social sign-in until the callback URLs, client IDs, secrets, and allowed frontend origins are configured.

## Important rollout note

The current application still issues stateless JWTs and stores them in `localStorage`; `AuthController.logout()` does not revoke credentials. Merely adding the table or setting a 30-minute frontend timer would not secure existing endpoints. The session table must be integrated into login, refresh, logout, and the authentication filter before the behavior above can be considered active. Existing clients should be migrated together; do not deploy a half-migrated frontend/backend pair.
