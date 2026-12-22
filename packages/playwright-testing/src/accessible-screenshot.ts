import AxeBuilder from "@axe-core/playwright";
import {
  expect,
  type Locator,
  type Page,
  type TestInfo,
} from "@playwright/test";
import { waitForAllImages, type WaitForImagesOptions } from "./images.js";
import { waitForFrames } from "./frames.js";
import { waitForFonts } from "./fonts.js";
import {
  restoreVideoPlayback,
  waitForVideos,
  type WaitForVideosOptions,
} from "./videos.js";
import { blurActiveElement } from "./focus.js";
import { clearHover } from "./hover.js";
import {
  applyInteractionStates,
  validateInteractionStates,
  type ScreenshotInteractionState,
} from "./interaction-states.js";
import axe from "axe-core";
import {
  type AccessibilityBaseline,
  validateAccessibilityBaseline,
} from "./accessibility-baseline.js";
import {
  dispatchAssertion,
  normalizeTarget,
} from "./internal/a11y-dispatch.js";
import {
  annotateCheckWarning,
  assertCheckFindings,
  bestPracticeOnlyRules,
  CHECK_LABELS,
  CHECK_RULES,
} from "./internal/a11y-check-findings.js";
import { collectAccessibleNameFindings } from "./accessible-names.js";
import { annotateAccessibleNameFindings } from "./internal/duplicate-link-names.js";
import { collectFocusStateContrastFindings } from "./focus-state-contrast.js";
import { collectKeyboardTrapFindings } from "./keyboard-traps.js";

let a11yActionHintShown = false;

// `normalizeTarget()` is public API; its implementation lives beside the
// internal dispatcher that also uses it.
export { normalizeTarget };

export type {
  InteractionState,
  ScreenshotInteractionState,
} from "./interaction-states.js";

export interface ScreenshotStabilizationOptions {
  images?: WaitForImagesOptions;
  videos?: WaitForVideosOptions;
}

export interface ScreenshotOptions {
  /**
   * The screenshot's file name, passed to toHaveScreenshot() as its first
   * argument. An array of strings is a path of subdirectories.
   *
   * Without a name, Playwright numbers screenshots per test. That counter is
   * shared with the toMatchSnapshot() calls the accessibility scan makes in
   * snapshot mode (for example under `--update-snapshots`), so a test that
   * takes more than one screenshot can get different names from run to run.
   */
  name?: string | ReadonlyArray<string>;

  /**
   * Project code to run after the readiness waits (frames, images, fonts and
   * videos) and before scrolling to `scrollLocator`, applying interaction
   * states, and capturing. Use it for settling only the project knows about,
   * such as re-measuring a widget that sized itself before web fonts loaded.
   */
  beforeScreenshot?: (page: Page) => Promise<void>;

  /**
   * When set to `"disabled"`, stops CSS animations, CSS transitions and Web Animations. Animations get different
   * treatment depending on their duration:
   * - finite animations are fast-forwarded to completion, so they'll fire `transitionend` event.
   * - infinite animations are canceled to initial state, and then played over after the screenshot.
   *
   * Defaults to `"disabled"` that disables animations.
   */
  animations?: "disabled" | "allow";

  /**
   * When set to `"hide"`, screenshot will hide text caret. When set to `"initial"`, text caret behavior will not be
   * changed.  Defaults to `"hide"`.
   */
  caret?: "hide" | "initial";

  /**
   * When `true` (the default), blurs the active element before capturing so a
   * stray focus ring left over from earlier test interactions does not appear in
   * only some runs (an invisible-to-a-human diff that still trips the pixel
   * budget). Set to `false` when the screenshot intentionally captures a focused
   * state.
   */
  blur?: boolean;

  /**
   * When `true` (the default), moves the pointer onto a temporary transparent
   * shield before capturing so stale pointer activity does not leave an
   * unrelated element in its hover state. Set to `false` when the screenshot
   * intentionally captures a hovered state.
   */
  clearHover?: boolean;

