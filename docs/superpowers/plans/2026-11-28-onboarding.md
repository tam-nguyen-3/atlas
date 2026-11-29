# Welcome Onboarding Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** After signing up (name, email, password), new students go through a short, welcoming onboarding: class, then current rotation city. It ends on a personal "Welcome to <City>, <Name>" screen showing the city's local time.

**Architecture:** Two new nullable `users` columns (`current_city_id`, `onboarded_at`) surface on `/api/me` as `currentCity` and `onboarded`. A new `POST /api/me/onboarding` saves class and city atomically and marks the user onboarded. The web app gates every protected route on `onboarded` in the existing `protectedRoute.beforeLoad`, sending new users to a `/welcome` route. Browse falls back to the profile's rotation city when no URL or remembered city exists.

**Tech Stack:** Fastify + Better Auth 1.7 + Drizzle/Postgres (API), Zod contracts in `packages/shared`, React + TanStack Router/Query + react-hook-form (web), Vitest, Playwright.

**Spec:** the decisions below were agreed in chat (2026-11-28). Task 1 commits them as `docs/superpowers/specs/2026-11-28-onboarding-design.md`.

## Context

Atlas should feel personal from the first minute. Today, sign-up asks for a name and nothing else is personalised. Class (`cohort`) is only editable later in the profile. City exists only as the browser's localStorage `atlas:last-city`.

Decisions from the user:
- **The sign-up form stays as it is**, with name, email, password and confirmation. Better Auth 1.7 requires a `name` string at sign-up, so the display name keeps coming from there.
- Onboarding covers **class** and **current rotation city**.
- **No avatar** until media upload exists.
- The last screen shows a **welcoming message and the city's local time**.
- **No** starter or top insights on the welcome screen.

Calls I made, which the user can correct:
- Onboarding is **required**. No protected page opens until it is finished, because the rotation city drives personalisation. Class is optional ("Skip for now"). City is required.
- The rotation city is **saved on the profile** (`users.current_city_id`). It is private: it is not added to the author object. It can be changed from My profile.
- Completion is tracked with `users.onboarded_at`. The migration backfills it for existing users, who never see onboarding.
- The gate lives in the web app only. The API does not block content routes for users who haven't onboarded, because the API serves only this web client.
- Browse city precedence: URL `city` → remembered `atlas:last-city` → profile `currentCity.slug` → `san-francisco`. Finishing onboarding, or saving a new rotation city in My profile, calls `rememberCity(slug)`.
- Onboarding steps live in component memory, not in the URL. Drafts are never persisted (DESIGN.md).
- The welcome screen uses no city imagery. DESIGN.md forbids "decorative city stereotypes", hero illustrations and gradients.
- The profile field is relabelled "Cohort" → "Class", matching onboarding.

## Global Constraints

- Sign-up behavior is unchanged. Domains stay `minerva.edu` / `uni.minerva.edu`, and names still use `displayNameSchema` (trimmed, 1–100). `image`, `avatarUrl` and `cohort` are still rejected with `FIELD_NOT_ALLOWED`.
- Class: `cohortSchema` (`^M[0-9]{2}$` or `null`).
- An unknown or blank city slug returns **400** (`docs/api.md` error table) and leaves the row unchanged.
- State-changing routes keep the existing `Origin` check. API responses stay `Cache-Control: no-store`.
- `avatarUrl` stays `z.null()`. The author object (`authorSchema`) is unchanged and never exposes the rotation city.
- `/api/me` stays the single session/profile query (`apps/web/src/lib/session.ts` `meOptions`). Do not add a competing cache.
- UI follows DESIGN.md: centered 440px auth-style panel, existing tokens, `components/ui/*` controls, accessible status/alert regions, no stereotypes/illustrations/gradients.
- Run API tests, `pnpm smoke:api` and browser tests **sequentially**, never in parallel.

## Review Focus

1. **Shared link before sign-up.** A new user opens `/browse?city=tokyo&insight=<uuid>`, signs up, and onboards. They should land on that insight, not on the default Browse. Test in Task 4.
2. **Existing accounts after migration.** Seeded, demo and pre-existing users must have `onboarded = true` and must never be redirected to `/welcome`. Test in Tasks 1 and 4.
3. **Final save fails.** A network or 400 error on "Finish" keeps the chosen class and city, shows an inline alert, and allows a retry without a double submit. Test in Task 3.
4. **Wrong-state navigation.** Visiting `/welcome` when onboarded goes to `/browse`. Visiting `/profile` or `/browse` before onboarding goes to `/welcome`. Neither causes an auth loop. Test in Tasks 3 and 4.
5. **Atomic onboarding write.** A valid class with an unknown city slug changes nothing: `cohort` stays null and `onboarded` stays false. Test in Task 2.

