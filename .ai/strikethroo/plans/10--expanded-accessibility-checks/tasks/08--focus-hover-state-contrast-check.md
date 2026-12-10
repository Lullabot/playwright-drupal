---
id: 8
group: "pr3-focus-states"
dependencies: [7]
status: "pending"
created: 2026-12-09
skills:
  - playwright
  - axe-core
complexity_score: 5
---
# Focus and hover state contrast check (#401)

## Objective
For every keyboard-focusable element, apply real hover and real focus states and re-run axe `color-contrast` scoped to that element, reporting state-specific findings; enable it by default with the `focusStates: false` opt-out.

## Skills Required
- `playwright`: real hover/focus input via existing helpers.
- `axe-core`: scoped `color-contrast` runs.

## Acceptance Criteria
- [ ] Branch `463-3-focus-states` created from `463-2-accessible-names`.
- [ ] New module `packages/playwright-testing/src/focus-state-contrast.ts` exports `collectFocusStateContrastFindings(page, options)` and `checkFocusStateContrast(page, testInfo, options)`; re-exported from `index.ts`; Drupal wrapper added.
- [ ] Elements: `a[href]`, `button`, `input`, `select`, `textarea`, `summary`, `[tabindex]` with `tabIndex >= 0`; excluding disabled, hidden, inert, and `exclude`-matched elements.
- [ ] For each element and each state (hover, focus): state applied with `interaction-states.ts` / `hover.ts` / `focus.ts`; axe `color-contrast` run including only that element; findings reported as `hover-state-color-contrast` / `focus-state-color-contrast`.
- [ ] Page left neutral afterwards (no hover, active element blurred).
- [ ] `checkAccessibility()` calls it after the names check unless `focusStates === false`; `focus-states` baseline kind.
- [ ] Browser fixtures (all three browsers): link that fails contrast only on hover → hover finding only; button failing only on focus → focus finding only; element passing in all states → none.
- [ ] Runtime recorded in the PR: time added on a fixture with ~150 links.
- [ ] Build, unit, browser suite, lint, format pass. Enabling commit is `feat(a11y)!:` with `BREAKING CHANGE:` footer.

Use your internal Todo tool to track these and keep on track.

## Technical Requirements
- No element cap (per plan). Reuse a single axe injection and the Task 2 helpers.

## Input Dependencies
- Task 7 (PR 2 delivered; stack on its branch). Tasks 2–3 helpers.

## Output Artifacts
- Focus/hover check for PR 3.

## Implementation Notes
<details>

- Performance: avoid constructing a new `AxeBuilder` per element if it re-injects axe each time. Preferred: inject axe once, then `page.evaluate` calling `axe.run(element, { runOnly: ["color-contrast"] })` per element/state. Measure both if unsure and pick the faster.
- `color-contrast` may return `incomplete` (e.g. background images); ignore incomplete results, consistent with existing scans that only assert on `violations`.
- Mobile/touch projects: hover may be emulated differently; document what happens, do not special-case unless a test proves it necessary.
- Test philosophy (copy for test work): write a few tests, mostly integration. Test custom logic, critical workflows, edge cases, and integration points. Do not test third-party behaviour or obvious code.
</details>
