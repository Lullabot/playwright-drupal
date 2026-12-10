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

`checkAccessibility()` runs a best-practice scan, a WCAG scan, the
[accessible names check](#accessible-names), and the
[focus and hover state contrast check](#focus-and-hover-state-contrast). The
WCAG assertion runs last, so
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
| `exclude` | `[]` | Exclude selectors from both scans and the additional checks. |
| `bestPracticeExclude` | `[]` | Exclude selectors only from the best-practice scan. |
| `wcagExclude` | `[]` | Exclude selectors only from the WCAG scan. |
| `bestPracticeMode` | `soft` | Use `off` to skip the best-practice scan. |
| `rules` | none | Enable or disable individual axe rules. |
| `baseline` | none | Supply an in-code allowlist instead of an on-disk baseline. |
| `screenshotViolations` | `true` | Attach a highlighted screenshot when WCAG violations exist. |
| `accessibleNames` | `true` | Set to `false` to skip the accessible names check. |
| `focusStates` | `true` | Set to `false` to skip the focus and hover state contrast check. |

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

## Focus and hover state contrast

The WCAG scan checks colour contrast only in the page's resting state. The
focus and hover state contrast check hovers each keyboard-focusable element
with the real pointer, then focuses it, and runs axe's `color-contrast` rule
on that element in each state. It reports text that passes at rest but fails
when hovered (`hover-state-color-contrast`) or focused
(`focus-state-color-contrast`). Text that already fails at rest is left to the
WCAG scan, so one problem is not reported three times.

The check covers `a[href]`, `button`, `input`, `select`, `textarea`,
`summary`, and elements with `tabindex="0"` or higher. Disabled elements,
hidden inputs, elements hidden from assistive technology, and elements inside
`exclude` selectors are skipped. Focus styles written with `:focus-visible`
are checked as well as `:focus`, and CSS transitions are finished before
measuring. Afterwards nothing is hovered or focused and the scroll position is
restored.

`checkAccessibility()` runs the check by default. Set `focusStates: false` to
skip it, or call `checkFocusStateContrast()` to run it on its own:

```typescript
import { test } from '@playwright/test';
import { checkFocusStateContrast } from '@lullabot/playwright-testing';

test('menu states keep their contrast', async ({ page }, testInfo) => {
  await page.goto('/');
  await checkFocusStateContrast(page, testInfo, { exclude: ['.cookie-banner'] });
});
```

Findings fail the test softly and use their own baseline file, such as
`home-page-1.a11y-baseline-focus-states.json`. As with the accessible names
check, the file is only written when there are findings, and an in-code
`baseline` option is matched too.

### Runtime

Running axe for every element in two states would be slow on large pages, so
elements that cannot differ in outcome are checked together. Two elements are
grouped only when their resting styles, the backgrounds behind them, the hover
and focus CSS rules that apply to them, and their structure all match, as with
the links of a menu. Each element still gets its own finding. Elements whose
contrast could depend on where they sit are checked one at a time: text over a
background image or gradient, elements overlapped by other content, and links
that wrap onto several lines.

In Chromium, the check took about 0.25 seconds on a page with about 150
focusable elements and about 0.7 seconds with about 1,000. A page where no
elements can be grouped is much slower, about 3 seconds at 150 elements and
about 50 seconds at 1,000, which can exceed Playwright's default test timeout.
That also happens when a cross-origin stylesheet cannot be read, because the
check then cannot tell which elements share hover and focus rules. Use
`exclude` or `focusStates: false` on such pages.

### Limitations

- Grouping assumes that scripts reacting to hover or focus treat identical
  elements the same way. A script that styles one link differently on hover,
  based on its URL for example, can be missed.
- An element covered by another element at its centre is not hovered, because
  real pointer input cannot reach it.
- Projects that emulate a phone, such as `devices['iPhone 13']`, do not match
  `@media (hover: hover)`, so hover styles inside that media query are not
  checked there.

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

- the [accessible names check](#accessible-names);
- the [focus and hover state contrast check](#focus-and-hover-state-contrast).

Tests on pages where a new check has findings fail until the issue is fixed or
baselined. Tests on clean pages need no changes and no new files. To upgrade,
run the suite locally once, then review and commit the seeded
`*.a11y-baseline-names.json` and `*.a11y-baseline-focus-states.json` files,
the same process as for a new test.

To defer a check, opt out of it per call:

```typescript
await checkAccessibility(page, testInfo, {
  accessibleNames: false,
  focusStates: false,
});

// takeAccessibleScreenshot() takes the same options under `accessibility`.
await takeAccessibleScreenshot(page, testInfo, {
  accessibility: { accessibleNames: false, focusStates: false },
});
```

Also note:

- The minimum `@axe-core/playwright` is now `^4.14.0`. axe-core 4.14 enables
  `label-content-name-mismatch` by default, so the WCAG scan can report new
  findings if your project used an older version.
- The focus and hover state contrast check adds time to every
  `checkAccessibility()` call; see [Runtime](#runtime).
- The hard WCAG assertion now runs after the new checks, so their soft
  failures are reported alongside a WCAG failure instead of being skipped.
