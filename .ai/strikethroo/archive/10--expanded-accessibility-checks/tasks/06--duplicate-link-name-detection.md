---
id: 6
group: "pr2-accessible-names"
dependencies: [5]
status: "completed"
created: 2026-12-09
skills:
  - typescript
  - playwright
complexity_score: 4
---
# Duplicate link name detection (#403)

## Objective
Add `duplicate-link-name` findings to the accessible-names check: links whose computed accessible names match but whose destinations differ.

## Skills Required
- `typescript`: grouping logic.
- `playwright`: computing accessible names in the browser.

## Acceptance Criteria
- [x] `collectAccessibleNameFindings()` also returns `duplicate-link-name` findings, one per group of links sharing a name but resolving to two or more different URLs; targets list every link in the group.
- [x] Names are the **computed** accessible name (includes visually hidden text, `aria-label`, `aria-labelledby`), compared after trimming, collapsing whitespace, and lower-casing.
- [x] URLs compared as absolute URLs with the fragment removed when the rest equals the current page (fragment-only differences on the same page count as the same URL).
- [x] Links with empty names, hidden/inert links, and `exclude`-matched links are skipped.
- [x] Browser fixtures, all three browsers: (a) two "Read more" links to different URLs → one finding; (b) "Read more" + distinct visually hidden text → no finding; (c) two identical names to the same URL → no finding.
- [x] `npm run build:all && npm run test:all && npm run test:a11y-checks` pass. (Verified with `npm run build:all && npm run test:unit && npm test --workspace=@lullabot/playwright-testing && npm run test:a11y-checks && npm run lint && npm run format:check` in place of `test:all`, which also runs the bats suite.)

Use your internal Todo tool to track these and keep on track.

## Technical Requirements
- Same module as Task 5; same `names` baseline kind.

## Input Dependencies
- Task 5.

## Output Artifacts
- Completed accessible-names check for PR 2.

## Implementation Notes
<details>

- Computing names: iterate `page.locator("a[href]")` and use Playwright's accessibility snapshot (`locator.ariaSnapshot()` on Playwright ≥ 1.49 or `page.accessibility.snapshot()` where available) or compute in-page with axe's `axe.commons.text.accessibleText(el)` after axe is injected (already done by Task 2's selector helper). Pick one approach that works on the peer-dependency minimum (`@playwright/test` 1.50) and say which in the PR. Avoid per-link round-trips where possible: a single `page.evaluate()` returning `{ selector, name, href }[]` is preferred.
- Test philosophy (copy for test work): write a few tests, mostly integration. Test custom logic (grouping/normalisation is custom logic worth testing), critical workflows, edge cases, and integration points. Do not test third-party behaviour or obvious code.
</details>
