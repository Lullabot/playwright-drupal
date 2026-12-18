/**
 * Shared plumbing for the accessibility checks that are not plain axe scans
 * (accessible names, focus states, keyboard traps): a findings model, the
 * adapter into the axe-results shape the baseline dispatcher consumes, the
 * soft assertion, and in-page helpers for selectors and `exclude`.
 *
 * @internal This module is deliberately not re-exported from the package
 * entry point (`src/index.ts`). Nothing here is part of the supported public
 * API; it may change in any release.
 */
import { readFileSync } from "fs";
import { createRequire } from "module";
import {
  expect,
  type JSHandle,
  type Locator,
  type Page,
} from "@playwright/test";
import type { TestInfo } from "@playwright/test";
import type axe from "axe-core";
import type { AccessibilityBaseline } from "../accessibility-baseline.js";
import type { ScanKind } from "../accessibility-baseline-file.js";
import { dispatchAssertion } from "./a11y-dispatch.js";

/** Scan kinds produced by the non-axe checks (all use findings-only seeding). */
export type CheckScanKind = Exclude<ScanKind, "wcag" | "best-practice">;

/**
 * Every non-axe check. The accessible names check only reports warnings, so
 * it has a label but no scan kind or baseline file.
 */
export type CheckKind = CheckScanKind | "names";

/**
 * Label used in annotations and failure messages for each check, shared by
 * the standalone `check*()` functions and `checkAccessibility()`.
 */
export const CHECK_LABELS: Record<CheckKind, string> = {
  names: "Accessible names check",
  "focus-states": "Focus states check",
  keyboard: "Keyboard trap check",
};

/** The rule IDs each baselined check can report. */
export const CHECK_RULES: Record<CheckScanKind, readonly string[]> = {
  "focus-states": ["hover-state-color-contrast", "focus-state-color-contrast"],
  keyboard: ["keyboard-trap", "keyboard-focus-loop"],
};

let nodeAxe: typeof import("axe-core") | undefined;

/**
 * axe rules tagged `best-practice` that none of `wcagTags` covers: the rules
 * only the best-practice scan runs. Read from axe-core's rule metadata in
 * Node, resolved through `@axe-core/playwright` like `axeSource()`.
 */
export function bestPracticeOnlyRules(wcagTags: readonly string[]): string[] {
  if (nodeAxe === undefined) {
    const fromAxePlaywright = createRequire(
      require.resolve("@axe-core/playwright"),
    );
    nodeAxe = fromAxePlaywright("axe-core") as typeof import("axe-core");
  }
  return nodeAxe
    .getRules(["best-practice"])
    .filter((rule) => !rule.tags.some((tag) => wcagTags.includes(tag)))
    .map((rule) => rule.ruleId);
}

/** One problem reported by a check, in the shape baselines match on. */
export interface CheckFinding {
  /** Rule ID, e.g. `duplicate-link-name`. Matched against baseline `rule`. */
  rule: string;
  /** CSS selectors of the affected elements (see `generateSelectors()`). */
  targets: string[];
  /** Human-readable explanation shown in failure output. */
  description: string;
  /** Link to guidance. Defaults to the package accessibility docs. */
  helpUrl?: string;
  /** axe-style impact. Defaults to `serious`. */
  impact?: axe.ImpactValue;
}

const DEFAULT_HELP_URL =
  "https://github.com/Lullabot/playwright-drupal/blob/main/packages/playwright-testing/docs/accessibility.md";

/**
 * Convert check findings into the axe-results shape `dispatchAssertion()`
 * consumes. Each finding becomes its own violation (so each can be
 * baselined separately) with one node per target; targets are normalized
 * later by the dispatcher exactly as axe targets are.
 */
export function findingsToAxeResults(
  findings: readonly CheckFinding[],
): axe.AxeResults {
  const violations = findings.map((finding) => ({
    id: finding.rule,
    description: finding.description,
    help: finding.description,
    helpUrl: finding.helpUrl ?? DEFAULT_HELP_URL,
    impact: finding.impact ?? "serious",
    tags: [],
    nodes: finding.targets.map((target) => ({
      target: [target],
      html: "",
      impact: finding.impact ?? "serious",
      any: [],
      all: [],
      none: [],
    })),
  }));

  return {
    violations,
    passes: [],
    incomplete: [],
    inapplicable: [],
  } as unknown as axe.AxeResults;
}

