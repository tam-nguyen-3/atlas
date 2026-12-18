# Architecture - Minerva Atlas

## Layers
React never talks directly to PostgreSQL.

```
UI
 ↓
API client
 ↓
HTTP API
 ↓
service/domain logic
 ↓
repository/database
```

## Tech stack
| Area | Choice |
|---|---|
| Frontend | React, Vite, TypeScript |
| Routing | TanStack Router, with search params validated by Zod |
| Server state | TanStack Query |
| UI and forms | Tailwind, shadcn/ui, React Hook Form |
| Backend | Fastify, Node, TypeScript, `fastify-type-provider-zod` |
| API style | REST + JSON |
| Validation | Zod, with schemas shared by frontend and API |
| Database | PostgreSQL, Drizzle ORM, `drizzle-kit` migrations |
| Auth | Better Auth with email and password and its Drizzle adapter; sessions stored in Postgres |
| Search | Postgres full-text search with a `tsvector` column and GIN index, queried with `websearch_to_tsquery` |
| Places | Places API (New) autocomplete (`AutocompleteSuggestion`), loaded through `@vis.gl/react-google-maps` (`useMapsLibrary`), with an inline cmdk combobox |
| Testing | Vitest, Playwright, and a real Postgres for tests |
| Lint and format | ESLint with `typescript-eslint`, and Prettier |
| CI | GitHub Actions runs lint, formatting, type checks, Vitest, build, and Playwright with Postgres as a service container |