---

### Task 1: Schema, migration, shared contracts, seeds

**Files:**
- Create: `docs/superpowers/specs/2026-11-28-onboarding-design.md` (Context + Calls sections above)
- Modify: `apps/api/src/db/schema.ts` (`users`), `packages/shared/src/api.ts`, `apps/api/src/db/seed-test-user.ts`, `apps/api/src/db/demo-content.ts` (`DEMO_AUTHORS`)
- Create: `apps/api/drizzle/0003_*.sql` via `pnpm db:generate`, then hand-append the backfill
- Test: `packages/shared/src/api.test.ts`, `apps/api/src/db/schema.test.ts`, `apps/api/src/db/seed-test-user.test.ts`

**Interfaces — Produces:**
- `users.currentCityId: uuid("current_city_id").references(() => cities.id)` (nullable, default `ON DELETE NO ACTION`, so cities stay undeletable while referenced) and `users.onboardedAt: timestamptz("onboarded_at")` (nullable).
- `profileCitySchema = z.object({ slug: z.string(), name: z.string(), timezone: z.string() })`. It is defined in `api.ts`, not imported from `content.ts`, because `content.ts` already imports `cohortSchema` from `api.ts` and the reverse import would be circular.
- `profileSchema` gains `onboarded: z.boolean()` and `currentCity: profileCitySchema.nullable()`.
- `citySlugSchema = z.string().trim().min(1)`
- `updateProfileSchema` strict object gains `currentCitySlug: citySlugSchema.nullable().optional()`.
- `completeOnboardingSchema = z.strictObject({ cohort: cohortSchema, currentCitySlug: citySlugSchema })`. `cohort` is required as a key and may be `null`.
- Types `ProfileCity`, `CompleteOnboarding`.

- [ ] **Step 1: Write failing shared tests.** `completeOnboardingSchema` parses `{ cohort: null, currentCitySlug: " tokyo " }` to `{ cohort: null, currentCitySlug: "tokyo" }`. It rejects `{}`, a missing `cohort` key, `currentCitySlug: " "`, `cohort: "m27"`, and the extra keys `displayName` and `avatarUrl`. `updateProfileSchema` accepts `{ currentCitySlug: null }` and rejects `{ currentCitySlug: "" }`.
- [ ] **Step 2: Run** `pnpm test --project shared`. Expected: FAIL (exports missing).
- [ ] **Step 3: Implement the shared schemas** as listed in Interfaces.
- [ ] **Step 4: Change the Drizzle schema, then run `pnpm db:generate`.** Append `UPDATE users SET onboarded_at = created_at WHERE onboarded_at IS NULL;` to the generated SQL.
- [ ] **Step 5: Seeds.** `seed-test-user.ts` upsert sets `onboarded_at = now()` on insert and conflict. `DEMO_AUTHORS` rows include `onboardedAt`.
- [ ] **Step 6: Add tests.** `schema.test.ts`: `current_city_id` references `cities`, and deleting a city referenced by a user fails. `seed-test-user.test.ts`: the seeded user has non-null `onboarded_at`.
- [ ] **Step 7: Run** `pnpm db:up && pnpm test --project shared && pnpm test --project api`. Expected: the new tests PASS. Expected profile-shape failures in `app.test.ts` are fixed in Task 2. If any fail, finish Task 2 before committing.
- [ ] **Step 8: Commit** `feat: add rotation city and onboarding fields to users`

### Task 2: API — onboarding endpoint and rotation city on profile

**Files:**
- Modify: `apps/api/src/profile/{repository,service,routes}.ts`, `apps/api/src/auth.ts` (only the `FIELD_NOT_ALLOWED` message: "Set your name at sign-up; class and city are set during onboarding. Avatars are not supported.")
- Test: `apps/api/src/app.test.ts`

