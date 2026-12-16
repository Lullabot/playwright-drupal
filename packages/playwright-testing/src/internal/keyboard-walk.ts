/**
 * The keyboard walk behind the keyboard trap check: press Tab (or
 * Shift+Tab) from the start (or end) of the document and record where focus
 * goes, until it comes back to the first stop, leaves the document, or a
 * press budget runs out. Detection of traps and loops is done on the result
 * by the caller.
 *
 * Only Tab and Shift+Tab are pressed, never arrow keys, so a composite
 * widget with a roving tabindex is one stop, as it is for keyboard users.
 *
 * @internal Not re-exported from the package entry point (`src/index.ts`);
 * it may change in any release.
 */
import type { BrowserContext, JSHandle, Page } from "@playwright/test";
import { ensureAxe } from "./a11y-check-findings.js";
import { trailSettled } from "./keyboard-trap-analysis.js";

/** `forward` presses Tab from the document start; `backward` Shift+Tab from its end. */
export type WalkDirection = "forward" | "backward";

/**
 * Why a walk stopped:
 * - `returned-to-start`: focus came back to the walk's first stop without
 *   leaving the document (for example a script that wraps focus around);
 * - `left-document`: focus moved past the last (first, going backward)
 *   element to the browser, the normal end of a walk;
 * - `budget-exhausted`: neither happened within the press budget, or focus
 *   only went over elements it had already visited for long enough to show
 *   it stalled or cycled somewhere (see `trailSettled()`);
 * - `frame-refocused`: the walk moved focus past a frame (see `walkFocus()`)
 *   and focus went straight back into it, so pressing Tab could not get
 *   anywhere. `refocusedFrame` names the frame.
 */
export type WalkEndReason =
  | "returned-to-start"
  | "left-document"
  | "budget-exhausted"
  | "frame-refocused";

/**
 * Elements whose content can hold focus where the page cannot see it: an
 * `<iframe>`, `<frame>`, `<object>` or `<embed>` (a PDF viewer, for example).
 */
export type FrameKind = "iframe" | "frame" | "object" | "embed";

/** A frame the walk had to move focus past. */
export interface WalkFrame {
  /** axe-core selector of the frame element. */
  selector: string;
  /** Its `src` (`data` for `<object>`), `srcdoc`, or `about:blank`. */
  src: string;
  kind: FrameKind;
}

/** One element focus landed on during a walk. */
export interface FocusStop {
  /**
   * Identity of the element within this walk: the same element always has
   * the same `id`, distinct elements never share one (ids count up from 0
   * in order of first visit). Use it, not `selector`, to detect stalls and
   * cycles. Ids are not comparable between two walks; use `tabbableIndex`
   * or `selector` for that.
   */
  id: number;
  /**
   * axe-core selector of the element (shadow DOM parts joined by spaces).
   * Undefined when the walk ran with `selectors: false`.
   */
  selector?: string;
  /**
   * The element is a frame (see `FrameKind`): focus is inside it, where the
   * page cannot see.
   */
  isIframe: boolean;
  /**
   * Position of the element among the tabbable candidates (see
   * `TABBABLE_SELECTOR`, in document order, open shadow roots included,
   * not filtered by visibility) when the walk started, or -1 when the
   * element is not one of them (for example an element a script focused, or
   * a scroll container a browser makes focusable).
   */
  tabbableIndex: number;
}

/** Result of `walkFocus()`. */
export interface FocusWalk {
  direction: WalkDirection;
  /**
   * Where focus landed, in order. Presses that left focus where it was are
   * collapsed, so a stall shows as one stop and a cycle as a repeating
   * sequence. Ends before the stop that ended the walk (the first stop
   * again, or the browser).
   */
  stops: FocusStop[];
  endReason: WalkEndReason;
  /**
   * Stop `id` after each press, uncollapsed, up to the end of the walk (one
   * entry per press whose focus was recorded; see batching in
   * `walkFocus()`). A stall shows as a run of the same id.
   */
  trail: number[];
  /**
   * With `keepElements`: every element the walk saw focused, indexed by
   * stop `id` (including presses past the end of the walk). The caller must
   * dispose it.
   */
  elements?: JSHandle<Element[]>;
  /**
   * Frames focus stayed inside for `IFRAME_TAB_CAP` presses, which the walk
   * then moved past (see `walkFocus()`).
   */
  stuckIframes: WalkFrame[];
  /** With `endReason` `frame-refocused`: the frame focus went back into. */
  refocusedFrame?: WalkFrame;
  /** Number of key presses made (can exceed the stops; see batching). */
  presses: number;
  /** Press budget the walk ran with. */
  budget: number;
  /** Number of tabbable candidates found when the walk started. */
  tabbableCount: number;
}

