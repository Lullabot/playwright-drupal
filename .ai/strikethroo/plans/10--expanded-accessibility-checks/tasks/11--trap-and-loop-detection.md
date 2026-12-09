---
id: 11
group: "pr4-keyboard-traps"
dependencies: [10]
status: "pending"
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
- [ ] `keyboard-traps.ts` exports `collectKeyboardTrapFindings(page, options)` and `checkKeyboardTraps(page, testInfo, options)`; re-exported from `index.ts`; Drupal wrapper added.
- [ ] `keyboard-trap`: in either direction, focus stalls on one element or cycles within a subset without returning to start or leaving the document before the budget runs out. Targets: the stalled/cycling elements.
- [ ] `keyboard-focus-loop`: the walk returns to its start before visiting every visible tabbable element (outside any open modal). Targets: unreached elements.
- [ ] Runs last in `checkAccessibility()` unless `keyboardTraps === false`; `keyboard` baseline kind; enabling commit is `feat(a11y)!:` with `BREAKING CHANGE:` footer.
- [ ] Browser fixtures, all three browsers. **Detects**: forward trap (keydown handler forcing focus back), reverse-only trap, premature loop. **Must not flag**: radio group / toolbar with roving tabindex, `aria-activedescendant` listbox, non-modal dialog/popover whose focus flows onward.
- [ ] Build, unit, browser suite, lint, format pass.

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