  /**
   * Real hover and focus states to apply after the page has settled. These are
   * supported in Chromium, Firefox, and WebKit and remain active through both
   * the screenshot and accessibility scan. At most one locator may receive
   * each state, matching what a real pointer and keyboard can do.
   */
  interactionStates?: ScreenshotInteractionState[];

  /** Configuration for image and video settling. */
  stabilization?: ScreenshotStabilizationOptions;

  /**
   * An object specifying the page area to capture, in CSS pixels.
   */
  clip?: {
    x: number;
    y: number;
    width: number;
    height: number;
  };

  /**
   * When true, takes a screenshot of the full scrollable page, instead of the currently visible viewport. Defaults to
   * `false`.
   */
  fullPage?: boolean;

  /**
   * Derive a page screenshot clip from this locator after readiness waits and
   * scrolling. Round x, y, width and height to integer CSS pixels without
   * modifying rendering. Mutually exclusive with clip and a locator target.
   * Use fullPage for targets larger than the viewport.
   */
  clipLocator?: Locator;

  /**
   * Specify locators that should be masked when the screenshot is taken. Masked elements will be overlaid with a pink
   * box `#FF00FF` (customized by `maskColor`) that completely covers its bounding box.
   */
  mask?: Array<Locator>;

  /**
   * Specify the color of the overlay box for masked elements, in
   * [CSS color format](https://developer.mozilla.org/en-US/docs/Web/CSS/color_value). Default color is pink `#FF00FF`.
   */
  maskColor?: string;

  /**
   * An acceptable ratio of pixels that are different to the total amount of pixels, between `0` and `1`. Default is
   * configurable with `TestConfig.expect`. Unset by default.
   */
  maxDiffPixelRatio?: number;

  /**
   * An acceptable amount of pixels that could be different. Default is configurable with `TestConfig.expect`. Unset by
   * default.
   */
  maxDiffPixels?: number;

  /**
   * Hides default white background and allows capturing screenshots with transparency. Not applicable to `jpeg` images.
   * Defaults to `false`.
   */
  omitBackground?: boolean;

  /**
   * When set to `"css"`, screenshot will have a single pixel per each css pixel on the page. For high-dpi devices, this
   * will keep screenshots small. Using `"device"` option will produce a single pixel per each device pixel, so
   * screenshots of high-dpi devices will be twice as large or even larger.
   *
   * Defaults to `"css"`.
   */
  scale?: "css" | "device";

  /**
   * A stylesheet, or list of stylesheets, to apply while taking the screenshot.
   * The styles pierce Shadow DOM and apply to inner frames.
   */
  stylePath?: string | string[];

  /**
   * An acceptable perceived color difference in the [YIQ color space](https://en.wikipedia.org/wiki/YIQ) between the
   * same pixel in compared images, between zero (strict) and one (lax), default is configurable with
   * `TestConfig.expect`. Defaults to `0.2`.
   */
  threshold?: number;

  /**
   * Time to retry the assertion for in milliseconds. Defaults to `timeout` in `TestConfig.expect`.
   */
  timeout?: number;

  /**
   * Accessibility options passed through to checkAccessibility().
   */
  accessibility?: AccessibilityOptions;
}

export interface AccessibilityOptions {
  /** axe tags for WCAG scan. Default: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] */
  wcagTags?: string[];

  /** Additional CSS selectors to exclude from both scans. */
  exclude?: string[];

  /** CSS selectors to exclude only from the best-practice scan. */
  bestPracticeExclude?: string[];

  /** CSS selectors to exclude only from the WCAG scan. */
  wcagExclude?: string[];