export interface WalkFocusOptions {
  /**
   * Press budget; defaults to `walkBudget()` of the tabbable and rendered
   * candidate counts.
   */
  budget?: number;
  /**
   * Presses between reads of the in-page log. 1 reads the focused element
   * after every press. By default the first read comes just after the
   * expected end of the walk and later ones every `FOLLOW_UP_BATCH_SIZE`
   * presses (see `walkFocus()`).
   */
  batchSize?: number;
  /** Return the visited elements as `FocusWalk.elements`. */
  keepElements?: boolean;
  /**
   * Compute `FocusStop.selector` for every stop. Default `true`. The
   * selectors cost a full axe tree build per walk, so callers that only
   * need stop ids pass `false`. Frames in `stuckIframes` and
   * `refocusedFrame` always get selectors.
   */
  selectors?: boolean;
  /**
   * Walk only inside this element (an open modal dialog): the sentinel goes
   * at its start (end, going backward), only its candidates count towards
   * the budget, and focus moving outside it ends the walk as
   * `left-document`. A null handle walks the whole document.
   */
  container?: JSHandle<Element | null>;
  /**
   * CSS selectors of iframes not to walk inside: when Tab enters one, focus
   * is moved straight past it.
   */
  skipIframes?: string[];
}

/**
 * Extra Tab presses allowed while focus stays inside one iframe before the
 * walk gives up on it and moves focus past it. They do not count towards
 * the press budget.
 */
export const IFRAME_TAB_CAP = 50;

/** Candidate elements for the tabbable count and `tabbableIndex`. */
export const TABBABLE_SELECTOR =
  "a[href], area[href], button, input, select, textarea, summary, iframe, object, embed, [tabindex], [contenteditable]";

/** Frame elements, by tag name (see `FrameKind`). */
const FRAME_TAGS = ["IFRAME", "FRAME", "OBJECT", "EMBED"];

/** Log value: focus left the document (moved to the browser). */
export const LEFT = -1;
/** Log value: focus reached the walk's own start sentinel. */
export const SENTINEL = -2;

/**
 * Presses between reads after the first read. Each read is one round trip
 * (about as long as a press); after the walk ends, at most this many presses
 * minus one are wasted, so keep it small.
 */
const FOLLOW_UP_BATCH_SIZE = 8;

/**
 * Press budget for a page with `tabbableCount` candidates, `renderedCount`
 * of them rendered when the walk starts: every rendered element twice over,
 * every hidden one once (it may be shown during the walk), plus slack. That
 * is enough for a normal walk (one press per stop plus one to leave) while
 * still terminating on a trap.
 */
export function walkBudget(
  tabbableCount: number,
  renderedCount = tabbableCount,
): number {
  return tabbableCount + renderedCount + 10;
}

/**
 * Turn the focus log of a walk (one entry per press: an element id, `LEFT`
 * or `SENTINEL`) into its stops and, once reached, its end.
 *
 * Consecutive equal entries are one stop (the press left focus in place),
 * so an element that keeps focus is a stall, not a return to the start.
 * Entries after the end are ignored (a batch can overshoot it).
 */
export function classifyWalk(samples: readonly number[]): {
  stops: number[];
  trail: number[];
  endReason?: Exclude<WalkEndReason, "budget-exhausted">;
} {
  const stops: number[] = [];
  const trail: number[] = [];
  for (const sample of samples) {
    if (sample === LEFT || sample === SENTINEL) {
      return { stops, trail, endReason: "left-document" };
    }
    if (sample !== stops[stops.length - 1]) {
      if (stops.length > 0 && sample === stops[0]) {
        return { stops, trail, endReason: "returned-to-start" };
      }
      stops.push(sample);
    }
    trail.push(sample);
  }
  return { stops, trail, endReason: undefined };
}

