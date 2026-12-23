# A live architecture page

## Metadata

- Branch: `feat/architecture-page`
- Base branch: `main`
- Base commit: `07c35c5`
- Final commit: `e0a2576`; merged to `main` as `cf98fe2` through pull request 18
- Status: completed and landed on `main`
- Last updated: 2026-12-23
- Last agent/tool: Claude Code

## Objective

An interactive page that shows how this system really works, derived from its code.

## User-visible outcome

`/admin/architecture`, linked from `/admin`, for platform administrators: Play
(three flows), Concepts, Tech stack, a details panel, light and dark themes.

## Context

The owner supplied a specification and accepted the proposed defaults.

## Scope

The data file, its gate, the layout, the page, its tests and its documentation.

## Non-goals

Publishing the page outside the application. Filling in any `why`.

## Acceptance criteria

The specification's quality checklist, encoded in `e2e/architecture-page.spec.ts`
and `src/lib/architecture/__tests__/layout.test.ts`.

## Relevant repository instructions

`shalomut-guardrails` for the new gate, `shalomut-verification` for evidence.

## Relevant architecture and contracts

`PROJECT_CONTEXT.md` ADR-057. No product contract, route handler or table changed.

## Decisions made

- Administrator-only, English, left to right, generic glyphs, no new dependency.
- Withheld: hostnames, regions, environment variable and secret names, exact limits.
- Left off: the webhook nothing sends, the external uptime monitor, LangGraph and
  a vector database (names without code behind them), and the heavy model,
  deployed contract version and production database version, which the
  repository does not state.

## Assumptions

None beyond the accepted defaults.

## Completed

Everything in scope.

## In progress

Nothing.

## Remaining

The `why` texts, which are the owner's to write and need no branch of their own.

## Changed files

See `git status`; `next-env.d.ts` was modified before this task and is not part of it.

## Verification evidence

### Passed

- `npm run typecheck`, `npm run lint`, `npm run build`.
- `npm test`: 1712 tests. `npm run verify:ai`: 639 tests.
- Every `lint:*` gate except `lint:skills`, run one by one.
- `npx playwright test`: the full suite, including the seven architecture specs,
  on a new database seeded with `MANAGER_ORGANIZATION_ID=local-dev-organization`
  and blank `OIDC_*`, as CI has them.
- All 25 flow steps, Concepts, Tech stack, dark theme and a 390px phone were
  read on screenshots.
- CI on pull request 18: `verify:core`, browser smoke, build and validate, CodeQL.

### Failed

- `npm run lint:skills`, on this machine only: git-ignored copies under
  `.claude/skills/` and a git-ignored `.agents/skills/project-history/`. None of
  them belongs to this branch, and a clean checkout does not have them.

### Blocked or not run

- `npm run verify:core` as one command: it stops at `lint:skills` here. Its other
  steps ran separately.
- `npm run verify:db`: no repository, schema or migration changed.
- The deployed page under an administrator's session. Without one it redirects
  to `/login`, which was checked after the merge.

### Environment

macOS, local Docker PostgreSQL on 5433, `next start` through Playwright, Chromium.

### Residual risk

The gate cannot tell whether a caption is still true.

## Failed approaches

Measuring the page straight after navigation reads the application's loading
screen instead; the spec waits for the page's own header.

## Known risks

An architectural change can leave the data file consistent and out of date.

## Approval gates

Confidentiality: asked and answered on 2026-12-23. Nothing beyond the withheld
list above is confidential; vendor names, the model name and file paths stay.
The merge used the administrator override on the owner's instruction.

## Questions requiring an owner decision

The `why` texts.

## Next concrete step

None: the task is closed.
