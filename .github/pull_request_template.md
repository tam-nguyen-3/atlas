## Summary

<!-- What does this change, and why? -->

Closes #

## Review map

<!-- List the key files in this PR. Briefly describe what changed and what reviewers should check. -->

| Key files | Core changes and what reviewers should check |
| --------- | -------------------------------------------- |
|           |                                              |

## Verification

- [ ] `pnpm lint`
- [ ] `pnpm format:check`
- [ ] `pnpm typecheck`
- [ ] `pnpm test`
- [ ] `pnpm build`
- [ ] `pnpm test:web:browser`
- [ ] `pnpm smoke:api` (API changes only)

### Manual or visual checks

<!-- What did you try in the running app? -->

### Screenshots

<!-- For UI changes, attach screenshots showing the updated screens or states. -->

## Checklist

- [ ] Specs updated if scope or contracts changed (`docs/product.md`, `docs/api.md`, `docs/schema.md`, `docs/architecture.md`)
- [ ] `docs/plan.md` boxes ticked (feature slices)
- [ ] Shared Zod schemas in `packages/shared` updated for API changes
- [ ] Migration generated with `pnpm db:generate` and committed (schema changes); production migration noted as a user step
- [ ] UI changes follow `DESIGN.md` and have screenshots attached to this PR
- [ ] No secrets committed, and no Google place names or addresses persisted
