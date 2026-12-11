---
id: 9
group: "pr3-focus-states"
dependencies: [8]
status: "completed"
created: 2026-12-09
skills:
  - technical-writing
  - github-cli
complexity_score: 3
---
# Document and deliver PR 3: focus and hover state contrast (#401)

## Objective
Document the focus/hover check, extend the upgrade section, and open PR 3 stacked on PR 2.

## Skills Required
- `technical-writing`, `github-cli`.

## Acceptance Criteria
- [x] `packages/playwright-testing/docs/accessibility.md` gains a "Focus and hover state contrast" section (elements covered, rule IDs, `focusStates: false`, `checkFocusStateContrast()`, `*.a11y-baseline-focus-states.json`, runtime note with the measured figure); upgrade section updated.
- [x] Drupal page and generic README updated briefly; strict docs build verified by the Tugboat preview (`uvx` is not installed locally).
- [x] **User confirmation obtained before pushing/opening the PR.**
- [x] `463-3-focus-states` pushed; draft PR with base `feature/463-expanded-a11y-checks` (PR 2 was already merged), referencing #401 and #463, including the runtime measurement.
- [x] CI green including DDEV integration; Drupal default exclusion added only if a Drupal-core false positive is demonstrated (note it in the PR).
- [x] PR left in draft, not merged.

Use your internal Todo tool to track these and keep on track.

## Technical Requirements
- Edit canonical generic docs, not MkDocs wrapper pages.

## Input Dependencies
- Task 8.

## Output Artifacts
- Draft PR 3 URL.

## Implementation Notes
<details>

- PR body ends with `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.
</details>

## Execution Notes
- Draft PR: https://github.com/Lullabot/playwright-drupal/pull/478 (base `feature/463-expanded-a11y-checks`), with the runtime table in the body.
- First CI run failed `build (5)` / `unit-test (5)`: TypeScript 5's `dom` lib has no iterators for DOM collections, and spreading them only compiles on TypeScript 6 (the local version). Fixed in dc64099 with `Array.from()`; both TS versions verified locally with `npx -p typescript@5 tsc --noEmit`. Re-run: all 16 checks green, including the three DDEV integration suites and Tugboat (strict docs build). No Drupal default exclusion was needed.
- A first docs commit was redone because `prettier --write` had rewritten existing code examples' quotes in the Markdown.
- `gh pr edit` fails on this repo (classic Projects deprecation error), so the #477 checklist was updated with `gh api -X PATCH repos/Lullabot/playwright-drupal/pulls/477`.