TypeScript is pinned to `~6.0`. Check the [typescript-eslint compatibility matrix](https://typescript-eslint.io/users/dependency-versions/#typescript) before upgrading.

## Repository structure
pnpm workspace:

- `apps/web`
- `apps/api`
- `packages/shared`

## Authentication
- The MVP uses email and password through Better Auth.
- Allow only `minerva.edu` and `uni.minerva.edu` addresses, enforced on the server with an exact, case-insensitive match on the email domain.
- The MVP sends no email, so it doesn't verify addresses or offer self-serve password reset. The domain check alone doesn't prove someone owns the address.
- Rate limit sign-up and sign-in to three attempts per client IP and route in ten seconds, using Better Auth's database-backed limiter in every environment. Other auth routes use 100 attempts per ten seconds. Drizzle migrations create `rate_limits`. Better Auth handles atomic consumption and opportunistic expiry cleanup.
- The Fastify bridge overwrites `x-atlas-client-ip` with the connection IP. Better Auth trusts only that header. Fastify proxy trust is disabled; Phase 8 must configure and verify the actual Vercel/Render proxy chain before enabling client-IP forwarding. Do not enable unrestricted proxy trust or accept arbitrary forwarded headers.
- All content routes share a session-protected Fastify route group. Sessions live in Postgres, last seven days by default, and renew daily; cookie caching is disabled. Renewal cookies are forwarded to the browser.
- State-changing HTTP requests require an exact `WEB_ORIGIN` match, even when signed out. Credentialed CORS permits that origin; preflights are public. Production origins must use HTTPS and cookies are Secure, HttpOnly, and SameSite=Lax.
- Only email sign-up, email sign-in, sign-out, and session lookup are exposed under `/api/auth/*`. Better Auth retains its native response/error shapes; Atlas endpoints use the shared error envelope. Profile updates go through `/api/me` so other auth routes cannot bypass validation.
- The frontend uses custom Atlas auth forms and Better Auth's official client behind an auth adapter, with the client version matching the backend. Atlas endpoints use a separate typed client with shared Zod contracts. The `/api/me` query owns frontend session/profile state; do not introduce a competing `useSession` cache. Both clients use same-origin `/api` cookie requests.
- Sign-up validates the domain and trimmed 1–100 character name before creating a user; user/account/session creation uses a transaction. Cohort, avatar, and rotation city start null, and sign-up cannot set them. New users are not onboarded; `POST /api/me/onboarding` sets cohort and rotation city and marks onboarding complete. The web app's protected route gate sends users who are not onboarded to `/welcome`; the API does not enforce onboarding.
- Keep the API stateless so it can scale horizontally.

### API runtime
- The application factory accepts a database and configuration without opening a listening socket. The executable validates environment variables, starts Fastify, and closes requests and the Postgres pool on SIGINT/SIGTERM.
- Auth secrets must contain at least 32 characters and must not be placeholder values. `BETTER_AUTH_URL` and `WEB_ORIGIN` are exact HTTP(S) origins without paths or trailing slashes. For the production rewrite, both use the public website origin.
- All API responses send `Cache-Control: no-store`, including auth and errors. `GET /api/health` is a public process health check and does not query the database.
- Profile, reference-data, and insight requests follow route → service → repository. Shared Zod schemas define request and response contracts. Insight writes are transactional; edits, deletes, and votes lock the insight row. Feed/detail reads use repeatable-read snapshots, and association filters use EXISTS to avoid duplicate insights and totals.

### Automated tests
- Playwright signs in through the normal form with a seeded test user.
- Seed that user only in test environments, never in production.

## Search notes
- A generated `search_vector` can't read from another table, so tagged place names aren't searchable by default.
- Search uses the `public.atlas_search` text search configuration: a copy of `simple` that also runs `unaccent`, so `cafe` finds `café` and the reverse. Query it with `websearch_to_tsquery('public.atlas_search', q)`.
- The generated column uses the two-argument `to_tsvector` with `atlas_search` because `unaccent()` itself is not immutable. Migration `0000_search_config` installs the extension and creates the search configuration.
- Known limits, covered by `apps/api/src/db/search.test.ts`:
  - Word endings stay distinct in every language and common words remain searchable.
  - Postgres doesn't segment Japanese, so a run of Japanese text is one token and part of a run won't match. Romanised text works.
- Add `pg_trgm` only if testing shows typos are a real problem.

## Places notes
The Create insight form loads autocomplete when the user opens **Tag places**. Atlas stores place IDs. Browse and My insights receive the IDs in the feed and start a lookup when at least half a place card is visible. A mounted card reuses its lookup as readers scroll away and back. Opening the insight dialog pauses new feed lookups and starts a separate lookup per tag in the dialog, up to 10 in parallel. Each card keeps its saved position. Closing the dialog discards its results.

- Use Places API (New) and restrict the browser key by site and API. [Legacy API availability](https://developers.google.com/maps/documentation/places/web-service/legacy/overview-legacy)
- Use one token per autocomplete session. End it with a Place Details Essentials field such as `formattedAddress`. An IDs-only call or an abandoned session leaves autocomplete billed per request. A session-ending call with any Pro field, including `displayName`, is billed at Enterprise + Atmosphere. [Session pricing](https://developers.google.com/maps/documentation/javascript/session-pricing)
- Fetch names and addresses when rendering an insight's place cards. Persist only place IDs, and follow Google's caching restrictions for all other fields. On standalone details requests, `displayName` is a Pro field. [Maps JavaScript policies](https://developers.google.com/maps/documentation/javascript/policies) · [Places pricing](https://developers.google.com/maps/billing-and-pricing/pricing)
- Show the Google Maps logo, or the text "Google Maps" where space is limited, when displaying place data without a map. Follow Google's attribution rules and use a Google map if displaying Places content on a map. [Attribution requirements](https://developers.google.com/maps/documentation/javascript/policies#google_maps_attribution_requirements)
- Use a Maps search URL with `query` and `query_place_id` to link to a place. Plan a fallback for lookup failures that does not depend on the unavailable name, since Google requires `query` even with a place ID. Google recommends refreshing IDs older than 12 months and treats `NOT_FOUND` as an obsolete ID. [Maps URLs](https://developers.google.com/maps/documentation/urls/get-started#search-action) · [Place IDs](https://developers.google.com/maps/documentation/places/web-service/place-id)

## Deployment (free tiers)

Planned for [Phase 8](plan.md#phase-8-deployment). GitHub Actions already runs CI.

| Layer | Service |
|---|---|
| Frontend | Vercel Hobby |
| API | Docker container on Render's free tier |
| Database | Supabase free tier, used only as Postgres |

- Use a Vercel rewrite to send `/api/*` to Render so login cookies work under one site. Verify that the rewrite preserves the API's `Cache-Control: no-store` header. Vercel honours upstream cache headers by default for new projects. [External rewrite caching](https://vercel.com/docs/routing/rewrites#caching-rewrites-to-external-origins)
- Disable the Supabase Data API. Connect through the shared pooler in session mode (port 5432), which provides IPv4 access from Render. [Render and Supabase connection guide](https://render.com/articles/how-to-connect-a-render-service-to-supabase-postgres)
- Run migrations deliberately from a local machine or CI. Verify that the initial `unaccent` migration succeeds on Supabase. Render's free tier has no shell or one-off jobs.

### Free-tier considerations

- **Render.** Free services sleep after 15 minutes idle and take about a minute to wake. Check instance hours and bandwidth before the pilot. Local files are ephemeral, and a future email provider needs an HTTP API because the free service blocks outbound SMTP ports. [Render free services](https://render.com/docs/free)
- **Supabase.** Free projects can pause after seven days of low database activity. Back up the database outside Supabase because automatic backups are unavailable on the free plan. [Supabase pricing and limits](https://supabase.com/pricing) · [Project pausing](https://supabase.com/docs/guides/platform/free-project-pausing)
- **Vercel Hobby.** Use for non-commercial work and check the current transfer and request limits before the pilot. [Hobby fair use and quotas](https://vercel.com/docs/limits/fair-use-guidelines)
- **Google Maps.** Enable billing even if you expect to stay within free usage caps. Set quotas and budget alerts, and check pricing before enabling Places. [Places usage and billing](https://developers.google.com/maps/documentation/places/web-service/usage-and-billing) · [Google Maps pricing](https://developers.google.com/maps/billing-and-pricing/pricing)

## Later iterations
- Google sign-in through Better Auth
- 2-step verification for `uni.minerva.edu` accounts that use email and password
- An email provider for verification and password reset
- Cloudflare R2 for media uploads
- The Google Maps map view through `@vis.gl/react-google-maps`
- `pg_trgm`, if needed
