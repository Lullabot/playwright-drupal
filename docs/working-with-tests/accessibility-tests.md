# Accessibility Tests in Drupal

The accessibility implementation is owned by
[`@lullabot/playwright-testing`](../generic-playwright-utilities/accessibility.md).
The Drupal package keeps the established imports and adds Drupal-specific
defaults through its adapter.

```typescript
import {
  checkAccessibility,
  takeAccessibleScreenshot,
  test,
} from '@packages/playwright-drupal';

test('home page accessibility', async ({ page }, testInfo) => {
  await page.goto('/');
  await checkAccessibility(page, testInfo);
});

test('home page screenshot and accessibility', async ({ page }, testInfo) => {
  await page.goto('/');
  await takeAccessibleScreenshot(page, testInfo);
});

test('home page via the fixture', async ({ page, a11y }) => {
  await page.goto('/');
  await a11y.check();
});
```

## Drupal preset

Calls through `@lullabot/playwright-drupal` apply the historical Drupal
behavior:

- known skip-link, landmark, footer, and media-preview selectors are excluded
  from the applicable axe scan;
- lazy images that initially error can be requested again, which accommodates
  Stage File Proxy;
- Drupal's fixed administration toolbar is allowed to settle after scrolling;
  and
- the legacy Firefox and Safari project-name thresholds remain in effect.

Caller options still win over preset defaults. Set
`accessibility.disableDefaultExclusions: true` on a screenshot, or
`disableDefaultExclusions: true` on `a11y.check()`, to scan Drupal's default
exclusions too.

```typescript
test('scan every element', async ({ page, a11y }) => {
  await page.goto('/');
  await a11y.check({ disableDefaultExclusions: true });
});
```

The `a11y` fixture is Drupal-package functionality. It exposes:

- `a11y.check(options)` as shorthand for
  `checkAccessibility(page, testInfo, options)`; and
- `a11y.screenshot(options, scrollLocator, locator)` as shorthand for
  `takeAccessibleScreenshot(page, testInfo, options, scrollLocator, locator)`.

## Accessible names