  /**
   * Best-practice scan mode.
   * - 'soft': runs the scan; violations fail the test softly
   *   (`expect.soft()`), so the WCAG scan and the other checks still run
   *   (default)
   * - 'hard': the same as 'soft'. Kept so existing options still type-check:
   *   violations used to stop the test at once, but every scan and check
   *   now runs before the hard WCAG assertion.
   * - 'off': skips best-practice scan entirely
   */
  bestPracticeMode?: "soft" | "hard" | "off";

  /** Additional axe rules to enable/disable. */
  rules?: Record<string, { enabled: boolean }>;

  /** Baseline of known violations. When provided, violations matching the baseline are suppressed and toMatchSnapshot() is skipped. */
  baseline?: AccessibilityBaseline;

  /**
   * When true, captures a full-page screenshot with violating elements
   * highlighted (red outline) and attaches it to the test report.
   * Default: true.
   */
  screenshotViolations?: boolean;

  /**
   * Run the accessible-name check (see `checkAccessibleNames()`) after the
   * axe scans. It honours `exclude` and reports links that share a name but
   * go to different URLs as `Accessibility warning` annotations, never as
   * failures. Default: `true`. Set to `false` to skip it.
   */
  accessibleNames?: boolean;

  /**
   * Run the hover and focus state colour contrast check (see
   * `checkFocusStateContrast()`) after the accessible names check. Findings
   * use the `focus-states` baseline kind and honour `exclude`. It moves the
   * pointer and focus, then leaves the page with no hover, nothing focused
   * and the scroll position restored. Default: `true`. Set to `false` to
   * skip it.
   */
  focusStates?: boolean;

  /**
   * Run the keyboard trap check (see `checkKeyboardTraps()`): a Tab and a
   * Shift+Tab walk through the page (only through the open modal dialog,
   * if there is one), reporting keyboard traps and premature focus loops,
   * and warning about dialogs that Escape does not close. It runs after every
   * other check because pressing Escape closes an open modal dialog, which
   * stays closed. Findings use the `keyboard` baseline kind and honour
   * `exclude`; walks that cannot be judged reliably add an
   * `Accessibility warning` annotation instead of failing. It moves focus,
   * then leaves the page with nothing focused and the scroll position
   * restored. Default: `true`. Set to `false` to skip it.
   */
  keyboardTraps?: boolean;

  /**
   * CSS selectors of iframes the keyboard trap check should not Tab into
   * (for example third-party embeds that manage their own focus): focus is
   * moved straight past them. Iframes matching `exclude` are skipped too.
   * Other iframes are walked as one opaque stop; one whose content keeps
   * focus for 50 Tab presses is moved past with an `Accessibility warning`
   * annotation, never a failure. Default: `[]`.
   */
  keyboardTrapIframeExclude?: string[];
}

/**
 * Run accessibility checks on the current page using axe-core.
 *
 * Runs a best-practice scan (unless bestPracticeMode is 'off'), a WCAG scan,
 * the accessible names check (unless `accessibleNames` is false), the
 * hover and focus state contrast check (unless `focusStates` is false) and
 * the keyboard trap check (unless `keyboardTraps` is false),
 * attaching JSON results and asserting on violations via baselines or
 * snapshots. The WCAG assertion is hard and runs last, so the soft checks
 * always report first.
 *
 * @param page The Page fixture from the test.
 * @param testInfo The testInfo object from the test.
 * @param options Accessibility options to customise the scan.
 */
