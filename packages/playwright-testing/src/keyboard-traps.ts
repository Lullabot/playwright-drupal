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
  escapeWarning,
  loopDescription,
  trapDescription,
  type WalkVerdict,
} from "./internal/keyboard-trap-analysis.js";
import {
  IFRAME_TAB_CAP,
  walkFocus,
  type FocusWalk,
  type WalkDirection,
} from "./internal/keyboard-walk.js";
import { findOpenModal, pressEscapeIn } from "./internal/keyboard-modal.js";
import { blurActiveElement } from "./focus.js";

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
   * CSS selectors of iframes (or `<object>` / `<embed>` elements) not to
   * Tab into, for example third-party embeds that manage their own focus:
   * when Tab reaches one, focus is moved straight past it. Ones matching
   * `exclude` are skipped too.
   */
  keyboardTrapIframeExclude?: string[];

  /**
   * Called with a message when something cannot be judged reliably (for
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
 * Collect keyboard trap and focus loop findings for the
 * current page without asserting.
 *
 * The page is walked with Tab from its start and with Shift+Tab from its
 * end (Tab and Shift+Tab only, never arrow keys, so a composite widget with
 * a roving tabindex or `aria-activedescendant` is one stop). Each walk ends
 * when focus leaves the document, comes back to where it started, has only
 * gone over elements it already visited for long enough to show a trap, or
 * a press budget runs out: twice the number of visible focusable elements,
 * plus one press per hidden one, plus 10.
 *
 * - `keyboard-trap`: the budget ran out while focus only went over elements
 *   it had already visited in that walk: it stalled on one element or cycled
 *   among a few. Targets: those elements. A trap in both directions on the
 *   same elements is one finding. Focus kept inside one dialog
 *   (`<dialog>`, `role="dialog"` or `role="alertdialog"`) is never a
 *   finding: keeping focus inside can be deliberate (Drupal's off-canvas
 *   dialog does it, for example). Escape is pressed in the dialog, and if
 *   it neither closes it nor moves focus out, a warning goes to
 *   `onWarning` (see below).
 * - `keyboard-focus-loop`: a walk came back to its start, and some elements
 *   keyboard users should reach (`a[href]`, `button`, `input`, `select`,
 *   `textarea`, `summary`, `[tabindex]` and `[contenteditable]` with
 *   `tabIndex >= 0`, visible, not disabled, inert, hidden from screen
 *   readers, inside a closed `<details>` other than its summary, inside an
 *   editable region, outside an open modal dialog, or matching `exclude`)
 *   were reached by neither walk. Reported only when neither walk ended
 *   normally. Targets: the unreached elements. A radio button counts as
 *   reached when any radio button of its group was.
 *
 * Open modal dialogs. A modal is a native `<dialog>` shown with
 * `showModal()`, a visible `aria-modal="true"` element with role `dialog`
 * or `alertdialog` (Drupal's modal dialogs are these), or a visible jQuery
 * UI dialog while a jQuery UI modal overlay is visible. If several are
 * open, the last visible one in document order is assumed to be on top.
 * With a modal open only the modal is walked, and focus cycling inside it
 * is never a trap or a loop: keeping focus in is what a modal does. After
 * the walks, a control inside the modal is focused and Escape is pressed;
 * focus counts as released if, within half a second (for closing
 * animations), the dialog is closed or hidden or focus has left it.
 *
 * A dialog that Escape does not release is a warning to `onWarning`, never
 * a finding: Escape is the expected way to close a dialog (WAI-ARIA dialog
 * pattern), but WCAG 2.1.2 accepts any keyboard way out, such as a close
 * button, and whether a dialog has one is for the site's own tests to
 * check. Close buttons are not pressed.
 *
 * Side effect: **an open modal dialog that closes on Escape is closed
 * afterwards** (and so is a non-modal dialog that kept focus inside and
 * closes on Escape). That is why `checkAccessibility()` runs this check
 * last. Nothing is reopened.
 *
 * To avoid false failures every trap or loop is confirmed by walking that
 * direction again, reading the focused element after every press; only
 * elements both walks agree on are reported. A walk that cannot be judged
 * reliably (the budget ran out while focus was still reaching new elements,
 * focus stayed inside an iframe, or the second walk disagreed), or a modal
 * nothing inside of which can take focus, produces no finding and a
 * message to `onWarning`.
 *
 * Iframes, and `<object>` and `<embed>` elements (a PDF viewer, for
 * example), are opaque: the walk cannot see inside them (cross-origin ones
 * least of all), so each counts as one stop and is never a target. While
 * focus stays inside one, up to 50 more Tab presses are made (outside the
 * press budget); if focus has not come back out by then, focus is moved to
 * the next element after it, the walk goes on, and a message naming it
 * (selector and `src`) goes to `onWarning`, once per element. Ones matching
 * `keyboardTrapIframeExclude` or `exclude` are not walked inside: focus is
 * moved past them as soon as Tab enters. If a page script puts focus
 * straight back into one each time it is moved past, the walk stops and a
 * message naming it goes to `onWarning`: that can be a real trap, but one a
 * person must judge.
 *
 * Elements matching `exclude` are never targets, but focus still passes
 * through them, as it does for users. A modal matching `exclude` is still
 * walked as the modal, but its Escape behaviour is not checked.
 *
 * Afterwards nothing is focused and the scroll position is restored.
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
  const selectorOf = async (el: JSHandle<Element | null>) => {
    const list = await el.evaluateHandle((e) => (e ? [e] : []));
    handles.push(list);
    return (await generateSelectors(page, list))[0] ?? "(unknown)";
  };
  const scroll = await page.evaluate(() => ({
    x: window.scrollX,
    y: window.scrollY,
  }));
  const modal = await page.evaluateHandle(findOpenModal);
  const handles: JSHandle<unknown>[] = [modal];
  const walked: JSHandle<Element[]>[] = [];
  const skipIframes = [
    ...(options.keyboardTrapIframeExclude ?? []),
    ...exclude,
  ];
  // Frames focus stayed inside, by selector: one warning each per call.
  const stuckIframes = new Set<string>();
  const walk = async (direction: WalkDirection, batchSize?: number) => {
    const result = await walkFocus(page, direction, {
      batchSize,
      keepElements: true,
      selectors: false,
      container: modal,
      skipIframes,
    });
    handles.push(result.elements!);
    walked.push(result.elements!);
    for (const { selector, src, kind } of result.stuckIframes) {
      if (!stuckIframes.has(selector)) {
        stuckIframes.add(selector);
        warn(
          `focus stayed inside the ${kind} ${selector} (src: ${src}) for ${IFRAME_TAB_CAP} Tab presses, so the walk moved past it. Keyboard traps inside iframes, objects and embeds are not checked; exclude it with keyboardTrapIframeExclude if it manages its own focus.`,
        );
      }
    }
    return result;
  };

  try {
    const hasModal = await modal.evaluate((m) => m !== null);
    const verdicts = new Map<WalkDirection, WalkVerdict>();
    const traps: Trap[] = [];

    for (const direction of DIRECTIONS) {
      const first = await walk(direction);
      let verdict = analyzeWalk(first);
      if (first.refocusedFrame) {
        const { kind, selector, src } = first.refocusedFrame;
        verdict = {
          kind: "inconclusive",
          reason: `focus went straight back into the ${kind} ${selector} (src: ${src}) each time it was moved past it, which can be a keyboard trap set by a page script; check it by hand`,
        };
      }

      // Only the modal is walked, and focus leaving it ends the walk, so
      // a "trap" is focus kept inside the modal: allowed.
      if (hasModal && verdict.kind === "trap") verdict = { kind: "complete" };

      // Loops are confirmed below, only if they leave anything unreached.
      if (verdict.kind === "trap") {
        // Confirm with a walk that reads focus after every press.
        const second = await walk(direction, 1);
        const confirmed = analyzeWalk(second);
        if (confirmed.kind !== "trap") {
          verdict = {
            kind: "inconclusive",
            reason: "a second walk did not confirm the trap",
          };
        } else {
          const trap = await agreedTrap(
            page,
            direction,
            first,
            verdict.ids,
            second,
            confirmed.ids,
          );
          handles.push(trap.elements, trap.dialog);
          if (trap.count === 0) {
            verdict = {
              kind: "inconclusive",
              reason: "a second walk was trapped on different elements",
            };
          } else {
            traps.push(trap);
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

    // A walk that ended normally went through the whole focus order, so an
    // element it missed is not in that order at all: no loop to report.
    const all = Array.from(verdicts.values());
    const loops = DIRECTIONS.filter((d) => verdicts.get(d)?.kind === "loop");
    if (
      loops.length > 0 &&
      all.every((v) => v.kind === "loop" || v.kind === "trap")
    ) {
      let unreached = await findUnreached(page, walked, exclude, modal);
      if (unreached.length > 0) {
        // Confirm each loop with a walk that reads focus after every press,
        // then count again with every walk made.
        for (const direction of loops) {
          if (analyzeWalk(await walk(direction, 1)).kind !== "loop") {
            warn(
              `the ${keyName(direction)} walk could not be judged (a second walk did not confirm the loop); no finding was reported for it.`,
            );
            unreached = [];
          }
        }
        if (unreached.length > 0) {
          unreached = await findUnreached(page, walked, exclude, modal);
        }
      }
      if (unreached.length > 0) {
        findings.push({
          rule: "keyboard-focus-loop",
          targets: unreached,
          description: loopDescription(loops, unreached.length),
          impact: "serious",
        });
      }
    }

    // Escape checks close dialogs, so they come after every walk.
    if (hasModal && !(await matchesExclude(modal, exclude))) {
      const outcome = await pressEscapeIn(page, modal);
      if (outcome === "kept") {
        warn(escapeWarning("open modal dialog", await selectorOf(modal)));
      } else if (outcome === "untestable") {
        warn(
          "nothing inside the open modal dialog can take focus, so Escape was not tested.",
        );
      }
    }

    // Focus kept inside a dialog is never a finding: keeping focus in can
    // be deliberate (Drupal's off-canvas dialog does it and closes on
    // Escape), and a dialog that ignores Escape may still have a close
    // button, which this check cannot judge. One warning per dialog that
    // ignores Escape.
    const reported: { direction: WalkDirection; targets: string[] }[] = [];
    const judged: JSHandle<Element | null>[] = [];
    for (const trap of traps) {
      if (await trap.dialog.evaluate((d) => d !== null)) {
        let seen = false;
        for (const dialog of judged) {
          if (await page.evaluate(([a, b]) => a === b, [dialog, trap.dialog])) {
            seen = true;
          }
        }
        if (!seen) {
          judged.push(trap.dialog);
          const excluded = await matchesExclude(trap.dialog, exclude);
          if (
            !excluded &&
            (await pressEscapeIn(page, trap.dialog)) === "kept"
          ) {
            warn(
              escapeWarning(
                "dialog that keeps focus inside",
                await selectorOf(trap.dialog),
              ),
            );
          }
        }
        continue;
      }
      const kept = await page.evaluateHandle(
        ({ elements, exclude }) =>
          elements.filter((el) => !exclude.some((s) => el.closest(s) !== null)),
        { elements: trap.elements, exclude },
      );
      handles.push(kept);
      const targets = await generateSelectors(page, kept);
      if (targets.length > 0) {
        reported.push({ direction: trap.direction, targets });
      }
    }
    const [one, two] = reported;
    if (one && two && sameTargets(one.targets, two.targets)) {
      findings.unshift(trapFinding(["forward", "backward"], one.targets));
    } else {
      findings.unshift(
        ...reported.map((r) => trapFinding([r.direction], r.targets)),
      );
    }
    return findings;
  } finally {
    // Nested so one failed step cannot skip the rest of the clean-up.
    try {
      await blurActiveElement(page);
      await page.evaluate(
        ({ x, y }) => window.scrollTo({ left: x, top: y, behavior: "instant" }),
        scroll,
      );
    } finally {
      for (const handle of handles) await handle.dispose();
    }
  }
}

/** A confirmed trap: the elements both walks agree on, and their dialog. */
interface Trap {
  direction: WalkDirection;
  /** Trapped elements both walks agree on, in document order. */
  elements: JSHandle<Element[]>;
  count: number;
  /** The dialog containing all of them, if there is one. */
  dialog: JSHandle<Element | null>;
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

const matchesExclude = (el: JSHandle<Element | null>, exclude: string[]) =>
  el.evaluate(
    (el, exclude) => !!el && exclude.some((s) => el.closest(s) !== null),
    exclude,
  );

/**
 * The trapped elements both walks agree on (in document order) and the
 * dialog (`<dialog>`, `role="dialog"` or `role="alertdialog"`) that
 * contains all of them, if any.
 */
async function agreedTrap(
  page: Page,
  direction: WalkDirection,
  first: FocusWalk,
  firstIds: number[],
  second: FocusWalk,
  secondIds: number[],
): Promise<Trap> {
  const elements = await page.evaluateHandle(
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
  const dialog = await elements.evaluateHandle((els) => {
    const selector = 'dialog, [role="dialog"], [role="alertdialog"]';
    const dialog = els[0]?.closest(selector) ?? null;
    return dialog && els.every((el) => dialog.contains(el)) ? dialog : null;
  });
  const count = await elements.evaluate((els) => els.length);
  return { direction, elements, count, dialog };
}

/**
 * Selectors, in document order, of the elements keyboard users should reach
 * (see `collectKeyboardTrapFindings()`) that no walk focused. With a modal
 * open, only elements inside it.
 */
async function findUnreached(
  page: Page,
  walked: JSHandle<Element[]>[],
  exclude: string[],
  modal: JSHandle<Element | null>,
): Promise<string[]> {
  await ensureAxe(page);
  const unreached = await page.evaluateHandle(
    ({ walked, exclude, selector, modal }) => {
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

      const axeGlobal = (window as any).axe;
      // Same tree ownership rule as generateSelectors().
      const ownsTree = !axeGlobal._tree;
      if (ownsTree) axeGlobal.setup(document);
      try {
        return Array.from(
          (modal ?? document).querySelectorAll<HTMLElement>(selector),
        ).filter((el) => {
          if (reached.has(el)) return false;
          const group = radioGroup(el);
          if (group && reachedRadioGroups.has(group)) return false;
          return (
            el.tabIndex >= 0 &&
            !el.matches(":disabled") &&
            !(el instanceof HTMLInputElement && el.type === "hidden") &&
            el.closest("[inert]") === null &&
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
    { walked, exclude, selector: REACHABLE_SELECTOR, modal },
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
