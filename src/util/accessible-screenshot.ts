import type { Locator, Page, TestInfo } from "@playwright/test";
import type {
  AccessibleNamesOptions,
  FocusStateContrastOptions,
  KeyboardTrapOptions,
} from "@lullabot/playwright-testing";
import {
  checkAccessibility as checkGenericAccessibility,
  checkAccessibleNames as checkGenericAccessibleNames,
  checkFocusStateContrast as checkGenericFocusStateContrast,
  checkKeyboardTraps as checkGenericKeyboardTraps,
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
  FocusStateContrastFinding,
  FocusStateContrastOptions,
  InteractionState,
  KeyboardTrapFinding,
  KeyboardTrapOptions,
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
 * Re-export of the generic accessible names check for a single Drupal import
 * location.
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

/**
 * Re-export of the generic hover and focus state contrast check for a single
 * Drupal import location.
 *
 * As with `checkAccessibleNames()`, there are no Drupal-specific defaults
 * for this check; the wrapper gives Drupal consumers one import location
 * for every check.
 */
export async function checkFocusStateContrast(
  page: Page,
  testInfo: TestInfo,
  options?: FocusStateContrastOptions,
) {
  return checkGenericFocusStateContrast(page, testInfo, options);
}

/**
 * Re-export of the generic keyboard trap check for a single Drupal import
 * location.
 *
 * As with `checkAccessibleNames()`, there are no Drupal-specific defaults
 * for this check; the wrapper gives Drupal consumers one import location
 * for every check.
 */
export async function checkKeyboardTraps(
  page: Page,
  testInfo: TestInfo,
  options?: KeyboardTrapOptions,
) {
  return checkGenericKeyboardTraps(page, testInfo, options);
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
