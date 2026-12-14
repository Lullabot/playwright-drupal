---
id: 10
summary: "Add three default-on accessibility checks to checkAccessibility() (accessible names, focus/hover state contrast, keyboard traps) for epic #463, each with its own opt-out, public function, and on-disk baseline file, delivered as four PRs into a feature branch and released as a major version."
created: 2026-12-09
---

# Plan: Expanded Accessibility Checks (Epic #463)

## Original Work Order

> I have an epic of github issues to work on all centered around adding expanded accessibility checks to the package. [...] The epic is https://github.com/Lullabot/playwright-drupal/issues/463
>
> I would like all three issues included in one plan. It should be three separate MRs though, probably merging into a feature branch?
>
> Epic #463 "Expanded accessibility checks": Add more automated accessibility checks to playwright-drupal. Done when a playwright-drupal release includes: focus and hover state contrast checks; keyboard trap testing; accessible name checks.
>
> - #401 Check focus states for accessibility: "We could make it so Playwright hovers or focuses each link, then re-runs an axe contrast check. Perhaps we could focus on other types of elements too?"
> - #402 Implement keyboard trap testing: "I'm not even sure if it's possible to automate, but it would be neat it we could do basic keyboard tests to prove there's no traps."
> - #403 Check elements for accessible names: "I think we can call toHaveAccessibleName to check elements."

## Plan Clarifications

