---
id: 11
group: "pr4-keyboard-traps"
dependencies: [10]
status: "completed"
created: 2026-12-09
skills:
  - typescript
  - playwright
complexity_score: 5
---
# Trap and premature-loop detection, default-on wiring (#402)

## Objective
Turn forward and reverse walk results into `keyboard-trap` and `keyboard-focus-loop` findings, export the check, and enable it by default as the **last** check in `checkAccessibility()` with the `keyboardTraps: false` opt-out.

## Skills Required
- `typescript`: detection logic, wiring.
- `playwright`: fixtures.

## Acceptance Criteria
- [x] `keyboard-traps.ts` exports `collectKeyboardTrapFindings(page, options)` and `checkKeyboardTraps(page, testInfo, options)`; re-exported from `index.ts`; Drupal wrapper added.
- [x] `keyboard-trap`: in either direction, focus stalls on one element or cycles within a subset without returning to start or leaving the document before the budget runs out. Targets: the stalled/cycling elements.
- [x] `keyboard-focus-loop`: the walk returns to its start before visiting every visible tabbable element (outside any open modal). Targets: unreached elements.
- [x] Runs last in `checkAccessibility()` unless `keyboardTraps === false`; `keyboard` baseline kind; enabling commit is `feat(a11y)!:` with `BREAKING CHANGE:` footer.
- [x] Browser fixtures, all three browsers. **Detects**: forward trap (keydown handler forcing focus back), reverse-only trap, premature loop. **Must not flag**: radio group / toolbar with roving tabindex, `aria-activedescendant` listbox, non-modal dialog/popover whose focus flows onward.
- [x] Build, unit, browser suite, lint, format pass.

Use your internal Todo tool to track these and keep on track.

## Technical Requirements
- Use only `walkFocus()` output plus a list of visible tabbable elements; no arrow keys.

## Input Dependencies
- Task 10.

## Output Artifacts
- Working keyboard-trap check extended by Tasks 12–13.

## Implementation Notes
<details>

- Visible tabbable elements: same selector set as Task 8 plus `[contenteditable]`, filtered by visibility, `inert`, `disabled`, and `exclude`. Compare against the union of stops from both walks to avoid double-reporting.
- A cycle is "within a subset" when the same stop sequence repeats before `returned-to-start`; report the repeating subset once.
- Test philosophy (copy for test work): write a few tests, mostly integration. Detection logic is custom logic and worth testing; must-pass fixtures are critical. Do not test third-party behaviour or obvious code.
</details>

## Execution Notes

**Status.** Every criterion is met except the commit criterion: the coordinator makes the enabling `feat(a11y)!:` commit with a `BREAKING CHANGE:` footer. So the "runs last" criterion stays unticked and `status` is `in-progress`. The wiring itself is done and unit-tested: the check runs after focus states and before the hard WCAG assertion, with default `keyboardTraps = true`, the `keyboard` kind, `CHECK_LABELS.keyboard`, `exclude`, `baseline` and `sharedBaselineMatches`.

**Files.**
- `src/keyboard-traps.ts` (public): `collectKeyboardTrapFindings`, `checkKeyboardTraps`, `KeyboardTrapOptions`, `KeyboardTrapFinding`.
- `src/internal/keyboard-trap-analysis.ts`: the pure verdict and description logic, with unit tests.
- `src/internal/keyboard-walk.ts`: now returns a per-press `trail` and, with `keepElements`, an `elements` handle.
- `annotateCheckWarning()` was added to `src/internal/a11y-check-findings.ts`.
- Wiring is in `accessible-screenshot.ts`, the export in `index.ts`, and the Drupal wrapper and its test in `src/util/accessible-screenshot.ts` / `.test.ts`.
- `keyboardTrapIframeExclude` is left for Task 13.

**Detection rules (as implemented).** Each direction is walked once, with batched reads:
- `left-document`: no finding.
- `returned-to-start`: a loop candidate.
- `budget-exhausted`: a trap only if the second half of the per-press trail revisits elements from the first half and nothing else. The trapped elements are the distinct elements in that second half. Otherwise the walk is inconclusive:
  - focus was still reaching new elements;
  - fewer than 5 presses were recorded in the second half;
  - a trapped element is an iframe.

