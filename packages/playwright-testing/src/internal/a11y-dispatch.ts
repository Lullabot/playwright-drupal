/**
 * Baseline/snapshot assertion dispatch shared by every accessibility check.
 *
 * @internal This module is deliberately not re-exported from the package
 * entry point (`src/index.ts`). Nothing here is part of the supported public
 * API; it may change in any release.
 */
import type { expect, TestInfo } from "@playwright/test";
import type axe from "axe-core";
import {
  type AccessibilityBaseline,
  type AccessibilityBaselineEntry,
  validateAccessibilityBaseline,
} from "../accessibility-baseline.js";
import {
  baselineFilePath,
  buildSeed,
  nextAccessibilityScanCount,
  readBaselineFile,
  type ScanKind,
  snapshotExists,
  writeBaselineFile,
} from "../accessibility-baseline-file.js";

/**
 * True for check kinds that only need a baseline file when they have
 * findings. For these kinds a missing file plus zero findings passes without
 * writing anything, and the legacy snapshot mode is never used. The original
 * `wcag` and `best-practice` scans keep their always-seed behaviour.
 */
export function isFindingsOnlyScanKind(scan: ScanKind): boolean {
  return scan !== "wcag" && scan !== "best-practice";
}

/** Input to `dispatchAssertion()`. */
export interface ScanContext {
  testInfo: TestInfo;
  results: axe.AxeResults;
  scan: ScanKind;
  expectFn: typeof expect | typeof expect.soft;
  scanLabel: string;
  /**
   * Rules no scan or check of this `checkAccessibility()` call ran (an
   * opted-out check, or the best-practice scan when it is off). Their
   * entries in a shared in-code baseline could not be matched, so they are
   * not reported as stale.
   */
  notRun?: ReadonlySet<string>;
}

/**
 * Dispatch the assertion for one scan to the correct mode:
 *
 * 1. Explicit in-code `baseline` option -> baseline mode (existing behaviour).
 * 2. A snapshot file already exists on disk for this test -> snapshot mode
 *    (existing behaviour, preserves all previously committed snapshots).
 * 3. Playwright is in explicit snapshot-update mode (`all`/`changed`, set via
 *    `--update-snapshots`) -> snapshot mode (Playwright will create the
 *    snapshot). `'missing'` is Playwright's default config value and does NOT
 *    indicate explicit user intent, so it falls through to baseline mode.
 * 4. Otherwise -> on-disk baseline mode. If the JSON file exists, load and
 *    match against it. If it does not, seed it. On CI seeding fails the
 *    test (matching Playwright's missing-snapshot behaviour); locally,
 *    seeding passes so the first run is green.
 *
 * Findings-only kinds (the checks beyond the axe WCAG and best-practice
 * scans, see `isFindingsOnlyScanKind()`) skip steps 2 and 3, and in step 4
 * a missing file with zero findings passes without writing a file.
 */