`checkAccessibility()`, `takeAccessibleScreenshot()`, and `a11y.check()` also
run the [accessible names check](../generic-playwright-utilities/accessibility.md#accessible-names),
which warns about links that share a name but go to different URLs. Warnings
never fail the test. Drupal's "Read more" teaser links usually include the node
title as visually hidden text, so they have distinct names and pass. The Drupal package also exports
`checkAccessibleNames()` to run the check on its own. See
[Upgrading to the next major version](../generic-playwright-utilities/accessibility.md#upgrading-to-the-next-major-version)
for what changes when you upgrade.

## Focus and hover state contrast

The same functions also run the
[focus and hover state contrast check](../generic-playwright-utilities/accessibility.md#focus-and-hover-state-contrast),
which hovers and focuses each link, button, and form control and reports text
that fails colour contrast only in those states. Drupal's default exclusions
apply only to the axe scans, not to this check. The Drupal package also exports
`checkFocusStateContrast()` to run the check on its own. On very large pages,
read the [runtime notes](../generic-playwright-utilities/accessibility.md#runtime).

## Keyboard traps

The same functions also run the
[keyboard trap check](../generic-playwright-utilities/accessibility.md#keyboard-traps),
which walks the page with Tab and Shift+Tab and reports focus that cannot move
on. As with the focus check, Drupal's default exclusions apply only to the axe
scans, not to this check. The Drupal package also exports
`checkKeyboardTraps()` to run the check on its own.

Drupal's modal dialogs set `aria-modal="true"`, so with one open the check
walks only the dialog and then tests that Escape releases focus. A dialog is
only checked while it is open, so open it first, then check again. These are
examples to try in your own project:

- the Media Library dialog, opened from a media field's "Add media" button;
- the Layout Builder off-canvas tray, opened from "Configure section" or a
  block's "Configure" link; and
- a dialog opened from a CKEditor 5 toolbar button, such as the Media Library
  opened by "Insert Media".

```typescript
import { expect, test } from '@packages/playwright-drupal';

test('media library dialog', async ({ page, a11y }) => {
  await page.goto('/node/add/article');
  await a11y.check();

  await page.getByRole('button', { name: 'Add media' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await a11y.check();
});
```

A dialog that closes on Escape is closed when the check finishes, so open it
again if the test goes on to use it.

CKEditor 5 keeps Tab inside the editor in some places, such as table cells,
code blocks, and lists, where Tab indents or moves between cells. If the check
reports a trap inside the editor because of this, exclude the editing area or
baseline the finding with a reason:

```typescript
await a11y.check({ exclude: ['.ck-editor__editable'] });
```

`exclude` applies to every scan and check, so this also stops the axe scans
from checking the editor's content. To exclude the editor from the keyboard
trap check only, turn that check off in `a11y.check()` and run it on its own:

```typescript
import { checkKeyboardTraps, test } from '@packages/playwright-drupal';

test('article form', async ({ page, a11y }, testInfo) => {
  await page.goto('/node/add/article');
  await a11y.check({ keyboardTraps: false });
  await checkKeyboardTraps(page, testInfo, {
    exclude: ['.ck-editor__editable'],
  });
});
```

## Baselines and reports

Baseline files, first-run seeding, accessibility annotations, violation
screenshots, shared in-code baselines, and scan options behave as documented in
the [canonical accessibility guide](../generic-playwright-utilities/accessibility.md).

When WCAG violations are found, the report attaches a full-page screenshot with
each violating element outlined in red:

![Drupal recipe cards with pale grey titles and an intro line, each outlined by a red box marking a color-contrast violation](../images/a11y-violation-screenshot.webp)

In this example, the text color was deliberately lightened to fail the
color-contrast rule.

A passing test shows the `@a11y` tag and a scan summary:

![Annotations section showing the @a11y tag and a WCAG scan summary](../images/a11y-report-annotations.webp)

When a baseline is in use, the report also lists baselined violations and any
stale entries:

![Report annotations listing baselined violations alongside a stale baseline entry](../images/a11y-report-baseline-annotations.webp)

Unmatched violations fail the test with the rule, impact, help URL, affected
targets, and a baseline entry you can paste into `.a11y-baseline.json`:

![Playwright error output showing violation details, help URL, and a ready-to-paste baseline entry](../images/a11y-report-baseline-errors.webp)

The Drupal package re-exports `defineAccessibilityBaseline` and the associated
types, so existing code does not need to change.

```typescript
import {
  defineAccessibilityBaseline,
  test,
} from '@packages/playwright-drupal';

const baseline = defineAccessibilityBaseline([
  {
    rule: 'color-contrast',
    targets: ['#footer .legal'],
    reason: 'Waiting for the approved brand palette update.',
    willBeFixedIn: 'https://example.com/issues/123',
  },
]);

test('about page', async ({ page, a11y }) => {
  await page.goto('/about');
  await a11y.check({ baseline });
});
```

## Direct generic imports

Drupal projects can import a helper from `@lullabot/playwright-testing` when a
specific test must use neutral defaults. The generic call does not apply the
Drupal preset and does not provide the Drupal `a11y` fixture.

```typescript
import { test } from '@playwright/test';
import { checkAccessibility } from '@lullabot/playwright-testing';

test('neutral scan', async ({ page }, testInfo) => {
  await page.goto('/');
  await checkAccessibility(page, testInfo);
});
```

## GitHub annotations

The summary command renders the accessibility results into the GitHub job summary:

![Rendered Accessibility Results markdown emitted to $GITHUB_STEP_SUMMARY: violation count, per-test heading with the Accessibility annotation, and a table of rule, impact, description, and affected CSS target selectors](../images/github-a11y-summary.webp)

The legacy `playwright-drupal-a11y-summary` executable remains available and
uses the same report implementation as
`playwright-testing-a11y-summary`. Existing workflows can continue to use it:

```yaml
- name: Accessibility summary
  if: always()
  run: ddev exec npx playwright-drupal-a11y-summary --mode=summary

- name: Accessibility annotations
  if: always()
  run: ddev exec npx playwright-drupal-a11y-summary --mode=annotations
```

The JSON reporter configured by `definePlaywrightDrupalConfig()` provides the
input automatically. For command options, neutral library imports, and new
non-Drupal workflows, see the canonical
[GitHub reporting guide](../generic-playwright-utilities/github-reporting.md).
