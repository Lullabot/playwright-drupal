---
id: 13
group: "pr4-keyboard-traps"
dependencies: [12]
status: "completed"
created: 2026-12-09
skills:
  - playwright
  - typescript
complexity_score: 4
---
# Iframe fallback for the keyboard walk (#402)

## Objective
Treat each iframe as one opaque stop with a capped budget of extra Tab presses; warn (never fail) when focus does not come back out; skip iframes matching `keyboardTrapIframeExclude`.

## Skills Required
- `playwright`, `typescript`.

## Acceptance Criteria
- [x] When the active element is an iframe, the walk keeps pressing Tab up to a fixed cap (suggested 50, as a module constant) while the active element remains that iframe.
- [x] If focus returns to the parent document, the walk continues normally and the iframe counts as one stop.
- [x] If the cap is reached, a test annotation of type `Accessibility warning` names the iframe (selector and `src`), the walk continues past it, and **no** finding is produced.
- [x] Iframes matching `keyboardTrapIframeExclude` (and `exclude`) are skipped: focus is moved past them without walking inside.
- [x] Browser fixtures, all three browsers: page with an iframe containing two links → no finding, no warning; iframe whose content traps focus → warning only; excluded trapping iframe → neither.
- [x] Build, unit, browser suite, lint, format pass.

Use your internal Todo tool to track these and keep on track.

## Technical Requirements
- Trap detection inside iframes is out of scope; only the fallback is implemented.

## Input Dependencies
- Task 12.

## Output Artifacts
- Completed keyboard-trap check for PR 4.

## Implementation Notes
<details>

- Moving past an excluded/stuck iframe: focus the next tabbable element after the iframe in DOM order via `page.evaluate`, then resume the walk.
- `srcdoc` iframes work with `page.setContent()` fixtures and need no server.
- Test philosophy (copy for test work): write a few tests, mostly integration. Test custom logic, critical workflows, edge cases, and integration points. Do not test third-party behaviour or obvious code.
</details>

## Execution Notes

**Algorithm** (`src/internal/keyboard-walk.ts`). Pages with child frames are walked press by press. After each press, the in-page `frameSample()` returns the focused element's id and whether it is an iframe or frame, and whether that iframe matches `skipIframes`.

While the sample is the same iframe as before:
- the press is neither recorded nor counted towards the press budget;
- after `IFRAME_TAB_CAP` (50) such presses, the iframe goes into `stuckIframes`;
- `skipPast()` then focuses the next tabbable element after the iframe in document order (before it, going backward). If there is none, the walk ends as `left-document`.

An iframe matching `skipIframes` is moved past the same way as soon as Tab enters it.

As a result an iframe is one opaque stop and never makes the trail look like a stall. `analyzeWalk()` still treats any trap involving an iframe as inconclusive, as a backstop. Elements inside iframes are never in the unreached list, because the list is queried in the parent document only.

**Check** (`src/keyboard-traps.ts`).
- New option `keyboardTrapIframeExclude`. The walk skips those iframes and iframes matching `exclude`.
- `stuckIframes` from every walk (forward, backward, confirmation) are de-duplicated by selector. Each produces one `onWarning` message per call: "focus stayed inside the iframe `<selector>` (src: `<src | srcdoc | about:blank>`) for 50 Tab presses, so the walk moved past it…". `checkKeyboardTraps()` and `checkAccessibility()` turn it into an `Accessibility warning` annotation.
- `checkAccessibility()` passes `keyboardTrapIframeExclude` through (default `[]`), with unit tests. The Drupal wrapper tests cover the pass-through.
- JSDoc for `AccessibilityOptions.keyboardTrapIframeExclude`, `KeyboardTrapOptions`, `collectKeyboardTrapFindings()` and `walkFocus()` is updated.

**Cross-browser.** Same-origin (`srcdoc`) and cross-origin (`page.route`, `https://example.test/` embedding `https://embed.test/`; `contentDocument` is `null`) behave identically in Chromium, Firefox and WebKit:
- the parent's `activeElement` stays the iframe while focus is inside;
- Tab past the frame's last control returns focus to the parent's next element;
- the parent can move focus out of a cross-origin frame with `focus()`;
- an iframe with `tabindex="-1"` is not a stop (its content is skipped) in all three;
- an iframe with no focusable content produces no stop or warning.

**Fixtures** (`tests/a11y-checks/keyboard-iframes.spec.ts`, 6 tests × 3 browsers):
- two-link iframe: no finding, no warning;
- a player-style iframe with four controls, a text-only iframe and a `tabindex="-1"` iframe: no finding, no warning, and `#after` is reached;
- an iframe that cancels every Tab: one warning for the whole check call, no finding. Both walks are `left-document` with stops `#before #widget #after` (reversed going backward);
- the trapping iframe excluded via `keyboardTrapIframeExclude` and via `exclude`: neither a finding nor a warning;
- cross-origin: the links iframe passes and the trapping one gives exactly one warning with its `src`.

The Task 11 iframe test now checks that a 40-link iframe on a page with a budget of 16 presses neither exhausts the budget nor warns. All keyboard specs passed 306/306 with `--repeat-each 3`.

**Timings** (Chromium, `collectKeyboardTrapFindings`):

| Page | Check | WCAG scan |
|---|---|---|
| 156 tabbables | 170–239 ms | 410–474 ms |
| 156 tabbables + 3 iframes (player, links, one trapping) | 355–371 ms | 538–546 ms |

