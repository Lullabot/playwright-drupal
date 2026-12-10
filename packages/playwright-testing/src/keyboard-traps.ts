import type { JSHandle, Page, TestInfo } from "@playwright/test";
import type { AccessibilityBaseline } from "./accessibility-baseline.js";
import {
  annotateCheckWarning,
  assertCheckFindings,
  CHECK_LABELS,
  ensureAxe,
  generateSelectors,
  type CheckFinding,
} from "./internal/a11y-check-findings.js";
import {
  analyzeWalk,
  loopDescription,
  trapDescription,
  type WalkVerdict,
} from "./internal/keyboard-trap-analysis.js";
import {
  walkFocus,
  type FocusWalk,
  type WalkDirection,
} from "./internal/keyboard-walk.js";

/**
 * Options for `checkKeyboardTraps()` and `collectKeyboardTrapFindings()`.
 */
export interface KeyboardTrapOptions {
  /** CSS selectors of elements (and their descendants) to skip. */
  exclude?: string[];

  /**
   * Known findings to accept. When given, findings are matched against it
   * instead of the on-disk `keyboard` baseline file.
   */
  baseline?: AccessibilityBaseline;

  /**
   * Called with a message when a walk cannot be judged reliably (for
   * example focus stays inside an iframe). No finding is reported then.
   * `checkKeyboardTraps()` and `checkAccessibility()` add each message as
   * an `Accessibility warning` annotation.
   */
  onWarning?: (message: string) => void;
}

/** One keyboard trap or focus loop, in the shape baselines match on. */
export type KeyboardTrapFinding = CheckFinding;

/**
 * Elements the focus loop rule expects keyboard users to reach (the focus
 * state check's set plus `[contenteditable]`), before the filters in
 * `findUnreached()`.
 */
const REACHABLE_SELECTOR =
  "a[href], button, input, select, textarea, summary, [tabindex], [contenteditable]";

const DIRECTIONS: WalkDirection[] = ["forward", "backward"];

const keyName = (direction: WalkDirection) =>
  direction === "forward" ? "Tab" : "Shift+Tab";

/**
 * Collect keyboard trap and focus loop findings for the current page
 * without asserting.
 *
 * The page is walked with Tab from its start and with Shift+Tab from its
 * end (Tab and Shift+Tab only, never arrow keys, so a composite widget with
 * a roving tabindex or `aria-activedescendant` is one stop). Each walk ends
 * when focus leaves the document, comes back to where it started, or a
 * press budget of twice the number of focusable elements plus 10 runs out.
 *
 * - `keyboard-trap`: the budget ran out while focus only went over elements
 *   it had already visited in that walk: it stalled on one element or cycled
 *   among a few. Targets: those elements. A trap in both directions on the
 *   same elements is one finding.
 * - `keyboard-focus-loop`: a walk came back to its start, and some elements
 *   keyboard users should reach (`a[href]`, `button`, `input`, `select`,
 *   `textarea`, `summary`, `[tabindex]` and `[contenteditable]` with
 *   `tabIndex >= 0`, visible, not disabled, inert, hidden from screen
 *   readers, inside a closed `<details>` other than its summary, inside an
 *   editable region, outside an open modal dialog (native `<dialog>` shown
 *   modally, or a visible `[aria-modal="true"]`), or matching
 *   `exclude`) were reached by neither walk. Reported only when neither
 *   walk ended normally. Targets: the unreached elements. A radio button
 *   counts as reached when any radio button of its group was.
 *
 * To avoid false failures every trap or loop is confirmed by walking that
 * direction again, reading the focused element after every press; only
 * elements both walks agree on are reported. A walk that cannot be judged
 * reliably (the budget ran out while focus was still reaching new elements,
 * focus stayed inside an iframe, or the second walk disagreed) produces no
 * finding and a message to `onWarning`.
 *
 * Elements matching `exclude` are never targets, but focus still passes
 * through them, as it does for users.
 *
 * Afterwards nothing is focused and the scroll position is restored, as
 * after each walk.
 *
 * @param page The page to inspect.
 * @param options Elements to exclude and a warning callback.
 */
