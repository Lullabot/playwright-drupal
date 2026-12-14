import type { JSHandle, Page, TestInfo } from "@playwright/test";
import type { AccessibilityBaseline } from "./accessibility-baseline.js";
import { blurActiveElement } from "./focus.js";
import { clearHover } from "./hover.js";
import {
  assertCheckFindings,
  CHECK_LABELS,
  ensureAxe,
  type CheckFinding,
} from "./internal/a11y-check-findings.js";
import {
  buildStateContrastFindings,
  type ContrastState,
  type StateContrastViolation,
} from "./internal/state-contrast-findings.js";

/**
 * Options for `checkFocusStateContrast()` and
 * `collectFocusStateContrastFindings()`.
 */
export interface FocusStateContrastOptions {
  /** CSS selectors of elements (and their descendants) to skip. */
  exclude?: string[];

  /**
   * Known findings to accept. When given, findings are matched against it
   * instead of the on-disk `focus-states` baseline file.
   */
  baseline?: AccessibilityBaseline;
}

/** One hover or focus contrast problem, in the shape baselines match on. */
export type FocusStateContrastFinding = CheckFinding;

/** In-page state shared by the steps of one check run (see `prepare()`). */
interface InPageCheck {
  /**
   * Units to check, in document order: a group of elements whose contrast
   * outcome must be identical (checked once, through its first member), or
   * a single element that cannot be grouped.
   */
  unitCount: number;
  /** Candidate elements found. */
  elementCount: number;
  /** Scroll unit `u`'s element into view; the point to hover, or null. */
  hoverPoint(u: number): { x: number; y: number } | null;
  /** Run `color-contrast` for unit `u` in the state already applied. */
  check(u: number, state: ContrastState): Promise<StateContrastViolation[]>;
  /** Focus unit `u`'s element (as `:focus-visible`), then `check()` it. */
  focusAndCheck(u: number): Promise<StateContrastViolation[]>;
}

/**
 * Collect hover and focus contrast findings for the current page without
 * asserting.
 *
 * Each keyboard-focusable element (`a[href]`, `button`, `input`, `select`,
 * `textarea`, `summary` and `[tabindex]`, with `tabIndex >= 0`; not
 * disabled, hidden from screen readers, inert, a hidden input, or matching
 * `exclude`) is checked hovered with the real pointer, then focused. In each
 * state axe-core's `color-contrast` rule runs on that element only.
 *
 * Only state-specific problems are reported: text that already fails
 * `color-contrast` at rest is left to the WCAG scan, so one problem is not
 * reported three times. `incomplete` results (for example text over a
 * background image) are ignored, as in the axe scans.
 *
 * Elements that must have the same outcome (for example the links of a
 * menu) are grouped and checked once, through their first member; every
 * member still gets its own finding. See `prepare()` for what is grouped.
 *
 * Focus is applied with `focus({ focusVisible: true })`, so `:focus-visible`
 * styles apply in every browser even after a pointer click. An element whose
 * centre is covered by another element is not hovered. CSS transitions are
 * jumped to their end before measuring. axe runs only when the state changes
 * a contrast-related computed style (colours, backgrounds, opacity, filters,
 * text shadow, font size or weight, z-index, transform) of the element, a
 * descendant or an ancestor, or their `::before` / `::after`.
 *
 * Afterwards the pointer is moved away (as `takeAccessibleScreenshot()`
 * clears hover), the active element is blurred, and the scroll position is
 * restored, even if the check fails.
 *
 * @param page The page to inspect.
 * @param options Elements to exclude.
 */
