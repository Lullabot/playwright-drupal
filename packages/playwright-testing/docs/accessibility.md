# Accessibility testing

`@lullabot/playwright-testing` combines axe-core scans with explicit baselines,
Playwright annotations, JSON attachments, and highlighted violation
screenshots. Its defaults are framework-neutral: no selectors are excluded
unless the caller supplies them.

## Run a scan

```typescript
import { test } from '@playwright/test';
import { checkAccessibility } from '@lullabot/playwright-testing';

test('about page is accessible', async ({ page }, testInfo) => {
  await page.goto('/about');
  await checkAccessibility(page, testInfo, {
    exclude: ['[data-third-party-widget]'],
    rules: {
      'color-contrast': { enabled: true },
    },
  });
});
```

`checkAccessibility()` runs a best-practice scan, a WCAG scan, and the
[accessible names check](#accessible-names). The WCAG assertion runs last, so
the other checks always report even when WCAG violations fail the test. It
adds an `@a11y` annotation, attaches the complete axe results, and attaches a
full-page screenshot with WCAG violations outlined in red. Set
`screenshotViolations: false` to omit that image.

![Drupal recipe cards with pale grey titles and an intro line, each outlined by a red box marking a color-contrast violation](../images/a11y-violation-screenshot.webp)

Each red box marks an element that failed the WCAG scan. In this example, the
text color was deliberately lightened to fail the color-contrast rule.

A passing test shows the `@a11y` tag and a scan summary:

![Annotations section showing the @a11y tag and a WCAG scan summary](../images/a11y-report-annotations.webp)

The most useful `AccessibilityOptions` are:

| Field | Default | Purpose |
| --- | --- | --- |
| `wcagTags` | WCAG 2.0/2.1 A and AA | Select the tags used for the WCAG scan. |
| `exclude` | `[]` | Exclude selectors from both scans and the accessible names check. |
| `bestPracticeExclude` | `[]` | Exclude selectors only from the best-practice scan. |
| `wcagExclude` | `[]` | Exclude selectors only from the WCAG scan. |
| `bestPracticeMode` | `soft` | Use `off` to skip the best-practice scan. |
| `rules` | none | Enable or disable individual axe rules. |
| `baseline` | none | Supply an in-code allowlist instead of an on-disk baseline. |
| `screenshotViolations` | `true` | Attach a highlighted screenshot when WCAG violations exist. |
| `accessibleNames` | `true` | Set to `false` to skip the accessible names check. |

## On-disk baselines

Without an in-code baseline, each scan uses a JSON baseline colocated with the
test's screenshots. On the first local run, the helper writes a file such as
`home-page-1.a11y-baseline.json` and allows the run to complete. Fill in the
reason and tracking link before committing it:

```json
{
  "note": "Known accessibility violations accepted by this test.",
  "violations": [
    {
      "rule": "color-contrast",
      "targets": ["#footer .legal"],
      "reason": "Waiting for the approved brand palette update.",
      "willBeFixedIn": "https://example.com/issues/123"
    }
  ]
}
```

When `CI` is set, a missing baseline is still written and attached to the
report, but the test fails. Download and commit the seed rather than silently
accepting new violations. A committed legacy `.txt` accessibility snapshot is
still honored, but new tests should use JSON baselines. Detection uses Playwright's
anonymous text snapshot naming, including counter-dependent truncation and
hashing, and resolves the exact path for the current project and snapshot
suffix with `testInfo.snapshotPath()`. PNG snapshots and files belonging to
other tests or projects do not select snapshot mode.

Detection supports templates that place `{arg}` in the filename, with a
stable parent directory (which may use `{testName}`, `{projectName}`, and
`{ext}`). Explicitly named snapshots and templates that put `{arg}` in a
directory are not discovered. Tests whose titles sanitize to the same filename
have Playwright's own collision limitations. Anonymous argument generation
mirrors Playwright's naming algorithm because no public API generates an
arbitrary counter; runner regression tests guard against upstream changes.

Entries that match current violations are reported as baselined annotations.
New violations fail the assertion with a copy-pasteable entry, while entries
that no longer match are reported as stale so they can be removed.

![Report annotations listing baselined violations alongside a stale baseline entry](../images/a11y-report-baseline-annotations.webp)

Unmatched violations fail the test with the rule, impact, help URL, affected
targets, and a baseline entry you can paste into `.a11y-baseline.json`:

![Playwright error output showing violation details, help URL, and a ready-to-paste baseline entry](../images/a11y-report-baseline-errors.webp)

## Shared baselines

Use `defineAccessibilityBaseline()` for a baseline shared by multiple tests or
generated from test data. An explicit baseline takes precedence over a JSON
file.

For an in-code baseline, an entry is reported as stale once per check only
when none of the enabled scans matches it.

```typescript
import { test } from '@playwright/test';
import {
  checkAccessibility,
  defineAccessibilityBaseline,
} from '@lullabot/playwright-testing';

const baseline = defineAccessibilityBaseline([
  {
    rule: 'color-contrast',
    targets: ['#footer .legal'],
    reason: 'Waiting for the approved brand palette update.',
    willBeFixedIn: 'https://example.com/issues/123',
  },
]);

test('about page', async ({ page }, testInfo) => {
  await page.goto('/about');
  await checkAccessibility(page, testInfo, { baseline });
});
```

The same baseline can be assigned at the top-level, group, or case level of a
visual-diff configuration.

## Accessible names

The accessible names check reports `duplicate-link-name` when two or more links
announce the same name but go to different URLs, so a screen reader user
cannot tell them apart. It compares each link's computed accessible name,
which includes visually hidden text, `aria-label`, and `aria-labelledby`.
Names are compared after trimming, collapsing whitespace, and lower-casing.
Links to anchors on the current page all count as one destination, so several
"Back to top" links pointing at `#top` and `#main` pass. Only `<a href>` links
are checked; links with an empty name, links hidden from assistive technology
(`hidden`, `display: none`, `aria-hidden`, or `inert`), and links inside
`exclude` selectors are skipped.

Label in Name (WCAG 2.5.3) is not part of this check. Since axe-core 4.14, the
WCAG scan reports it through axe's `label-content-name-mismatch` rule.

`checkAccessibility()` runs the check by default. Set `accessibleNames: false`
to skip it, or call `checkAccessibleNames()` to run it on its own:

```typescript
import { test } from '@playwright/test';
import { checkAccessibleNames } from '@lullabot/playwright-testing';

test('teaser links are distinguishable', async ({ page }, testInfo) => {
  await page.goto('/articles');
  await checkAccessibleNames(page, testInfo, { exclude: ['.pager'] });
});
```

Findings fail the test softly and use their own baseline file beside the axe
baselines, such as `home-page-1.a11y-baseline-names.json`. Unlike the WCAG and
best-practice baselines, this file is only written when the check has
findings. An in-code `baseline` option is matched by this check too.

```json
{
  "note": "Known accessibility violations accepted by this test.",
  "violations": [
    {
      "rule": "duplicate-link-name",
      "targets": [".teaser:nth-child(1) > a", ".teaser:nth-child(2) > a"],
      "reason": "Teaser template is being rewritten to include the title.",
      "willBeFixedIn": "https://example.com/issues/456"
    }
  ]
}
```

## Combine accessibility with a stable screenshot

`takeAccessibleScreenshot()` waits for page media and fonts, removes incidental
focus and hover state, performs Playwright's screenshot assertion, and then
runs the accessibility scans:

```typescript
import { test } from '@playwright/test';
import { takeAccessibleScreenshot } from '@lullabot/playwright-testing';

test('navigation', async ({ page }, testInfo) => {
  await page.goto('/');
  await takeAccessibleScreenshot(page, testInfo, {
    fullPage: true,
    interactionStates: [
      {
        locator: page.getByRole('button', { name: 'Menu' }),
        states: ['hover', 'focus'],
      },
    ],
    accessibility: { baseline: [] },
  });
});
```

See [Stable screenshots and visual comparisons](screenshots-and-visual-comparisons.md)
for capture options and URL-driven suites. See
[GitHub reporting](github-reporting.md) to render accessibility results in a
workflow summary and as annotations.

## Upgrading to the next major version

The next major version adds checks that run by default inside
`checkAccessibility()` and `takeAccessibleScreenshot()`:

- the [accessible names check](#accessible-names).

Tests on pages where a new check has findings fail until the issue is fixed or
baselined. Tests on clean pages need no changes and no new files. To upgrade,
run the suite locally once, then review and commit the seeded
`*.a11y-baseline-names.json` files, the same process as for a new test.

To defer a check, opt out of it per call:

```typescript
await checkAccessibility(page, testInfo, { accessibleNames: false });

// takeAccessibleScreenshot() takes the same option under `accessibility`.
await takeAccessibleScreenshot(page, testInfo, {
  accessibility: { accessibleNames: false },
});
```

Also note:

- The minimum `@axe-core/playwright` is now `^4.14.0`. axe-core 4.14 enables
  `label-content-name-mismatch` by default, so the WCAG scan can report new
  findings if your project used an older version.
- The hard WCAG assertion now runs after the new checks, so their soft
  failures are reported alongside a WCAG failure instead of being skipped.
