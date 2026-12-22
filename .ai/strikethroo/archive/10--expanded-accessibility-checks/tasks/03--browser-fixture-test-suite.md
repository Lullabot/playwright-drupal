---
id: 3
group: "pr1-shared-setup"
dependencies: []
status: "completed"
created: 2026-12-09
skills:
  - playwright
  - github-actions
complexity_score: 4
---
# Browser fixture test suite for the new checks

## Objective
Create a real-browser Playwright suite (Chromium, Firefox, WebKit) that later tasks extend with positive and must-pass fixture pages, and run it in CI, following the existing `webkit-autofocus` suite pattern.

## Skills Required
- `playwright`: config, fixtures with `page.setContent()`.
- `github-actions`: add the suite to the existing browser test job.

## Acceptance Criteria
- [x] `packages/playwright-testing/tests/a11y-checks/playwright.config.ts` with projects for Chromium, Firefox, Desktop Safari (WebKit), output under `test-results/a11y-checks/`.
- [x] A `test:a11y-checks` npm script in `packages/playwright-testing/package.json`, plus a root script that runs it.
- [x] One placeholder smoke spec that loads an inline HTML fixture and passes in all three browsers.
- [x] `.github/workflows/test.yml` runs the suite in the job that already installs browsers for `test:autofocus`, uploading traces on failure like that job does.
- [x] Locally: `npx playwright install chromium firefox webkit && npm run build && npm run test:a11y-checks` passes.

Use your internal Todo tool to track these and keep on track.

## Technical Requirements
- Fixtures are inline HTML via `page.setContent()`; no web server, no DDEV.
- Specs import from the built public API (`@lullabot/playwright-testing`), like the generic autofocus suite.

## Input Dependencies
None.

## Output Artifacts
- Suite, script, and CI step consumed by Tasks 5, 6, 8, 11, 12, 13.

## Implementation Notes
<details>

- Model on `packages/playwright-testing/tests/webkit-autofocus/` and the root `tests/webkit-autofocus/playwright.config.ts`.
- Add a tiny helper in the suite (e.g. `fixtures.ts`) exposing `load(page, html)` so later specs stay short.
- Later specs will assert on each check's exported `collect…Findings()` function (returns findings) rather than on `checkAccessibility()`, so fixture runs never write baseline files.
- Test philosophy (copy for test work): write a few tests, mostly integration. Test custom logic, critical workflows, edge cases, and integration points. Do not test third-party/framework behaviour, trivial getters, or obvious code.
</details>
