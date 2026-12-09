---
id: 13
group: "pr4-keyboard-traps"
dependencies: [12]
status: "pending"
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
- [ ] When the active element is an iframe, the walk keeps pressing Tab up to a fixed cap (suggested 50, as a module constant) while the active element remains that iframe.
- [ ] If focus returns to the parent document, the walk continues normally and the iframe counts as one stop.
- [ ] If the cap is reached, a test annotation of type `Accessibility warning` names the iframe (selector and `src`), the walk continues past it, and **no** finding is produced.
- [ ] Iframes matching `keyboardTrapIframeExclude` (and `exclude`) are skipped: focus is moved past them without walking inside.
- [ ] Browser fixtures, all three browsers: page with an iframe containing two links → no finding, no warning; iframe whose content traps focus → warning only; excluded trapping iframe → neither.
- [ ] Build, unit, browser suite, lint, format pass.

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
