import type { Locator, Page, TestInfo } from "@playwright/test";
import type { AccessibleNamesOptions } from "@lullabot/playwright-testing";
import {
  checkAccessibility as checkGenericAccessibility,
  checkAccessibleNames as checkGenericAccessibleNames,
  normalizeTarget,
  takeAccessibleScreenshot as takeGenericAccessibleScreenshot,
} from "@lullabot/playwright-testing";

import {
  createDrupalScreenshotOptions,
  type AccessibilityOptions,
  type ScreenshotOptions,
} from "../drupal-preset";

export type { AccessibilityOptions, ScreenshotOptions } from "../drupal-preset";
export type {
  AccessibleNameFinding,
  AccessibleNamesOptions,
  InteractionState,
  ScreenshotInteractionState,
  ScreenshotStabilizationOptions,
} from "@lullabot/playwright-testing";
export { normalizeTarget };

/** Run the generic axe checks with the legacy Drupal exclusions applied. */
export async function checkAccessibility(
  page: Page,
  testInfo: TestInfo,
  options?: AccessibilityOptions,
) {
  const configured = createDrupalScreenshotOptions(testInfo, {
    accessibility: options,
  });
  return checkGenericAccessibility(page, testInfo, configured.accessibility);
}

/**
 * Run the generic accessible names check with Drupal defaults applied.
 *
 * There are no Drupal-specific defaults for this check: the Drupal default
 * exclusions target the axe best-practice and WCAG scans only, and
 * `checkAccessibility()` above likewise passes only `exclude` to this check.
 * The wrapper keeps the standalone check consistent with that and gives
 * Drupal consumers one import location for every check.
 */
export async function checkAccessibleNames(
  page: Page,
  testInfo: TestInfo,
  options?: AccessibleNamesOptions,
) {
  return checkGenericAccessibleNames(page, testInfo, options);
}

/** Capture through the generic implementation with Drupal stabilization defaults. */
export async function takeAccessibleScreenshot(
  page: Page,
  testInfo: TestInfo,
  options?: ScreenshotOptions,
  scrollLocator?: Locator,
  locator?: Locator | Page,
) {
  return takeGenericAccessibleScreenshot(
    page,
    testInfo,
    createDrupalScreenshotOptions(testInfo, options),
    scrollLocator,
    locator,
  );
}
