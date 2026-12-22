import type { Page, TestInfo } from "@playwright/test";
import {
  ensureAxe,
  type CheckFinding,
} from "./internal/a11y-check-findings.js";
import {
  annotateAccessibleNameFindings,
  findDuplicateLinkNames,
  type CollectedLink,
} from "./internal/duplicate-link-names.js";

/** Options for `checkAccessibleNames()` and `collectAccessibleNameFindings()`. */
export interface AccessibleNamesOptions {
  /** CSS selectors of elements (and their descendants) to skip. */
  exclude?: string[];
}

/** One accessible-name problem: the links involved and an explanation. */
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

  const { pageUrl, links } = await collectLinks(page, options.exclude ?? []);
  findings.push(...findDuplicateLinkNames(links, pageUrl));

  return findings;
}

/**
 * Collect every link a screen reader user can reach, with its computed
 * accessible name and absolute URL, plus the page's own URL (`document.URL`,
 * used to recognise in-page anchors), in one round-trip.
 *
 * Names come from axe-core's `axe.commons.text.accessibleText()` rather
 * than Playwright's accessibility snapshot: axe is already injected for
 * selector generation, the result is identical across browsers and
 * Playwright versions (including the 1.50 peer minimum), and it follows the
 * accessible name computation (`aria-labelledby`, `aria-label`, visually
 * hidden text). Visibility uses `axe.commons.dom.isVisibleToScreenReaders()`,
 * which rejects `display: none`, `visibility: hidden`, `hidden`, an
 * `aria-hidden` subtree, and `inert` (including content outside an open
 * modal dialog). Links matching `exclude` are dropped before anything else.
 */
async function collectLinks(
  page: Page,
  exclude: readonly string[],
): Promise<{ pageUrl: string; links: CollectedLink[] }> {
  await ensureAxe(page);
  return page.locator("a[href]").evaluateAll((links, exclude) => {
    const axeGlobal = (window as any).axe;
    // Same tree ownership rule as generateSelectors(): set up axe's
    // flattened tree unless a run is in progress, and leave axe as found.
    const ownsTree = !axeGlobal._tree;
    if (ownsTree) axeGlobal.setup(document);
    try {
      const collected = links
        .filter(
          (el) =>
            !exclude.some((selector) => el.closest(selector) !== null) &&
            axeGlobal.commons.dom.isVisibleToScreenReaders(el),
        )
        .map((el) => {
          const raw = el.getAttribute("href") ?? "";
          let href: string;
          try {
            // A bare fragment always points into this page, even when a
            // <base> element sets a different base URL.
            href = new URL(
              raw,
              raw.startsWith("#") ? document.URL : document.baseURI,
            ).href;
          } catch {
            // Unresolvable against the base (e.g. about:blank): compare as
            // written.
            href = raw;
          }
          return {
            selector: axeGlobal.utils.getSelector(el) as string,
            name: axeGlobal.commons.text.accessibleText(el) as string,
            href,
          };
        });
      return { pageUrl: document.URL, links: collected };
    } finally {
      if (ownsTree) axeGlobal.teardown();
    }
  }, exclude);
}

/**
 * Check the current page for accessible-name problems and report each one
 * as an `Accessibility warning` annotation. The check never fails a test:
 * links with the same name only fail WCAG 2.4.4 (Level A) when the content
 * around them does not tell them apart, which needs human judgement. To
 * enforce distinct link names, assert that
 * `collectAccessibleNameFindings()` returns an empty array instead.
 *
 * `checkAccessibility()` runs this check automatically unless
 * `accessibleNames: false`; call it directly to run it on its own.
 *
 * @param page The Page fixture from the test.
 * @param testInfo The testInfo object from the test.
 * @param options Elements to exclude.
 */
export async function checkAccessibleNames(
  page: Page,
  testInfo: TestInfo,
  options: AccessibleNamesOptions = {},
): Promise<void> {
  const findings = await collectAccessibleNameFindings(page, options);
  annotateAccessibleNameFindings(testInfo, findings);
}
