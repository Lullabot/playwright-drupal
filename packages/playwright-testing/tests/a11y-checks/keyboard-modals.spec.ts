import { test, expect, type Page } from "@playwright/test";
import { collectKeyboardTrapFindings } from "@lullabot/playwright-testing";
// Internal walk (not public API), as in keyboard-walk.spec.ts.
import { walkFocus } from "../../lib/internal/keyboard-walk.js";
import { load } from "./fixtures";

/** Findings and warnings for the page as it stands. */
async function inspect(page: Page) {
  const warnings: string[] = [];
  const findings = await collectKeyboardTrapFindings(page, {
    onWarning: (message) => warnings.push(message),
  });
  return { findings, warnings };
}

/** Nothing focused afterwards. */
const activeTag = (page: Page) =>
  page.evaluate(() => document.activeElement?.tagName);

const pageAround = (dialog: string) => `
  <a href="/before">Before</a>
  <button id="opener">Open</button>
  <main><a href="/content">Content</a><input aria-label="Search"></main>
  ${dialog}
  <a href="/after">After</a>`;

/**
 * A script dialog in the style of focus-trap libraries: Tab and Shift+Tab
 * wrap inside it, focus moving outside is pulled back in, and Escape
 * closes it (after `closeDelay` ms, to stand for a closing animation).
 */
const trappedDialog = (closeDelay: number) =>
  pageAround(`
  <div role="dialog" aria-modal="true" aria-label="Edit" id="dialog">
    <button id="first">First</button><input aria-label="Name"><button id="last">Last</button>
  </div>
  <script>
    const dialog = document.getElementById("dialog");
    const first = document.getElementById("first");
    const last = document.getElementById("last");
    let open = true;
    dialog.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        dialog.classList.add("closing");
        setTimeout(() => {
          open = false;
          dialog.hidden = true;
          document.getElementById("opener").focus();
        }, ${closeDelay});
      }
      if (event.key !== "Tab") return;
      if (!event.shiftKey && event.target === last) {
        event.preventDefault();
        first.focus();
      } else if (event.shiftKey && event.target === first) {
        event.preventDefault();
        last.focus();
      }
    });
    document.addEventListener("focusin", (event) => {
      if (open && !dialog.contains(event.target)) first.focus();
    });
    first.focus();
  </script>`);

test("native modal dialog closed by Escape: no finding", async ({ page }) => {
  await load(
    page,
    pageAround(`<dialog id="native"><p>Delete?</p><button>Yes</button><button>No</button></dialog>
      <script>document.getElementById("native").showModal();</script>`),
  );

  expect(await inspect(page)).toEqual({ findings: [], warnings: [] });
  // Documented side effect: the modal is closed afterwards.
  expect(
    await page.evaluate(() => document.querySelector("dialog")!.open),
  ).toBe(false);
  expect(await activeTag(page)).toBe("BODY");
});

test("a native modal dialog is walked with the key that reaches links, even on the first walk", async ({
  page,
}) => {
  // Each test has a new browser context, so the Tab key probe runs here
  // with the modal open. It must go inside the modal: outside it is inert,
  // so a probe there fails and WebKit falls back to plain Tab, which skips
  // links.
  await load(
    page,
    pageAround(`<dialog id="native"><a href="/terms" id="terms">Terms</a><button id="ok">OK</button></dialog>
      <script>document.getElementById("native").showModal();</script>`),
  );
  const dialog = await page.evaluateHandle(() =>
    document.getElementById("native"),
  );

  const walk = await walkFocus(page, "forward", { container: dialog });

  expect(walk.stops.map((s) => s.selector)).toEqual(["#terms", "#ok"]);
  await dialog.dispose();
});

test("aria-modal dialog that ignores Escape: one warning, no finding", async ({
  page,
}) => {
  await load(
    page,
    pageAround(`<div role="dialog" aria-modal="true" aria-label="Terms" id="terms">
      <p>Terms</p><button>Accept</button></div>`),
  );

  const { findings, warnings } = await inspect(page);

  expect(findings).toEqual([]);
  expect(warnings).toEqual([
    expect.stringMatching(
      /^the open modal dialog #terms does not close on Escape, .*This is a warning and does not fail the test\.$/,
    ),
  ]);
  expect(await activeTag(page)).toBe("BODY");
});

test("focus-trapped modal that closes on Escape: no finding", async ({
  page,
}) => {
  await load(page, trappedDialog(0));
  expect(await inspect(page)).toEqual({ findings: [], warnings: [] });
  expect(
    await page.evaluate(() => document.getElementById("dialog")!.hidden),
  ).toBe(true);
});

test("modal that closes with an animation: no finding", async ({ page }) => {
  await load(page, trappedDialog(300));
  expect(await inspect(page)).toEqual({ findings: [], warnings: [] });
});