export async function checkAccessibility(
  page: Page,
  testInfo: TestInfo,
  options?: AccessibilityOptions,
) {
  const {
    wcagTags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
    exclude = [],
    bestPracticeExclude = [],
    wcagExclude = [],
    bestPracticeMode = "soft",
    rules,
    baseline,
    screenshotViolations = true,
    accessibleNames = true,
    focusStates = true,
    keyboardTraps = true,
    keyboardTrapIframeExclude = [],
  } = options ?? {};

  if (process.env.CI && !a11yActionHintShown) {
    console.log(
      "Tip: Use @lullabot/playwright-testing/github to surface accessibility violations in pull requests.",
    );
    a11yActionHintShown = true;
  }

  // Add @a11y annotation (deduplicated).
  if (!testInfo.annotations.some((a) => a.type === "@a11y")) {
    testInfo.annotations.push({ type: "@a11y" });
  }

  // A mistake in the test code: fail before any scan runs, saying where it
  // is, rather than once per scan or check that uses the baseline.
  if (baseline) {
    try {
      validateAccessibilityBaseline(baseline);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(
        `checkAccessibility: the in-code baseline is not valid: ${message}`,
        { cause: error },
      );
    }
  }

  // An in-code baseline is shared by every scan and check. Track matches
  // across this call so that an entry matched by any of them is not reported
  // as stale.
  const sharedBaselineMatches = new Set<number>();
  // Rules nothing in this call runs: their entries in a shared in-code
  // baseline cannot be matched, so they are not reported as stale.
  const notRun = new Set<string>(
    baseline
      ? [
          ...(bestPracticeMode === "off"
            ? bestPracticeOnlyRules(wcagTags)
            : []),
          ...(focusStates ? [] : CHECK_RULES["focus-states"]),
          ...(keyboardTraps ? [] : CHECK_RULES.keyboard),
        ]
      : [],
  );

  // An error in one of the checks after the axe scans (a page script
  // throwing during the keyboard walk, for example) fails the test softly
  // and names the check, so the other checks and the WCAG assertion still
  // run. Errors once the page is closed are rethrown.
  const runCheck = async (label: string, check: () => Promise<void>) => {
    try {
      await check();
    } catch (error) {
      if (page.isClosed()) throw error;
      const message = error instanceof Error ? error.message : String(error);
      expect
        .soft(null, `${label} could not run: ${message}`)
        .toBe("check completed");
    }
  };

  // Scan first, assert last: every soft-asserted scan and check runs before
  // the hard WCAG assertion, so a WCAG failure cannot stop the later checks,
  // and the WCAG assertion (which reports stale shared baseline entries)
  // sees the matches of every check.

  if (bestPracticeMode !== "off") {
    const bpResults = await runBestPracticeScan(page, testInfo, {
      exclude: [...exclude, ...bestPracticeExclude],
      rules,
    });
    // Best-practice always uses expect.soft() so the WCAG scan below runs
    // even when best-practice violations exist. `bestPracticeMode === 'hard'`
    // is preserved as a marker but does not change soft-vs-hard here.
    await dispatchAssertion(
      {
        testInfo,
        results: bpResults,
        scan: "best-practice",
        expectFn: expect.soft,
        scanLabel: "Best-practice scan",
      },
      baseline,
      sharedBaselineMatches,
    );
  }

  const wcagScanResults = await runWcagScan(page, testInfo, {
    wcagTags,
    exclude: [...exclude, ...wcagExclude],
    rules,
  });

  if (screenshotViolations && wcagScanResults.violations.length > 0) {
    await screenshotViolatingElements(page, testInfo, wcagScanResults);
  }

  // ---------------------------------------------------------------------
  // Additional checks (plan 10, epic #463), in this order, each honouring
  // its opt-out option and `exclude`. The accessible names check only
  // annotates warnings; the others are soft-asserted through
  // `assertCheckFindings()` with the shared baseline matches:
  //   1. accessible names  (`accessibleNames`, warnings only)
  //   2. focus states      (`focusStates`,     scan kind "focus-states")
  //   3. keyboard traps    (`keyboardTraps`,   scan kind "keyboard") — LAST,
  //      because the modal Escape test can close an open dialog.
  // ---------------------------------------------------------------------
  if (accessibleNames) {
    await runCheck(CHECK_LABELS.names, async () => {
      const findings = await collectAccessibleNameFindings(page, { exclude });
      annotateAccessibleNameFindings(testInfo, findings);
    });
  }

  if (focusStates) {
    await runCheck(CHECK_LABELS["focus-states"], async () => {
      const findings = await collectFocusStateContrastFindings(page, {
        exclude,
      });
      await assertCheckFindings(
        testInfo,
        "focus-states",
        CHECK_LABELS["focus-states"],
        findings,
        baseline,
        sharedBaselineMatches,
      );
    });
  }

  if (keyboardTraps) {
    await runCheck(CHECK_LABELS.keyboard, async () => {
      const findings = await collectKeyboardTrapFindings(page, {
        exclude,
        keyboardTrapIframeExclude,
        onWarning: (message) =>
          annotateCheckWarning(testInfo, "keyboard", message),
      });
      await assertCheckFindings(
        testInfo,
        "keyboard",
        CHECK_LABELS.keyboard,
        findings,
        baseline,
        sharedBaselineMatches,
      );
    });
  }

  // The hard WCAG assertion runs last; see "Scan first, assert last" above.
  await dispatchAssertion(
    {
      testInfo,
      results: wcagScanResults,
      scan: "wcag",
      expectFn: expect,
      scanLabel: "WCAG scan",
      notRun,
    },
    baseline,
    sharedBaselineMatches,
  );
}