export async function collectFocusStateContrastFindings(
  page: Page,
  options: FocusStateContrastOptions = {},
): Promise<FocusStateContrastFinding[]> {
  await ensureAxe(page);
  const scroll = await page.evaluate(() => ({
    x: window.scrollX,
    y: window.scrollY,
  }));

  // Start neutral: nothing focused, pointer over the transparent shield, so
  // the resting run and the focus pass see no other state.
  await blurActiveElement(page);
  let removeShield: (() => Promise<void>) | undefined = await clearHover(page);
  let handle: JSHandle<InPageCheck> | undefined;

  try {
    handle = await prepare(page, options.exclude ?? []);
    const units = await handle.evaluate((c) => c.unitCount);
    const violations: StateContrastViolation[] = [];

    for (let u = 0; u < units; u++) {
      violations.push(
        ...(await handle.evaluate((c, u) => c.focusAndCheck(u), u)),
      );
    }
    await blurActiveElement(page);

    // The pointer must reach the page for real hover.
    await removeShield();
    removeShield = undefined;
    for (let u = 0; u < units; u++) {
      const point = await handle.evaluate((c, u) => c.hoverPoint(u), u);
      if (!point) continue;
      await page.mouse.move(point.x, point.y);
      violations.push(
        ...(await handle.evaluate((c, u) => c.check(u, "hover"), u)),
      );
    }

    return buildStateContrastFindings(violations);
  } finally {
    // Nested so one failed step cannot skip the rest of the clean-up.
    try {
      await removeShield?.();
      // Same as the interaction-state clean-up in takeAccessibleScreenshot().
      const removeCleanupShield = await clearHover(page);
      await removeCleanupShield();
    } finally {
      try {
        await blurActiveElement(page);
      } finally {
        try {
          await page.evaluate(
            ({ x, y }) =>
              window.scrollTo({ left: x, top: y, behavior: "instant" }),
            scroll,
          );
        } finally {
          await handle?.dispose();
        }
      }
    }
  }
}

/**
 * Find the candidate elements, record which text nodes already fail
 * `color-contrast` at rest (one batched axe run), group the elements whose
 * outcome must be identical, and return in-page helpers for the per-unit
 * steps. Everything stays in the page behind a handle, so the DOM is not
 * marked and elements are not re-queried.
 *
 * Grouping. Each `color-contrast` run measures the whole page layout, so a
 * run per element is quadratic. Elements share a group only when their
 * outcome cannot differ:
 * - the same tag, class, inline style, attribute names and values of
 *   attributes styles commonly key on (`aria-current`, `aria-expanded`,
 *   `aria-pressed`, `aria-selected`, `role`, `type`);
 * - the same descendant structure, the same text presence, and the same
 *   resting failures, node for node;
 * - the same resting contrast-related computed styles (including
 *   `::before` / `::after`) for the element, its descendants and its
 *   ancestors up to the first one with an opaque background colour (which
 *   paints the background), and the same opacity, filter and blend mode for
 *   the ancestors above that;
 * - the same hover and focus rules: every style rule whose selector uses
 *   `:hover`, `:focus`, `:focus-visible` or `:focus-within` is rewritten
 *   with those pseudo-classes made always-true, and each of the nodes above
 *   must match the same rewritten rules. Structural selectors such as
 *   `li:last-child a:hover` therefore split groups correctly.
 *
 * Not grouped (checked one by one): elements whose contrast could depend on
 * position or that axe may treat specially, namely an element that wraps
 * onto several lines or has no box, a background image or gradient on the
 * element, a descendant, a pseudo-element or an ancestor up to the opaque
 * one, and anything stacked over or under the element at its centre
 * (per axe's own element stack) other than its descendants and those
 * ancestors. If any stylesheet cannot be read (even after fetching a
 * cross-origin one), nothing is grouped.
 *
 * Assumption: scripts that react to hover or focus treat elements that are
 * identical by the above in the same way.
 */