export async function dispatchAssertion(
  ctx: ScanContext,
  inCodeBaseline?: AccessibilityBaseline,
  sharedBaselineMatches?: Set<number>,
): Promise<void> {
  if (inCodeBaseline) {
    try {
      validateAccessibilityBaseline(inCodeBaseline);
    } catch (error) {
      // A mistake in the test code: fail at once, saying where it is.
      throw new Error(
        `${ctx.scanLabel}: the in-code baseline is not valid: ${messageOf(error)}`,
        { cause: error },
      );
    }
    return assertBaseline(ctx, inCodeBaseline, sharedBaselineMatches);
  }

  const findingsOnly = isFindingsOnlyScanKind(ctx.scan);

  // Legacy snapshot mode exists only for the original axe scans.
  if (!findingsOnly) {
    if (await snapshotExists(ctx.testInfo)) {
      return assertSnapshot(ctx);
    }

    const update = ctx.testInfo.config?.updateSnapshots;
    if (update === "all" || update === "changed") {
      return assertSnapshot(ctx);
    }
  }

  const callCount = nextAccessibilityScanCount(ctx.testInfo, ctx.scan);
  const filePath = baselineFilePath(ctx.testInfo, ctx.scan, callCount);

  const existing = await readBaselineFile(filePath);
  if (existing) {
    try {
      validateAccessibilityBaseline(existing.violations);
    } catch (error) {
      // Usually a seeded file whose TODO reason and willBeFixedIn have not
      // been filled in. Fail through expectFn, so the later scans and checks
      // of a soft-asserted kind still run, and name the file to fix.
      ctx
        .expectFn(
          null,
          `${ctx.scanLabel}: the baseline file ${filePath} is not valid: ${messageOf(error)} Fill in reason and willBeFixedIn for every entry (seeded files contain TODO placeholders).`,
        )
        .toBe("a valid accessibility baseline file");
      return;
    }
    return assertBaseline(ctx, existing.violations);
  }

  const normalized = extractNormalizedViolations(ctx.results);

  // Findings-only seeding: a clean result needs no baseline file.
  if (findingsOnly && normalized.length === 0) {
    ctx.testInfo.annotations.push({
      type: "Accessibility",
      description: `${ctx.scanLabel}: no findings; no baseline file required`,
    });
    return;
  }

  // Seed and either pass (local) or fail (CI).
  const seedViolations: AccessibilityBaselineEntry[] = normalized.map((v) => ({
    rule: v.rule,
    targets: v.targets,
    reason: "TODO",
    willBeFixedIn: "TODO",
  }));
  const seed = buildSeed(seedViolations);
  await writeBaselineFile(filePath, seed);
  await ctx.testInfo.attach(`a11y-${ctx.scan}-baseline-seed`, {
    path: filePath,
    contentType: "application/json",
  });

  if (process.env.CI) {
    const message = `${ctx.scanLabel}: a11y baseline file was missing for this test. Seeded to ${filePath} — download the attached file from CI artifacts (or re-run locally) and commit it before merging.`;
    ctx.expectFn(null, message).toBe("a11y baseline file present");
    return;
  }

  ctx.testInfo.annotations.push({
    type: "Accessibility",
    description:
      seed.violations.length === 0
        ? `${ctx.scanLabel}: a11y baseline seeded at ${filePath} (no violations).`
        : `${ctx.scanLabel}: a11y baseline seeded at ${filePath} with ${seed.violations.length} entries — fill in reason/willBeFixedIn before committing.`,
  });
  // A local seed is deliberately permissive and contains TODO metadata. The
  // next run validates the committed file before treating entries as waivers.
}

const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

/**
 * Assert violations against a baseline allowlist (in-code or on-disk),
 * already validated.
 */
function assertBaseline(
  ctx: ScanContext,
  baseline: AccessibilityBaseline,
  sharedBaselineMatches?: Set<number>,
) {
  const { testInfo, results, scanLabel, expectFn } = ctx;
  const allViolations = extractNormalizedViolations(results);
  const matchedBaselineIndices = new Set<number>();
  const unmatchedViolations: typeof allViolations = [];

  for (const violation of allViolations) {
    const baselineIndex = baseline.findIndex((entry) => {
      if (entry.rule !== violation.rule) return false;
      // Check for at least one overlapping normalized target.
      return entry.targets.some((baselineTarget) =>
        violation.targets.some(
          (violationTarget) => violationTarget === baselineTarget,
        ),
      );
    });

    if (baselineIndex >= 0) {
      matchedBaselineIndices.add(baselineIndex);
      sharedBaselineMatches?.add(baselineIndex);
      const entry = baseline[baselineIndex];
      testInfo.annotations.push({
        type: "Baselined a11y violation",
        description: `${entry.rule}: ${entry.reason} — ${entry.willBeFixedIn}`,
      });
    } else {
      unmatchedViolations.push(violation);
    }
  }

  // The WCAG scan always runs last, even when best-practice is disabled.
  // Report shared entries once after both scans have contributed matches,
  // before the hard assertion can throw. On-disk baselines belong to one
  // scan and continue to report stale entries independently.
  if (!sharedBaselineMatches || ctx.scan === "wcag") {
    const matches = sharedBaselineMatches ?? matchedBaselineIndices;
    baseline.forEach((entry, idx) => {
      if (!matches.has(idx) && !ctx.notRun?.has(entry.rule)) {
        testInfo.annotations.push({
          type: "Stale a11y baseline entry",
          description: `${entry.rule} on ${entry.targets.join(", ")} — no longer detected`,
        });
      }
    });
  }

  // Summary annotation for baseline mode.
  const baselinedCount = matchedBaselineIndices.size;
  testInfo.annotations.push({
    type: "Accessibility",
    description: `${scanLabel}: ${unmatchedViolations.length} new violations (${baselinedCount} baselined)`,
  });

  // Fail on unmatched violations with detailed output.
  if (unmatchedViolations.length > 0) {
    const details = formatViolationDetails(unmatchedViolations);
    expectFn(null, details).toBe("no accessibility violations");
  }
}

/**
 * Assert via snapshot comparison (legacy mode for tests with committed snapshots).
 */
