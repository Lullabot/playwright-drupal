import type { Page, TestInfo } from "@playwright/test";
import type { AccessibilityBaseline } from "./accessibility-baseline.js";
import {
  assertCheckFindings,
  CHECK_LABELS,
  type CheckFinding,
} from "./internal/a11y-check-findings.js";

/** Options for `checkAccessibleNames()` and `collectAccessibleNameFindings()`. */
export interface AccessibleNamesOptions {
  /** CSS selectors of elements (and their descendants) to skip. */
  exclude?: string[];

  /**
   * Known findings to accept. When given, findings are matched against it
   * instead of the on-disk `names` baseline file.
   */
  baseline?: AccessibilityBaseline;
}

/** One accessible-name problem, in the shape baselines match on. */
export type AccessibleNameFinding = CheckFinding;

/**
 * Collect accessible-name findings for the current page without asserting.
 *
 * Label in Name (WCAG 2.5.3) is not part of this check: axe-core 4.14+ runs
 * its `label-content-name-mismatch` rule in the WCAG scan of
 * `checkAccessibility()`.
 *
 * @param page The page to inspect.
 * @param options Elements to exclude.
 */
export async function collectAccessibleNameFindings(
  page: Page,
  options: AccessibleNamesOptions = {},
): Promise<AccessibleNameFinding[]> {
  const findings: AccessibleNameFinding[] = [];

  // Extension point: each accessible-name collector appends its findings
  // here, honouring `options.exclude`. Until the first one lands, the page
  // and options are not read.
  void page;
  void options;

  return findings;
}

/**
 * Check the current page for accessible-name problems and assert the
 * findings (softly) against the `names` baseline: the in-code `baseline`
 * option when given, otherwise the on-disk baseline file. A clean page with
 * no baseline file passes without writing one.
 *
 * `checkAccessibility()` runs this check automatically unless
 * `accessibleNames: false`; call it directly to run it on its own.
 *
 * @param page The Page fixture from the test.
 * @param testInfo The testInfo object from the test.
 * @param options Exclusions and an optional in-code baseline.
 */
export async function checkAccessibleNames(
  page: Page,
  testInfo: TestInfo,
  options: AccessibleNamesOptions = {},
): Promise<void> {
  const findings = await collectAccessibleNameFindings(page, options);
  await assertCheckFindings(
    testInfo,
    "names",
    CHECK_LABELS.names,
    findings,
    options.baseline,
  );
}
