---
id: 5
group: "pr2-accessible-names"
dependencies: [4]
status: "completed"
created: 2026-12-09
skills:
  - typescript
  - axe-core
complexity_score: 5
---
# Accessible names check: module, Label in Name, and default-on wiring (#403)

## Objective
Create the accessible-names check with its Label in Name (WCAG 2.5.3) detection, export it publicly, enable it by default inside `checkAccessibility()` with the `accessibleNames: false` opt-out, and add the Drupal wrapper.

## Skills Required
- `typescript`: new module, wiring, Drupal wrapper.
- `axe-core`: running only the experimental `label-content-name-mismatch` rule.

## Acceptance Criteria
- [x] Branch `463-2-accessible-names` created from `463-1-shared-setup`.
- [x] New module `packages/playwright-testing/src/accessible-names.ts` exports `collectAccessibleNameFindings(page, options)` and `checkAccessibleNames(page, testInfo, options)`; both re-exported from `index.ts`.
- [x] ~~Label in Name uses axe with only `label-content-name-mismatch` enabled~~ Removed by user decision: in axe-core 4.14 the rule is no longer experimental and is enabled by default (tags `wcag21a`, `wcag253`), so the existing WCAG scan already reports Label in Name. Minimum `@axe-core/playwright` raised to `^4.14.0` in both packages so every consumer gets it; the names check does not run the rule.
- [x] `checkAccessibility()` calls `checkAccessibleNames()` after the WCAG scan unless `accessibleNames === false`; results go to the `names` baseline kind.
- [x] Drupal package exports a thin `checkAccessibleNames()` wrapper applying Drupal option defaults (mirroring its `checkAccessibility()` wrapper).
- [x] Browser fixtures: ~~Label in Name positive/negative fixtures~~ (removed with Label in Name); `checkAccessibleNames` on a clean page passes without writing a baseline file, in all three browsers via `npm run test:a11y-checks`. Exclude coverage arrives with Task 6's first detection.
- [x] `npm run build:all && npm run test:all && npm run lint && npm run format:check` pass.
- [x] The commit enabling the check by default is marked breaking (`feat(a11y)!:` with a `BREAKING CHANGE:` footer explaining the new default and the opt-out).

Use your internal Todo tool to track these and keep on track.

## Technical Requirements
- Reuse Task 2's `assertCheckFindings()` and Task 1's `names` kind; no new dependency.

## Input Dependencies
- Tasks 1–3 (infrastructure), Task 4 (PR 1 branch pushed; stack on it).

## Output Artifacts
- `accessible-names.ts` module extended by Task 6.

## Implementation Notes
<details>

- Experimental axe rules are not run by tag-based selection by default. Use `new AxeBuilder({ page }).withRules(["label-content-name-mismatch"])`; confirm it runs even though experimental (if axe needs `options({ rules: { "label-content-name-mismatch": { enabled: true } } })` as well, add it). Record the axe version tested in the PR.
- **Ordering fix (decided during Task 2 review):** the WCAG assertion is a hard `expect`, so a WCAG failure would stop later checks, and stale entries of a shared in-code `baseline` are reported during the WCAG step (entries matched only by a new check would be wrongly flagged stale). Restructure `checkAccessibility()` so it **scans first, asserts last**: run the best-practice scan + soft assertion, run the WCAG axe scan (and its violation screenshot), then run the new checks (names → focus states → keyboard, each soft-asserted, sharing `sharedBaselineMatches`), and only then dispatch the hard WCAG assertion, which reports shared stale entries after every check has contributed matches. Keep existing tests green; add one test proving a WCAG failure no longer prevents the names check from running.
- Unit test (vitest, mocked AxeBuilder like `accessible-screenshot.test.ts`): wiring calls the check by default and skips it with `accessibleNames: false`.
- Test philosophy (copy for test work): write a few tests, mostly integration. Test custom logic, critical workflows, edge cases, and integration points. Do not test third-party/framework behaviour (do not re-test axe's rule logic beyond one positive/negative fixture), trivial getters, or obvious code.
</details>
