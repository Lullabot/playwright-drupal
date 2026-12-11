/**
 * Turn raw per-state `color-contrast` violations into check findings.
 *
 * @internal Not re-exported from the package entry point; may change in any
 * release.
 */
import type { CheckFinding } from "./a11y-check-findings.js";

/** An interaction state the focus-state check applies. */
export type ContrastState = "hover" | "focus";

/** One `color-contrast` violation node seen while a state was applied. */
export interface StateContrastViolation {
  state: ContrastState;
  /** axe target of the failing node (shadow DOM paths joined by a space). */
  target: string;
  /** axe `color-contrast` check data, when axe provided it. */
  fgColor?: string;
  bgColor?: string;
  contrastRatio?: number;
  expectedContrastRatio?: string;
  /** axe's guidance link for `color-contrast`. */
  helpUrl?: string;
}

const RULES: Record<ContrastState, string> = {
  hover: "hover-state-color-contrast",
  focus: "focus-state-color-contrast",
};

const STATE_WORDS: Record<ContrastState, string> = {
  hover: "hovered",
  focus: "focused",
};

/**
 * One finding per state and failing node, hover findings first, each in the
 * order seen. A node reached through more than one candidate (for example a
 * link inside a focusable card) is reported once per state.
 */
export function buildStateContrastFindings(
  violations: readonly StateContrastViolation[],
): CheckFinding[] {
  const findings: CheckFinding[] = [];
  const seen = new Set<string>();
  for (const state of ["hover", "focus"] as const) {
    for (const violation of violations) {
      const key = `${state}\n${violation.target}`;
      if (violation.state !== state || seen.has(key)) continue;
      seen.add(key);
      findings.push({
        rule: RULES[state],
        targets: [violation.target],
        description: describe(violation),
        helpUrl: violation.helpUrl,
      });
    }
  }
  return findings;
}

function describe(violation: StateContrastViolation): string {
  const when = STATE_WORDS[violation.state];
  const { fgColor, bgColor, contrastRatio, expectedContrastRatio } = violation;
  if (contrastRatio === undefined) {
    return `Text colour contrast is insufficient when ${when}`;
  }
  const colours = fgColor && bgColor ? ` (${fgColor} on ${bgColor})` : "";
  const expected = expectedContrastRatio
    ? `; expected ${expectedContrastRatio}`
    : "";
  return `Text colour contrast is ${contrastRatio}:1${colours} when ${when}${expected}`;
}
