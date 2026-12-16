import { test, expect, type Page } from "@playwright/test";
import {
  checkFocusStateContrast,
  collectFocusStateContrastFindings,
} from "@lullabot/playwright-testing";
// Internal helper (not public API), as in check-findings.spec.ts.
import { ensureAxe } from "../../lib/internal/a11y-check-findings.js";
import { load } from "./fixtures";

// Black on white passes at rest; #bbb on white (about 1.9:1) fails.
const styles = `<style>
  body { background: #fff; color: #000; }
  a, button { color: #000; background: #fff; border: 1px solid #000; }
  #hover-link:hover { color: #bbb; }
  #focus-button:focus { color: #bbb; outline: none; }
  #focus-visible-link:focus-visible { color: #bbb; outline: none; }
  #rest-fail, #rest-fail:hover, #rest-fail:focus { color: #bbb; }
  /* Only an ancestor's background changes on hover. */
  #parent-hover { background: transparent; }
  li.hover-parent:hover { background: #555; }
</style>`;

const rulesAndTargets = (
  findings: Awaited<ReturnType<typeof collectFocusStateContrastFindings>>,
) => findings.map((f) => [f.rule, ...f.targets]);

test("checkFocusStateContrast passes a clean page without a baseline file", async ({
  page,
}, testInfo) => {
  await load(page, `${styles}<a href="/ok">Fine</a><button>Fine</button>`);

  await checkFocusStateContrast(page, testInfo);

  expect(testInfo.annotations).toContainEqual({
    type: "Accessibility",
    description: "Focus states check: no findings; no baseline file required",
  });
});

test("reports state-specific contrast failures only", async ({ page }) => {
  await load(
    page,
    `${styles}<main>
       <a id="hover-link" href="/a">Hover fails</a>
       <button id="focus-button">Focus fails</button>
       <a id="focus-visible-link" href="/b">Focus-visible fails</a>
       <a id="rest-fail" href="/c">Fails at rest</a>
       <ul><li class="hover-parent"><a id="parent-hover" href="/d">Parent hover fails</a></li></ul>
       <a id="clean" href="/e">Passes everywhere</a>
       <input id="clean-input" value="Passes">
     </main>`,
  );

  const findings = await collectFocusStateContrastFindings(page);

  expect(rulesAndTargets(findings)).toEqual([
    ["hover-state-color-contrast", "#hover-link"],
    ["hover-state-color-contrast", "#parent-hover"],
    ["focus-state-color-contrast", "#focus-button"],
    ["focus-state-color-contrast", "#focus-visible-link"],
  ]);
  expect(findings[0].description).toMatch(/when hovered/);
  expect(findings[2].description).toMatch(/when focused/);
});

test("sees state styles on descendants, ancestors and behind transitions", async ({
  page,
}) => {
  await load(
    page,
    `${styles}<style>
       a { transition: color 1s, background-color 1s; }
       #slow:hover { color: #bbb; }
       #inner:focus span { color: #bbb; }
       nav:hover a { color: #bbb; }
     </style>
     <main>
       <a id="slow" href="/a">Slow hover</a>
       <a id="inner" href="/b"><span>Descendant on focus</span></a>
     </main>
     <nav><a id="nav-1" href="/c">One</a> <a id="nav-2" href="/d">Two</a></nav>`,
  );

  const findings = await collectFocusStateContrastFindings(page);

  expect(rulesAndTargets(findings)).toEqual([
    ["hover-state-color-contrast", "#slow"],
    ["hover-state-color-contrast", "#nav-1"],
    ["hover-state-color-contrast", "#nav-2"],
    ["focus-state-color-contrast", "span"],
  ]);
});

test(":focus-visible applies even after a mouse click", async ({ page }) => {
  await load(
    page,
    `${styles}<button id="clicked">Click me</button>
     <a id="focus-visible-link" href="/b">Focus-visible fails</a>`,
  );
  // A pointer click makes later programmatic focus skip :focus-visible
  // unless the check asks for it explicitly.
  await page.locator("#clicked").click();

  const findings = await collectFocusStateContrastFindings(page);

  expect(rulesAndTargets(findings)).toEqual([
    ["focus-state-color-contrast", "#focus-visible-link"],
  ]);
});

test("skips excluded, disabled, hidden, inert and unfocusable elements", async ({
  page,
}) => {
  const failBoth = `<style>.x:hover, .x:focus { color: #bbb !important; }</style>`;
  await load(
    page,
    `${styles}${failBoth}<main>
       <div class="skip"><a class="x" href="/1">Excluded</a></div>
       <button class="x" disabled>Disabled</button>
       <a class="x" href="/2" style="display:none">Hidden</a>
       <div aria-hidden="true"><a class="x" href="/3" tabindex="-1">ARIA hidden</a></div>
       <div inert><a class="x" href="/4">Inert</a></div>
       <a class="x" href="/5" tabindex="-1">Not in tab order</a>
       <span class="x" tabindex="-1">Not in tab order</span>
       <input class="x" type="hidden" value="Hidden input">
       <a class="x" id="kept" href="/6">Kept</a>
     </main>`,
  );

  const findings = await collectFocusStateContrastFindings(page, {
    exclude: [".skip"],
  });

  expect(rulesAndTargets(findings)).toEqual([
    ["hover-state-color-contrast", "#kept"],
    ["focus-state-color-contrast", "#kept"],
  ]);
});

