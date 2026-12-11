/**
 * Open modal dialog detection and the Escape check for the keyboard trap
 * check.
 *
 * @internal Not re-exported from the package entry point.
 */
import type { JSHandle, Page } from "@playwright/test";

/** How long to wait for a dialog to close after Escape (closing animations). */
export const ESCAPE_WAIT_MS = 500;

/**
 * The open modal dialog, or null. Self-contained: run it in the page with
 * `page.evaluateHandle(findOpenModal)`.
 *
 * A modal is a native `<dialog>` shown with `showModal()` (`:modal`), or a
 * visible element with `aria-modal="true"` and role `dialog` or
 * `alertdialog`. Drupal's modal dialogs are the latter: Drupal's jQuery UI
 * dialog override (core/misc/dialog/dialog.jquery-ui.js, `_createWrapper`)
 * sets `role="dialog"` and `aria-modal="true"` on `.ui-dialog` when
 * `modal` is set. jQuery UI dialogs without that attribute (older Drupal,
 * other sites) count as modal while a jQuery UI overlay
 * (`.ui-widget-overlay`, added only for modal dialogs) is visible.
 *
 * Only one modal is assumed open. If several match, the last visible one in
 * document order is taken as the topmost (the order native modals were
 * opened in, which decides the real top layer, is not visible in the DOM).
 */
export function findOpenModal(): Element | null {
  const isRendered = (el: Element) =>
    Array.from(el.getClientRects()).some((r) => r.width > 0 && r.height > 0) &&
    getComputedStyle(el).visibility === "visible";

  const modals: Element[] = [];
  try {
    modals.push(...Array.from(document.querySelectorAll("dialog:modal")));
  } catch {
    // `:modal` unsupported: no native modal dialogs to consider.
  }
  for (const el of Array.from(
    document.querySelectorAll('[aria-modal="true"]'),
  )) {
    const role = el.getAttribute("role");
    if (
      (role === "dialog" ||
        role === "alertdialog" ||
        el.tagName === "DIALOG") &&
      isRendered(el)
    ) {
      modals.push(el);
    }
  }
  if (
    Array.from(document.querySelectorAll(".ui-widget-overlay")).some(isRendered)
  ) {
    modals.push(
      ...Array.from(document.querySelectorAll(".ui-dialog")).filter(isRendered),
    );
  }

  modals.sort((a, b) =>
    a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1,
  );
  return modals[modals.length - 1] ?? null;
}

/** Outcome of `pressEscapeIn()`. */
export type EscapeOutcome = "released" | "kept" | "untestable";

/**
 * Focus inside `dialog`, press Escape and report whether that released
 * keyboard focus: within `ESCAPE_WAIT_MS` the dialog is closed, removed or
 * hidden, or focus is no longer inside it. `untestable` when nothing inside
 * the dialog (nor the dialog itself) can take focus. A dialog that is
 * already closed counts as released.
 *
 * The element focused first is the first focusable control that is not a
 * text field (Escape can mean "clear" or "close the list" in those), or
 * failing that any focusable control, or the dialog itself.
 *
 * Side effect: a dialog that closes on Escape is left closed.
 */
export async function pressEscapeIn(
  page: Page,
  dialog: JSHandle<Element | null>,
): Promise<EscapeOutcome> {
  const isReleased = (d: Element | null) => {
    if (!d || !d.isConnected) return true;
    if (d instanceof HTMLDialogElement && !d.open) return true;
    const rendered =
      Array.from(d.getClientRects()).some((r) => r.width > 0 && r.height > 0) &&
      getComputedStyle(d).visibility === "visible";
    return !rendered || !d.contains(document.activeElement);
  };

  const state = await dialog.evaluate((d) => {
    if (!d || !d.isConnected) return "closed";
    if (d instanceof HTMLDialogElement && !d.open) return "closed";
    const rendered = (el: Element) =>
      Array.from(el.getClientRects()).some(
        (r) => r.width > 0 && r.height > 0,
      ) && getComputedStyle(el).visibility === "visible";
    if (!rendered(d)) return "closed";
    const focusable = Array.from(
      d.querySelectorAll<HTMLElement>(
        "a[href], button, input, select, textarea, summary, [tabindex], [contenteditable]",
      ),
    ).filter(
      (el) =>
        el.tabIndex >= 0 &&
        !el.matches(":disabled") &&
        !(el instanceof HTMLInputElement && el.type === "hidden") &&
        rendered(el),
    );
    const isTextField = (el: HTMLElement) =>
      el.matches("input, select, textarea") || el.isContentEditable;
    const candidates = [
      ...focusable.filter((el) => !isTextField(el)),
      ...focusable.filter(isTextField),
      d as HTMLElement,
    ];
    for (const el of candidates) {
      el.focus({ preventScroll: true });
      if (d.contains(document.activeElement)) return "focused";
    }
    return "unfocusable";
  });
  if (state === "closed") return "released";
  if (state === "unfocusable") return "untestable";

  await page.keyboard.press("Escape");
  try {
    await page.waitForFunction(isReleased, dialog, {
      timeout: ESCAPE_WAIT_MS,
      polling: 50,
    });
    return "released";
  } catch (error) {
    if ((error as Error).name === "TimeoutError") return "kept";
    throw error;
  }
}