test("a focus-trapped modal that ignores Escape: one warning, not a trap", async ({
  page,
}) => {
  await load(page, trappedDialog(0).replace('event.key === "Escape"', "false"));

  const { findings, warnings } = await inspect(page);

  expect(findings).toEqual([]);
  expect(warnings).toEqual([
    expect.stringMatching(
      /^the open modal dialog #dialog does not close on Escape/,
    ),
  ]);
});

// Reproduces the markup and behaviour of a Drupal modal (core/misc/dialog/
// dialog.jquery-ui.js on top of jQuery UI's dialog widget): the wrapper
// gets role="dialog", aria-modal="true" and tabindex="-1"; its keydown
// handler closes on Escape and wraps Tab from the last to the first
// tabbable (and back) after a zero delay (`this._delay()`); an overlay is
// added and a document focusin handler pulls focus that leaves every
// .ui-dialog back into the topmost modal; closing focuses the opener, then
// hides the wrapper.
const drupalDialog = (modal: boolean) => `
  <div class="ui-dialog ui-widget ui-widget-content ui-front${modal ? "" : " ui-dialog-off-canvas ui-dialog-position-side"}"
       role="dialog" tabindex="-1" ${modal ? 'aria-modal="true"' : ""}
       aria-describedby="${modal ? "drupal-modal" : "drupal-off-canvas"}" aria-labelledby="ui-id-1"
       style="position: fixed; top: 20px; right: 20px; background: #fff;">
    <div class="ui-dialog-titlebar ui-widget-header">
      <span id="ui-id-1" class="ui-dialog-title">Configure block</span>
      <button type="button" class="ui-button ui-dialog-titlebar-close" title="Close">Close</button>
    </div>
    <div id="${modal ? "drupal-modal" : "drupal-off-canvas"}" class="ui-dialog-content ui-widget-content">
      <form><label>Title <input name="title"></label>
        <a href="/help">Help</a></form>
    </div>
    <div class="ui-dialog-buttonpane ui-widget-content">
      <div class="ui-dialog-buttonset">
        <button type="button" class="button button--primary">Save</button>
        <button type="button" class="button">Cancel</button>
      </div>
    </div>
  </div>
  ${modal ? '<div class="ui-widget-overlay ui-front" style="position: fixed; inset: 0; opacity: 0.5;"></div>' : ""}
  <script>
    const wrapper = document.querySelector(".ui-dialog");
    const overlay = document.querySelector(".ui-widget-overlay");
    const tabbable = () =>
      Array.from(wrapper.querySelectorAll("a[href], button, input, [tabindex]"))
        .filter((el) => el.tabIndex >= 0 && el.getClientRects().length > 0);
    let open = true;
    wrapper.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !event.defaultPrevented) {
        event.preventDefault();
        open = false;
        overlay?.remove();
        document.getElementById("opener").focus();
        wrapper.style.display = "none";
        return;
      }
      if (event.key !== "Tab" || event.defaultPrevented) return;
      const list = tabbable();
      if (!list.length) return;
      const first = list[0];
      const last = list[list.length - 1];
      if ((event.target === last || event.target === wrapper) && !event.shiftKey) {
        setTimeout(() => first.focus());
        event.preventDefault();
      } else if ((event.target === first || event.target === wrapper) && event.shiftKey) {
        setTimeout(() => last.focus());
        event.preventDefault();
      }
    });
    ${
      modal
        ? `document.addEventListener("focusin", (event) => {
      if (open && !event.target.closest(".ui-dialog")) tabbable()[0].focus();
    });
    tabbable()[0].focus();`
        : ""
    }
  </script>`;

test("Drupal modal dialog: no finding", async ({ page }) => {
  await load(page, pageAround(drupalDialog(true)));

  expect(await inspect(page)).toEqual({ findings: [], warnings: [] });
  expect(
    await page.evaluate(
      () => (document.querySelector(".ui-dialog") as HTMLElement).style.display,
    ),
  ).toBe("none");
});

test("Drupal off-canvas dialog (non-modal, Tab wraps, Escape closes): no finding", async ({
  page,
}) => {
  await load(page, pageAround(drupalDialog(false)));

  expect(await inspect(page)).toEqual({ findings: [], warnings: [] });
});

test("non-modal dialog that keeps focus and ignores Escape: one warning, not a trap", async ({
  page,
}) => {
  await load(
    page,
    pageAround(drupalDialog(false)).replace(
      'event.key === "Escape" && !event.defaultPrevented',
      "false",
    ),
  );

  const { findings, warnings } = await inspect(page);

  expect(findings).toEqual([]);
  // Tab and Shift+Tab are both held in the same dialog: one warning.
  expect(warnings).toEqual([
    expect.stringMatching(
      /^the dialog that keeps focus inside \.ui-dialog does not close on Escape/,
    ),
  ]);
});
