---
id: 9
group: "pr3-focus-states"
dependencies: [8]
status: "pending"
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
- [ ] `packages/playwright-testing/docs/accessibility.md` gains a "Focus and hover state contrast" section (elements covered, rule IDs, `focusStates: false`, `checkFocusStateContrast()`, `*.a11y-baseline-focus-states.json`, runtime note with the measured figure); upgrade section updated.
- [ ] Drupal page and generic README updated briefly; `npm run docs:build` passes.
- [ ] **User confirmation obtained before pushing/opening the PR.**
- [ ] `463-3-focus-states` pushed; draft PR with base `463-2-accessible-names`, referencing #401 and #463, including the runtime measurement.
- [ ] CI green including DDEV integration; Drupal default exclusion added only if a Drupal-core false positive is demonstrated (note it in the PR).
- [ ] PR left in draft, not merged.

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
