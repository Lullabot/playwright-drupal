---
id: 4
group: "pr1-shared-setup"
dependencies: [1, 2, 3]
status: "completed"
created: 2026-12-09
skills:
  - git
  - github-cli
complexity_score: 3
---
# Deliver PR 1: shared setup

## Objective
Push the feature branch and PR 1 branch and open PR 1 (shared setup) against `feature/463-expanded-a11y-checks`, with CI green.

## Skills Required
- `git`, `github-cli`: pushing branches, `gh pr create`, `gh pr checks`.

## Acceptance Criteria
- [x] **Before any push or PR creation, tell the user exactly what will be pushed/opened and wait for confirmation** (Lullabot policy for writes to connected tools).
- [x] `gh auth status` succeeds (it was failing with "Bad credentials" during planning; if still failing, stop and ask the user to run `gh auth login`).
- [x] `feature/463-expanded-a11y-checks` is pushed to `origin` (from `main`, no extra commits).
- [x] `463-1-shared-setup` is pushed and a **draft** PR is open with base `feature/463-expanded-a11y-checks`, titled with a conventional prefix (e.g. `feat(a11y): shared setup for expanded accessibility checks`), body referencing #463 and listing what is intentionally not yet enabled.
- [x] `npm run test:consumer` passed locally (confirms axe selector helper resolves in packed packages).
- [x] All required CI checks on the PR are green (`gh pr checks`). Fix failures; never use `--no-verify`.
- [x] The PR is left in draft and not merged (merging is a maintainer decision).

Use your internal Todo tool to track these and keep on track.

## Technical Requirements
- Commits follow conventional commits (commitlint + husky enforce it). PR 1 commits are `feat`/`test`/`ci`, **not** breaking.

## Input Dependencies
- Tasks 1–3 complete and committed on `463-1-shared-setup`.

## Output Artifacts
- Draft PR 1 URL (record in the execution summary).

## Implementation Notes
<details>

- PR body should end with: `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.
- CI runs for PRs targeting any branch (`.github/workflows/test.yml` has `on: pull_request` with no branch filter, verified during planning), so stacked PRs into the feature branch are tested.
</details>

## Execution Notes
- Draft PR: https://github.com/Lullabot/playwright-drupal/pull/475 (base `feature/463-expanded-a11y-checks`). All 16 CI checks passed, including the three DDEV integration suites.
- `gh` is authenticated via `op run --env-file=<reference file outside the repo> -- gh …` (1Password; the `gh` shell plugin needs an interactive prompt per session).
