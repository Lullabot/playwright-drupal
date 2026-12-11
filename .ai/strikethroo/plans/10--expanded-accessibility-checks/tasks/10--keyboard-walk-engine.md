---
id: 10
group: "pr4-keyboard-traps"
dependencies: [9]
status: "completed"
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
- [x] Branch `463-4-keyboard-traps` created from `feature/463-expanded-a11y-checks` after PR 3 merged.
- [x] New module `packages/playwright-testing/src/keyboard-traps.ts` with an internal `walkFocus(page, direction, options)` returning an ordered list of stops (`{ selector, isIframe }`) plus an end reason (`returned-to-start` | `left-document` | `budget-exhausted`). (Lives in `src/internal/keyboard-walk.ts` instead; see Execution Notes.)
- [x] Starts from a neutral state (active element blurred, focus at document start) and restores a neutral state afterwards.
- [x] Budget derived from the count of tabbable elements (e.g. `2 × count + 10`), so the walk always terminates.
- [x] WebKit: links are included in the Tab order (use Alt/Option+Tab or equivalent so results match Chromium/Firefox); documented in code comments.
- [x] Browser fixtures (all three browsers): a simple page yields the same forward stop order everywhere; reverse walk yields the reverse order; a composite widget with roving tabindex contributes exactly one stop.
- [x] Unit/browser suites, lint, format pass.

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

## Execution Notes

**Location.** `walkFocus()` lives in `packages/playwright-testing/src/internal/keyboard-walk.ts`, not `src/keyboard-traps.ts`. `index.ts` re-exports modules with `export *`, so once Task 11 adds `keyboard-traps.ts` to the index, an internal walk in that file would become public API. `src/internal/` is the existing home for non-public helpers. Task 11 creates `keyboard-traps.ts` with the public functions and imports the walk from there.

**API (for Tasks 11–13).** `walkFocus(page, "forward" | "backward", { budget?, batchSize? })` returns `{ direction, stops, endReason, presses, budget, tabbableCount }`. Each stop is `{ id, selector, isIframe, tabbableIndex }`:
- `id` identifies the element within one walk (first-visit order), for stall and cycle detection.
- `tabbableIndex` is the element's position among `TABBABLE_SELECTOR` candidates in document order (open shadow roots included, no visibility filter), or -1 when the element isn't a candidate.

Presses that leave focus in place are collapsed, so a stall is one stop and a cycle is a repeating tail. Stops end before the stop that ended the walk. The pure `classifyWalk()` and `walkBudget()` (`2 × count + 10`) are exported for reuse and are unit-tested.

**Starting point.** After `blur()`, Chromium keeps the sequential focus navigation starting point, so the next Tab goes to the element after the blurred one. Firefox and WebKit return to the document start. To start neutral in every browser, the walk focuses a temporary invisible sentinel:
- Forward: a `tabindex="1"` element prepended to `<body>`, which comes first in focus order, so positive tabindex is respected.
- Backward: a `tabindex="0"` element appended to `<body>`, which comes last.

If focus reaches the sentinel again, the walk ends as `left-document`.

Verified by mutation: replacing the sentinel with a plain blur fails the fixture in Chromium (forward and reverse) and Firefox (reverse).

Afterwards the walk removes the sentinel and listeners, blurs (including inside shadow roots), restores window scroll, and releases modifiers, all in `finally`.

Note for Task 12: an element outside an open modal `<dialog>` is inert, so the sentinel must go inside the dialog.

**End of document per browser.** In all three browsers, Tab past the last element sends `focusout` with `relatedTarget` set to null and `window` `blur`, and the Tab keyup still reaches the page with `document.activeElement === body`. After that, Chromium and WebKit go on to the sentinel. Firefox re-enters at an arbitrary element (seen: the third control). The walk ends at the first body, `!document.hasFocus()` or sentinel sample.

**WebKit.** Playwright's WebKit on macOS skips links and buttons with Tab, reaching only text fields, selects and `tabindex` elements. Alt+Tab reaches every control, and Firefox treats Alt+Tab as no navigation at all. The walk probes once per browser context (a probe element plus a probe link, with probe keys kept from page handlers): Tab first, then Alt+Tab. It is not chosen by browser name, so Linux WebKit, which may include links by default, is handled. CI on Linux was not run here.

**Speed.** Focus is recorded in the page on each trusted Tab keyup (deep `activeElement` through shadow roots, as an element id) and read back once per 32 presses. The last batch can overshoot the end by up to 31 presses; the overshoot is ignored.

Two other approaches were rejected:
- `focusin` logging: moves inside one shadow root never reach `window`, and the page gets no event for an iframe element.
- Reading after every press: about 25% slower.

Pages with child frames, and batches with missing keyups, fall back to reading after every press, because keyups inside a frame go to the frame's document. Modifiers (Shift, and Alt in WebKit) are held down for the whole walk rather than sent with each press, which halves the cost of Shift+Tab and Alt+Tab presses. Selectors (axe `getSelector`) are generated once at the end, for distinct visited elements only.

**Timings.** Scratch benchmark, not committed: a page of N links in a nav plus a 6-control form, Apple Silicon, forward + backward, compared with the WCAG AxeBuilder scan on the same page:

| Browser | Tabbables | Walks (fwd + back) | WCAG scan |
|---|---|---|---|
| Chromium | 156 | 175–178 ms | 413–454 ms |
| Chromium | 1006 | 1251–1267 ms | 1352–1373 ms |
| Firefox | 1006 | 1534–1629 ms | 2016–2124 ms |
| WebKit | 1006 | 1544–1627 ms | 1233–1308 ms |

The walk is within about 10–15% of the cost of the raw key presses alone. Remaining time breakdown:
- Playwright's per-press round trip (0.3–0.6 ms).
- The browser scrolling each focused element into view (about 0.3 ms per press in Chromium).
- A one-off warm-up of about 300 ms the first time focus scrolls through a page.

`getSelector` for 1000 elements takes 36–50 ms. Suppressing scroll during the walk was considered and rejected because it would change the layout under test.

**Tests.**
- Unit: `src/internal/keyboard-walk.test.ts` (5 tests, `classifyWalk`).
- Browser, all three projects: `tests/a11y-checks/keyboard-walk.spec.ts` (4 tests × 3 = 12). It covers:
  - Same forward order in all browsers, with positive tabindex first, `tabindex=-1` excluded, and open shadow DOM.
  - Exact reverse order.
  - Batched and press-by-press modes.
  - Neutral before and after (Chromium starting point left mid-page; nothing focused, no leftover DOM, scroll restored, no held modifier).
  - A roving-tabindex toolbar and a native radio group are one stop each.
  - A keydown trap ends `budget-exhausted` with `presses === budget`.

