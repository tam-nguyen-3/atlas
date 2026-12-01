# Onboarding verification

Completed locally on 2026-11-28. Design: [onboarding design](../superpowers/specs/2026-11-28-onboarding-design.md). Plan: [implementation plan](../superpowers/plans/2026-11-28-onboarding.md).

## Behavior

- Sign-up is unchanged: name, email, password and confirmation. New accounts have `onboarded: false` and no rotation city.
- Every protected route sends a user who is not onboarded to `/welcome?returnTo=<original path>`, and sends onboarded users from `/welcome` to `/browse`. Navigation stays hidden during onboarding, and Sign out stays available.
- The steps are class (optional, `M27` format, "Skip for now"), then current rotation city (required, radio cards), then the welcome screen. The welcome reads "Welcome to {City}, {Name}." with the city's live local time and a time-of-day greeting, and shows no city imagery.
- "Start exploring {City}" opens `/browse?city=<slug>` or, when the student arrived through a specific link such as a shared insight, that original destination.
- `POST /api/me/onboarding` saves class and city and marks the user onboarded in one update. Unknown or blank slugs and extra fields return 400 and change nothing.
- `PATCH /api/me` also accepts `currentCitySlug` (or `null`). The city is private and never appears in author objects.
- Browse city precedence: URL → remembered device city → profile rotation city → San Francisco. Finishing onboarding and changing the city in My profile both remember the city on the device.
- My profile gains a "Current rotation city" select, styled as a form control, and "Cohort" is relabelled "Class".
- Migration `0003_onboarding` adds the columns and backfills `onboarded_at` for existing accounts. Test-user and demo seeds create onboarded users.

## Checks

| Command | Result |
|---|---|
| `pnpm format:check` | Pass (repository files) |
| `pnpm lint` | Pass |
| `pnpm typecheck` | Pass |
| `pnpm test` | 291 tests in 23 files passed |
| `pnpm smoke:api` | Pass |
| `pnpm test:web:browser` | 50 passed in development and 50 in production preview |
| `pnpm build` | Pass |

Screenshots were reviewed at 390px and 1280px for the class step, the city step, the welcome screen and My profile; they are in [design/onboarding/](onboarding/). The onboarding spec runs axe on the class step, the city step with its validation error showing, and the welcome screen, with no violations.

## Final review

A fresh reviewer checked the whole branch and found nothing Critical. Two items were fixed, each with a test written and seen to fail first:
- Validation errors now move focus to the class field or the first city, and the city choices are an `aria-required` radio group (DESIGN.md: "focuses the first invalid field").
- Reloading `/welcome` after finishing now goes to the original destination, such as a shared insight, instead of plain Browse.

Deferred minor items:
- A shared link is still lost if a student signs out mid-onboarding or clicks the wordmark.
- The profile city select stays enabled during a save.
- In a narrow race, `rememberCity` can store a city when the `/me` identity check fails.
- My profile shows no inline error when cities fail to load.
- No test applies the migration backfill to existing rows.
- The onboarding sign-out alert uses a negative margin.

## Review map

**Key files**
- `apps/api/drizzle/0003_onboarding.sql`, `apps/api/src/db/schema.ts`: new columns and backfill.
- `packages/shared/src/api.ts`: `profileSchema` (`onboarded`, `currentCity`), `completeOnboardingSchema`, `updateProfileSchema.currentCitySlug`.
- `apps/api/src/profile/{repository,service,routes}.ts`: city join, slug resolution, the onboarding route.
- `apps/web/src/router.tsx`: the gate in `protectedRoute.beforeLoad`, the `/welcome` route, and navigation hidden until onboarded.
- `apps/web/src/onboarding.tsx`: `OnboardingFlow` (steps and welcome) and the `Onboarding` route wrapper (save, cache update, remembered city, destination).
- `apps/web/src/lib/onboarding-validation.ts`, `apps/web/src/lib/city-time.ts`: redirect rule, destination, class schema, local time and greeting.
- `apps/web/src/lib/city.ts`, `apps/web/src/browse.tsx`, `apps/web/src/profile.tsx`: rotation-city fallback and profile editing.

**What reviewers should check**
- Gate correctness: there are no redirect loops between `/sign-in`, `/welcome` and the protected pages, and `returnTo` never becomes `/welcome`.
- The save in `Onboarding` updates the `/me` cache only for the same user, so session loss or a switch mid-save does not leak state.
- The welcome time and greeting use the city's time zone, not the browser's.
- The rotation city stays out of author payloads.
- The copy and the look of the welcome screen.

## You

- Run `pnpm db:migrate` against your local `atlas_dev` (and later production) before using this build. Existing accounts are backfilled as onboarded.
- Review the onboarding screens and the welcome copy on desktop and mobile.