| Question | Answer |
|---|---|
| **(Decided during execution, Task 5)** Label in Name is already run by the WCAG scan? | axe-core 4.14.0 (Oct 2026, dequelabs/axe-core#5421) made `label-content-name-mismatch` a default rule, so the existing WCAG scan reports it. **Label in Name was removed from the names check**; the names check is duplicate link names only. Minimum `@axe-core/playwright` raised to `^4.14.0` in both packages so every consumer gets Label in Name via the WCAG scan. Upgrade docs must mention that this can add WCAG findings for projects on older axe. |
| How are the new checks enabled? | **On by default** inside `checkAccessibility()` for every caller. |
| Backwards compatibility? | Each check gets its own opt-out option (e.g. `{ keyboardTraps: false }`). Released as a **major version** (`feat!:`) with upgrade documentation. No single "legacy" switch. |
| How do the checks report findings? | Through the existing **on-disk baseline system**, as `rule` + `targets` entries, with a **separate baseline file per new check**. Baseline mode only — never the deprecated snapshot mode. Existing axe snapshots/baselines are untouched. |
| #401 — which elements and states? | **Every keyboard-focusable element** (links, buttons, form controls, `[tabindex]`), in both real **hover** and real **focus** states, re-running axe `color-contrast` scoped to that element. No element cap. |
| #403 — what does the name check cover? | **Label in Name** (WCAG 2.5.3, Level A) via axe's experimental `label-content-name-mismatch` rule, plus a new **duplicate link name** check (same computed name, including visually hidden text, pointing to different URLs). Generic-phrase detection ("read more", "click here") is out of scope (AAA, English-only). |
| #403 — part of the existing axe WCAG scan or a new check? | A **new, separate check** with its own baseline file (adding to the WCAG scan would change every existing snapshot). |
| #402 — which definitions of "keyboard trap" are in scope? | **In:** classic trap; reverse (Shift+Tab) trap; premature focus loop; open modal dialog must release focus via Escape or a close control. **Must not flag:** composite widgets (single tab stop, arrow keys inside); non-modal dialogs/popovers. **Out:** traps inside iframes/embedded content, undocumented nonstandard exit keys, focus-order sensibility, focus entering hidden/offscreen content, focus not returned to trigger, shortcut conflicts. |
| #402 — iframe behaviour? | Each iframe is one opaque stop with a capped budget of extra Tab presses; if focus does not leave within the cap, report a **warning annotation** naming the iframe (not a failure). Iframes can also be excluded by selector. |
| #402 — does the check open menus/dialogs itself? | **No.** It tests the page as-is. Test authors open a dialog, then call `checkAccessibility()` again. The keyboard-trap check runs **last** so other checks see the open dialog; the Escape test closes it, which is documented. |
| Are the new checks exported as standalone functions? | **Yes**, following repo convention (each helper is its own module re-exported via `export *`): `checkAccessibleNames()`, `checkFocusStateContrast()`, `checkKeyboardTraps()`, with thin Drupal wrappers. |
| Upgrade burden: must every existing `checkAccessibility()` call commit new baseline files? | **No.** Unlike the two existing axe scans (which always seed and, on CI, fail on a missing file — the process users know from #120), a new check with **no findings and no baseline file passes without writing a file**. Only when a check has findings and no file does the familiar process apply: seed locally, seed-and-fail on CI. Upgrading therefore only affects tests on pages with real issues. Precedent check: no prior release required changes to existing tests (#120: "Existing snapshot-mode tests: nothing to do"; 2.0.0 only raised the Playwright peer requirement). |
| Delivery? | **Four PRs** into `feature/463-expanded-a11y-checks`, in order: (1) shared setup, (2) #403 names, (3) #401 focus/hover contrast, (4) #402 keyboard traps. The feature branch then merges to `main`. |

## Executive Summary

This plan delivers epic #463 by adding three new automated accessibility checks to `@lullabot/playwright-testing` and surfacing them through `@lullabot/playwright-drupal`: accessible names (#403), focus and hover state colour contrast (#401), and keyboard traps (#402). Each check runs by default inside the existing `checkAccessibility()` entry point, so every project that already calls `checkAccessibility()` or `takeAccessibleScreenshot()` gains coverage on upgrade without code changes. Each check can be switched off individually and is also exported as a standalone public function.

Findings flow through the package's existing on-disk baseline mechanism, which teams already use to accept known violations with a `reason` and `willBeFixedIn`. Each new check uses its own baseline file beside the existing axe baselines, so the existing WCAG and best-practice baselines and legacy snapshots are not altered. To keep upgrades light, a new check only requires a baseline file when it actually finds something: clean pages need no new files. Because new failures will appear in existing suites on pages with real issues, the release is a major version for both packages, with an upgrade guide.

Work ships as four pull requests into a shared feature branch: a shared-infrastructure PR first (options, opt-outs, baseline plumbing, check ordering), then one PR per issue in order of increasing uncertainty — names, focus/hover contrast, then keyboard traps. This keeps each PR reviewable on its own while the feature branch accumulates a coherent major release.

## Context

### Current State vs Target State

| Current State | Target State | Why? |
|---|---|---|
| `checkAccessibility()` runs two axe scans (best-practice, WCAG). | It also runs accessible-name, focus/hover contrast, and keyboard-trap checks by default; keyboard traps run last. | Epic #463 requires these checks in a release. |
| No way to detect contrast failures that only appear on hover/focus. | Every keyboard-focusable element is hovered and focused, and axe `color-contrast` is re-run scoped to it. | #401: state-dependent colour changes commonly fail contrast and axe only scans the resting state. |
| Accessible names are only checked for presence by axe rules inside the WCAG scan. | Label in Name (2.5.3) and duplicate link names are checked. | #403: add coverage beyond what axe already provides by default. |
| No keyboard operability testing. | Tab / Shift+Tab walks detect traps, premature loops, and modal dialogs that cannot be escaped. | #402: WCAG 2.1.2 No Keyboard Trap (Level A). |
| Baseline files exist for `wcag` and `best-practice` scan kinds only. | One additional baseline file per new check, per `checkAccessibility()` call — required only when that check has findings. | Teams can accept known findings per check without touching existing baselines/snapshots, and clean tests need no new files on upgrade. |
| `interaction-states.ts` applies real hover/focus only for screenshots. | The same helpers drive focus/hover contrast checking. | Reuse existing, tested state-application code. |
| Current major versions. | Major version bump for both packages, with upgrade notes. | New default checks will fail some existing suites. |

### Background

- **Monorepo boundary.** All check logic belongs in `packages/playwright-testing`. The root `@lullabot/playwright-drupal` package only adapts options and re-exports. The generic package must never import from the Drupal package.
- **Existing dispatch.** `dispatchAssertion()` in `packages/playwright-testing/src/accessible-screenshot.ts` routes each scan to in-code baseline, legacy snapshot, or on-disk baseline mode. On-disk baselines are keyed by `ScanKind` and a per-test, per-scan invocation counter (`accessibility-baseline-file.ts`), so calling `checkAccessibility()` twice in one test already produces distinct files. Missing files are seeded locally (test passes) and seeded-then-failed on CI.
- **Plan 08** (default baseline mode for new tests) has shipped (#120, #124); only its draft-PR bookkeeping task was left pending. It is not a conflict, but this plan builds directly on its baseline-mode behaviour.
- **Drupal default exclusions** are scan-specific (`DRUPAL_BEST_PRACTICE_EXCLUSIONS`, `DRUPAL_WCAG_EXCLUSIONS`) and target known axe false positives in those two scans. They do not automatically apply to the new checks (see Integration Strategy).
- **Keyboard trap research** (WCAG 2.1.2, F10, G21, WCAG 2.4.3, ARIA APG dialog and keyboard-interface practices) established that modal containment is acceptable when an exit exists (Escape per APG), and that composite widgets intentionally expose a single Tab stop.

## Architectural Approach

```mermaid
flowchart TD
    CA["checkAccessibility(page, testInfo, options)"] --> BP["Best-practice axe scan (existing)"]
    CA --> WC["WCAG axe scan (existing)"]
    CA --> AN["checkAccessibleNames() — #403"]
    CA --> FS["checkFocusStateContrast() — #401"]
    CA --> KT["checkKeyboardTraps() — #402 (runs last)"]
    BP --> D["dispatchAssertion()"]
    WC --> D
    AN --> D
    FS --> D
    KT --> D
    D --> B1["a11y-baseline*.json (existing)"]
    D --> B2["a11y-baseline-names.json"]
    D --> B3["a11y-baseline-focus-states.json"]
    D --> B4["a11y-baseline-keyboard.json"]
    DR["@lullabot/playwright-drupal wrappers"] --> CA
```

### PR 1 — Shared Infrastructure

**Objective**: Provide everything the three checks have in common so each later PR contains only check-specific logic.

- **Options**: extend `AccessibilityOptions` with one boolean opt-out per check (`accessibleNames`, `focusStates`, `keyboardTraps`), each defaulting to `true`, plus the keyboard-trap iframe exclusion option. The existing `exclude` option applies to all new checks.
- **Findings model**: new checks produce findings in the same normalized `rule` + `targets` shape the baseline matcher already consumes, so `assertBaseline()`, stale-entry reporting, annotations, and failure formatting are reused unchanged. Element targets are generated with axe-core's own selector generation (already a dependency) so targets are consistent with axe-produced entries and work with `normalizeTarget()`.
- **Baseline plumbing**: extend `ScanKind` with one kind per new check, each with its own file suffix and invocation counter. New kinds always use on-disk (or in-code) baseline mode; the legacy snapshot branch is never taken for them.
- **Findings-only seeding (new kinds only)**: if a new check's baseline file is missing and the check has **no** findings, the check passes and writes no file. If the file is missing and there **are** findings, the existing seed behaviour applies unchanged (seed and pass locally with an annotation; seed, attach, and fail on CI). If the file exists, it is matched as usual, including stale-entry reporting. The existing `wcag` and `best-practice` kinds keep their current always-seed behaviour.
- **Ordering**: `checkAccessibility()` runs existing scans first, then names, then focus states, then keyboard traps last.
- **Soft vs hard**: new checks assert with `expect.soft` so all checks report in one run, consistent with the best-practice scan.
- **Drupal**: the Drupal `checkAccessibility()` wrapper passes the new options through.
- With no checks implemented yet, PR 1 must not change any existing behaviour; the checks are wired in by their own PRs.

### PR 2 — Accessible Names (#403)

**Objective**: Catch accessible-name problems axe does not report by default.

- **Label in Name (WCAG 2.5.3)**: run axe with only the experimental `label-content-name-mismatch` rule enabled, honouring `exclude`. Findings keep axe's rule ID.
- **Duplicate link names**: in the page, collect links with an `href`, compute each link's accessible name using the browser's accessibility computation (so visually hidden text and `aria-label`/`aria-labelledby` are included), compare names case-insensitively after whitespace normalisation, and report a `duplicate-link-name` finding listing the targets of links that share a name but resolve to different absolute URLs (fragment-only differences on the same page count as the same URL). Links with an empty name are left to axe's existing `link-name` rule.
- Export `checkAccessibleNames()`; `checkAccessibility()` calls it unless `accessibleNames: false`.

### PR 3 — Focus and Hover State Contrast (#401)

**Objective**: Detect contrast failures that only appear when an element is hovered or focused.

- Enumerate keyboard-focusable elements (links with `href`, buttons, form controls, elements with `tabindex >= 0`), excluding disabled, hidden, inert, and `exclude`-matched elements.
- For each element and each state (hover, focus): apply the real browser state using the existing `interaction-states.ts` / `hover.ts` / `focus.ts` helpers, run axe `color-contrast` scoped to that element, then clear the state before the next element.
- Report as `hover-state-color-contrast` and `focus-state-color-contrast` findings so they are distinguishable from resting-state `color-contrast` in the WCAG baseline.
- Leave the page in a neutral state afterwards (no lingering hover/focus) so later checks and screenshots are unaffected.
- Export `checkFocusStateContrast()`; `checkAccessibility()` calls it unless `focusStates: false`.

### PR 4 — Keyboard Traps (#402)

**Objective**: Automatically detect WCAG 2.1.2 keyboard traps in the page as it currently stands.

- **Forward walk**: starting from the document, press Tab repeatedly, recording the focused element at each step. Stop when focus returns to the starting point or leaves the document, or when the step budget (derived from the number of focusable elements) is exhausted.
- **Reverse walk**: the same with Shift+Tab.
- **Classic / reverse trap** (`keyboard-trap`): focus stays on the same element, or cycles within a subset of elements, without completing the walk. Target: the element(s) where focus stalled.
- **Premature loop** (`keyboard-focus-loop`): the walk returns to its start before reaching all focusable, visible elements outside any open modal. Target: the unreached elements.
- **Open modal dialogs** (`keyboard-modal-escape`): if a modal dialog is open (native `<dialog>` shown modally, or a visible `[aria-modal="true"]` / `role="dialog"` with `aria-modal`), Tab cycling inside it is allowed; the check then presses Escape and verifies focus has left the dialog (or the dialog has closed). If Escape does not release focus, report the dialog as a finding. Because this closes the dialog, the check runs last and the behaviour is documented.
- **Must not flag**: composite widgets (roving tabindex / `aria-activedescendant`: a single Tab stop, Tab exits) and non-modal dialogs/popovers whose focus flows onward. The walk uses Tab and Shift+Tab only — never arrow keys.
- **Iframes**: when focus enters an iframe, allow a capped number of extra Tab presses; if focus returns to the parent document, continue; otherwise emit a warning annotation naming the iframe and continue past it without failing. Iframes matching the exclusion option are skipped.
- **Browser differences**: WebKit/Safari does not include links in the Tab order by default. The walk must account for this (for example by using the platform's "all controls" Tab behaviour in WebKit, or by computing expected stops per browser) so a single shared baseline file per test remains valid across browser projects.
- Export `checkKeyboardTraps()`; `checkAccessibility()` calls it last unless `keyboardTraps: false`.

### Drupal Package Adaptation

**Objective**: Keep `@lullabot/playwright-drupal` consumers on par with generic consumers.

- Pass new options through the existing Drupal `checkAccessibility()` wrapper.
- Add thin Drupal wrappers for the three standalone functions, mirroring how `checkAccessibility()` is wrapped, so Drupal defaults are applied consistently.
- Add Drupal-specific default exclusions for a new check **only** if Drupal integration tests show a real false positive in Drupal core markup; `disableDefaultExclusions` disables them as it does today.

## Risk Considerations and Mitigation Strategies

<details>
<summary>Technical Risks</summary>

- **Focus/hover runtime**: checking every focusable element in two states (no cap) can add significant time on large pages.
    - **Mitigation**: inject axe once and re-run only the scoped `color-contrast` rule per element/state; measure on the DDEV integration fixture and record timings in the PR. The per-check opt-out is the escape hatch.
- **Experimental axe rule noise**: `label-content-name-mismatch` can false-positive on icons, symbols, and punctuation.
    - **Mitigation**: findings are baselinable; document the known edge cases.
- **Cross-browser Tab behaviour**: WebKit skips links by default; mobile/touch projects may treat hover differently.
    - **Mitigation**: explicit per-browser handling in the walk; run unit and autofocus-style browser tests in Chromium, Firefox, and WebKit; document hover behaviour on touch projects.
- **Ambiguous trap detection**: legitimately complex widgets could resemble traps.
    - **Mitigation**: Tab/Shift+Tab only, must-pass fixtures for composite widgets and non-modal dialogs, and baselinable findings.
- **Page state side effects**: hover/focus manipulation and the Escape test change page state.
    - **Mitigation**: clear states after the focus check; run keyboard traps last; document that an open modal is closed.
</details>

<details>
<summary>Implementation Risks</summary>

- **Upgrade friction**: tests on pages where a new check finds problems will fail on CI after upgrading until a baseline is committed or the problems are fixed.
    - **Mitigation**: findings-only seeding means clean tests need no new files. The upgrade guide explains running the suite locally once to seed files for tests with findings, reviewing them, and committing — the same process users already follow for new tests since #120 — and shows the per-check opt-outs.
- **Seeding difference between scan kinds**: new checks skip writing a file when they have no findings and no file exists, while the existing axe scans always write one. This is a single condition in the seeding branch; file format, matching, stale reporting, and failure messages are shared. Precedent: #120 likewise accepted a split (snapshot mode for existing tests, baseline mode for new tests) to keep upgrades painless.
    - **Mitigation**: implement the condition once in the dispatch code, keyed on scan kind, with unit tests for both branches; state the difference in one sentence in the accessibility guide.
- **Shared-file conflicts across four PRs**: all PRs touch `accessible-screenshot.ts` and the options type.
    - **Mitigation**: PR 1 establishes all shared seams so later PRs mostly add new modules; rebase each PR onto the feature branch before review.
- **Public API surface**: three new exported functions must stay stable.
    - **Mitigation**: keep signatures parallel to `checkAccessibility(page, testInfo, options)`.
</details>

<details>
<summary>Release Risks</summary>

- **Breaking change signalling**: Release Please only bumps a major version when it sees a breaking-change commit.
    - **Mitigation**: the commit that turns the checks on by default uses `feat!:` / a `BREAKING CHANGE:` footer in each affected package.
</details>

## Success Criteria

### Primary Success Criteria

1. Calling `checkAccessibility()` with default options runs the accessible-name, focus/hover contrast, and keyboard-trap checks (keyboard traps last), and each can be disabled independently with its opt-out option.
2. `checkAccessibleNames()`, `checkFocusStateContrast()`, and `checkKeyboardTraps()` are exported from `@lullabot/playwright-testing` and, with Drupal wrappers, from `@lullabot/playwright-drupal`.
3. Each new check reads its own on-disk baseline file and seeds one only when it has findings; with no findings and no file it passes without writing anything (locally and on CI). Matched findings are annotated as baselined, unmatched findings fail, stale entries are reported; existing WCAG/best-practice baselines, seeding behaviour, and snapshots are unchanged.
4. Fixture pages prove detection of: a Label in Name mismatch; duplicate link names to different URLs (and no finding when hidden text differentiates them); a hover-only and a focus-only contrast failure; a forward trap; a reverse trap; a premature loop; a modal that Escape cannot close.
5. Fixture pages prove **no** findings for: a composite widget with roving tabindex; a non-modal dialog; a modal that Escape closes; an iframe (warning annotation only, no failure).
6. Lint, format check, unit tests (both packages), consumer test, autofocus browser tests, and DDEV integration tests pass on the feature branch, and the release PR proposes a major version for both packages.
7. Four PRs (shared setup, #403, #401, #402) are merged into `feature/463-expanded-a11y-checks` in that order.

## Self Validation

After all tasks are complete, execute:

1. From the repo root: `npm ci && npm run build:all && npm run lint && npm run format:check && npm run test:all`. All must pass.
2. `npx playwright install --with-deps chromium firefox webkit && npm run test:autofocus` and any new browser suite added for these checks; confirm passing in all three browsers.
3. Write a throwaway Playwright spec (in the scratchpad, not committed) that loads each positive and negative fixture page from Success Criteria 4–5 and calls `checkAccessibility()`; confirm via the HTML report that the expected rule IDs (`label-content-name-mismatch`, `duplicate-link-name`, `hover-state-color-contrast`, `focus-state-color-contrast`, `keyboard-trap`, `keyboard-focus-loop`, `keyboard-modal-escape`) appear exactly where expected and nowhere else, and that the iframe fixture produces only a warning annotation.
4. Run the same spec twice locally: first run seeds new `*.json` baseline files beside the snapshots **only for fixtures with findings** (inspect them for correct rule/targets) and writes none for the clean fixtures; second run passes using them. Then run with `CI=1` after deleting one seeded file and confirm that check fails with the seed message, and confirm the clean fixtures still pass on `CI=1` with no new-check files present.
5. Re-run the spec with `{ accessibleNames: false, focusStates: false, keyboardTraps: false }` and confirm no new-check baseline files are written and only the original two scans run.
6. `npm run test:consumer` to confirm the packed packages export the three new functions and both packages import cleanly.
7. `npm run test:bats` (DDEV) and confirm the integration suites pass with the new default checks against a real Drupal site; record runtime difference for the focus/hover check.
8. `npm run docs:build` (strict) to confirm the documentation builds without warnings.
9. `gh pr list --base feature/463-expanded-a11y-checks --state merged` shows the four PRs in order, and the feature-branch PR into `main` uses breaking-change commit messages.

## Documentation

**Does this plan need to update the documentation, or the AGENTS.md?** Documentation: **yes**. AGENTS.md: **no** — the repository has no AGENTS.md or CLAUDE.md, and nothing in this plan changes agent workflows.

- `packages/playwright-testing/docs/accessibility.md` (canonical guide): a section per new check (what it detects, rule IDs, opt-out option, standalone function), the per-check baseline files (and that, unlike the existing scans, they are only required when a check has findings), iframe warnings, how to test an open dialog (open it, then call `checkAccessibility()`; it will be closed afterwards), and an upgrade section for the major version.
- `packages/playwright-testing/README.md`: mention the new checks and standalone functions.
- `docs/working-with-tests/accessibility-tests.md`: Drupal-facing notes and examples (Media Library dialog, Layout Builder off-canvas tray, CKEditor 5 dialogs).
- Root `README.md`: note the major version and link to the upgrade section.
- Changelogs are generated by Release Please from conventional commits.

## Resource Requirements

### Development Skills

- TypeScript and the Playwright test API (`Page`, `TestInfo`, keyboard and hover/focus input).
- axe-core / `@axe-core/playwright` configuration (scoped runs, experimental rules, selector generation).
- Accessibility standards: WCAG 2.1.2, 2.5.3, 2.4.4 context, 1.4.3; ARIA APG dialog and composite-widget patterns.
- Familiarity with this repo's baseline dispatch and the generic/Drupal package boundary.

### Technical Infrastructure

- Existing dependencies only: `@axe-core/playwright`, `@playwright/test`, Vitest, bats, DDEV. **No new dependencies** are planned.
- Playwright browsers (Chromium, Firefox, WebKit) for browser-level tests.
- DDEV ≥ 1.25 and bats-core for integration tests.

## Integration Strategy

- **Branching**: create `feature/463-expanded-a11y-checks` from `main`. Each of the four PRs targets the feature branch; after the fourth merges, open a PR from the feature branch to `main`. CI runs on every PR.
- **Release**: merging the feature branch into `main` triggers Release Please, which should propose major versions for both packages based on the breaking-change commits.
- **Drupal exclusions**: the new checks honour the general `exclude` option. Drupal's existing scan-specific default exclusions are not reused automatically; Drupal-specific defaults for new checks are added only where Drupal integration tests show a false positive.

## Notes

- Iframe handling, generic link phrases, focus-order sensibility, hidden-content focus, and focus return to triggers are explicitly out of scope and should not be added without a new work order.
- The stale plan 08 folder may be archived separately; it is not part of this plan.

## Task Dependency Diagram

```mermaid
graph TD
    001[Task 01: Baseline plumbing for new check kinds] --> 002[Task 02: Check options and findings adapter]
    001 --> 004[Task 04: Deliver PR 1]
    002 --> 004
    003[Task 03: Browser fixture test suite] --> 004
    004 --> 005[Task 05: Accessible names - Label in Name]
    005 --> 006[Task 06: Duplicate link names]
    006 --> 007[Task 07: Document and deliver PR 2]
    007 --> 008[Task 08: Focus and hover state contrast]
    008 --> 009[Task 09: Document and deliver PR 3]
    009 --> 010[Task 10: Keyboard walk engine]
    010 --> 011[Task 11: Trap and loop detection]
    011 --> 012[Task 12: Modal dialog Escape check]
    012 --> 013[Task 13: Iframe fallback]
    013 --> 014[Task 14: Document and deliver PR 4]
```

The chain after Task 04 is deliberately linear: each PR branch is stacked on the previous PR's branch, and every check edits `checkAccessibility()` and the keyboard module, so parallel work would cause conflicts in one working tree.

## Execution Blueprint

**Validation Gates:**
- Reference: `.ai/strikethroo/config/hooks/POST_PHASE.md`

### ✅ Phase 1: Shared Foundations (PR 1)
**Parallel Tasks:**
- ✔️ Task 01: Baseline plumbing for new check kinds (findings-only seeding)
- ✔️ Task 03: Browser fixture test suite

### ✅ Phase 2: Shared Options and Adapter (PR 1)
**Parallel Tasks:**
- ✔️ Task 02: Check options, findings adapter, Drupal pass-through (depends on: 01)

### ✅ Phase 3: Deliver PR 1
**Parallel Tasks:**
- ✔️ Task 04: Deliver PR 1: shared setup (depends on: 01, 02, 03)

### ✅ Phase 4: Accessible Names Core (PR 2)
**Parallel Tasks:**
- ✔️ Task 05: Accessible names module, Label in Name, default-on wiring (depends on: 04)

### ✅ Phase 5: Duplicate Link Names (PR 2)
**Parallel Tasks:**
- ✔️ Task 06: Duplicate link name detection (depends on: 05)

### ✅ Phase 6: Deliver PR 2
**Parallel Tasks:**
- ✔️ Task 07: Document and deliver PR 2 (depends on: 06)

### ✅ Phase 7: Focus and Hover Contrast (PR 3)
**Parallel Tasks:**
- ✔️ Task 08: Focus and hover state contrast check (depends on: 07)

### ✅ Phase 8: Deliver PR 3
**Parallel Tasks:**
- ✔️ Task 09: Document and deliver PR 3 (depends on: 08)

### ✅ Phase 9: Keyboard Walk (PR 4)
**Parallel Tasks:**
- ✔️ Task 10: Keyboard walk engine (depends on: 09)

### ✅ Phase 10: Trap Detection (PR 4)
**Parallel Tasks:**
- ✔️ Task 11: Trap and premature-loop detection, default-on wiring (depends on: 10)

### ✅ Phase 11: Modal Dialogs (PR 4)
**Parallel Tasks:**
- ✔️ Task 12: Modal dialog containment and Escape check (depends on: 11)

### ✅ Phase 12: Iframe Fallback (PR 4)
**Parallel Tasks:**
- ✔️ Task 13: Iframe fallback for the keyboard walk (depends on: 12)

### ✅ Phase 13: Deliver PR 4 and Hand Off
**Parallel Tasks:**
- ✔️ Task 14: Document and deliver PR 4, hand off release (depends on: 13)

### Post-phase Actions
- After each phase: run `npm run lint && npm run format:check`, then create a conventional commit on the current PR branch (POST_PHASE). Breaking-change markers (`feat(a11y)!:`) only on the commits that enable a check by default (Tasks 05, 08, 11).
- Delivery phases (3, 6, 8, 13) require explicit user confirmation before any push or PR creation.

### Execution Summary
- Total Phases: 13
- Total Tasks: 14

## Execution Summary

**Status**: ✅ Completed Successfully
**Completed Date**: 2026-12-11

### Results
Epic #463 was delivered as four PRs merged into `feature/463-expanded-a11y-checks`: #475 (shared setup), #476 (accessible names, #403), #478 (focus and hover state contrast, #401) and #480 (keyboard traps, #402). Draft PR #477 takes the feature branch to `main`. `checkAccessibility()` now runs the accessible names, focus/hover contrast and keyboard trap checks by default, each with an opt-out and a standalone function in both packages. The focus/hover and keyboard checks use their own findings-only baseline files.

Follow-up branch `fix/463-a11y-testing-fixes` (not yet pushed) adds two fixes found while testing on a real Drupal site, plus this wrap-up.

### Noteworthy Events
- **Code review gate:** `{"kind":"skipped","reason":"no-reviewer-candidate","detail":"No reviewer candidate; review gate skipped. claude is excluded as the current harness. codex: Harness executable 'codex' was not found on PATH. cursor: Harness executable 'cursor-agent' was not found on PATH. gemini: Harness executable 'gemini' was not found on PATH. copilot: Harness executable 'copilot' was not found on PATH. opencode: Harness executable 'opencode' was not found on PATH.","action":"continue","codeReview":"Failed; No reviewer performed a certified review. No reviewer candidate; review gate skipped. claude is excluded as the current harness. codex: Harness executable 'codex' was not found on PATH. cursor: Harness executable 'cursor-agent' was not found on PATH. gemini: Harness executable 'gemini' was not found on PATH. copilot: Harness executable 'copilot' was not found on PATH. opencode: Harness executable 'opencode' was not found on PATH."}`
  The gate found no second harness on this machine, so no independent review ran and there were no findings to act on. This is not a clean review.
- **Escape check changed:** `keyboard-modal-escape` was dropped as a finding. By user decision, a dialog that Escape does not release gets an `Accessibility warning`, with no close-button detection.
- **Real-site testing:** lullabot.com-d8 was tested locally only, with planted problems; nothing was committed or pushed there. Every check caught its planted problem except hover contrast on `/contact`.
- **Hover miss:** the site uses `scroll-behavior: smooth`, so `scrollIntoView()` animated and the hover check skipped the link. Fixed by scrolling with `behavior: "instant"`, also when restoring scroll after the focus, hover and keyboard checks.
- **Duplicate link names:** these fail WCAG 2.4.9 (AAA) and fail 2.4.4 (A) only when the surrounding context does not tell the links apart, so they are now warnings. The `names` baseline kind and the `checkAccessibleNames()` `baseline` option were removed; neither had been released. A hard-coded production URL beside a relative link to the same page is left as a warning by user decision.
- **Self Validation:**
  - Passed locally: lint, format check, unit tests (217 root, 310 package), the a11y browser suite (171 in three browsers), autofocus tests and the consumer test.
  - DDEV integration (`test:bats`, part of `test:all`) could not run locally because Docker ran out of disk space. CI integration jobs passed on `1af13e6`.
  - `docs:build` could not run locally (`uvx` not installed); CI and the Tugboat docs preview passed on `1af13e6`.
  - The new commits still need CI.
- **Root README:** the major-version note was removed at the user's request.

### Necessary follow-ups
- Open a PR from `fix/463-a11y-testing-fixes` into the feature branch and confirm CI, including DDEV integration and the docs build.
- Fix the pre-existing `waitForFrames` hang in `packages/playwright-testing/src/frames.ts` for `srcdoc` and `about:blank` iframes, in a separate PR.
- Merge #477 into `main` and confirm Release Please proposes major versions for both packages.
