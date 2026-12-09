---
id: 10
group: "pr4-keyboard-traps"
dependencies: [9]
status: "pending"
created: 2026-12-09
skills:
  - playwright
  - typescript
complexity_score: 5
---
# Keyboard walk engine (#402)

## Objective
Build the Tab / Shift+Tab walk that records the sequence of focused elements, handles browser differences, and stops on a bounded budget. Detection (Task 11), modal handling (Task 12), and iframes (Task 13) build on it.

## Skills Required
- `playwright`: keyboard input, active-element inspection across browsers.
- `typescript`: walk algorithm.

## Acceptance Criteria
- [ ] Branch `463-4-keyboard-traps` created from `463-3-focus-states`.
- [ ] New module `packages/playwright-testing/src/keyboard-traps.ts` with an internal `walkFocus(page, direction, options)` returning an ordered list of stops (`{ selector, isIframe }`) plus an end reason (`returned-to-start` | `left-document` | `budget-exhausted`).
- [ ] Starts from a neutral state (active element blurred, focus at document start) and restores a neutral state afterwards.
- [ ] Budget derived from the count of tabbable elements (e.g. `2 × count + 10`), so the walk always terminates.
- [ ] WebKit: links are included in the Tab order (use Alt/Option+Tab or equivalent so results match Chromium/Firefox); documented in code comments.
- [ ] Browser fixtures (all three browsers): a simple page yields the same forward stop order everywhere; reverse walk yields the reverse order; a composite widget with roving tabindex contributes exactly one stop.
- [ ] Unit/browser suites, lint, format pass.

Use your internal Todo tool to track these and keep on track.

## Technical Requirements
- Tab and Shift+Tab only; never arrow keys (so composite widgets are not mistaken for traps).
- Element identity uses Task 2's selector helper.

## Input Dependencies
- Task 9 (PR 3 delivered; stack on its branch). Tasks 2–3 helpers.

## Output Artifacts
- `walkFocus()` consumed by Tasks 11–13.

## Implementation Notes
<details>

- Detecting the active element: `page.evaluate(() => document.activeElement)` → selector via axe helper. When `activeElement` is `document.body` or null after the first press, treat as `left-document` (focus moved to browser chrome) — this is the normal end of a forward walk in most browsers.
- WebKit: Playwright's WebKit follows macOS Safari's default where Tab skips links. Press `Alt+Tab` in WebKit for each step (check `page.context().browser()?.browserType().name()`). Verify on Linux CI WebKit too; if behaviour differs by platform, detect by probing a two-link fixture at runtime instead of by browser name.
- Do not implement iframe or modal logic here beyond flagging `isIframe` on a stop.
- Test philosophy (copy for test work): write a few tests, mostly integration. Test custom logic, critical workflows, edge cases, and integration points. Do not test third-party behaviour or obvious code.
</details>