export async function collectKeyboardTrapFindings(
  page: Page,
  options: KeyboardTrapOptions = {},
): Promise<KeyboardTrapFinding[]> {
  const exclude = options.exclude ?? [];
  const warn = (message: string) => options.onWarning?.(message);
  const handles: JSHandle<Element[]>[] = [];
  const walk = async (direction: WalkDirection, batchSize?: number) => {
    const result = await walkFocus(page, direction, {
      batchSize,
      keepElements: true,
    });
    handles.push(result.elements!);
    return result;
  };

  try {
    const verdicts = new Map<WalkDirection, WalkVerdict>();
    const traps = new Map<WalkDirection, string[]>();

    for (const direction of DIRECTIONS) {
      const first = await walk(direction);
      let verdict = analyzeWalk(first);

      if (verdict.kind === "trap" || verdict.kind === "loop") {
        // Confirm with a walk that reads focus after every press.
        const second = await walk(direction, 1);
        const confirmed = analyzeWalk(second);
        if (confirmed.kind !== verdict.kind) {
          verdict = {
            kind: "inconclusive",
            reason: `a second walk did not confirm the ${verdict.kind === "trap" ? "trap" : "loop"}`,
          };
        } else if (verdict.kind === "trap" && confirmed.kind === "trap") {
          const targets = await agreedTargets(
            page,
            first,
            verdict.ids,
            second,
            confirmed.ids,
            exclude,
          );
          if (targets === null) {
            verdict = {
              kind: "inconclusive",
              reason: "a second walk was trapped on different elements",
            };
          } else if (targets.length > 0) {
            traps.set(direction, targets);
          }
        }
      }

      if (verdict.kind === "inconclusive") {
        warn(
          `the ${keyName(direction)} walk could not be judged (${verdict.reason}); no finding was reported for it.`,
        );
      }
      verdicts.set(direction, verdict);
    }

    const findings: KeyboardTrapFinding[] = [];
    const forward = traps.get("forward");
    const backward = traps.get("backward");
    if (forward && backward && sameTargets(forward, backward)) {
      findings.push(trapFinding(["forward", "backward"], forward));
    } else {
      if (forward) findings.push(trapFinding(["forward"], forward));
      if (backward) findings.push(trapFinding(["backward"], backward));
    }

    // A walk that ended normally went through the whole focus order, so an
    // element it missed is not in that order at all: no loop to report.
    const all = Array.from(verdicts.values());
    const loops = DIRECTIONS.filter((d) => verdicts.get(d)?.kind === "loop");
    if (
      loops.length > 0 &&
      all.every((v) => v.kind === "loop" || v.kind === "trap")
    ) {
      const unreached = await findUnreached(page, handles, exclude);
      if (unreached.length > 0) {
        findings.push({
          rule: "keyboard-focus-loop",
          targets: unreached,
          description: loopDescription(loops, unreached.length),
          impact: "serious",
        });
      }
    }
    return findings;
  } finally {
    for (const handle of handles) await handle.dispose();
  }
}

function trapFinding(
  directions: WalkDirection[],
  targets: string[],
): KeyboardTrapFinding {
  return {
    rule: "keyboard-trap",
    targets,
    description: trapDescription(directions, targets.length),
    impact: "critical",
  };
}

const sameTargets = (a: string[], b: string[]) =>
  a.length === b.length && a.every((target, i) => target === b[i]);

/**
 * Selectors of the trapped elements both walks agree on, in document order
 * and without excluded ones; null when they share none.
 */
async function agreedTargets(
  page: Page,
  first: FocusWalk,
  firstIds: number[],
  second: FocusWalk,
  secondIds: number[],
  exclude: string[],
): Promise<string[] | null> {
  const agreed = await page.evaluateHandle(
    ({ first, firstIds, second, secondIds }) => {
      const confirmed = new Set(secondIds.map((id) => second[id]));
      return firstIds
        .map((id) => first[id])
        .filter((el) => confirmed.has(el))
        .sort((a, b) =>
          a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING
            ? -1
            : 1,
        );
    },
    {
      first: first.elements!,
      firstIds,
      second: second.elements!,
      secondIds,
    },
  );
  try {
    const count = await agreed.evaluate((els) => els.length);
    if (count === 0) return null;
    const kept = await agreed.evaluateHandle(
      (els, exclude) =>
        els.filter((el) => !exclude.some((s) => el.closest(s) !== null)),
      exclude,
    );
    try {
      return await generateSelectors(page, kept);
    } finally {
      await kept.dispose();
    }
  } finally {
    await agreed.dispose();
  }
}

/**
 * Selectors, in document order, of the elements keyboard users should reach
 * (see `collectKeyboardTrapFindings()`) that no walk focused.
 */