/**
 * Run the best-practice axe scan, attach results, and return them for
 * dispatch. The assertion (snapshot vs baseline) is decided by the
 * dispatcher based on what's already on disk and the `bestPracticeMode`
 * option drives soft- vs hard-failure behaviour.
 */
async function runBestPracticeScan(
  page: Page,
  testInfo: TestInfo,
  opts: {
    exclude: string[];
    rules?: Record<string, { enabled: boolean }>;
  },
): Promise<axe.AxeResults> {
  const builder = new AxeBuilder({ page }).withTags(["best-practice"]);

  for (const selector of opts.exclude) {
    builder.exclude(selector);
  }

  if (opts.rules) {
    builder.options({ rules: opts.rules });
  }

  const results = await builder.analyze();

  await testInfo.attach("a11y-best-practice-scan-results", {
    body: JSON.stringify(results, null, 2),
    contentType: "application/json",
  });

  testInfo.annotations.push({
    type: "Accessibility",
    description: `Best-practice scan: ${results.violations.length} violations (${results.passes.length} rules passed)`,
  });

  return results;
}

/**
 * Run the WCAG axe scan, attach results, and return them for assertion.
 */
async function runWcagScan(
  page: Page,
  testInfo: TestInfo,
  opts: {
    wcagTags: string[];
    exclude: string[];
    rules?: Record<string, { enabled: boolean }>;
  },
): Promise<axe.AxeResults> {
  const builder = new AxeBuilder({ page }).withTags(opts.wcagTags);

  for (const selector of opts.exclude) {
    builder.exclude(selector);
  }

  if (opts.rules) {
    builder.options({ rules: opts.rules });
  }

  const results = await builder.analyze();

  await testInfo.attach("a11y-wcag-scan-results", {
    body: JSON.stringify(results, null, 2),
    contentType: "application/json",
  });

  return results;
}

/**
 * Take a full-page screenshot with violating elements highlighted and
 * attach it to the test report.
 */
async function screenshotViolatingElements(
  page: Page,
  testInfo: TestInfo,
  results: axe.AxeResults,
) {
  // Collect all raw CSS selectors from violation nodes.
  const selectors = results.violations
    .flatMap((v) => v.nodes)
    .flatMap((n) => n.target)
    .filter((t): t is string => typeof t === "string");

  if (selectors.length === 0) return;

  // Inject highlight outlines on all violating elements.
  await page.evaluate((sels) => {
    const style = document.createElement("style");
    style.setAttribute("data-a11y-highlight", "true");
    // Use a CSS rule for each selector so the outline persists even if
    // elements are repositioned during the screenshot.
    const rules = sels
      .map(
        (s) =>
          `${s} { outline: 3px solid #e53e3e !important; outline-offset: 2px !important; }`,
      )
      .join("\n");
    style.textContent = rules;
    document.head.appendChild(style);
  }, selectors);

  try {
    const screenshot = await page.screenshot({ fullPage: true });

    await testInfo.attach("a11y-violation-screenshot", {
      body: screenshot,
      contentType: "image/png",
    });
  } finally {
    // Remove the injected styles even if capture or report attachment fails.
    await page.evaluate(() => {
      document.querySelector("style[data-a11y-highlight]")?.remove();
    });
  }
}