**Interfaces:**
- Consumes: Task 1 schemas and columns.
- Produces:
  - `GET /api/me` returns `{ id, email, displayName, cohort, avatarUrl: null, onboarded, currentCity }`.
  - `POST /api/me/onboarding`: body `completeOnboardingSchema`, response 200 `profileSchema`. It sets `cohort` and `current_city_id`, and sets `onboarded_at = COALESCE(onboarded_at, now())` and `updated_at` in one `UPDATE`. Repeat calls are allowed and update again.
  - `PATCH /api/me` also accepts `currentCitySlug` (string or `null` to clear).
  - An unknown slug on either route returns `HttpError(400, "VALIDATION_ERROR", "Choose a valid city.")`. Reuse the code the insight routes use for unknown slugs if it differs. The row stays unchanged.
  - Repository: `find(id)` left-joins `cities` to return the city fields. `update(id, input: { displayName?, cohort?, currentCityId?: string | null, markOnboarded?: true })`. `findCityId(slug): Promise<string | undefined>`.

- [ ] **Step 1: Write failing tests in `app.test.ts`:**
  - Update the existing sign-up `/api/me` expectation to include `onboarded: false, currentCity: null`.
  - `POST /api/me/onboarding` with `{ cohort: "M27", currentCitySlug: "tokyo" }` returns 200 with `onboarded: true, cohort: "M27", currentCity: { slug: "tokyo", name: "Tokyo", timezone: "Asia/Tokyo" }`. `displayName` is unchanged.
  - With `{ cohort: "M27", currentCitySlug: "atlantis" }`, it returns 400, and a follow-up `GET /api/me` still shows `cohort: null, onboarded: false` (Review Focus 5).
  - Without an `Origin` header, it returns the same 403 as the existing PATCH Origin test. Without a session, it returns 401.
  - `PATCH /api/me { currentCitySlug: "buenos-aires" }` then `{ currentCitySlug: null }` round-trips. `{ currentCitySlug: "nope" }` returns 400.
  - The author object on an insight never contains `currentCity`.