test("leaves the page neutral afterwards", async ({ page }) => {
  await load(
    page,
    `${styles}<div style="height:3000px"><a id="hover-link" href="/a">Top</a></div>
     <button id="focus-button">Bottom</button>`,
  );
  await page.locator("#focus-button").focus();
  await page.evaluate(() => window.scrollTo(0, 0));

  await collectFocusStateContrastFindings(page);

  expect(
    await page.evaluate(() => ({
      hovered: document.querySelectorAll("a:hover, button:hover").length,
      active: document.activeElement === document.body,
      scrollY: window.scrollY,
      shield: document.querySelector("[data-playwright-testing-hover-shield]"),
    })),
  ).toEqual({ hovered: 0, active: true, scrollY: 0, shield: null });
});

test("hovers below-the-fold elements on pages with smooth scrolling", async ({
  page,
}) => {
  // Smooth scrolling animates scrollIntoView() and scrollTo(), so the check
  // must scroll instantly to hover the link and to restore the position.
  await load(
    page,
    `${styles}<style>html { scroll-behavior: smooth; }</style>
     <div style="height:3000px"></div><a id="hover-link" href="/a">Bottom</a>`,
  );

  const findings = await collectFocusStateContrastFindings(page);

  expect(rulesAndTargets(findings)).toEqual([
    ["hover-state-color-contrast", "#hover-link"],
  ]);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});

test("restores the scroll position of inner scroll containers", async ({
  page,
}) => {
  await load(
    page,
    `${styles}<div id="scroller" style="height: 100px; overflow: auto">
       <div style="height: 2000px"></div>
       <a id="hover-link" href="/a">Deep inside</a>
     </div>`,
  );

  const findings = await collectFocusStateContrastFindings(page);

  expect(rulesAndTargets(findings)).toEqual([
    ["hover-state-color-contrast", "#hover-link"],
  ]);
  expect(await page.locator("#scroller").evaluate((el) => el.scrollTop)).toBe(
    0,
  );
});

test("hovers an element a scroll container has clipped out of sight", async ({
  page,
}) => {
  // The link is inside the window but scrolled above the container's
  // visible area, so only scrolling the container brings it under the
  // pointer.
  await load(
    page,
    `${styles}<div style="height: 400px"></div>
     <div id="scroller" style="height: 100px; overflow: auto">
       <div style="height: 50px"></div>
       <a id="hover-link" href="/a">Clipped</a>
       <div style="height: 1000px"></div>
     </div>`,
  );
  await page.locator("#scroller").evaluate((el) => (el.scrollTop = 200));

  const findings = await collectFocusStateContrastFindings(page);

  expect(rulesAndTargets(findings)).toEqual([
    ["hover-state-color-contrast", "#hover-link"],
  ]);
  expect(await page.locator("#scroller").evaluate((el) => el.scrollTop)).toBe(
    200,
  );
});

test("does not report an excluded descendant of a checked element", async ({
  page,
}) => {
  await load(
    page,
    `${styles}<style>#wrap:focus .note { color: #bbb; }</style>
     <a id="wrap" href="/w">Read <span class="note">(external)</span></a>`,
  );

  expect(
    await collectFocusStateContrastFindings(page, { exclude: [".note"] }),
  ).toEqual([]);
});

