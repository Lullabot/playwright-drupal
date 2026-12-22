import {
  VisualDiffTestCases as GenericVisualDiffTestCases,
  defaultTestFunction as genericDefaultTestFunction,
  type VisualDiff,
  type VisualDiffGroup,
  type VisualDiffPreset,
  type VisualDiffTestType,
  type VisualDiffUrlConfig,
} from "@lullabot/playwright-testing";

import { createDrupalScreenshotOptions } from "../drupal-preset";

export type {
  BaseVisualDiff,
  Mockable,
  MockableConstructor,
  SkipTest,
  VisualDiff,
  VisualDiffExecutionContext,
  VisualDiffGroup,
  VisualDiffInteractionState,
  VisualDiffPreset,
  VisualDiffTestType,
  VisualDiffUrlConfig,
} from "@lullabot/playwright-testing";

/** Drupal behavior injected without changing the generic visual defaults. */
export const drupalVisualDiffPreset: VisualDiffPreset = {
  screenshotOptions: ({ testInfo }) => createDrupalScreenshotOptions(testInfo),
};

/**
 * Define visual diff tests with the Drupal screenshot defaults.
 *
 * @param cases The visual diff configuration.
 * @param testType The `test` to register tests with, such as this package's
 *   `test`, which gives each test its own Drupal site. Defaults to
 *   `@playwright/test`'s own, which tests the site's existing database.
 */
export function defineVisualDiffConfig(
  cases: VisualDiffUrlConfig,
  testType?: VisualDiffTestType,
) {
  return new VisualDiffTestCases(cases, testType);
}

export function defaultTestFunction(
  testCase: VisualDiff,
  group: VisualDiffGroup,
  config?: VisualDiffUrlConfig,
) {
  return genericDefaultTestFunction(
    testCase,
    group,
    config,
    drupalVisualDiffPreset,
  );
}

/** Legacy class name backed by the generic implementation and Drupal preset. */
export class VisualDiffTestCases extends GenericVisualDiffTestCases {
  constructor(config: VisualDiffUrlConfig, testType?: VisualDiffTestType) {
    super(config, drupalVisualDiffPreset, testType);
  }
}
