---
id: 7
group: "pr2-accessible-names"
dependencies: [6]
status: "completed"
created: 2026-12-09
skills:
  - technical-writing
  - github-cli
complexity_score: 3
---
# Document and deliver PR 2: accessible names (#403)

## Objective
Document the accessible-names check and the upgrade path for the new major version, then open PR 2 stacked on PR 1.

## Skills Required
- `technical-writing`: canonical guide and Drupal page updates.
- `github-cli`: push, PR, CI.

## Acceptance Criteria
- [x] `packages/playwright-testing/docs/accessibility.md` has: an "Accessible names" section (what it detects, rule ID `duplicate-link-name`; a note that Label in Name (WCAG 2.5.3, axe `label-content-name-mismatch`) is reported by the existing WCAG scan since axe-core 4.14 and that the minimum `@axe-core/playwright` is now `^4.14.0`, which can add WCAG findings on upgrade; `accessibleNames: false`, `checkAccessibleNames()`, the `*.a11y-baseline-names.json` file); a note that new-check baseline files are only required when a check has findings (one sentence contrasting with the existing scans); and an "Upgrading to the next major version" section that later PRs extend.
- [x] `docs/working-with-tests/accessibility-tests.md` mentions the check for Drupal users; `packages/playwright-testing/README.md` lists it.
- [x] `npm run docs:build` passes (strict).
- [x] **User confirmation obtained before pushing/opening the PR.**
- [x] `463-2-accessible-names` pushed; draft PR opened with base `463-1-shared-setup` (stacked; GitHub retargets it to the feature branch when PR 1 merges), body referencing #403 and #463, breaking-change note, and the Drupal-exclusion note below.
- [x] All required CI checks green, including DDEV integration. If integration shows a false positive caused by Drupal core markup, add a Drupal default exclusion for this check only (honouring `disableDefaultExclusions`) and note it in the PR; otherwise add none.
- [x] PR left in draft, not merged.

Use your internal Todo tool to track these and keep on track.

## Technical Requirements
- MkDocs wrapper pages in `docs/generic-playwright-utilities` include the canonical generic guide; edit the canonical file, not the wrapper.

## Input Dependencies
- Tasks 5–6.

## Output Artifacts
- Draft PR 2 URL; upgrade section skeleton extended by Tasks 9 and 14.

## Implementation Notes
<details>

- Upgrade section content: new checks run by default; tests on pages with findings will fail until fixed or baselined; run the suite locally once, review and commit the seeded `*.a11y-baseline-*.json` files (the same process as for new tests); or opt out per check.
- Keep docs short; include one code example for opting out and one baseline JSON example with a `duplicate-link-name` entry.
- PR body ends with `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.
</details>

## Execution Notes
- PR 1 (#475) was merged into `feature/463-expanded-a11y-checks` (merge commit) before PR 2 was pushed, so PR 2 was opened directly against the feature branch instead of stacking on `463-1-shared-setup`. No rebase was needed.
- Draft PR: https://github.com/Lullabot/playwright-drupal/pull/476. All 16 CI checks passed, including the three DDEV integration suites; no Drupal default exclusion was needed for the names check.
- The body says "Implements #403" rather than "Closes #403": closing keywords only act on merges into the default branch.
