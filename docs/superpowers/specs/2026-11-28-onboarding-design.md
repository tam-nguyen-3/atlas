# Welcome onboarding — design

Agreed in conversation on 2026-11-28. The implementation plan is [2026-11-28-onboarding.md](../plans/2026-11-28-onboarding.md).

## Intent
Make Atlas feel personal from a new student's first minute. After sign-up, a short welcoming onboarding asks for their class and current rotation city. It ends on a screen that greets them by name in that city and shows the city's local time.

## Decided by the user
- The sign-up form is unchanged (name, email, password, confirmation). Better Auth requires a `name` at sign-up, so the display name keeps coming from there.
- Onboarding covers class and current rotation city.
- No avatar until media upload exists.
- The final screen shows a welcoming message and the city's local time.
- No starter or top insights on the welcome screen.

## Approaches considered
- **A. Welcome moment from real data (chosen, without starter insights):** a greeting plus the city's live local time. It uses no copy that has to be maintained per city.
- **B. A hand-written welcome note per city:** warmer, but every new city needs written and maintained copy.
- **C. A lasting greeting in Browse:** it lasts beyond the first visit but weakens the first-run moment. Not chosen.

## Calls made by the builder (correctable)
- Onboarding is required before any protected page opens. Class is optional ("Skip for now"). City is required.
- The rotation city is stored on the user (`users.current_city_id`). It is private, never part of the author object, and editable from My profile.
- Completion is tracked with `users.onboarded_at`. The migration backfills it for existing accounts, which skip onboarding.
- The gate is enforced in the web app only. The API serves only this client.
- Browse city precedence: URL → remembered browser city → profile rotation city → San Francisco. Finishing onboarding or saving a new rotation city also remembers it in the browser.
- Steps are held in memory and never persisted.
- No city imagery: DESIGN.md forbids decorative city stereotypes, hero illustrations and gradients.
- The profile's "Cohort" label becomes "Class", matching onboarding.

## Non-goals
Avatars, media upload, per-city written copy, starter insights, server-side enforcement of onboarding.