/** In-page state of one walk (see `prepareWalk()`). */
interface InPageWalk {
  tabbableCount: number;
  /** Tabbable candidates rendered when the walk started. */
  renderedCount: number;
  /** Frame elements in the page (or container), rendered or not. */
  frameCount: number;
  /** Elements seen focused, indexed by id. */
  elements: Element[];
  /** `sample()`, plus whether that is a frame and one to skip. */
  frameSample(skip: string[]): FrameSample;
  /**
   * Focus the next (previous, going backward) tabbable element after the
   * frame with stop id `id` in document order, and sample it; `LEFT` when
   * there is none.
   */
  skipPast(id: number, skip: string[]): FrameSample;
  /** The frames with these stop ids, described for warnings. */
  describeFrames(ids: number[]): WalkFrame[];
  /** Current focus as a log value. */
  sample(): number;
  /** Record a log value after every Tab press (on its keyup). */
  listen(): void;
  unlisten(): void;
  /** Take the log values recorded since the last call. */
  drain(): number[];
  describe(ids: number[], selectors: boolean): Omit<FocusStop, "id">[];
  /** Remove everything added, blur, restore scroll. Safe to call twice. */
  cleanup(): void;
}

/** A focus sample with what the walk needs to handle frames. */
interface FrameSample {
  id: number;
  /** The focused element is a frame (focus is inside it). */
  frame: boolean;
  /** ...and it matches `skipIframes`. */
  skip: boolean;
}

const tabKeys = new WeakMap<BrowserContext, "Tab" | "Alt+Tab">();

/**
 * The key that moves focus through every control, links included.
 *
 * WebKit follows Safari's default ("Press Tab to highlight each item" off):
 * Tab only reaches text fields, selects and `tabindex` elements, skipping
 * links and buttons, while Option+Tab reaches everything. Playwright's
 * WebKit does this on macOS; other platforms' WebKit ports may not. Rather
 * than guess from the browser name, focus a probe element followed by a
 * probe link and press Tab: if Tab does not reach the link but Alt+Tab
 * does, use Alt+Tab. Probe presses are stopped from reaching the page's
 * key handlers. Cached per browser context; an inconclusive probe (both
 * fail) falls back to Tab and is not cached.
 *
 * With an open modal (`within`), the probe goes inside it: everything
 * outside a native modal `<dialog>` is inert and cannot take focus.
 */
async function resolveTabKey(
  page: Page,
  within: JSHandle<Element | null> | undefined,
): Promise<"Tab" | "Alt+Tab"> {
  const cached = tabKeys.get(page.context());
  if (cached) return cached;

  const probe = await page.evaluateHandle((within) => {
    const container = document.createElement("div");
    container.style.cssText =
      "position:fixed;top:0;left:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none";
    const start = document.createElement("span");
    start.tabIndex = 0;
    const link = document.createElement("a");
    link.href = "#";
    link.textContent = "probe";
    container.append(start, link);
    (within ?? document.body ?? document.documentElement).append(container);
    // Keep the page's own key handlers out of the probe. Not
    // preventDefault(): the browser must still move focus.
    const block = (event: KeyboardEvent) => {
      if (event.key === "Tab") event.stopImmediatePropagation();
    };
    window.addEventListener("keydown", block, true);
    window.addEventListener("keyup", block, true);
    return {
      focusStart: () => {
        start.focus({ preventScroll: true });
        return document.activeElement === start;
      },
      reachedLink: () => document.activeElement === link,
      remove: () => {
        window.removeEventListener("keydown", block, true);
        window.removeEventListener("keyup", block, true);
        const active = document.activeElement as HTMLElement | null;
        if (active && container.contains(active)) active.blur();
        container.remove();
      },
    };
  }, within ?? null);

  try {
    for (const key of ["Tab", "Alt+Tab"] as const) {
      if (!(await probe.evaluate((p) => p.focusStart()))) break;
      await page.keyboard.press(key);
      if (await probe.evaluate((p) => p.reachedLink())) {
        tabKeys.set(page.context(), key);
        return key;
      }
    }
    return "Tab";
  } finally {
    try {
      await probe.evaluate((p) => p.remove());
    } finally {
      await probe.dispose();
    }
  }
}