test.describe("grouping identical elements", () => {
  // Counts axe runs made by the check (axe is injected first so the check
  // reuses this instance).
  async function countAxeRuns(page: Page): Promise<() => Promise<number>> {
    await ensureAxe(page);
    await page.evaluate(() => {
      const axe = (window as any).axe;
      const run = axe.run.bind(axe);
      (window as any).__axeRuns = 0;
      axe.run = (...args: unknown[]) => {
        (window as any).__axeRuns++;
        return run(...args);
      };
    });
    return () => page.evaluate(() => (window as any).__axeRuns as number);
  }

  test("reports every member of a group while running axe once per state", async ({
    page,
  }) => {
    const links = Array.from(
      { length: 300 },
      (_, i) => `<li><a class="menu-link" href="/p${i}">Item ${i}</a></li>`,
    ).join("");
    await load(
      page,
      `${styles}<style>.menu-link:hover { color: #bbb; }</style>
       <nav><ul class="menu">${links}</ul></nav>`,
    );
    const axeRuns = await countAxeRuns(page);

    const findings = await collectFocusStateContrastFindings(page);

    expect(findings).toHaveLength(300);
    expect(new Set(findings.map((f) => f.rule))).toEqual(
      new Set(["hover-state-color-contrast"]),
    );
    expect(new Set(findings.map((f) => f.targets[0])).size).toBe(300);
    expect(findings[299].targets).toEqual(['a[href="/p299"]']);
    // One resting run plus one hover run; focus changes no colour.
    expect(await axeRuns()).toBe(2);
  });

  // No ids here: an id would split the groups on its own.
  test("splits groups by background, inline style, stacking and structure", async ({
    page,
  }) => {
    // #767676 passes on white (4.54:1) but fails on #eee; #888 fails for
    // normal text (3.54:1) but passes for large text (3:1 needed).
    await load(
      page,
      `${styles}<style>
         .m { background: transparent; }
         .m:hover { color: #767676; }
         .n:hover { color: #888; }
         li:last-child > .s:hover { color: #bbb; }
         /* A sibling painted behind the link, not an ancestor. */
         .backed, .backed > a { position: relative; }
         .backdrop { position: absolute; inset: 0; background: #eee; }
       </style>
       <ul>
         <li><a class="m" href="/1">On white</a></li>
         <li><a class="m" href="/2">On white</a></li>
         <li style="background: #eee"><a class="m" href="/3">On grey</a></li>
         <li class="backed"><span class="backdrop"></span><a class="m" href="/4">Over a backdrop</a></li>
       </ul>
       <ul>
         <li><a class="n" href="/5">Normal</a></li>
         <li><a class="n" href="/6" style="font-size: 24px">Large</a></li>
         <li><a class="n" href="/7">Normal</a></li>
       </ul>
       <ul>
         <li><a class="s" href="/8">First</a></li>
         <li><a class="s" href="/9">Last</a></li>
       </ul>`,
    );

    const findings = await collectFocusStateContrastFindings(page);

    expect(rulesAndTargets(findings)).toEqual([
      ["hover-state-color-contrast", 'a[href="/3"]'],
      ["hover-state-color-contrast", 'a[href="/4"]'],
      ["hover-state-color-contrast", 'a[href="/5"]'],
      ["hover-state-color-contrast", 'a[href="/7"]'],
      ["hover-state-color-contrast", 'a[href="/9"]'],
    ]);
  });

  test("does not treat a modern colour syntax as an opaque background", async ({
    page,
  }) => {
    // #767676 passes on black (4.6:1) and white (4.54:1); #999 passes on
    // black but fails on white. The transparent oklch() tint must not hide
    // the different backgrounds behind it from grouping.
    await load(
      page,
      `${styles}<style>
         .o { background: transparent; border: none; color: #767676; }
         .o:hover { color: #999; }
         .tint { background: oklch(1 0 0 / 0); margin: 0; }
       </style>
       <div style="background: #000"><p class="tint"><a class="o" href="/dark">On dark</a></p></div>
       <div style="background: #fff"><p class="tint"><a class="o" href="/light">On light</a></p></div>`,
    );

    const findings = await collectFocusStateContrastFindings(page);

    expect(rulesAndTargets(findings)).toEqual([
      ["hover-state-color-contrast", 'a[href$="light"]'],
    ]);
  });

  test("members failing at rest get no state findings", async ({ page }) => {
    await load(
      page,
      `${styles}<style>
         .r:hover { color: #bbb; }
         .faint { color: #bbb; }
       </style>
       <p><a class="r" href="/1">Passes at rest</a></p>
       <p><a class="r faint" href="/2">Fails at rest</a></p>
       <p><a class="r" href="/3">Passes at rest</a></p>`,
    );

    const findings = await collectFocusStateContrastFindings(page);

    expect(rulesAndTargets(findings)).toEqual([
      ["hover-state-color-contrast", 'a[href="/1"]'],
      ["hover-state-color-contrast", 'a[href="/3"]'],
    ]);
  });

  // A cross-origin <link> stylesheet hides its rules; the check fetches it
  // again. Playwright-fulfilled responses always pass CORS, so the
  // unreadable case aborts that fetch instead.
  for (const readable of [true, false]) {
    test(`cross-origin stylesheet, ${readable ? "fetchable" : "unreadable"}`, async ({
      page,
    }) => {
      await page.route("https://cdn.test/menu.css", (route) =>
        !readable && route.request().resourceType() === "fetch"
          ? route.abort()
          : route.fulfill({
              contentType: "text/css",
              body: ".c:hover { color: #bbb; }",
            }),
      );
      await page.route("https://example.test/", (route) =>
        route.fulfill({
          contentType: "text/html",
          body: `<!doctype html><html lang="en"><head><title>Fixture</title>
            <link rel="stylesheet" href="https://cdn.test/menu.css"></head>
            <body><a class="c" href="/1">One</a> <a class="c" href="/2">Two</a>
            <a class="c" href="/3">Three</a></body></html>`,
        }),
      );
      await page.goto("https://example.test/");
      const axeRuns = await countAxeRuns(page);

      const findings = await collectFocusStateContrastFindings(page);

      expect(findings).toHaveLength(3);
      // Readable rules allow grouping; otherwise each link is checked alone.
      expect(await axeRuns()).toBe(readable ? 2 : 4);
    });
  }
});
