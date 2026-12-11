---
id: 1
group: "pr1-shared-setup"
dependencies: []
status: "completed"
created: 2026-12-09
skills:
  - typescript
  - vitest
complexity_score: 4
---
# Baseline plumbing for new check kinds (with findings-only seeding)

## Objective
Create the feature and PR 1 branches, then extend the on-disk baseline machinery so three new check kinds (accessible names, focus states, keyboard) each get their own baseline file and counter, and implement the plan's **findings-only seeding** rule for those new kinds only.

## Skills Required
- `typescript`: changes to `accessibility-baseline-file.ts` and `dispatchAssertion()` in `accessible-screenshot.ts`.
- `vitest`: unit tests for the new seeding branch.

## Acceptance Criteria
- [x] Local branches exist: `feature/463-expanded-a11y-checks` (from `main`) and `463-1-shared-setup` (from the feature branch); work is on `463-1-shared-setup`.
- [x] `ScanKind` includes three new kinds (suggested: `"names"`, `"focus-states"`, `"keyboard"`), each with its own invocation counter and file suffix (`a11y-baseline-names`, `a11y-baseline-focus-states`, `a11y-baseline-keyboard`).
- [x] For new kinds: missing file + zero findings → passes, writes **no** file, locally and with `CI` set. Missing file + findings → existing seed behaviour (seed + annotate locally; seed, attach, fail on CI). Existing file → matched as today, with stale reporting.
- [x] New kinds never use the legacy snapshot branch (no `snapshotExists()` / `--update-snapshots` routing).
- [x] `wcag` and `best-practice` behaviour is byte-for-byte unchanged (existing tests pass untouched).
- [ ] `npm run build:all && npm run test:all` passes; new tests cover both seeding branches for a new kind.

Use your internal Todo tool to track these and keep on track.

## Technical Requirements
- Files: `packages/playwright-testing/src/accessibility-baseline-file.ts`, `packages/playwright-testing/src/accessible-screenshot.ts` (`dispatchAssertion`), matching `*.test.ts`.
- Keep the findings-only rule as **one condition** in the seeding branch, keyed on scan kind (plan risk mitigation). Do not duplicate matching or failure-message code.

## Input Dependencies
None.

## Output Artifacts
- Extended `ScanKind`, `baselineFilePath()` suffixes and counters.
- `dispatchAssertion()` able to handle the new kinds, used by Task 2.

## Implementation Notes
<details>

- Branching: `git switch main && git pull --ff-only && git switch -c feature/463-expanded-a11y-checks && git switch -c 463-1-shared-setup`. Do not push (Task 4 pushes after user confirmation).
- `baselineFilePath()` currently picks the suffix with a ternary on `wcag`; replace with a lookup map covering all five kinds.
- `nextAccessibilityScanCount()` already keys counters by kind, so new kinds get independent counters for free; verify with a test that two calls produce `-1` and `-2` files per kind.
- In `dispatchAssertion()`, branch early for new kinds: skip the in-code-baseline-vs-snapshot checks except in-code `baseline` (still honoured), skip `snapshotExists()` and the `updateSnapshots` branch, then: read file → if present assert; else if `extractNormalizedViolations(results)` is empty → push an "Accessibility" annotation like `"<label>: no findings; no baseline file required"` and return; else seed as today.
- `ScanContext.results` is typed as `axe.AxeResults`. New checks will produce axe-shaped results (Task 2 adds the adapter), so the dispatcher stays unchanged in shape.
- Test philosophy (copy for test work): write a few tests, mostly integration. Test custom logic, critical workflows, edge cases, and integration points. Do not test third-party/framework behaviour, trivial getters, or obvious code. Combine related scenarios into one test where sensible.
- Follow PRE_TASK_EXECUTION: red → green → refactor for the seeding branch tests.
</details>
