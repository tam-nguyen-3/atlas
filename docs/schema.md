# Data schema
Every `id` is a `uuid` with a `gen_random_uuid()` default, and timestamps are `timestamptz` except the Better Auth rate-limit millisecond counter noted below. The Drizzle schema is in `apps/api/src/db/schema.ts`.

- users: id, email, email_verified, display_name, cohort (optional), avatar_url (optional), current_city_id (optional, ref to cities(id)), onboarded_at (optional), created_at, updated_at
  - `current_city_id` is the user's private current rotation city. A city can't be deleted while a user references it.
  - `onboarded_at` is null until onboarding completes. Migration `0003_onboarding` backfills it with `created_at` for existing users, and the test-user and demo seeds set it.
  - CREATE UNIQUE INDEX users_email_lower_uq ON users (lower(email));
  - This table is Better Auth's user model, which maps its `name` to `display_name` and its `image` to `avatar_url`. Better Auth also uses `sessions`, `accounts`, and `verifications` tables with its standard columns, and stores password hashes in `accounts`.
  - UNIQUE (provider_id, account_id) on `accounts`.
  - `cohort` is `M` plus the two-digit graduation year, such as `M27` for 2027.
  - `avatar_url` stays empty until Google sign-in is added.
- cities: id, slug, name, country, timezone, sort_order
  - UNIQUE (slug)
- rate_limits: id, key, count, last_request
  - Better Auth's `rateLimit` model, mapped through the plural `rateLimits` Drizzle export.
  - `key` is unique; `count` is an integer; `last_request` is a bigint containing epoch milliseconds (exposed as a JavaScript number).
  - Index `last_request` for Better Auth's opportunistic expiry cleanup. Counters persist across API restarts and are shared across instances.
- categories: id, slug, name (display name), icon, sort_order
  - UNIQUE (slug)
  - `icon` is a [Lucide](https://lucide.dev/icons/) icon name.
- places: id, google_place_id, created_by (ref to users(id)), created_at
  - UNIQUE (google_place_id)
  - No city link, so any insight can tag any place.
  - `google_place_id` is the only Google-provided field stored. Browser lookups for names and addresses are planned for [Phase 7](plan.md#phase-7-google-places). See the [Places notes](architecture.md#places-notes) for data handling.
- insights: id, author_id (users(id)), title (optional), body (required), source_url (optional), upvote_count, created_at, updated_at, search_vector
  - `search_vector` is a generated `tsvector` with a GIN index, weighting title (A) above body (B). It uses the `public.atlas_search` text search configuration; see [architecture.md](architecture.md).
  - The service sets `updated_at` on edits. Don't use Drizzle's `$onUpdate`, because it would also fire when a vote changes `upvote_count`.
- insight_categories: insight_id (insights(id)), category_id (categories(id))
  - PRIMARY KEY (insight_id, category_id)
  - CREATE INDEX insight_categories_category_idx ON insight_categories (category_id);
  - Every insight needs at least one row, enforced by the API.
- insight_cities: insight_id (insights(id)), city_id (cities(id))
  - PRIMARY KEY (insight_id, city_id)
  - CREATE INDEX insight_cities_city_idx ON insight_cities (city_id);
  - Zero rows means the insight is General.
- insight_places: insight_id (insights(id)), place_id (places(id)), position
  - PRIMARY KEY (insight_id, place_id)
- insight_votes: user_id (users(id)), insight_id (insights(id)), created_at
  - PRIMARY KEY (user_id, insight_id)

## Deleting rows
- Deleting an insight cascades to its insight_categories, insight_cities, insight_places, and insight_votes rows. Its places remain.
- Deleting a user cascades to their sessions and accounts, but is blocked while they have insights, places, or votes. Cascading votes would leave `upvote_count` wrong, so removing a user's content is a deliberate step.
- Cities, categories, and places can't be deleted while an insight references them. Cities also can't be deleted while a user has chosen them as their rotation city.

## Seed data
General is not a city row; it means an insight has no cities.

| sort_order | City | Slug | Country | Timezone |
|---|---|---|---|---|
| 1 | San Francisco | `san-francisco` | United States | `America/Los_Angeles` |
| 2 | Tokyo | `tokyo` | Japan | `Asia/Tokyo` |
| 3 | Buenos Aires | `buenos-aires` | Argentina | `America/Argentina/Buenos_Aires` |

| sort_order | Category | Slug | Icon |
|---|---|---|---|
| 1 | Food | `food` | `utensils` |
| 2 | Transportation | `transportation` | `bus` |
| 3 | Living | `living` | `house` |
| 4 | Health & Fitness | `health-fitness` | `heart-pulse` |
| 5 | Shopping | `shopping` | `shopping-bag` |
| 6 | Travel | `travel` | `plane` |
| 7 | Study & Work | `study-work` | `book-open` |
| 8 | Activities | `activities` | `ticket` |

The city and category reference seed is safe to rerun. It restores these values by slug and never deletes rows.