/**
 * Walk the page's focus order with Tab (`forward`) or Shift+Tab
 * (`backward`) and record where focus lands.
 *
 * Start. After `blur()` browsers keep the sequential focus navigation
 * starting point at the blurred element (Chromium then Tabs to the element
 * after it, not to the first one), so blurring is not a neutral start.
 * Instead a temporary invisible sentinel is focused: going forward a
 * `tabindex="1"` element first in `<body>`, which is the first element in
 * the sequential focus order (positive tabindex comes first, ties in
 * document order), so the first Tab lands on the page's real first stop,
 * positive tabindex included; going backward a `tabindex="0"` element last
 * in `<body>`, the last element in the order. Reaching the sentinel again
 * means focus wrapped around the document, which ends the walk as
 * `left-document` like moving to the browser does.
 *
 * Termination. The press budget (`walkBudget()` of the tabbable and
 * rendered candidate counts unless given) bounds the presses that count
 * (those not inside a frame), and a hard limit of the budget plus
 * `IFRAME_TAB_CAP` per frame bounds all presses. A walk also ends once its
 * trail shows focus stalled or cycling (`trailSettled()`), without using up
 * the budget; see `WalkEndReason`.
 *
 * Speed. A press is one round trip to the browser, and so is reading the
 * focused element; the walk avoids the second. The focused element is
 * recorded in the page on each Tab keyup (the browser has moved focus by
 * then), and the log is read in batches: first just after the expected end
 * of the walk (the rendered candidates plus two), then every
 * `FOLLOW_UP_BATCH_SIZE` presses, unless `batchSize` is given. Presses past
 * the end of the walk in the last batch are harmless and ignored. While
 * focus is inside a frame, keyups go to the frame's document, so a batch
 * yields fewer entries than presses; the walk then reads the focused element
 * after every press (the page's focused element is the frame element, one
 * opaque stop) until focus is back in the page, and batches again. A frame
 * focus passes straight through within one batch is not listed as a stop.
 *
 * Frames (`<iframe>`, `<frame>`, `<object>`, `<embed>`). The page cannot see
 * inside one (cross-origin ones not at all), only that its focused element
 * is the frame element, which is therefore one opaque stop. While focus
 * stays in the same frame, presses do not count towards the budget (a large
 * embed must not use it up) and are not recorded; after `IFRAME_TAB_CAP` of
 * them, the frame is listed in `stuckIframes` and focus is moved by script
 * to the next tabbable element after it in document order (before it, going
 * backward), and the walk goes on. Frames matching `skipIframes` are moved
 * past as soon as Tab enters them. If focus goes straight back into a frame
 * the walk has just moved it past (a page script pulling focus back), the
 * walk ends as `frame-refocused`. Measured the same way in Chromium,
 * Firefox and WebKit, same-origin and cross-origin.
 *
 * Afterwards the sentinel and listeners are removed, nothing is focused,
 * and the window scroll position is restored, even if the walk fails.
 *
 * @param page The page to walk (main frame).
 * @param direction `forward` (Tab) or `backward` (Shift+Tab).
 * @param options Budget, batching and selector overrides.
 */