async function prepare(
  page: Page,
  exclude: readonly string[],
): Promise<JSHandle<InPageCheck>> {
  return page.evaluateHandle(async (exclude): Promise<InPageCheck> => {
    const axeGlobal = (window as any).axe;
    const runOptions = {
      runOnly: { type: "rule", values: ["color-contrast"] },
      resultTypes: ["violations"],
      elementRef: true,
    };

    // Same tree ownership rule as generateSelectors(): set up axe's
    // flattened tree unless a run is in progress, and leave axe as found.
    const withAxeTree = <T>(fn: () => T): T => {
      const ownsTree = !axeGlobal._tree;
      if (ownsTree) axeGlobal.setup(document);
      try {
        return fn();
      } finally {
        if (ownsTree) axeGlobal.teardown();
      }
    };

    const elements = withAxeTree(() =>
      Array.from(
        document.querySelectorAll<HTMLElement>(
          "a[href], button, input, select, textarea, summary, [tabindex]",
        ),
      ).filter(
        (el) =>
          el.tabIndex >= 0 &&
          !el.matches(":disabled") &&
          !(el instanceof HTMLInputElement && el.type === "hidden") &&
          !exclude.some((selector) => el.closest(selector) !== null) &&
          axeGlobal.commons.dom.isVisibleToScreenReaders(el),
      ),
    );

    const failingNodes = async (include: Element[]) => {
      if (include.length === 0) return [];
      const results = await axeGlobal.run({ include }, runOptions);
      return (results.violations as any[]).flatMap((violation) =>
        (violation.nodes as any[]).map((node) => ({
          node,
          helpUrl: violation.helpUrl as string,
        })),
      );
    };

    // A state is applied as soon as the browser processes the input, but a
    // CSS transition would still show the old colours. Jump transitions to
    // their end so axe measures the state as a user sees it once settled.
    const finishTransitions = () => {
      if (typeof CSSTransition === "undefined") return;
      for (const animation of document.getAnimations()) {
        if (animation instanceof CSSTransition) animation.finish();
      }
    };
    finishTransitions();

    const failingAtRest = new Set<Element>(
      (await failingNodes(elements)).map(({ node }) => node.element),
    );

    // Computed styles that can change the contrast axe measures.
    const contrastProperties = [
      "color",
      "background-color",
      "background-image",
      "opacity",
      "filter",
      "backdrop-filter",
      "mix-blend-mode",
      "text-shadow",
      "-webkit-text-fill-color",
      "-webkit-text-stroke-color",
      "visibility",
      "font-size",
      "font-weight",
      "z-index",
      "transform",
    ];
    const contrastStyles = (node: Element) =>
      [null, "::before", "::after"]
        .map((pseudo) => {
          const style = getComputedStyle(node, pseudo);
          return contrastProperties
            .map((property) => style.getPropertyValue(property))
            .join("|");
        })
        .join("#");
    const relatedNodes = (el: Element) => {
      const nodes = Array.from(el.querySelectorAll("*"));
      for (let node: Element | null = el; node; node = node.parentElement) {
        nodes.push(node);
      }
      return nodes;
    };
    const restingStyles = new Map<Element, string>();
    const restingStylesOf = (node: Element) => {
      let styles = restingStyles.get(node);
      if (styles === undefined) {
        styles = contrastStyles(node);
        restingStyles.set(node, styles);
      }
      return styles;
    };
    for (const el of elements) relatedNodes(el).forEach(restingStylesOf);

    // With no contrast-related change the result equals the resting result,
    // and resting failures are reported by the WCAG scan: skip axe.
    const stateChangesContrastStyles = (el: Element) =>
      relatedNodes(el).some(
        (node) => restingStyles.get(node) !== contrastStyles(node),
      );

    // ---- Grouping (see the JSDoc of prepare()) ----

    // Selectors of the hover and focus rules, with the state pseudo-classes
    // made always-true and pseudo-elements dropped, or null when a
    // stylesheet cannot be read.
    const stateSelectors = async (): Promise<string[] | null> => {
      const statePseudo =
        /:(?:hover|focus-visible|focus-within|focus)(?![\w-])/g;
      const selectors: string[] = [];
      const visit = (rules: CSSRuleList, parent: string | null) => {
        for (const rule of Array.from(rules)) {
          let nested = parent;
          if (rule instanceof CSSStyleRule) {
            let selector = rule.selectorText;
            if (parent !== null) {
              selector = selector.includes("&")
                ? selector.replaceAll("&", `:is(${parent})`)
                : `:is(${parent}) :is(${selector})`;
            }
            nested = selector;
            statePseudo.lastIndex = 0;
            if (statePseudo.test(selector)) {
              selectors.push(
                selector
                  .replace(statePseudo, ":where(*)")
                  .replace(
                    /::?(?:before|after|marker|placeholder|selection|first-line|first-letter)\b/g,
                    "",
                  )
                  .replace(/::[\w-]+(?:\([^)]*\))?/g, ""),
              );
            }
          } else if (rule instanceof CSSImportRule) {
            try {
              if (rule.styleSheet) visit(rule.styleSheet.cssRules, parent);
            } catch {
              throw new Error("unreadable");
            }
            continue;
          }
          const children = (rule as CSSGroupingRule).cssRules;
          if (children) visit(children, nested);
        }
      };
      const sheets: CSSStyleSheet[] = [
        ...Array.from(document.styleSheets),
        ...((document as any).adoptedStyleSheets ?? []),
      ];
      try {
        for (const sheet of sheets) {
          let rules: CSSRuleList;
          try {
            rules = sheet.cssRules;
          } catch {
            // Cross-origin without CORS mode: fetch and parse it again. A
            // short timeout keeps a slow host from stalling the test; on
            // failure nothing is grouped (slower, but still correct).
            if (!sheet.href) return null;
            const response = await fetch(sheet.href, {
              signal: AbortSignal.timeout(5000),
            });
            if (!response.ok) return null;
            const copy = new CSSStyleSheet();
            copy.replaceSync(await response.text());
            rules = copy.cssRules;
          }
          visit(rules, null);
        }
        for (const selector of selectors) document.querySelector(selector);
      } catch {
        return null;
      }
      return selectors;
    };
    const selectors = await stateSelectors();

    // Which rewritten rules each node matches. One native querySelectorAll
    // per rule is far cheaper than testing every rule against every node
    // with matches() on pages with large themes.
    const matchedRuleIndices = new Map<Element, number[]>();
    (selectors ?? []).forEach((selector, i) => {
      for (const node of Array.from(document.querySelectorAll(selector))) {
        const matched = matchedRuleIndices.get(node);
        if (matched) matched.push(i);
        else matchedRuleIndices.set(node, [i]);
      }
    });
    const matchedRulesOf = (node: Element) =>
      (matchedRuleIndices.get(node) ?? []).join(",");

    const keyAttributes = [
      "aria-current",
      "aria-expanded",
      "aria-pressed",
      "aria-selected",
      "role",
      "type",
    ];
    const hasBackgroundImage = (node: Element) =>
      [null, "::before", "::after"].some(
        (pseudo) => getComputedStyle(node, pseudo).backgroundImage !== "none",
      );
    const isOpaque = (node: Element) => {
      const color = getComputedStyle(node).backgroundColor;
      const alpha = color.match(/rgba?\([^)]*,\s*([\d.]+)\)/)?.[1];
      return color !== "transparent" && (alpha === undefined || alpha === "1");
    };
    const hasText = (node: Element) =>
      Array.from(node.childNodes).some(
        (child) =>
          child.nodeType === Node.TEXT_NODE && child.textContent?.trim(),
      ) ||
      ((node instanceof HTMLInputElement ||
        node instanceof HTMLTextAreaElement) &&
        (node.value !== "" || node.placeholder !== ""));

    const depthBelow = (el: Element, node: Element) => {
      let depth = 0;
      for (let n: Element | null = node; n && n !== el; n = n.parentElement) {
        depth++;
      }
      return depth;
    };

    /** The grouping key of `el`, or null when it must be checked alone. */
    const groupKey = (el: HTMLElement): string | null => {
      if (selectors === null) return null;
      const boxes = Array.from(el.getClientRects()).filter(
        (r) => r.width > 0 && r.height > 0,
      );
      if (boxes.length !== 1) return null;

      const descendants = Array.from(el.querySelectorAll("*"));
      const background: Element[] = [];
      let painter: Element | null = el.parentElement;
      while (painter) {
        background.push(painter);
        if (isOpaque(painter) && !hasBackgroundImage(painter)) break;
        painter = painter.parentElement;
      }
      const own = [el, ...descendants];
      if ([...own, ...background].some(hasBackgroundImage)) return null;

      // Anything else stacked at the element's centre could change the
      // background axe finds there.
      const related = new Set<Element>([...own, ...background]);
      const stack: Element[] = axeGlobal.commons.dom.getElementStack(el);
      if (!stack.includes(el)) return null;
      for (const node of stack) {
        if (node === painter) break;
        if (node.tagName === "PLAYWRIGHT-TESTING-HOVER-SHIELD") continue;
        if (!related.has(node) && !node.contains(el)) return null;
      }

      const above: string[] = [];
      for (let node = painter?.parentElement; node; node = node.parentElement) {
        const style = getComputedStyle(node);
        above.push(`${style.opacity}|${style.filter}|${style.mixBlendMode}`);
      }
      return JSON.stringify([
        el.tagName,
        el.className,
        el.getAttribute("style"),
        el.getAttributeNames().sort(),
        keyAttributes.map((name) => el.getAttribute(name)),
        own.map((node) => [
          node.tagName,
          node.getAttribute("class"),
          node.getAttribute("style"),
          depthBelow(el, node),
          hasText(node),
          failingAtRest.has(node),
          restingStylesOf(node),
          matchedRulesOf(node),
        ]),
        background.map((node) => [restingStylesOf(node), matchedRulesOf(node)]),
        above,
      ]);
    };

    const units: HTMLElement[][] = [];
    withAxeTree(() => {
      const groups = new Map<string, HTMLElement[]>();
      for (const el of elements) {
        const key = groupKey(el);
        if (key === null) {
          units.push([el]);
          continue;
        }
        const group = groups.get(key);
        if (group) {
          group.push(el);
        } else {
          const created = [el];
          groups.set(key, created);
          units.push(created);
        }
      }
    });

    const targetOf = (node: any) =>
      (node.target as Array<string | string[]>).flat().join(" ");

    const check = async (
      u: number,
      state: "hover" | "focus",
    ): Promise<StateContrastViolation[]> => {
      finishTransitions();
      const [representative, ...others] = units[u];
      if (!stateChangesContrastStyles(representative)) return [];
      const failing = await failingNodes([representative]);
      if (failing.length === 0) return [];

      const violations: StateContrastViolation[] = [];
      const add = (
        element: Element,
        target: string,
        node: any,
        helpUrl: string,
      ) => {
        if (failingAtRest.has(element)) return;
        const data = node.any?.[0]?.data ?? {};
        violations.push({
          state,
          target,
          fgColor: data.fgColor,
          bgColor: data.bgColor,
          contrastRatio: data.contrastRatio,
          expectedContrastRatio: data.expectedContrastRatio,
          helpUrl,
        });
      };
      for (const { node, helpUrl } of failing) {
        add(node.element, targetOf(node), node, helpUrl);
      }
      if (others.length === 0) return violations;

      // Members have the same structure: the failing node at the same
      // position fails too.
      const positions = failing.map(({ node }) =>
        node.element === representative
          ? -1
          : Array.from(representative.querySelectorAll("*")).indexOf(
              node.element,
            ),
      );
      withAxeTree(() => {
        for (const member of others) {
          const memberDescendants = Array.from(member.querySelectorAll("*"));
          failing.forEach(({ node, helpUrl }, i) => {
            const element =
              positions[i] === -1 ? member : memberDescendants[positions[i]];
            if (!element) return;
            add(element, axeGlobal.utils.getSelector(element), node, helpUrl);
          });
        }
      });
      return violations;
    };

    return {
      unitCount: units.length,
      elementCount: elements.length,
      hoverPoint(u) {
        const el = units[u][0];
        const inView = (r: DOMRect) =>
          r.top >= 0 &&
          r.left >= 0 &&
          r.bottom <= window.innerHeight &&
          r.right <= window.innerWidth;
        let rect = Array.from(el.getClientRects()).find(
          (r) => r.width > 0 && r.height > 0,
        );
        if (!rect) return null;
        if (!inView(rect)) {
          el.scrollIntoView({
            block: "center",
            inline: "center",
            behavior: "instant",
          });
          rect = Array.from(el.getClientRects()).find(
            (r) => r.width > 0 && r.height > 0,
          );
          if (!rect) return null;
        }
        const x = rect.left + rect.width / 2;
        const y = rect.top + rect.height / 2;
        const hit = document.elementFromPoint(x, y);
        // Real hover only reaches the element if it is on top at that point.
        return hit && el.contains(hit) ? { x, y } : null;
      },
      check,
      async focusAndCheck(u) {
        const el = units[u][0];
        // `focusVisible` makes `:focus-visible` match even when the last
        // input was a pointer click; `preventScroll` because axe does not
        // need the element in view.
        el.focus({ preventScroll: true, focusVisible: true } as FocusOptions);
        if (document.activeElement !== el) return [];
        return check(u, "focus");
      },
    };
  }, exclude);
}

/**
 * Check the current page for text contrast that fails only when an element
 * is hovered or focused, and assert the findings (softly) against the
 * `focus-states` baseline: the in-code `baseline` option when given,
 * otherwise the on-disk baseline file. A clean page with no baseline file
 * passes without writing one.
 *
 * `checkAccessibility()` runs this check automatically unless
 * `focusStates: false`; call it directly to run it on its own.
 *
 * @param page The Page fixture from the test.
 * @param testInfo The testInfo object from the test.
 * @param options Exclusions and an optional in-code baseline.
 */
export async function checkFocusStateContrast(
  page: Page,
  testInfo: TestInfo,
  options: FocusStateContrastOptions = {},
): Promise<void> {
  const findings = await collectFocusStateContrastFindings(page, options);
  await assertCheckFindings(
    testInfo,
    "focus-states",
    CHECK_LABELS["focus-states"],
    findings,
    options.baseline,
  );
}
