---
id: 12
group: "pr4-keyboard-traps"
dependencies: [11]
status: "completed"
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
- [x] Open modal detection: native `<dialog>` matching `:modal`, or a visible element with `aria-modal="true"` (role `dialog`/`alertdialog`).
- [x] With a modal open, the walk cycling within the modal is **not** reported as `keyboard-trap` or `keyboard-focus-loop`.
- [x] After the walk, the check focuses inside the modal, presses Escape, and passes if the dialog is no longer open/visible or focus is outside it; otherwise reports `keyboard-modal-escape` targeting the dialog.
- [x] The behaviour (the modal is closed afterwards) is noted in the function's JSDoc.
- [x] Browser fixtures, all three browsers: native modal `<dialog>` closed by Escape → no finding; custom `aria-modal` dialog ignoring Escape → one finding; custom dialog with a focus trap that closes on Escape → no finding.
- [x] Build, unit, browser suite, lint, format pass.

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

## Execution Notes

**Drupal core (read from the test site's copy, `tmp/pwtest-96qbHvOyMT/docroot/core/`).**
- `misc/dialog/dialog.jquery-ui.js` overrides jQuery UI's `_createWrapper`. The `.ui-dialog` wrapper gets `tabIndex=-1`, `role="dialog"`, and `aria-modal="true"` when `modal` is set. Its keydown handler:
  - closes the dialog on Escape (`closeOnEscape`);
  - wraps Tab from the last tabbable to the first, and Shift+Tab from the first to the last, after a zero delay (`this._delay`). This applies to every dialog, modal or not.
- `assets/vendor/jquery.ui/ui/widgets/dialog.js`, `_createOverlay`: modal dialogs only get a `.ui-widget-overlay` and a document `focusin` handler that sends focus outside every `.ui-dialog` back into the topmost modal. `close()` focuses the opener, then hides the wrapper.
- `misc/dialog/dialog.js`: `showModal()` opens with `modal: true`.
- `lib/Drupal/Core/Ajax/OpenOffCanvasDialogCommand.php`: the off-canvas tray is `modal: FALSE` (classes `ui-dialog-off-canvas ui-dialog-position-*`, content `#drupal-off-canvas`). It still gets the Tab wrap and closes on Escape.

**Detection** (`src/internal/keyboard-modal.ts`, `findOpenModal()`, one in-page function used everywhere). A modal is any of:
- `dialog:modal`;
- a visible `[aria-modal="true"]` with role `dialog` or `alertdialog` (Drupal's modals);
- as a fallback for jQuery UI without `aria-modal`, a visible `.ui-dialog` while a `.ui-widget-overlay` is visible.

If several match, the last visible one in document order is taken as topmost (noted in a code comment).

**Containment.**
- With a modal open, `walkFocus()` gets the modal as `container`: the sentinel (`tabindex=0`) goes at the modal's start (or end, going backward), only its candidates count towards the budget, and focus outside it ends the walk as `left-document`.
- A budget-exhausted walk inside a modal counts as complete, never a trap.
- The loop rule only counts elements inside the modal.
- Loops are now confirmed lazily: only when an element is unreached by every walk so far. Drupal's deferred refocus made the batched and press-by-press walks disagree about harmless loops.
- A confirmed trap whose elements are all in one dialog (`dialog`, `[role=dialog]`, `[role=alertdialog]`) is treated as containment: Escape is tested on that dialog. If Escape releases focus, the trap is dropped. Otherwise it is reported as `keyboard-trap` on the dialog itself, with a dialog-specific description and one finding for both directions. Without this, Drupal's off-canvas tray would be flagged as a trap.

**Escape check** (`pressEscapeIn()`).
- Focuses the first focusable non-text control in the dialog, then any control, then the dialog itself, and presses Escape.
- Polls every 50 ms for up to 500 ms (`ESCAPE_WAIT_MS`) for the dialog to be disconnected, closed (`<dialog>.open` false), not rendered, or no longer containing focus.
- `keyboard-modal-escape` is reported (target: the modal) only on timeout.
- A modal nothing inside of which can take focus gives a warning.
- A modal matching `exclude` is walked but not Escape-tested.
- Closed dialogs are not reopened; the JSDoc of `collectKeyboardTrapFindings()` and of the `keyboardTraps` option says so.
- Afterwards the check blurs and restores scroll.

**Fixtures** (`tests/a11y-checks/keyboard-modals.spec.ts`, 9 tests × 3 browsers, also stable over `--repeat-each 5`: 420/420 keyboard tests):
- Native modal closed by Escape: no finding, and closed afterwards.
- `aria-modal` dialog ignoring Escape: exactly one `keyboard-modal-escape` on `#terms`.
- Focus-trapped modal closing on Escape: nothing.
- The same closing after a 300 ms animation: nothing.
- Focus-trapped modal ignoring Escape: only `keyboard-modal-escape`, no trap.
- Drupal modal (markup and behaviour reproduced from core): nothing, and closed afterwards.
- Drupal off-canvas (non-modal, wraps Tab, closes on Escape): nothing.
- Off-canvas-style dialog ignoring Escape: one `keyboard-trap` on `.ui-dialog`, for Tab and Shift+Tab.

The Task 10 and 11 fixtures all still pass.

**Timings** (Chromium, `collectKeyboardTrapFindings`):

| Page | Check | WCAG scan |
|---|---|---|
| 157 tabbables, clean | 164–186 ms | 414–496 ms |
| 1007 tabbables, clean | 1257–1284 ms | 1346–1390 ms |
| 157 tabbables, `aria-modal` focus-trap dialog open | 49–58 ms | 406 ms |
| 157 tabbables, native modal open | 50–59 ms | 247–253 ms |
| 1007 tabbables, `aria-modal` dialog open | 89–93 ms | 1337–1361 ms |