- [ ] **Step 2: Run** `pnpm test apps/api/src/app.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** In the service, resolve the slug to an id before the update and throw 400 if it is missing. Register the route in `profile/routes.ts`.
- [ ] **Step 4: Run** `pnpm test --project api`, then `pnpm smoke:api`. Expected: PASS. The smoke test needs no change because the gate is frontend-only.
- [ ] **Step 5: Commit** `feat: add onboarding endpoint and rotation city to profile API`

### Task 3: Onboarding route, gate, steps, and welcome screen

**Files:**
- Create: `apps/web/src/onboarding.tsx`, `apps/web/src/lib/city-time.ts`, `apps/web/src/lib/city-time.test.ts`, `apps/web/src/lib/onboarding-validation.ts`
- Modify: `apps/web/src/router.tsx`, `apps/web/src/lib/api.ts` (`completeOnboarding`), `apps/web/src/styles.css`, `DESIGN.md` (onboarding paragraph and component row)
- Test: `apps/web/src/lib/city-time.test.ts`, `apps/web/src/onboarding.test.tsx` (if the web project has component tests, follow `components/browse-search.test.tsx`)

**Interfaces:**
- Consumes: `api.getCities`, `profileSchema.onboarded/currentCity/displayName`, `completeOnboardingSchema`, `rememberCity` (`lib/city.ts`), `safeReturnTo`.
- Produces:
  - `api.completeOnboarding(values: CompleteOnboarding, signal?) => Promise<Profile>`, which is `POST /me/onboarding`, mutating.
  - `formatCityTime(date: Date, timeZone: string): string | null`. It returns `Intl.DateTimeFormat("en", { timeZone, hour: "numeric", minute: "2-digit" })` output, or `null` if the zone is invalid.
  - `greetingFor(date: Date, timeZone: string): "Good morning" | "Good afternoon" | "Good evening"`. Local hour 5–11 is morning, 12–17 is afternoon, otherwise evening.
  - `useCityClock(timeZone): string | null`. It re-renders at each minute boundary and clears its timer on unmount.
  - `welcomeDestination(returnTo: string, citySlug: string): string`. It returns `/browse?city=<slug>` when `returnTo === "/browse"`, otherwise `returnTo`.

- [ ] **Step 1: Failing unit tests.**
  - `formatCityTime(new Date("2026-11-28T12:14:00Z"), "Asia/Tokyo")` returns `"9:14 PM"`.
  - `greetingFor` for the same instant in Tokyo returns `"Good evening"`.
  - `greetingFor(new Date("2026-11-28T17:00:00Z"), "America/Los_Angeles")` returns `"Good morning"` (09:00 PST).
  - `greetingFor(new Date("2026-11-28T21:00:00Z"), "America/Los_Angeles")` returns `"Good afternoon"` (13:00 PST).
  - `formatCityTime(d, "Not/AZone")` returns `null`.
  - `welcomeDestination("/browse", "tokyo")` returns `"/browse?city=tokyo"`. `welcomeDestination("/browse?city=tokyo&insight=<uuid>", "buenos-aires")` returns the input unchanged.
- [ ] **Step 2: Run** `pnpm test --project web`. Expected: FAIL.
- [ ] **Step 3: Implement `city-time.ts` and `welcomeDestination`** in `onboarding-validation.ts`, together with the class-step form schema built from `cohortSchema`. Reuse the `optional()` blank-to-null transform pattern from `contribution-validation.ts`.
- [ ] **Step 4: Router gate.** In `protectedRoute.beforeLoad`, after `verify()`:
  - If `!profile.onboarded` and `location.pathname !== "/welcome"`, redirect to `/welcome` with `search: { returnTo: safeReturnTo(location.href) }` and `replace`.
  - If `profile.onboarded` and the pathname is `/welcome`, redirect to `/browse` and `replace`.
  - Add `welcomeRoute` (path `/welcome`) under `protectedRoute`.
  - Leave `/welcome` out of `safeReturnTo`'s allowlist, so it can never be a return destination.
  - In `ProtectedLayout`, render `<Frame authenticated={me.data.onboarded}>` so nav stays hidden while onboarding.
  - Set the document title to `Welcome · Minerva Atlas` on `/welcome`.
- [ ] **Step 5: `onboarding.tsx`.** Use a single auth-style panel (`auth-panel` classes), `p.eyebrow` "WELCOME TO ATLAS", and a "Step N of 2" status. The step lives in `useState`. Back is a text button on step 2. Focus moves to each step's heading on change. Copy:
  - **Step 1:** h1 "Nice to meet you, {displayName}. Which class are you in?". Field "Class (optional)", hint "For example, M27." Buttons "Continue" and "Skip for now" (skip sets `null`).
  - **Step 2:** h1 "Where are you living this rotation?". A radio group of cities from `api.getCities` with labels "Tokyo · Japan", required. Use `RequestState` while it loads or fails. Button "Finish" (`busy`; ignore a second submit while one is in flight). On error, keep all values and show `errorMessage` in `role="alert"`.
  - **On success:** `setQueryData(meOptions.queryKey, updated)`, then `rememberCity(slug)`, then show the welcome step.
  - **Welcome step:** h1 "Welcome to {city}, {displayName}." Line: "It's {time} in {city} — {greeting.toLowerCase()}." Omit the line when the time is `null`. Next: "Atlas will open on {city} for you. You can change your rotation city anytime in My profile." Primary button "Start exploring {city}" navigates to `welcomeDestination(returnTo, slug)` with `replace`.
  - **All steps** show a footer text button "Sign out" that calls `session.signOut()`.
- [ ] **Step 6: Component or unit tests.** Cover a Finish failure that keeps values and shows the alert (Review Focus 3), and Skip sending `cohort: null`. If the web project has no React component-test harness, move these checks to the Task 4 e2e tests and say so in the commit.
- [ ] **Step 7: Run** `pnpm test --project web && pnpm typecheck && pnpm lint`. Expected: PASS.
- [ ] **Step 8: Commit** `feat: add welcoming onboarding flow`

### Task 4: Rotation city in Browse/profile, browser tests, docs

**Files:**
- Modify: `apps/web/src/lib/city.ts` (`resolveCity`), `apps/web/src/lib/browse-state.ts` (`normalizeBrowseSearch`), `apps/web/src/browse.tsx`, `apps/web/src/profile.tsx`, `apps/web/src/lib/contribution-validation.ts` (`profileFormSchema`)
- Modify e2e: `apps/web/e2e/auth.spec.ts`, plus a new `apps/web/e2e/onboarding.spec.ts`
- Docs: `docs/product.md` (new onboarding flow after flow 1, and flow 6 with rotation city), `docs/api.md` (`/api/me` shape, `POST /api/me/onboarding`, `PATCH currentCitySlug`), `docs/schema.md` (users columns, backfill), `docs/architecture.md:55`, `docs/plan.md` (new "Onboarding" slice with ticked Agent boxes and a "You: visual review" box), `AGENTS.md` (Current state link to the review map and a Navigation row for `apps/web/src/onboarding.tsx`)
- Create: `docs/design/onboarding-verification.md` with a **Review map** (key files, behavior changes, what to check) and the verification results
- Test: `apps/web/src/lib/city.test.ts`, `apps/web/src/lib/browse-state.test.ts`

**Interfaces — Produces:**
- `resolveCity(value, options, storage?, fallback?: string | null)`. Precedence: valid `value`, then valid stored city, then valid `fallback`, then `"san-francisco"`.
- `normalizeBrowseSearch(input, cities, categories, preferredCity?: string | null)`. It passes `preferredCity` through to `resolveCity`.
- `profileFormSchema` input gains `currentCitySlug: string`. The value `""` maps to `null`.

- [ ] **Step 1: Failing unit tests.**
  - No URL value and no stored city, with `fallback = "tokyo"`, returns `"tokyo"`.
  - A stored `"buenos-aires"` beats the `"tokyo"` fallback.
  - An invalid fallback falls through to `"san-francisco"`.
  - `normalizeBrowseSearch({}, cities, cats, "tokyo").city` is `"tokyo"`.
- [ ] **Step 2: Run** `pnpm test --project web`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - `browse.tsx` passes `me.currentCity?.slug` from the existing `/me` cache data.
  - `profile.tsx` adds a "Current rotation city" `AccessibleSelect` with the cities plus "Not set" (`""`), loading cities through the `["cities", userId]` query key that Browse already uses.
  - Rename the "Cohort" label and help to "Class".
  - On a successful save that changes the city, call `rememberCity(slug)`.
  - Cancel and dirty tracking include the new field.
- [ ] **Step 4: Run** `pnpm test --project web && pnpm typecheck`. Expected: PASS.
- [ ] **Step 5: E2E.** `auth.spec.ts`: a successful sign-up now lands on `/welcome`, not `/browse`. The sent body keys stay `["email", "name", "password"]`. The seeded test user signs in straight to `/browse` (Review Focus 2). In `onboarding.spec.ts`:
  - Sign up, see "Nice to meet you, {name}", skip class, pick Tokyo, and Finish. The heading matches `/^Welcome to Tokyo, /`, and the text matches `/in Tokyo/`.
  - "Start exploring Tokyo" leads to `/browse?city=tokyo`, with the nav visible.
  - Visiting `/welcome` again redirects to `/browse`.
  - Before finishing, visiting `/profile` redirects to `/welcome` (Review Focus 4).
  - Shared link (Review Focus 1): sign out, visit `/browse?city=tokyo&insight=<seeded uuid>`, sign up as a new user, and onboard with Buenos Aires. The URL keeps `insight=<uuid>` and the dialog opens.
  - Profile: change the rotation city to Buenos Aires and save. Visiting `/browse` with cleared localStorage opens Buenos Aires.
- [ ] **Step 6: Update the docs** listed above. Keep implementation detail out of `AGENTS.md`.
- [ ] **Step 7: Full verification, run sequentially:** `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm smoke:api && pnpm test:web:browser && pnpm build`. Expected: all PASS. Record the counts in `onboarding-verification.md`.
- [ ] **Step 8: Manual check.** With `pnpm dev:api` + `pnpm dev:web`, check sign-up → onboarding → welcome at 1280px and 390px widths. Check keyboard-only flow, focus moving to each step heading, the Finish error state (stop the API), and dark mode, if the tokens define it.
- [ ] **Step 9: Commit** `feat: default Browse to rotation city; test and document onboarding`

## Verification (end to end)

1. `pnpm db:up && pnpm db:migrate`. Existing dev users have `onboarded_at` set.
2. `pnpm dev:api` and `pnpm dev:web`. Sign up with a new `@minerva.edu` address, using the unchanged form with name, email and password. You land on `/welcome`.
3. Pick a class, or skip it, then pick Tokyo. The welcome screen greets you by name with Tokyo's live local time. "Start exploring Tokyo" opens Browse on Tokyo.
4. Clear localStorage and reload `/browse`. It still opens on Tokyo, the profile fallback. In My profile, change the rotation city to Buenos Aires and save. Browse now defaults to Buenos Aires.
5. Run the sequential command chain from Task 4 Step 7.
