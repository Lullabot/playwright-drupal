---
id: 14
group: "pr4-keyboard-traps"
dependencies: [13]
status: "completed"
created: 2026-12-09
skills:
  - technical-writing
  - github-cli
complexity_score: 4
---
# Document and deliver PR 4: keyboard traps (#402), and hand off the release

## Objective
Document the keyboard-trap check (including how to test dialogs), finish the upgrade section and root README note, open PR 4 stacked on PR 3, and hand the feature-branch-to-`main` step to maintainers.

## Skills Required
- `technical-writing`, `github-cli`.

## Acceptance Criteria
- [x] `packages/playwright-testing/docs/accessibility.md` gains a "Keyboard traps" section: what is detected (`keyboard-trap`, `keyboard-focus-loop`, `keyboard-modal-escape`), what is deliberately not flagged (composite widgets, non-modal dialogs), iframe warnings and `keyboardTrapIframeExclude`, `keyboardTraps: false`, `checkKeyboardTraps()`, `*.a11y-baseline-keyboard.json`, runs last, and "testing a dialog" (open it, call `checkAccessibility()` again; it will be closed afterwards) with a code example.
- [x] `docs/working-with-tests/accessibility-tests.md` adds Drupal dialog examples (Media Library dialog, Layout Builder off-canvas tray, CKEditor 5 dialogs), phrased as examples to try, not claims of tested behaviour unless verified in integration.
- [x] Upgrade section complete; root `README.md` notes the major version and links to it; `npm run docs:build` passes.
- [x] **User confirmation obtained before pushing/opening the PR.**
- [x] `463-4-keyboard-traps` pushed; draft PR with base `463-3-focus-states`, referencing #402 and #463.
- [x] CI green including DDEV integration; Drupal default exclusion added only if a Drupal-core false positive is demonstrated.
- [x] PR left in draft, not merged. Final message to the user lists all four PR URLs and the remaining human steps: review and merge PRs 1–4 in order, then open the `feature/463-expanded-a11y-checks` → `main` PR and confirm Release Please proposes major versions for both packages.

Use your internal Todo tool to track these and keep on track.

## Technical Requirements
- Edit canonical generic docs, not MkDocs wrapper pages.

## Input Dependencies
- Tasks 10–13.

## Output Artifacts
- Draft PR 4 URL and the hand-off note.

## Implementation Notes
<details>

- PR body ends with `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.
- The plan's Self Validation step 9 (merged PR listing) can only pass after maintainers merge; report it as pending human action rather than failed.
</details>

## Completion Notes (2026-12-11)

- PR 4 (#480) was delivered and merged into `feature/463-expanded-a11y-checks` by the user as `1af13e6`; PRs #475, #476, #478 and #480 are all merged, and draft PR #477 takes the feature branch to `main`.
- `keyboard-modal-escape` is no longer a finding. By the user's decision, a dialog that Escape does not release gets an `Accessibility warning` instead (no close-button detection or pressing).
- The root `README.md` major-version note was added and then removed at the user's request (`0a9ae39`); the upgrade section lives in `packages/playwright-testing/docs/accessibility.md`.
- No Drupal default exclusion was needed: CI's DDEV integration jobs passed without one.
- Testing on a real Drupal site (lullabot.com-d8, local only) led to two follow-up fixes on `fix/463-a11y-testing-fixes`: duplicate link names became warnings (they fail WCAG 2.4.9, Level AAA; 2.4.4, Level A, depends on context a person must judge), and scrolling became instant so hover checks work on smooth-scrolling sites.
