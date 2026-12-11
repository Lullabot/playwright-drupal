---
id: 8
group: "pr3-focus-states"
dependencies: [7]
status: "completed"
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
- [x] Branch `463-3-focus-states` created from `feature/463-expanded-a11y-checks` after PR 2 merged.
- [x] New module `packages/playwright-testing/src/focus-state-contrast.ts` exports `collectFocusStateContrastFindings(page, options)` and `checkFocusStateContrast(page, testInfo, options)`; re-exported from `index.ts`; Drupal wrapper added.
- [x] Elements: `a[href]`, `button`, `input`, `select`, `textarea`, `summary`, `[tabindex]` with `tabIndex >= 0`; excluding disabled, hidden, inert, and `exclude`-matched elements.
- [x] For each element and each state (hover, focus): state applied with `interaction-states.ts` / `hover.ts` / `focus.ts`; axe `color-contrast` run including only that element; findings reported as `hover-state-color-contrast` / `focus-state-color-contrast`.
- [x] Page left neutral afterwards (no hover, active element blurred).
- [x] `checkAccessibility()` calls it after the names check unless `focusStates === false`; `focus-states` baseline kind.
- [x] Browser fixtures (all three browsers): link that fails contrast only on hover → hover finding only; button failing only on focus → focus finding only; element passing in all states → none.
- [x] Runtime measured on a fixture with ~150 links (see Execution Notes); goes into the PR 3 body in task 09.
- [x] Build, unit, browser suite, lint, format pass. Enabling commit is `feat(a11y)!:` with `BREAKING CHANGE:` footer.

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

## Execution Notes

- Resting failures are excluded: one batched axe `color-contrast` run over all candidates at rest records the failing nodes (`elementRef`); state violations on those nodes are dropped, so the WCAG scan alone reports them.
- Focus uses `el.focus({ focusVisible: true, preventScroll: true })`, so `:focus-visible` styles apply in Chromium, Firefox and WebKit even after a pointer click (fixture proves it; without the option the fixture fails in all three).
- Hover uses `page.mouse.move()` to the centre of the element after an in-page hit test (covered elements are not hovered), instead of `locator.hover()`, which waits for actionability and could stall on covered or visually hidden elements. Clean-up reuses `clearHover()` and `blurActiveElement()`; scroll position is restored.
- CSS transitions are finished before measuring (otherwise `a { transition: color .2s }` hid every hover failure).
- axe runs only when the state changes a contrast-related computed style of the element, its descendants or ancestors (and their `::before`/`::after`) compared with rest.
- Style-group deduplication (fixes the quadratic runtime): elements whose outcome cannot differ are grouped and checked once through the first member (hovered/focused once, one axe run per state); each member gets its own finding (axe `getSelector`), and resting-failure suppression stays per element. Group key: tag, class, inline style, attribute names, values of `aria-current`/`aria-expanded`/`aria-pressed`/`aria-selected`/`role`/`type`; descendant structure (tag, class, style, depth), text presence and resting failure per node; resting contrast-related styles (incl. pseudo-elements) of the element, descendants and ancestors up to the first opaque, image-free background; opacity/filter/blend of the ancestors above; and the set of hover/focus rules matched by each of those nodes (state pseudo-classes rewritten to `:where(*)`, so structural selectors like `li:last-child a:hover` split groups).
- Not grouped (checked alone): multi-line or box-less elements, background images/gradients anywhere in that chain or on pseudo-elements, anything in axe's element stack at the centre other than the element's own descendants and background ancestors. If a stylesheet cannot be read (cross-origin and the re-fetch fails), nothing is grouped. Assumption: scripts reacting to hover/focus treat identical elements identically.
- Fixtures (3 browsers): 300 identical menu links with a bad `:hover` → 300 findings with 2 axe runs; splits by parent background, backdrop sibling (stack), inline style and `li:last-child`; resting-failure member; cross-origin stylesheet fetchable (grouped, 2 runs) vs unreadable (4 runs, same findings). Mutation checks: disabling the stack check or the rule matching makes the split fixtures fail.
- Runtime with grouping (scratch benchmark: N links + 6 form controls, hover changes link colour, every 50th link fails on hover):
  - chromium 156 focusables: WCAG 425–450 ms, focus-states 246–251 ms
  - chromium 406: WCAG 672–687 ms, focus-states 362–370 ms
  - chromium 1006: WCAG 1371–1374 ms, focus-states 626–641 ms
  - firefox 1006: WCAG 2110–2166 ms, focus-states 980–984 ms
  - webkit 1006: WCAG 1272–1334 ms, focus-states 565–581 ms
  - chromium 1006 with 300 extra state rules + 2000 other rules: WCAG 1372–1423 ms, focus-states 789–801 ms
- Before grouping (per element, with the style-change skip): chromium 156 → 2760 ms, 1006 → ~52 s; this is still the cost when nothing can be grouped (every element unique, or a stylesheet unreadable). A `page.mouse.move()` costs about one frame (~17 ms Chromium/WebKit, ~9 ms Firefox) and each `color-contrast` run ~13 ms at 150 links, ~50 ms at 1000 links.
- Orchestrator review (2026-12-10): first version was correct but quadratic (156 / 406 / 1006 focusables: 2.8 s / 10.4 s / 52.6 s in Chromium). The user chose style-group deduplication over a cap or opt-in default. Re-measured independently after grouping: Chromium 0.25 s at 156, 0.66 s at 1006; Firefox 1.0 s at 1006. Added a 5 s timeout to the cross-origin stylesheet re-fetch. Committed as d156538.
