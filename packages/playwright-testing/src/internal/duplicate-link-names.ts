/**
 * Grouping logic for the `duplicate-link-name` accessible-names warning:
 * links that announce the same name but go to different places.
 *
 * @internal Not re-exported from the package entry point.
 */
import type { TestInfo } from "@playwright/test";
import {
  annotateCheckWarning,
  CHECK_LABELS,
  type CheckFinding,
} from "./a11y-check-findings.js";

/** A rendered link as collected in the browser. */
export interface CollectedLink {
  /** axe-style CSS selector for the link. */
  selector: string;
  /** Computed accessible name. */
  name: string;
  /** Absolute URL (the `href` property, already resolved by the browser). */
  href: string;
}

/** Trim, collapse runs of whitespace to one space, and lower-case. */
export function normalizeLinkName(name: string): string {
  return name.replace(/\s+/g, " ").trim().toLowerCase();
}

/** `url` without its `#fragment`. */
function withoutFragment(url: string): string {
  const hash = url.indexOf("#");
  return hash === -1 ? url : url.slice(0, hash);
}

/**
 * The destination used for comparison. In-page anchors (the URL without its
 * fragment equals the current page without its fragment) all count as the
 * current page, so "Back to top" links to `#top` and `#main` match. Links to
 * another page keep their fragment: `/faq#q1` and `/faq#q2` differ.
 */
function comparableUrl(href: string, pageUrl: string): string {
  const base = withoutFragment(href);
  return base === pageUrl ? base : href;
}

/**
 * One `duplicate-link-name` finding per group of links sharing a
 * normalized, non-empty name and resolving to two or more different URLs.
 * Targets list every link in the group, in document order.
 *
 * The check reports these as warnings, not failures: identical names only
 * fail WCAG 2.4.9 Link Purpose (Link Only), Level AAA. They fail 2.4.4 Link
 * Purpose (In Context), Level A, only when the content around the links does
 * not tell them apart, which needs human judgement.
 *
 * @param links Links collected from the page.
 * @param pageUrl The current page's absolute URL (`document.URL`); any
 *   fragment is ignored.
 */
export function findDuplicateLinkNames(
  links: readonly CollectedLink[],
  pageUrl: string,
): CheckFinding[] {
  const page = withoutFragment(pageUrl);
  const groups = new Map<string, CollectedLink[]>();
  for (const link of links) {
    const key = normalizeLinkName(link.name);
    if (key === "") continue;
    const group = groups.get(key);
    if (group) group.push(link);
    else groups.set(key, [link]);
  }

  const findings: CheckFinding[] = [];
  for (const group of groups.values()) {
    const urls = new Set(group.map((link) => comparableUrl(link.href, page)));
    if (urls.size < 2) continue;
    const shownName = group[0].name.replace(/\s+/g, " ").trim();
    findings.push({
      rule: "duplicate-link-name",
      targets: group.map((link) => link.selector),
      description: `${group.length} links share the accessible name "${shownName}" but go to ${urls.size} different URLs. This fails WCAG 2.4.9 Link Purpose (Link Only, Level AAA). It fails 2.4.4 Link Purpose (In Context, Level A) only if the content around each link, such as its sentence, paragraph, list item, table cell or the heading before it, does not tell the links apart.`,
    });
  }
  return findings;
}

/**
 * Record accessible-name findings as `Accessibility warning` annotations,
 * one per finding, naming the links involved; or, when there are none, an
 * `Accessibility` annotation saying so. Never fails the test.
 */
export function annotateAccessibleNameFindings(
  testInfo: TestInfo,
  findings: readonly CheckFinding[],
): void {
  if (findings.length === 0) {
    testInfo.annotations.push({
      type: "Accessibility",
      description: `${CHECK_LABELS.names}: no warnings`,
    });
    return;
  }
  for (const finding of findings) {
    annotateCheckWarning(
      testInfo,
      "names",
      `${finding.description} Links: ${finding.targets.join(", ")}. No finding was reported.`,
    );
  }
}
