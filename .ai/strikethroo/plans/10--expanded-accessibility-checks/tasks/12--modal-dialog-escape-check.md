---
id: 12
group: "pr4-keyboard-traps"
dependencies: [11]
status: "pending"
created: 2026-12-09
skills:
  - playwright
  - typescript
complexity_score: 4
---
# Open modal dialog containment and Escape check (#402)

## Objective
When a modal dialog is open, treat Tab cycling inside it as allowed, then verify Escape releases focus; report `keyboard-modal-escape` when it does not.

## Skills Required
- `playwright`, `typescript`.

## Acceptance Criteria
- [ ] Open modal detection: native `<dialog>` matching `:modal`, or a visible element with `aria-modal="true"` (role `dialog`/`alertdialog`).
- [ ] With a modal open, the walk cycling within the modal is **not** reported as `keyboard-trap` or `keyboard-focus-loop`.
- [ ] After the walk, the check focuses inside the modal, presses Escape, and passes if the dialog is no longer open/visible or focus is outside it; otherwise reports `keyboard-modal-escape` targeting the dialog.
- [ ] The behaviour (the modal is closed afterwards) is noted in the function's JSDoc.
- [ ] Browser fixtures, all three browsers: native modal `<dialog>` closed by Escape → no finding; custom `aria-modal` dialog ignoring Escape → one finding; custom dialog with a focus trap that closes on Escape → no finding.
- [ ] Build, unit, browser suite, lint, format pass.

Use your internal Todo tool to track these and keep on track.

## Technical Requirements
- Close controls other than Escape are not exercised (plan: Escape or a close control; Escape is the automated check — do not click arbitrary buttons).

## Input Dependencies
- Task 11.

## Output Artifacts
- Modal handling in `keyboard-traps.ts`.

## Implementation Notes
<details>

- Only one modal is assumed open at a time; if several match, use the topmost visible one (last in DOM order among visible matches) and mention the assumption in a code comment.
- Test philosophy (copy for test work): write a few tests, mostly integration. Test custom logic, critical workflows, edge cases, and integration points. Do not test third-party behaviour or obvious code.
</details>