async function assertSnapshot(ctx: ScanContext) {
  const { testInfo, results, scan, expectFn } = ctx;

  // Match the legacy summary annotation phrasing for WCAG; best-practice's
  // pre-existing summary annotation is emitted in runBestPracticeScan.
  if (scan === "wcag") {
    testInfo.annotations.push({
      type: "Accessibility",
      description: `WCAG scan: ${results.violations.length} violations (${results.passes.length} rules passed)`,
    });

    // If there are violations, attach baseline suggestions and push annotation.
    if (results.violations.length > 0) {
      const allViolations = extractNormalizedViolations(results);
      const suggestions = allViolations
        .map((v) => formatBaselineSuggestion(v))
        .join("\n");
      await testInfo.attach("a11y-baseline-suggestions", {
        body: suggestions,
        contentType: "text/plain",
      });
      testInfo.annotations.push({
        type: "Accessibility",
        description:
          "To manage violations explicitly, switch to baseline mode. See a11y-baseline-suggestions attachment.",
      });
    }
  }

  return expectFn(violationFingerprints(results)).toMatchSnapshot();
}

/**
 * Normalize a single CSS selector target for stable comparison.
 *
 * Replaces unique numeric HTML IDs and aria-labelledby suffixes with
 * a stable placeholder so that snapshots and baseline matching are
 * deterministic across runs.
 *
 * Publicly re-exported from `accessible-screenshot.ts`.
 */
export function normalizeTarget(target: string | string[]): string | string[] {
  const uniqueHtmlID = /(#[^#]*)--\d+/;
  const ariaLabelledById = /(aria-labelledby="[^"]+)--\d+"/;
  if (typeof target === "string") {
    return target
      .replace(uniqueHtmlID, "$1--UNIQUE-ID")
      .replace(ariaLabelledById, '$1--UNIQUE-ID"');
  }
  return target;
}

interface NormalizedViolation {
  rule: string;
  targets: string[];
  description: string;
  impact: string;
  helpUrl: string;
}

/**
 * Extract violations from axe results and normalize their targets into
 * flat, deduplicated CSS selector strings.
 */
function extractNormalizedViolations(
  results: axe.AxeResults,
): NormalizedViolation[] {
  return results.violations.map((violation) => {
    const flatTargets: string[] = [];
    for (const node of violation.nodes) {
      for (const target of node.target) {
        const normalized = normalizeTarget(target);
        const str =
          typeof normalized === "string" ? normalized : normalized.join(" ");
        if (!flatTargets.includes(str)) {
          flatTargets.push(str);
        }
      }
    }
    return {
      rule: violation.id,
      targets: flatTargets,
      description: violation.description,
      impact: violation.impact ?? "unknown",
      helpUrl: violation.helpUrl,
    };
  });
}

/**
 * Format a single violation as a copy-pasteable baseline entry.
 */
function formatBaselineSuggestion(violation: NormalizedViolation): string {
  const targetsStr = violation.targets.map((t) => `'${t}'`).join(", ");
  return `{
  rule: '${violation.rule}',
  targets: [${targetsStr}],
  reason: '',  // TODO: explain why this is accepted
  willBeFixedIn: '',  // TODO: link to tracking ticket
},`;
}

/**
 * Format detailed failure output for unmatched violations, including
 * copy-pasteable baseline entries.
 */
function formatViolationDetails(violations: NormalizedViolation[]): string {
  const lines: string[] = [];
  for (const v of violations) {
    const targetsStr = JSON.stringify(v.targets);
    lines.push(`Accessibility violation (${v.impact}): ${v.rule}`);
    lines.push(`  ${v.description}`);
    lines.push(`  Help: ${v.helpUrl}`);
    lines.push(`  Targets: ${targetsStr}`);
    lines.push("");
    lines.push("  Add to your baseline to accept this violation:");
    lines.push("  " + formatBaselineSuggestion(v).split("\n").join("\n  "));
    lines.push("");
  }
  return lines.join("\n");
}

/**
 * Filter violations down to stable elements.
 *
 * If we try to create a snapshot of the entire report, it will fail on random
 * unique HTML IDs.
 *
 * @param accessibilityScanResults
 */
function violationFingerprints(accessibilityScanResults: axe.AxeResults) {
  const violationFps = accessibilityScanResults.violations.map((violation) => ({
    rule: violation.id,
    // These are CSS selectors which uniquely identify each element with
    // a violation of the rule in question.
    targets: violation.nodes.map((node) =>
      node.target.map((target) => {
        return normalizeTarget(target);
      }),
    ),
  }));

  return JSON.stringify(violationFps, null, 2);
}
