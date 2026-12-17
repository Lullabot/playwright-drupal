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
[accessible names check](#accessible-names), the
[focus and hover state contrast check](#focus-and-hover-state-contrast), and
the [keyboard trap check](#keyboard-traps). The WCAG assertion runs last, so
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
| `bestPracticeMode` | `soft` | Use `off` to skip the best-practice scan. `hard` now behaves like `soft`. |
| `rules` | none | Enable or disable individual axe rules. |
| `baseline` | none | Supply an in-code allowlist instead of an on-disk baseline. |
| `screenshotViolations` | `true` | Attach a highlighted screenshot when WCAG violations exist. |
| `accessibleNames` | `true` | Set to `false` to skip the accessible names check (warnings only). |
| `focusStates` | `true` | Set to `false` to skip the focus and hover state contrast check. |
| `keyboardTraps` | `true` | Set to `false` to skip the keyboard trap check. |
| `keyboardTrapIframeExclude` | `[]` | Iframes the keyboard trap check moves focus past instead of walking. |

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

A committed file whose entries still say `TODO`, or that is otherwise not
valid, fails that scan or check with a message naming the file. The other
scans and checks still run.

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
when none of the enabled scans matches it. Entries for a check that is turned
off, such as `keyboard-trap` with `keyboardTraps: false`, or for a
best-practice rule with `bestPracticeMode: 'off'`, are not reported as stale.
An in-code baseline that is not valid, for example one with an empty
`reason`, throws before any scan runs.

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

The accessible names check warns when two or more links announce the same
name but go to different URLs (`duplicate-link-name`), so a screen reader user
listing the page's links cannot tell them apart. It compares each link's
computed accessible name, which includes visually hidden text, `aria-label`,
and `aria-labelledby`.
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

Each group of links is reported as an `Accessibility warning` annotation that
names the links. Warnings never fail the test and need no baseline file.
Identical link names always fail WCAG 2.4.9 Link Purpose (Link Only), which is
Level AAA. They fail 2.4.4 Link Purpose (In Context), Level A, only when the
content around each link does not tell them apart: its sentence, paragraph,
list item, or table cell, or the heading before it. Several "Read case study"
links that each follow a heading naming the project pass Level A. Deciding
whether the context is enough needs a person, so review each warning.

Links are compared by the full URL they resolve to. A trailing slash, an
empty `?` and an empty `#` are ignored, so `/about`, `/about/` and `/about?`
match, but query strings count: `/search?q=a` and `/search?q=b` are different
destinations. A link to `#top` always means the current page, even when a
`<base>` element sets another base URL. A relative link and an
absolute link to the same page on the same host match, but a link hard-coded
to the production domain does not match a relative link when the tests run
against another host, such as a local site. Expect a warning for those links,
and consider making the hard-coded link relative.

To make duplicate link names fail a test, assert on the findings yourself:

```typescript
import { test, expect } from '@playwright/test';
import { collectAccessibleNameFindings } from '@lullabot/playwright-testing';

test('teaser links have distinct names', async ({ page }) => {
  await page.goto('/articles');
  expect(await collectAccessibleNameFindings(page)).toEqual([]);
});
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
measuring. Afterwards nothing is hovered or focused, and the scroll position
of the page and of any scrolling container moved to reach an element is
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
`home-page-1.a11y-baseline-focus-states.json`. Unlike the WCAG and
best-practice baselines, this file is only written when the check has
findings. An in-code `baseline` option is matched by this check too.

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
- Elements inside shadow roots are not checked. Custom elements and other
  shadow hosts are checked one at a time rather than grouped.
- Projects that emulate a phone, such as `devices['iPhone 13']`, do not match
  `@media (hover: hover)`, so hover styles inside that media query are not
  checked there.

## Keyboard traps

WCAG 2.1.2 (No Keyboard Trap) requires that keyboard users can move focus
away from every component they can reach. The keyboard trap check presses Tab
from the top of the page until focus comes back round, then does the same
with Shift+Tab, recording each element that receives focus. It reports:

- `keyboard-trap`: focus reaches an element, or a group of elements, and
  further presses never move it on. A trap found in both directions is one
  finding.
- `keyboard-focus-loop`: focus returns to the top of the page before reaching
  every focusable element, and the missed elements cannot be reached in the
  other direction either. The targets are the elements that were never
  reached.

Every trap and loop is confirmed by a second walk before it is reported. When
the check cannot reach a verdict, for example because focus was still reaching
new elements when the press budget ran out, it adds an `Accessibility warning`
annotation instead of failing. The budget is about two presses per focusable
element, plus room for iframes; a walk that keeps cycling through the same
elements stops early.

These patterns pass, because keyboard users can still leave them:

- composite widgets with a single Tab stop and arrow keys inside, such as
  radio groups, tab lists, menus, toolbars, and grids;
- non-modal dialogs and popovers where Tab moves from the trigger into the
  dialog and then onwards; and
- dialogs that keep Tab inside, such as modal dialogs. See
  [Testing a dialog](#testing-a-dialog) for how Escape is checked.

`checkAccessibility()` runs the check by default, after all the other checks.
Set `keyboardTraps: false` to skip it, or call `checkKeyboardTraps()` to run
it on its own:

```typescript
import { test } from '@playwright/test';
import { checkKeyboardTraps } from '@lullabot/playwright-testing';

test('keyboard users can leave every widget', async ({ page }, testInfo) => {
  await page.goto('/');
  await checkKeyboardTraps(page, testInfo, { exclude: ['.code-editor'] });
});
```

Findings fail the test softly and use their own baseline file, such as
`home-page-1.a11y-baseline-keyboard.json`. As with the other additional
checks, the file is only written when there are findings, and an in-code
`baseline` option is matched too. Elements inside `exclude` selectors are
never reported, but focus still passes through them as it does for users.

Some widgets keep Tab on purpose: code editors, text areas where Tab indents,
and rich-text editors inside tables or lists. WCAG allows this when users are
told how to leave. Exclude those widgets, or baseline the finding with a
reason.

The check moves focus and scrolls the page. Afterwards nothing is focused and
the page's scroll position is restored.

### Testing a dialog

The check walks whatever is open when it runs, so a dialog is only checked if
it is open. Open it, then call `checkAccessibility()` again:

```typescript
import { expect, test } from '@playwright/test';
import { checkAccessibility } from '@lullabot/playwright-testing';

test('newsletter dialog', async ({ page }, testInfo) => {
  await page.goto('/');
  await checkAccessibility(page, testInfo);

  await page.getByRole('button', { name: 'Subscribe' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await checkAccessibility(page, testInfo);
});
```

Each call has its own baseline files, numbered in call order.

With a modal dialog open, only the dialog is walked, and Tab cycling inside it
is expected rather than reported. The check then presses Escape inside the
dialog. Focus counts as released if, within half a second, the dialog closes
or hides or focus moves out of it. **A dialog that closes on Escape is left
closed**, so open it again if the test goes on to use it.

A dialog that Escape does not release gets an `Accessibility warning`
annotation, never a failure. Escape is the expected way to close a dialog, but
WCAG 2.1.2 accepts any keyboard way out, such as a close button, and whether a
dialog has one depends on the site. The check does not press close buttons:
which button closes a dialog, and what else it does, is for your own tests to
cover. For example:

```typescript
await page.getByRole('button', { name: 'Subscribe' }).click();
await page.getByRole('button', { name: 'Close' }).focus();
await page.keyboard.press('Enter');
await expect(page.getByRole('dialog')).toBeHidden();
```

The same applies to a non-modal dialog that keeps Tab inside it: Escape is
pressed there too, and a warning is added if it does not release focus.

A modal dialog is any of these:

- a native `<dialog>` opened with `showModal()`;
- a visible element with `role="dialog"` or `role="alertdialog"` and
  `aria-modal="true"`; or
- a visible jQuery UI dialog while a jQuery UI modal overlay is visible.

If several are open, the last visible one in the document is treated as the
one on top.

### Iframes

The check cannot see inside iframes, cross-origin ones least of all, so each
iframe counts as one stop and is never reported. The same applies to `<frame>`,
`<object>` and `<embed>` elements. If focus is still inside one after 50 more
Tab presses, the check moves focus past it and adds an `Accessibility warning`
annotation naming its selector and `src`. An embed that legitimately needs
more than 50 presses, such as a long form, gets this warning too. If a page
script puts focus straight back into the iframe each time it is moved past,
which can be a keyboard trap, the check cannot reach a verdict and adds a
warning asking you to check it by hand. To skip an iframe, pass its selector:

```typescript
await checkAccessibility(page, testInfo, {
  keyboardTrapIframeExclude: ['iframe[src*="maps.example.com"]'],
});
```

Iframes inside `exclude` selectors are skipped too.

### Keyboard check runtime

In Chromium, the check took about 0.2 seconds on a page with about 150
focusable elements and about 1.3 seconds with about 1,000. Confirming a trap
takes extra walks: about 3 seconds at 1,000 elements. Pages containing
iframes are about 25% slower, because focus is read after every press.
Playwright tracing roughly doubles the time, because every key press is
recorded as a trace action.

### Keyboard check limitations

- Only Tab and Shift+Tab are pressed. Arrow-key behaviour inside composite
  widgets is not checked.
- A script that cancels every Tab press on the page is not reported.
- Elements with `tabindex="-1"` are treated as deliberately left out of the
  Tab order, so one left out by mistake is not reported.
  For controls that must be reachable, [assert it in your own
  test](screenshots-and-visual-comparisons.md#check-the-real-tab-order).
- A dialog whose closing animation takes longer than half a second can get a
  warning that Escape does not release focus.
- Scroll positions of nested scrolling containers are not restored.
- In WebKit on macOS, where Tab skips links by default, the check holds Option
  (Alt) while pressing Tab.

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
- the [focus and hover state contrast check](#focus-and-hover-state-contrast);
- the [keyboard trap check](#keyboard-traps).

Tests on pages where the focus state or keyboard trap check has findings fail
until the issue is fixed or baselined. The accessible names check only adds
warnings. Tests on clean pages need no changes and no new files. To upgrade,
run the suite locally once, then review and commit the seeded
`*.a11y-baseline-focus-states.json` and `*.a11y-baseline-keyboard.json`
files, the same process as for a new test.

To defer a check, opt out of it per call:

```typescript
await checkAccessibility(page, testInfo, {
  accessibleNames: false,
  focusStates: false,
  keyboardTraps: false,
});

// takeAccessibleScreenshot() takes the same options under `accessibility`.
await takeAccessibleScreenshot(page, testInfo, {
  accessibility: {
    accessibleNames: false,
    focusStates: false,
    keyboardTraps: false,
  },
});
```

Also note:

- The minimum `@axe-core/playwright` is now `^4.14.0`. axe-core 4.14 enables
  `label-content-name-mismatch` by default, so the WCAG scan can report new
  findings if your project used an older version.
- The focus and hover state contrast check and the keyboard trap check add
  time to every `checkAccessibility()` call; see [Runtime](#runtime) and
  [Keyboard check runtime](#keyboard-check-runtime).
- The keyboard trap check moves focus, and closes an open modal dialog that
  closes on Escape. Tests that interact with the page after
  `checkAccessibility()` may need to focus an element or reopen a dialog
  first; see [Testing a dialog](#testing-a-dialog).
- Iframes whose content keeps focus produce an `Accessibility warning`
  annotation, never a failure; see [Iframes](#iframes).
- If one of the new checks cannot run, for example because a page script
  throws while it moves focus, the test fails softly with a message naming
  the check, and the remaining checks still run.
- A committed on-disk baseline file that is not valid, such as a seed still
  containing `TODO`, now fails the scan with a message naming the file instead
  of throwing.
- The exported `ScanKind` type now also includes `'focus-states'` and
  `'keyboard'`. Code that switches over every `ScanKind` value needs cases for
  them.
- `bestPracticeMode: 'hard'` now behaves like `'soft'`, so the remaining
  checks still run when the best-practice scan fails.
- The hard WCAG assertion now runs after the new checks, so their soft
  failures are reported alongside a WCAG failure instead of being skipped.
