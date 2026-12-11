import { test, expect, type Page } from "@playwright/test";
import {
  checkKeyboardTraps,
  collectKeyboardTrapFindings,
  type KeyboardTrapOptions,
} from "@lullabot/playwright-testing";
// Internal walk (not public API), as in keyboard-walk.spec.ts.
import { walkFocus } from "../../lib/internal/keyboard-walk.js";
import { load } from "./fixtures";

/** Findings and warnings for the page as it stands. */
async function inspect(page: Page, options: KeyboardTrapOptions = {}) {
  const warnings: string[] = [];
  const findings = await collectKeyboardTrapFindings(page, {
    ...options,
    onWarning: (message) => warnings.push(message),
  });
  return { findings, warnings };
}

const links = (n: number) =>
  Array.from(
    { length: n },
    (_, i) => `<a href="/in-${i}">Inside ${i}</a>`,
  ).join(" ");

// Content that keeps Tab inside the frame: every Tab is cancelled.
const trapping = `${links(2)}<script>document.addEventListener("keydown", (e) => { if (e.key === "Tab") e.preventDefault(); });</script>`;

const srcdoc = (html: string) =>
  html.replace(/&/g, "&amp;").replace(/"/g, "&quot;");

const around = (iframe: string) => `
  <a href="/before" id="before">Before</a>
  ${iframe}
  <a href="/after" id="after">After</a>`;

/** Load the page and wait for every iframe's content. */
async function loadWithFrames(page: Page, html: string) {
  await load(page, html);
  await page.waitForFunction(() =>
    Array.from(document.querySelectorAll("iframe")).every(
      (f) => f.contentDocument?.readyState === "complete",
    ),
  );
}

test("an iframe containing two links: no finding, no warning", async ({
  page,
}) => {
  await loadWithFrames(
    page,
    around(`<iframe title="Embed" srcdoc="${srcdoc(links(2))}"></iframe>`),
  );
  expect(await inspect(page)).toEqual({ findings: [], warnings: [] });
});

test("embeds with several controls, no focusable content, or tabindex=-1: no finding, no warning", async ({
  page,
}) => {
  const player = `<button>Play</button><button>Mute</button><input type="range" aria-label="Volume"><a href="/watch">Watch on site</a>`;
  await loadWithFrames(
    page,
    around(`
      <iframe title="Video" srcdoc="${srcdoc(player)}"></iframe>
      <iframe title="Text only" srcdoc="${srcdoc("<p>No controls here.</p>")}"></iframe>
      <iframe title="Hidden from Tab" id="skipped" tabindex="-1" srcdoc="${srcdoc(links(2))}"></iframe>`),
  );

  expect(await inspect(page)).toEqual({ findings: [], warnings: [] });
  const forward = await walkFocus(page, "forward");
  expect(forward.endReason).toBe("left-document");
  expect(forward.stops.map((s) => s.selector)).not.toContain("#skipped");
  expect(forward.stops.map((s) => s.selector)).toContain("#after");
});

test("an iframe that keeps focus: one warning, no finding, and the walk continues past it", async ({
  page,
}, testInfo) => {
  await loadWithFrames(
    page,
    around(
      `<iframe title="Widget" id="widget" srcdoc="${srcdoc(trapping)}"></iframe>`,
    ),
  );

  await checkKeyboardTraps(page, testInfo);

  const warnings = testInfo.annotations.filter(
    (a) => a.type === "Accessibility warning",
  );
  // One per iframe per check call, not per direction.
  expect(warnings).toHaveLength(1);
  expect(warnings[0].description).toMatch(
    /^Keyboard trap check: focus stayed inside the iframe #widget \(src: srcdoc\) for 50 Tab presses/,
  );
  expect(testInfo.annotations).toContainEqual({
    type: "Accessibility",
    description: "Keyboard trap check: no findings; no baseline file required",
  });

  for (const direction of ["forward", "backward"] as const) {
    const walk = await walkFocus(page, direction);
    expect(walk.endReason).toBe("left-document");
    expect(walk.stops.map((s) => s.selector)).toEqual(
      direction === "forward"
        ? ["#before", "#widget", "#after"]
        : ["#after", "#widget", "#before"],
    );
    expect(walk.stuckIframes).toEqual([{ selector: "#widget", src: "srcdoc" }]);
  }
});

for (const [name, options] of [
  ["keyboardTrapIframeExclude", { keyboardTrapIframeExclude: [".embed"] }],
  ["exclude", { exclude: [".embed"] }],
] as const) {
  test(`an excluded trapping iframe (${name}): no finding, no warning`, async ({
    page,
  }) => {
    await loadWithFrames(
      page,
      around(
        `<iframe title="Widget" class="embed" srcdoc="${srcdoc(trapping)}"></iframe>`,
      ),
    );
    expect(await inspect(page, options)).toEqual({
      findings: [],
      warnings: [],
    });
  });
}

test("cross-origin iframes: links pass, a trap warns", async ({ page }) => {
  await page.route("https://embed.test/**", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<!doctype html><html lang="en"><head><title>Embed</title></head><body>${
        route.request().url().endsWith("/trap") ? trapping : links(2)
      }</body></html>`,
    }),
  );
  await page.route("https://example.test/", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<!doctype html><html lang="en"><head><title>Fixture</title></head><body>
        <a href="/before">Before</a>
        <iframe title="Links" id="links" src="https://embed.test/links"></iframe>
        <a href="/middle">Middle</a>
        <iframe title="Trap" id="trap" src="https://embed.test/trap"></iframe>
        <a href="/after">After</a></body></html>`,
    }),
  );
  await page.goto("https://example.test/");
  await page.frameLocator("#trap").locator("a").first().waitFor();
  await page.frameLocator("#links").locator("a").first().waitFor();

  const { findings, warnings } = await inspect(page);

  expect(findings).toEqual([]);
  expect(warnings).toEqual([
    expect.stringMatching(
      /^focus stayed inside the iframe #trap \(src: https:\/\/embed\.test\/trap\)/,
    ),
  ]);
});