/**
 * Assert a check's findings through the shared baseline dispatcher with
 * `expect.soft`, so every check reports in one run. Uses the in-code
 * `baseline` when given, otherwise the per-kind on-disk baseline file
 * (findings-only seeding: no findings and no file passes without writing).
 */
export async function assertCheckFindings(
  testInfo: TestInfo,
  kind: CheckScanKind,
  label: string,
  findings: readonly CheckFinding[],
  inCodeBaseline?: AccessibilityBaseline,
  sharedBaselineMatches?: Set<number>,
): Promise<void> {
  await dispatchAssertion(
    {
      testInfo,
      results: findingsToAxeResults(findings),
      scan: kind,
      expectFn: expect.soft,
      scanLabel: label,
    },
    inCodeBaseline,
    sharedBaselineMatches,
  );
}

/**
 * Record something a check could not judge reliably as an
 * `Accessibility warning` annotation, prefixed with the check's label.
 * Warnings never fail the test.
 */
export function annotateCheckWarning(
  testInfo: TestInfo,
  kind: CheckKind,
  message: string,
): void {
  testInfo.annotations.push({
    type: "Accessibility warning",
    description: `${CHECK_LABELS[kind]}: ${message}`,
  });
}

/**
 * True when `el` or one of its ancestors matches any of `selectors` (the
 * `exclude` option). Self-contained so it can be passed straight to the
 * browser, e.g. `await locator.evaluate(isExcluded, exclude)`.
 */
export function isExcluded(el: Element, selectors: readonly string[]): boolean {
  return selectors.some((selector) => el.closest(selector) !== null);
}

let cachedAxeSource: string | undefined;

/**
 * axe-core's browser bundle, resolved through `@axe-core/playwright` (the
 * package's existing dependency) so no direct `axe-core` dependency is
 * needed and strict installs (pnpm) still resolve it.
 */
export function axeSource(): string {
  if (cachedAxeSource === undefined) {
    const fromAxePlaywright = createRequire(
      require.resolve("@axe-core/playwright"),
    );
    cachedAxeSource = readFileSync(
      fromAxePlaywright.resolve("axe-core/axe.min.js"),
      "utf8",
    );
  }
  return cachedAxeSource;
}

/**
 * Inject axe-core into the page's main frame unless it is already there.
 * In-page code using it should set up axe's flattened tree itself (see
 * `generateSelectors()` for the set-up/tear-down pattern).
 */
export async function ensureAxe(page: Page): Promise<void> {
  const hasAxe = await page.evaluate(
    () => typeof (window as any).axe?.utils?.getSelector === "function",
  );
  if (!hasAxe) {
    // Same injection method as AxeBuilder (evaluate, not a script tag), so a
    // page Content-Security-Policy does not block it.
    await page.evaluate(axeSource());
  }
}

/**
 * Generate CSS selectors for elements in the page's main frame using
 * axe-core's own selector generation, so targets match those in axe results
 * (and therefore baseline entries and `normalizeTarget()` conventions).
 * Injects axe-core if the page does not already have it.
 */
export async function generateSelectors(
  page: Page,
  elements: Locator | JSHandle<Element[]>,
): Promise<string[]> {
  await ensureAxe(page);

  const toSelectors = (els: Element[]): string[] => {
    const axeGlobal = (window as any).axe;
    // getSelector() needs axe's flattened tree; set it up unless a run is
    // already in progress, and always leave axe as we found it.
    const ownsTree = !axeGlobal._tree;
    if (ownsTree) axeGlobal.setup(document);
    try {
      return els.map((el) => axeGlobal.utils.getSelector(el) as string);
    } finally {
      if (ownsTree) axeGlobal.teardown();
    }
  };

  if ("evaluateAll" in elements) {
    return elements.evaluateAll(toSelectors);
  }
  return elements.evaluate(toSelectors);
}
