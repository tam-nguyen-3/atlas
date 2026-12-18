# Plan - Minerva Atlas

Sign-in, Browse and search, contributions, voting, profiles, and onboarding are implemented.

[Product scope](product.md) · [Architecture](architecture.md) · [API](api.md) · [Schema](schema.md) · [Design](../DESIGN.md)

Review notes for the [shell](design/foundation-verification.md), [Browse](design/browse-verification.md), [auth](design/authentication-verification.md), [contribution and profile](design/contribution-verification.md), [onboarding](design/onboarding-verification.md), and the [local walkthrough seed](design/walkthrough-seed-verification.md).

## Phase 6: Frontend refinement

- [ ] **You** — Finish desktop and mobile visual review, file findings in [GitHub issues](https://github.com/tam-nguyen-3/atlas/issues), and review the fixes. Run `pnpm db:migrate` on existing local databases to apply `0003_onboarding`.
- [ ] **You** — Choose city artwork and the General treatment, and approve the artwork for use ([#3](https://github.com/tam-nguyen-3/atlas/issues/3)). Decide what onboarding guidance to add and whether users can skip or replay it ([#5](https://github.com/tam-nguyen-3/atlas/issues/5)).
- [ ] **Agent** — Tighten layout spacing ([#4](https://github.com/tam-nguyen-3/atlas/issues/4)), add approved city artwork, and implement the agreed onboarding changes and review fixes.
- [x] **Agent** — Implement and verify [Quick compose for Create and Edit](design/contribution-verification.md#quick-compose-review-map).
- [x] **Agent** — Implement and verify the [compact insight detail dialog](design/browse-verification.md#compact-insight-detail-review-map).
- [ ] **Agent** — Verify desktop and mobile layouts, WCAG 2.2 AA behavior, and changes in browser tests. Record design conventions and a review map.

## Phase 7: Google Places

- [ ] **You** — Enable billing, Places API (New), and Maps JavaScript API. Set browser key restrictions, quotas, and budget alerts.
- [x] **Agent** — Add optional tagging for up to 10 places in Create insight and verify it with mocked Google responses. See the [review map](design/google-places-verification.md#review-map).
- [ ] **You** — Verify live autocomplete with a restricted key. See the [live Google check](design/google-places-verification.md#live-google-check).
- [x] **Agent** — Render [place cards](design/google-places-verification.md#place-card-review-map) with attribution and a fallback for failed lookups.
- [x] **Agent** — Show the same carousel in Browse and My insights and load feed cards as they come into view.
- [ ] **You** — Verify cards with a restricted Google key.
- [ ] **Agent** — Add place tagging to Edit. Follow the [Places notes](architecture.md#places-notes).

## Phase 8: Deployment

- [ ] **You** — Set up Supabase, Render, and Vercel. Configure secrets and production Maps key restrictions, then approve and run production migrations and seeds.
- [ ] **Agent** — Prepare the API container, health check and rewrite. Verify the Supabase session pooler, trusted proxy chain, and uncached responses, and document the deploy steps.
- [ ] **You** — Smoke-test core flows on the live site, including place tagging and sign-in after a Render cold start.

## Phase 9: Pilot

- [ ] **You** — Set the pilot goal and dates, add starter insights, invite participants, and use their feedback to choose the next work. Check service availability before sessions, keep backups, and handle removal requests.
- [ ] **Agent** — Document backup, restore, and removal steps. Fix pilot bugs.

See [later iterations](product.md#later-iterations) for post-pilot scope.