**Confirmation.** Every trap or loop candidate is walked again in the same direction, reading focus after every press. A trap is reported only for the elements that both walks agree on, compared by element identity in the page. If the second walk disagrees, or the two share no elements, nothing is reported and a warning is added.

**Findings.**
- `keyboard-trap`: one finding per direction, with targets in document order. A trap in both directions on the same targets becomes one finding.
- `keyboard-focus-loop`: reported only when at least one walk looped and neither walk was complete or inconclusive. Targets are the elements of a strict reachable list that no walk focused, including the confirmation walks and overshoot presses. The strict list is `a[href], button, input, select, textarea, summary, [tabindex], [contenteditable]` with `tabIndex >= 0`, excluding elements that are:
  - disabled, hidden inputs, or inside `[inert]`;
  - outside the topmost open modal (`dialog:modal` or a visible `[aria-modal="true"]`);
  - inside an editing host;
  - a `summary` not directly in a `details`, or inside a closed `<details>` other than its summary;
  - matched by `exclude`;
  - zero-size, not `visibility: visible`, or not visible to screen readers according to axe.

A radio button counts as reached if any radio in its group was.

**Fails safe.** An inconclusive walk produces no finding. Instead, `onWarning` gets the message, and `checkKeyboardTraps()` and `checkAccessibility()` turn it into an `Accessibility warning` annotation prefixed "Keyboard trap check:".

**Fixtures.** All three browsers, 16 tests × 3 = 48, all passing.
- Must not flag: roving toolbar and radio group, `aria-activedescendant` listbox, open `popover` plus non-modal `<dialog open>`, visually hidden skip link, closed `<details>` with links, focus-within menu and contextual-style reveal-on-focus, positive tabindex, and a focus handler that opens a submenu.
- Detected:
  - forward trap from a keydown handler, which also checks the page is left neutral;
  - forward trap from a focus handler;
  - reverse-only trap;
  - a trap in both directions reported once;
  - a cycle within a subset (targets `#x #y #z`);
  - a premature loop (target `#d`).
- No finding when the other direction reaches everything.
- An iframe holding focus gives a warning annotation only.

**Timings.** Scratch benchmark, Apple Silicon:

| Page | Browser | `collectKeyboardTrapFindings` | WCAG scan |
|---|---|---|---|
| 156 tabbables, clean | Chromium | 166–198 ms | 412–457 ms |
| 156 tabbables, one trap | Chromium | 432–450 ms | 397–405 ms |
| 1006 tabbables, clean | Chromium | 1387–1451 ms | 1337–1355 ms |
| 1006 tabbables, one trap | Chromium | 3043–3082 ms | 1342–1350 ms |
| 1006 tabbables, clean | Firefox | 1748–2008 ms | 2052–2105 ms |
| 1006 tabbables, one trap | Firefox | 3926–4043 ms | 2071–2137 ms |
| 1006 tabbables, clean | WebKit | 1721–1765 ms | 1252–1323 ms |
| 1006 tabbables, one trap | WebKit | 3299–3303 ms | 1246–1250 ms |

`checkAccessibility()` on the 156 page, 3 runs per browser. "All" is the defaults, best-practice included:

| Browser | Tracing | WCAG only | All | All except `keyboardTraps` |
|---|---|---|---|---|
| Chromium | off | 418–436 ms | 1082–1137 ms | 784–793 ms |
| Firefox | off | 594–846 ms | 1575–1623 ms | 1180–1206 ms |
| WebKit | off | 498–561 ms | 1304–1413 ms | 1000–1051 ms |
| Chromium | retain-on-failure | 439–464 ms | 1477–1558 ms | 832–852 ms |
| Firefox | retain-on-failure | 615–739 ms | 2081–2248 ms | 1269–1476 ms |
| WebKit | retain-on-failure | 543–656 ms | 2066–2118 ms | 1235–1246 ms |

Playwright tracing records every key press as an action, which roughly doubles the keyboard check's cost.

- Orchestrator verification (2026-12-10): test counts reproduced (217 / 308 / 117), TypeScript 5 clean for both packages. Committed as d19c83a (`feat(a11y)!:` with BREAKING CHANGE footer).