/**
 * Take a visual comparison, and also ensure there's no accessibility issues.
 *
 * @param page The Page fixture from the test.
 * @param testInfo The testInfo object from the test.
 * @param options Screenshot options from toHaveScreenshot().
 * @param scrollLocator A locator to ensure is visible before taking the screenshot.
 * @param locator A specific locator to take the screenshot of. aXe still checks the whole page.
 */
export async function takeAccessibleScreenshot(
  page: Page,
  testInfo: TestInfo,
  options?: ScreenshotOptions,
  scrollLocator?: Locator,
  locator?: Locator | Page,
) {
  const screenshotOptions = options ?? {};

  if (
    screenshotOptions.clipLocator &&
    (screenshotOptions.clip || (locator && locator !== page))
  ) {
    throw new Error(
      "clipLocator cannot be combined with clip or a locator screenshot target.",
    );
  }
  if (
    screenshotOptions.clipLocator &&
    screenshotOptions.clipLocator.page() !== page
  ) {
    throw new Error("clipLocator must belong to the screenshot page.");
  }

  // The default is 5 seconds. However, even on a fast machine it can take
  // longer than 5 seconds for large pages like node forms to stabilize. This
  // doesn't affect end users because the page still being rendered is
  // typically below the viewport, and it's loaded by the time they scroll.
  // So, we set this to at least 10 seconds, unless it's already larger.
  // To test changing this, try running this command and see if it times out:
  const interactionStates = screenshotOptions.interactionStates ?? [];
  validateInteractionStates(interactionStates);

  // Do not pass package-specific orchestration options to Playwright's matcher.
  const {
    clipLocator: _clipLocator,
    accessibility: _accessibility,
    blur: _blur,
    clearHover: _clearHover,
    interactionStates: _interactionStates,
    name,
    beforeScreenshot,
    stabilization,
    ...nativeScreenshotOptions
  } = screenshotOptions;
  const playwrightScreenshotOptions = {
    ...nativeScreenshotOptions,
    timeout: Math.max(nativeScreenshotOptions.timeout ?? 0, 10000),
  };

  // Blur any focused element so a stray focus ring does not make the screenshot
  // non-deterministic, unless the caller is intentionally capturing focus. Do
  // this before the load/stability waits so that any layout change a blur
  // handler triggers (a closing dropdown, injected validation markup) settles
  // before we capture.
  if (screenshotOptions.blur !== false) {
    await blurActiveElement(page);
  }

  let removeHoverShield =
    screenshotOptions.clearHover === false ? undefined : await clearHover(page);
  let videoPlaybackRestored = false;
  let cleanupInteractionStates: (() => Promise<void>) | undefined;

  try {
    await waitForFrames(page);
    // Loading lazy frames can scroll the page. Load images afterwards so that
    // any images exposed by that scrolling are settled and waitForAllImages()
    // restores the viewport to the top before capture.
    await waitForAllImages(page, stabilization?.images);
    await waitForFonts(page);
    // Last of the waits, so the video frames it composites are as fresh as
    // possible when the capture happens. It restores the scroll position it
    // found, so it does not disturb where the waits above leave the page.
    await waitForVideos(page, stabilization?.videos);

    if (beforeScreenshot) {
      // The hover shield would intercept clicks and hovers in the callback.
      await removeHoverShield?.();
      removeHoverShield = undefined;
      await beforeScreenshot(page);
      if (screenshotOptions.clearHover !== false) {
        removeHoverShield = await clearHover(page);
      }
    }

    if (scrollLocator) {
      await scrollLocator.scrollIntoViewIfNeeded();
    }

    // A hover action cannot hit its target through the transparent shield used
    // to clear incidental hover. Remove it only after all stability waits, then
    // apply real hover before real focus so focusing cannot disturb the pointer.
    const hasHover = interactionStates.some(({ states }) =>
      states.includes("hover"),
    );
    if (hasHover) {
      await removeHoverShield?.();
      removeHoverShield = undefined;
    }
    if (interactionStates.length > 0) {
      cleanupInteractionStates = await applyInteractionStates(
        interactionStates,
        {
          clearHover: async () => {
            const removeInteractionShield = await clearHover(page);
            await removeInteractionShield();
          },
        },
      );
    }

    let locatorToScreenshot: Page | Locator = page;
    if (locator) {
      locatorToScreenshot = locator;
    }
    if (screenshotOptions.clipLocator) {
      await screenshotOptions.clipLocator.scrollIntoViewIfNeeded();
      // Scrolling can expose lazy content. Await fonts and two paint frames
      // before measuring; the existing waits have already loaded page media.
      await waitForFonts(page);
      await page.evaluate(
        () =>
          new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          ),
      );
      const bounds = await screenshotOptions.clipLocator.boundingBox();
      if (!bounds) throw new Error("clipLocator has no visible bounding box.");
      // boundingBox is in main-frame viewport coordinates, including for
      // locators inside frames. Read scroll offsets from the main page.
      const geometry = await page.evaluate(() => ({
        x: window.scrollX,
        y: window.scrollY,
        width: window.innerWidth,
        height: window.innerHeight,
      }));
      const clip = {
        x: Math.round(bounds.x + (screenshotOptions.fullPage ? geometry.x : 0)),
        y: Math.round(bounds.y + (screenshotOptions.fullPage ? geometry.y : 0)),
        width: Math.round(bounds.width),
        height: Math.round(bounds.height),
      };
      if (clip.width <= 0 || clip.height <= 0) {
        throw new Error("clipLocator must have positive rounded dimensions.");
      }
      if (
        !screenshotOptions.fullPage &&
        (clip.x < 0 ||
          clip.y < 0 ||
          clip.x + clip.width > geometry.width ||
          clip.y + clip.height > geometry.height)
      ) {
        throw new Error(
          "clipLocator does not fit in the viewport; use fullPage: true to capture the whole target.",
        );
      }
      if (clip.x < 0 || clip.y < 0) {
        throw new Error(
          "clipLocator must have non-negative document coordinates.",
        );
      }
      playwrightScreenshotOptions.clip = clip;
    }
    // Soft failure here so we can get accessibility violations too.
    const screenshotAssertion = expect.soft(locatorToScreenshot);
    await (name === undefined
      ? screenshotAssertion.toHaveScreenshot(playwrightScreenshotOptions)
      : screenshotAssertion.toHaveScreenshot(
          name,
          playwrightScreenshotOptions,
        ));

    // Settling a video pauses it, clears `autoplay` and rewinds it. That is only
    // wanted for the duration of the capture: a test that screenshots a page and
    // then asserts that a video is playing should still pass.
    await restoreVideoPlayback(page);
    videoPlaybackRestored = true;

    await removeHoverShield?.();
    removeHoverShield = undefined;

    return await checkAccessibility(
      page,
      testInfo,
      screenshotOptions.accessibility,
    );
  } finally {
    // Nest cleanup so a failure in one operation cannot prevent the remaining
    // browser state from being restored.
    try {
      await removeHoverShield?.();
    } finally {
      try {
        if (!videoPlaybackRestored) {
          await restoreVideoPlayback(page);
        }
      } finally {
        await cleanupInteractionStates?.();
      }
    }
  }
}
