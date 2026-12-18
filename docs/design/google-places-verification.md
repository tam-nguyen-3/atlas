# Create insight place tagging verification

**Tag places** opens inline search below Categories. The form supports up to 10 distinct places and keeps selected chips visible when search is closed. Publishing saves only Google place IDs in selection order. Insights can still be published when search is unavailable.

## Review map

| Start here | What to check |
| --- | --- |
| [Place picker](../../apps/web/src/components/place-picker.tsx) and [styles](../../apps/web/src/styles.css) | Open search with the keyboard. Check focus, the place name and secondary location text, Google Maps attribution, and the maximum of 10. Close search and remove a tag. |
| [Create insight form](../../apps/web/src/components/contribution.tsx) and [form validation](../../apps/web/src/lib/contribution-validation.ts) | Add a tag to a blank draft and cancel to trigger discard confirmation. Publish a draft with multiple places and confirm the existing create request contains only their ordered IDs. A later text edit preserves those IDs. |
| [Shared contract](../../packages/shared/src/content.ts) and [API tests](../../apps/api/src/insights/content.test.ts) | Check that 10 distinct IDs save and 11 are rejected, and that the feed and details return the ordered IDs. The feed also returns their count. |
| [Picker tests](../../apps/web/src/components/place-picker.test.tsx) | Check keyboard selection, fresh session tokens, closing search, removal, duplicate prevention, the place limit, stale results, and posting when search is unavailable. |
| [Picker browser smoke checks](../../apps/web/e2e/place-picker-smoke.spec.ts) | Use mocked Google suggestions and the real Atlas API to check focus, draft discard, accessibility, and an ordered save at 320px and 1440px. |

## Verification

- All 299 Vitest checks passed, including the real PostgreSQL API tests.
- `VITE_GOOGLE_MAPS_API_KEY=atlas-browser-mock pnpm test:web:browser` passed all 56 Playwright checks in development and all 56 in production preview. The picker smoke checks use the dummy key to open the UI, stub Google responses, and block requests to `maps.googleapis.com`. Axe found zero violations with the results open at both widths.
- Type checks, lint, formatting, and the production build passed. Vite reported its JavaScript bundle size advisory.

## Live Google check

1. Enable billing, Maps JavaScript API, and Places API (New). Restrict the browser key to these APIs and the site you use for the check. [Google setup](https://developers.google.com/maps/documentation/javascript/place-get-started) · [Key restrictions](https://developers.google.com/maps/api-security-best-practices)
2. Put `VITE_GOOGLE_MAPS_API_KEY` in the ignored root `.env` or override it in `apps/web/.env.local`, then restart `pnpm dev:web`. [Local startup](../../README.md#run-locally)
3. Open Create insight and select **Tag places**. Search for two known places, select both, then hide search and remove one. Confirm that its chip disappears and the other stays visible.
4. Publish the insight and check for a count of one in Browse and My insights. Confirm the feed card's name, neighborhood or short address, attribution, and Google Maps destination. Open the insight and confirm its dialog card.

## Place card review map

- [Insight dialog](../../apps/web/src/components/insight-dialog.tsx) and [tagged places](../../apps/web/src/components/tagged-places.tsx) use the ordered IDs from the detail response. Check that zero tags hide the section and a single tag uses a compact card with the place name and neighborhood or short address on the same line. Each opening can trigger up to ten standalone Pro lookups, including offscreen cards.
- [Shared insight list](../../apps/web/src/components/insight-list.tsx) uses the same carousel in Browse and My insights. Check that cards below the viewport wait to load, the mobile preview waits until it is revealed, and scrolling away and back reuses results while the row is mounted. Opening a dialog pauses feed lookups.
- [Carousel](../../apps/web/src/components/ui/carousel.tsx) and [styles](../../apps/web/src/styles.css) show two cards on desktop and a partial preview of the next card on mobile. In both the feed and dialog, check that both desktop chevrons remain visible at the card edges with a 3px gap, and unavailable directions are muted. Mobile shows floating arrows for multiple tags. Confirm the same compact single-line card on desktop and mobile, including text truncation for long names. Check focus at the first and last cards, Maps links, swiping, and keyboard navigation.
- [Component tests](../../apps/web/src/components/tagged-places.test.tsx) cover missing configuration, failures, the request cap and late responses after closing. [Browser checks](../../apps/web/e2e/place-picker-smoke.spec.ts) use mocked Google data at 320px and 1440px. Verify a delayed card and an unavailable card retain their positions as others load.