export async function walkFocus(
  page: Page,
  direction: WalkDirection,
  options: WalkFocusOptions = {},
): Promise<FocusWalk> {
  // Modifiers are held down for the whole walk, as a user holding Shift
  // (or Option) while tapping Tab: pressing "Shift+Tab" each time costs a
  // round trip per modifier key event, doubling the walk time.
  const modifiers = [
    ...((await resolveTabKey(page, options.container)) === "Alt+Tab"
      ? ["Alt"]
      : []),
    ...(direction === "backward" ? ["Shift"] : []),
  ];

  const handle = await prepareWalk(
    page,
    direction === "backward",
    options.container,
  );
  try {
    const { tabbableCount, renderedCount, frameCount } = await handle.evaluate(
      (w) => ({
        tabbableCount: w.tabbableCount,
        renderedCount: w.renderedCount,
        frameCount: w.frameCount,
      }),
    );
    const budget = options.budget ?? walkBudget(tabbableCount, renderedCount);
    const maxPresses = budget + IFRAME_TAB_CAP * (frameCount + 1);
    // Presses before the next read of the in-page log; 1 is press by press.
    let batchSize = options.batchSize ?? renderedCount + 2;
    const followUpBatchSize = options.batchSize ?? FOLLOW_UP_BATCH_SIZE;

    const samples: number[] = [];
    const skip = options.skipIframes ?? [];
    let presses = 0;
    // Presses that count towards the budget (not those inside a frame).
    let counted = 0;
    let walk = classifyWalk(samples);

    // Frames (handled press by press): the frame the focus is in, the
    // presses made inside it so far, and a frame focus went straight back
    // into after the walk moved it past.
    let frameId: number | null = null;
    let framePresses = 0;
    let refocused: number | null = null;
    const stuck = new Set<number>();
    const skipPast = (id: number) =>
      handle.evaluate((w, [id, skip]) => w.skipPast(id, skip), [
        id,
        skip,
      ] as const);
    // `movedPast`: frames focus was moved past by script since the last key
    // press. Focus landing in one of them again means a script pulls it
    // back, and moving it past again would never end.
    const record = async (
      sample: FrameSample,
      movedPast = new Set<number>(),
    ): Promise<void> => {
      if (sample.frame && movedPast.has(sample.id)) {
        refocused = sample.id;
        return;
      }
      if (sample.frame && sample.id === frameId) return;
      samples.push(sample.id);
      frameId = sample.frame ? sample.id : null;
      framePresses = 0;
      if (sample.frame && sample.skip) {
        frameId = null;
        movedPast.add(sample.id);
        await record(await skipPast(sample.id), movedPast);
      }
    };
    if (batchSize > 1) await handle.evaluate((w) => w.listen());

    try {
      for (const modifier of modifiers) await page.keyboard.down(modifier);
      while (
        counted < budget &&
        presses < maxPresses &&
        refocused === null &&
        !walk.endReason &&
        !trailSettled(walk.trail)
      ) {
        if (batchSize > 1) {
          const count = Math.min(
            batchSize,
            budget - counted,
            maxPresses - presses,
          );
          for (let i = 0; i < count; i++) await page.keyboard.press("Tab");
          presses += count;
          counted += count;
          const drained = await handle.evaluate((w) => w.drain());
          samples.push(...drained);
          batchSize = followUpBatchSize;
          if (drained.length !== count) {
            // Some keyups did not reach the page: focus went into a frame.
            // Those presses were made inside the frame, so they count
            // towards its IFRAME_TAB_CAP, not the budget. Record where focus
            // is now and continue press by press until it is back out.
            batchSize = 1;
            const missing = count - drained.length;
            counted -= missing;
            const now = await handle.evaluate((w, skip) => {
              w.unlisten();
              return w.frameSample(skip);
            }, skip);
            await record(now);
            if (now.frame && now.id === frameId) framePresses = missing;
          }
        } else {
          await page.keyboard.press("Tab");
          presses++;
          const sample = await handle.evaluate(
            (w, skip) => w.frameSample(skip),
            skip,
          );
          if (sample.frame && sample.id === frameId) {
            // Still inside the same frame: Tab moves focus within it,
            // which the page cannot see. Allow IFRAME_TAB_CAP presses
            // outside the budget, then move focus past the frame.
            if (++framePresses >= IFRAME_TAB_CAP) {
              stuck.add(sample.id);
              frameId = null;
              await record(await skipPast(sample.id), new Set([sample.id]));
            }
          } else {
            counted++;
            await record(sample);
          }
          // Back in the page after a frame: batch again, unless the caller
          // asked for press-by-press reads.
          if (frameId === null && followUpBatchSize > 1) {
            batchSize = followUpBatchSize;
            await handle.evaluate((w) => w.listen());
          }
        }
        walk = classifyWalk(samples);
      }
    } finally {
      for (const modifier of [...modifiers].reverse()) {
        await page.keyboard.up(modifier);
      }
    }

    const wantSelectors = options.selectors ?? true;
    const frameIds = Array.from(stuck);
    if (refocused !== null) frameIds.push(refocused);
    if ((wantSelectors && walk.stops.length > 0) || frameIds.length > 0) {
      await ensureAxe(page);
    }
    const described = await handle.evaluate(
      (w, [ids, selectors]) => w.describe(ids, selectors),
      [walk.stops, wantSelectors] as const,
    );
    const frames = await handle.evaluate(
      (w, ids) => w.describeFrames(ids),
      frameIds,
    );
    return {
      direction,
      stops: walk.stops.map((id, i) => ({ id, ...described[i] })),
      stuckIframes: frames.slice(0, stuck.size),
      refocusedFrame: refocused === null ? undefined : frames[stuck.size],
      endReason:
        walk.endReason ??
        (refocused === null ? "budget-exhausted" : "frame-refocused"),
      trail: walk.trail,
      elements: options.keepElements
        ? await handle.evaluateHandle((w) => w.elements)
        : undefined,
      presses,
      budget,
      tabbableCount,
    };
  } finally {
    try {
      await handle.evaluate((w) => w.cleanup());
    } finally {
      await handle.dispose();
    }
  }
}

