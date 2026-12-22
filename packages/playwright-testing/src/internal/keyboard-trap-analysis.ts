/**
 * Pure analysis of keyboard walks for the keyboard trap check: what a walk's
 * end means, and the finding descriptions.
 *
 * @internal Not re-exported from the package entry point.
 */
import type { FocusStop, FocusWalk, WalkDirection } from "./keyboard-walk.js";

/**
 * What one walk shows:
 * - `complete`: focus left the document; no problem;
 * - `loop`: focus came back to the first stop (possible premature loop,
 *   decided against the elements no walk reached);
 * - `trap`: the press budget ran out while focus only went over elements
 *   it had already visited (`ids`: those elements, by stop id);
 * - `inconclusive`: the budget ran out but the walk does not prove a trap.
 */
export type WalkVerdict =
  | { kind: "complete" }
  | { kind: "loop" }
  | { kind: "trap"; ids: number[] }
  | { kind: "inconclusive"; reason: string };

/** Fewest presses in the second half of a trail to call it a trap. */
const MIN_TRAP_PRESSES = 5;

/**
 * True once a walk's trail shows enough to stop: the presses since focus
 * last reached a new element are at least `2 * MIN_TRAP_PRESSES` and at
 * least half the trail. The second half of such a trail only revisits
 * elements from the first, so `analyzeWalk()` calls it a trap and pressing
 * on to the end of the budget would show nothing more. A normal walk reaches
 * a new element with every press, so it never settles.
 */
export function trailSettled(trail: readonly number[]): boolean {
  const seen = new Set<number>();
  let lastNew = -1;
  trail.forEach((id, i) => {
    if (!seen.has(id)) {
      seen.add(id);
      lastNew = i;
    }
  });
  const sinceNew = trail.length - 1 - lastNew;
  return (
    sinceNew >= 2 * MIN_TRAP_PRESSES && sinceNew >= Math.ceil(trail.length / 2)
  );
}

/**
 * Decide what a walk shows (see `WalkVerdict`).
 *
 * A trap needs evidence: split the per-press trail in two halves; in a trap
 * the second half only revisits elements from the first (a stall repeats
 * one element, a cycle repeats a few). If the second half still reaches
 * new elements, the page simply has more stops than the budget allowed
 * (for example scroll containers or shadow DOM controls the count missed),
 * which is inconclusive, not a trap. So is focus held by a frame (iframe,
 * object or embed): keys pressed inside it move focus within the frame,
 * which the page cannot see. So is focus pulled straight back into a frame
 * the walk moved it past (`frame-refocused`): that can be a trap set by a
 * page script, but the frame cannot be a target, so a person must judge it.
 */
export function analyzeWalk(
  walk: Pick<FocusWalk, "endReason" | "trail"> & {
    stops: Pick<FocusStop, "id" | "isIframe">[];
  },
): WalkVerdict {
  if (walk.endReason === "left-document") return { kind: "complete" };
  if (walk.endReason === "returned-to-start") return { kind: "loop" };
  if (walk.endReason === "frame-refocused") {
    return {
      kind: "inconclusive",
      reason:
        "focus went straight back into a frame each time it was moved past it, which can be a keyboard trap set by a page script; check it by hand",
    };
  }

  const half = Math.floor(walk.trail.length / 2);
  const head = new Set(walk.trail.slice(0, half));
  const tail = walk.trail.slice(half);
  if (tail.length < MIN_TRAP_PRESSES) {
    return {
      kind: "inconclusive",
      reason: "the walk recorded too few key presses to tell",
    };
  }
  if (tail.some((id) => !head.has(id))) {
    return {
      kind: "inconclusive",
      reason:
        "focus was still reaching new elements when the press budget ran out",
    };
  }
  const ids = Array.from(new Set(tail));
  const iframes = new Set(
    walk.stops.filter((stop) => stop.isIframe).map((stop) => stop.id),
  );
  if (ids.some((id) => iframes.has(id))) {
    return {
      kind: "inconclusive",
      reason:
        "focus stayed inside a frame (iframe, object or embed), which this check does not walk",
    };
  }
  return { kind: "trap", ids };
}

const keys = (directions: readonly WalkDirection[]) =>
  directions
    .map((direction) => (direction === "forward" ? "Tab" : "Shift+Tab"))
    .join(" or ");

/** Description of a `keyboard-trap` finding. */
export function trapDescription(
  directions: readonly WalkDirection[],
  count: number,
): string {
  const what =
    count === 1
      ? "focus cannot move past this element"
      : `focus cycles among these ${count} elements`;
  return `Keyboard trap: pressing ${keys(directions)}, ${what} and never reaches the rest of the page or leaves it (WCAG 2.1.2).`;
}

/** Description of a `keyboard-focus-loop` finding. */
export function loopDescription(
  directions: readonly WalkDirection[],
  count: number,
): string {
  const these = count === 1 ? "this element" : `these ${count} elements`;
  return `Focus loop: pressing ${keys(directions)}, focus returns to where it started before reaching ${these}, so keyboard users cannot reach ${count === 1 ? "it" : "them"} in either direction.`;
}

/**
 * Warning for a dialog that Escape neither closes nor moves focus out of
 * (`kind` says which dialog, `selector` is its axe selector). Never a
 * finding: the dialog may have another way out, such as a close button.
 */
export function escapeWarning(kind: string, selector: string): string {
  return `the ${kind} ${selector} does not close on Escape, and Escape does not move focus out of it. Escape is the expected way to close a dialog (WAI-ARIA dialog pattern); check that keyboard users have another way out, such as a close button. This is a warning and does not fail the test.`;
}
