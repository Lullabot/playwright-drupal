---
id: 2
group: "pr1-shared-setup"
dependencies: [1]
status: "completed"
created: 2026-12-09
skills:
  - typescript
  - vitest
complexity_score: 5
---
# Check options, findings adapter, and Drupal pass-through

## Objective
Add the per-check opt-out options and the shared plumbing every new check will use to report findings through the baseline dispatcher, without enabling any check yet (PR 1 must not change existing behaviour).

## Skills Required
- `typescript`: options type, adapter, orchestration seam.
- `vitest`: tests for the adapter and pass-through.

## Acceptance Criteria
- [x] `AccessibilityOptions` gains `accessibleNames?: boolean`, `focusStates?: boolean`, `keyboardTraps?: boolean` (documented as default `true`) and `keyboardTrapIframeExclude?: string[]` (CSS selectors of iframes to skip in the keyboard walk), with JSDoc.
- [x] A shared internal helper converts a check's findings (`{ rule, targets[], description, helpUrl? }[]`) into the axe-results shape `dispatchAssertion()` consumes, and runs the assertion for a given new scan kind with `expect.soft`.
- [x] A shared helper generates stable CSS selectors for elements using axe-core's selector generation (no new dependency), so targets match `normalizeTarget()` conventions.
- [x] `checkAccessibility()` has a clearly marked seam after the WCAG scan where checks will run in the order names → focus states → keyboard (last). No check is called yet.
- [x] The Drupal `checkAccessibility()` wrapper (`src/util/accessible-screenshot.ts` / `src/drupal-preset.ts`) passes the new options through unchanged; covered by a test.
- [x] `npm run build:all && npm run test:all && npm run lint && npm run format:check` pass, and existing tests are unchanged. (Executed with `test:all` substituted by `npm run test:unit && npm test --workspace=@lullabot/playwright-testing && npm run test:a11y-checks` to avoid the DDEV suite; existing tests changed only their import paths for the moved internal helpers.)

Use your internal Todo tool to track these and keep on track.

## Technical Requirements
- Generic logic stays in `packages/playwright-testing`; the Drupal package must not add logic beyond pass-through.
- No new npm dependencies.

## Input Dependencies
- Task 1: new `ScanKind`s and the findings-only dispatcher branch.

## Output Artifacts
- Options and helpers used by Tasks 5, 6, 8, 11, 12, 13.

## Implementation Notes
<details>

- Suggested module: `packages/playwright-testing/src/a11y-check-findings.ts` containing the `CheckFinding` type, `findingsToAxeResults()`, and `assertCheckFindings(page, testInfo, kind, label, findings, inCodeBaseline?)`. Exported via `index.ts` (`export *`) per repo convention.
- Selector generation: after injecting axe (via `AxeBuilder` or `page.addScriptTag` with `require.resolve("axe-core")`), call `axe.utils.getSelector(element)` in the page. `axe-core` is a transitive dependency of `@axe-core/playwright`; confirm import path resolves in the built package and in `npm run test:consumer` (Task 4). If injecting axe proves awkward, document the alternative chosen in the PR.
- The `exclude` option must be honoured by every new check; provide a small in-page helper `isExcluded(el, selectors)` (`el.closest(selector)`) in the same module.
- Do not wire option defaults into behaviour yet; each check's PR flips its own default.
- Test philosophy (copy for test work): write a few tests, mostly integration. Test custom logic, critical workflows, edge cases, and integration points. Do not test third-party/framework behaviour, trivial getters, or obvious code. Combine related scenarios.
</details>