/**
 * Count the tabbable candidates and frames, add and focus the start
 * sentinel, and return the in-page helpers. Elements are kept in the page
 * behind the handle and only their ids cross over, so no attributes are
 * added to the page's elements and only visited elements get selectors (at
 * the end, when asked for).
 */
async function prepareWalk(
  page: Page,
  backward: boolean,
  container: JSHandle<Element | null> | undefined,
): Promise<JSHandle<InPageWalk>> {
  return page.evaluateHandle(
    ({
      backward,
      container,
      selector,
      frameTags,
      LEFT,
      SENTINEL,
    }): InPageWalk => {
      const scroll = { x: window.scrollX, y: window.scrollY };

      const isFrame = (el: Element) => frameTags.includes(el.tagName);
      const isRendered = (el: Element) =>
        Array.from(el.getClientRects()).some(
          (r) => r.width > 0 && r.height > 0,
        ) && getComputedStyle(el).visibility === "visible";

      // Document order, open shadow roots included after their host.
      const tabbableIndex = new Map<Element, number>();
      let renderedCount = 0;
      let frameCount = 0;
      const collect = (root: Document | ShadowRoot | Element) => {
        for (const el of Array.from(root.querySelectorAll("*"))) {
          if (
            el.matches(selector) &&
            (el as HTMLElement).tabIndex >= 0 &&
            !el.matches(":disabled") &&
            !(el instanceof HTMLInputElement && el.type === "hidden")
          ) {
            tabbableIndex.set(el, tabbableIndex.size);
            if (el.closest("[inert]") === null && isRendered(el)) {
              renderedCount++;
            }
          }
          if (isFrame(el)) frameCount++;
          if (el.shadowRoot) collect(el.shadowRoot);
        }
      };
      collect(container ?? document);

      const sentinel = document.createElement("span");
      // In a container (an open modal) the sentinel is its first (last)
      // child with tabindex 0: outside the modal everything is inert or
      // pulled back in by script, so the modal's own order is what counts.
      sentinel.tabIndex = backward || container ? 0 : 1;
      sentinel.style.cssText =
        "position:fixed;top:0;left:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none";
      const parent = container ?? document.body ?? document.documentElement;
      if (backward) parent.append(sentinel);
      else parent.prepend(sentinel);

      const deepActive = () => {
        let active = document.activeElement;
        while (active?.shadowRoot?.activeElement) {
          active = active.shadowRoot.activeElement;
        }
        return active;
      };

      const elements: Element[] = [];
      const ids = new Map<Element, number>();
      const sample = () => {
        const active = deepActive();
        if (active === sentinel) return SENTINEL;
        if (
          !active ||
          (container && !container.contains(document.activeElement)) ||
          active === document.body ||
          active === document.documentElement ||
          !document.hasFocus()
        ) {
          return LEFT;
        }
        let id = ids.get(active);
        if (id === undefined) {
          id = elements.length;
          elements.push(active);
          ids.set(active, id);
        }
        return id;
      };

      const frameSample = (skip: string[]) => {
        const id = sample();
        const el = id >= 0 ? elements[id] : null;
        const frame = !!el && isFrame(el);
        return {
          id,
          frame,
          skip: frame && skip.some((s) => el!.closest(s) !== null),
        };
      };

      let log: number[] = [];
      const onKeyUp = (event: KeyboardEvent) => {
        // Capture on window: runs before any handler on the page's elements.
        if (event.isTrusted && event.key === "Tab") log.push(sample());
      };

      const blurAll = () => {
        // Blur the innermost element first, then its shadow hosts.
        for (let active = deepActive(); active;) {
          if (active === document.body || active === document.documentElement) {
            break;
          }
          (active as HTMLElement).blur?.();
          const next = deepActive();
          if (next === active) break;
          active = next;
        }
      };

      // `fn` of each stop id with its axe selector, one selector per distinct
      // element. Same tree ownership rule as generateSelectors(): set up
      // axe's flattened tree unless a run is in progress, and leave axe as
      // found. Needs axe in the page.
      const withSelectors = <T>(
        ids: number[],
        fn: (id: number, selector: string) => T,
      ): T[] => {
        if (ids.length === 0) return [];
        const axeGlobal = (window as any).axe;
        const ownsTree = !axeGlobal._tree;
        if (ownsTree) axeGlobal.setup(document);
        try {
          const cache = new Map<number, string>();
          return ids.map((id) => {
            let selector = cache.get(id);
            if (selector === undefined) {
              const raw: string | string[] = axeGlobal.utils.getSelector(
                elements[id],
              );
              selector = Array.isArray(raw) ? raw.flat().join(" ") : raw;
              cache.set(id, selector);
            }
            return fn(id, selector);
          });
        } finally {
          if (ownsTree) axeGlobal.teardown();
        }
      };

      // An element outside an open modal <dialog> is inert and cannot take
      // focus: with a modal open, pass it as `container`.
      sentinel.focus({ preventScroll: true });

      return {
        tabbableCount: tabbableIndex.size,
        renderedCount,
        frameCount,
        elements,
        frameSample,
        skipPast(id, skip) {
          const frame = elements[id];
          const after = (el: Element) =>
            (frame.compareDocumentPosition(el) &
              Node.DOCUMENT_POSITION_FOLLOWING) !==
            0;
          const candidates = Array.from(
            (container ?? document).querySelectorAll<HTMLElement>(selector),
          ).filter(
            (el) =>
              el !== frame &&
              el !== sentinel &&
              el.tabIndex >= 0 &&
              !el.matches(":disabled") &&
              !(el instanceof HTMLInputElement && el.type === "hidden") &&
              el.closest("[inert]") === null &&
              isRendered(el),
          );
          // Document order approximates the focus order here (positive
          // tabindex is not taken into account).
          const target = backward
            ? candidates.filter((el) => !after(el)).pop()
            : candidates.find(after);
          if (!target) {
            (frame as HTMLElement).blur();
            return { id: LEFT, frame: false, skip: false };
          }
          target.focus();
          return frameSample(skip);
        },
        describeFrames(ids) {
          return withSelectors(ids, (id, selector) => {
            const frame = elements[id];
            const src = frame.hasAttribute("srcdoc")
              ? "srcdoc"
              : frame.getAttribute(frame.tagName === "OBJECT" ? "data" : "src");
            return {
              selector,
              src: src || "about:blank",
              kind: frame.tagName.toLowerCase() as WalkFrame["kind"],
            };
          });
        },
        sample,
        listen: () => window.addEventListener("keyup", onKeyUp, true),
        unlisten: () => window.removeEventListener("keyup", onKeyUp, true),
        drain: () => {
          const drained = log;
          log = [];
          return drained;
        },
        describe(stopIds, selectors) {
          const describeStop = (id: number, selector?: string) => {
            const el = elements[id];
            return {
              selector,
              isIframe: isFrame(el),
              tabbableIndex: tabbableIndex.get(el) ?? -1,
            };
          };
          return selectors
            ? withSelectors(stopIds, describeStop)
            : stopIds.map((id) => describeStop(id));
        },
        cleanup() {
          window.removeEventListener("keyup", onKeyUp, true);
          blurAll();
          sentinel.remove();
          window.scrollTo({
            left: scroll.x,
            top: scroll.y,
            behavior: "instant",
          });
        },
      };
    },
    {
      backward,
      container: container ?? null,
      selector: TABBABLE_SELECTOR,
      frameTags: FRAME_TAGS,
      LEFT,
      SENTINEL,
    },
  );
}