async function findUnreached(
  page: Page,
  walked: JSHandle<Element[]>[],
  exclude: string[],
): Promise<string[]> {
  await ensureAxe(page);
  const unreached = await page.evaluateHandle(
    ({ walked, exclude, selector }) => {
      const reached = new Set<Element>(walked.flat());
      const reachedRadioGroups = new Set<string>();
      const radioGroup = (el: Element) =>
        el instanceof HTMLInputElement && el.type === "radio" && el.name
          ? `${el.form ? Array.from(document.forms).indexOf(el.form) : -1}|${el.name}`
          : null;
      reached.forEach((el) => {
        const group = radioGroup(el);
        if (group) reachedRadioGroups.add(group);
      });

      // Inside a closed <details>, only its own summary is rendered.
      const inClosedDetails = (el: Element) => {
        for (
          let details = el.parentElement?.closest("details:not([open])");
          details;
          details = details.parentElement?.closest("details:not([open])")
        ) {
          const summary = details.querySelector(":scope > summary");
          if (!summary || !summary.contains(el)) return true;
        }
        return false;
      };
      const isRendered = (el: Element) =>
        Array.from(el.getClientRects()).some(
          (r) => r.width > 0 && r.height > 0,
        ) && getComputedStyle(el).visibility === "visible";

      // With a modal open, only its contents are expected to be reachable
      // (a native modal makes the rest inert; a script modal keeps focus in
      // on purpose). If several match, the last in document order is
      // assumed to be on top.
      const modals = Array.from(
        document.querySelectorAll('[aria-modal="true"]'),
      ).filter(isRendered);
      try {
        modals.push(...Array.from(document.querySelectorAll("dialog:modal")));
      } catch {
        // `:modal` unsupported: no native modal dialogs to consider.
      }
      const modal =
        modals.sort((a, b) =>
          a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING
            ? -1
            : 1,
        )[modals.length - 1] ?? null;

      const axeGlobal = (window as any).axe;
      // Same tree ownership rule as generateSelectors().
      const ownsTree = !axeGlobal._tree;
      if (ownsTree) axeGlobal.setup(document);
      try {
        return Array.from(
          document.querySelectorAll<HTMLElement>(selector),
        ).filter((el) => {
          if (reached.has(el)) return false;
          const group = radioGroup(el);
          if (group && reachedRadioGroups.has(group)) return false;
          return (
            el.tabIndex >= 0 &&
            !el.matches(":disabled") &&
            !(el instanceof HTMLInputElement && el.type === "hidden") &&
            el.closest("[inert]") === null &&
            !(modal && !modal.contains(el)) &&
            // Inside an editing host (CKEditor and the like) the host is
            // the stop, not its contents.
            !el.parentElement?.isContentEditable &&
            !(
              el.tagName === "SUMMARY" &&
              el.parentElement?.tagName !== "DETAILS"
            ) &&
            !inClosedDetails(el) &&
            !exclude.some((s) => el.closest(s) !== null) &&
            isRendered(el) &&
            axeGlobal.commons.dom.isVisibleToScreenReaders(el)
          );
        });
      } finally {
        if (ownsTree) axeGlobal.teardown();
      }
    },
    { walked, exclude, selector: REACHABLE_SELECTOR },
  );
  try {
    return await generateSelectors(page, unreached);
  } finally {
    await unreached.dispose();
  }
}

/**
 * Check the current page for keyboard traps and focus loops, and assert the
 * findings (softly) against the `keyboard` baseline: the in-code `baseline`
 * option when given, otherwise the on-disk baseline file. A clean page with
 * no baseline file passes without writing one. Walks that cannot be judged
 * reliably are reported as `Accessibility warning` annotations, never as
 * failures.
 *
 * `checkAccessibility()` runs this check automatically, last, unless
 * `keyboardTraps: false`; call it directly to run it on its own.
 *
 * @param page The Page fixture from the test.
 * @param testInfo The testInfo object from the test.
 * @param options Exclusions and an optional in-code baseline.
 */
export async function checkKeyboardTraps(
  page: Page,
  testInfo: TestInfo,
  options: KeyboardTrapOptions = {},
): Promise<void> {
  const findings = await collectKeyboardTrapFindings(page, {
    ...options,
    onWarning: (message) => {
      annotateCheckWarning(testInfo, "keyboard", message);
      options.onWarning?.(message);
    },
  });
  await assertCheckFindings(
    testInfo,
    "keyboard",
    CHECK_LABELS.keyboard,
    findings,
    options.baseline,
  );
}
