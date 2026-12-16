import { test, expect, type Page } from "@playwright/test";
// Internal walk (not public API), as in check-findings.spec.ts.
import { walkFocus, type FocusWalk } from "../../lib/internal/keyboard-walk.js";
import { analyzeWalk } from "../../lib/internal/keyboard-trap-analysis.js";
import { load } from "./fixtures";

const selectors = (walk: FocusWalk) => walk.stops.map((s) => s.selector);

/**
 * Nothing focused, no leftover elements, window scroll as before, and no
 * modifier key left held down by the walk.
 */
async function expectNeutral(page: Page, bodyChildren: number, y: number) {
  await page.evaluate(() =>
    window.addEventListener(
      "keydown",
      (e) => ((window as any).modifiers = e.shiftKey || e.altKey),
      { once: true },
    ),
  );
  await page.keyboard.press("x");
  expect(await page.evaluate(() => (window as any).modifiers)).toBe(false);
  expect(
    await page.evaluate(() => ({
      active: document.activeElement?.tagName,
      children: document.body.children.length,
      y: Math.round(window.scrollY),
    })),
  ).toEqual({ active: "BODY", children: bodyChildren, y });
}

// Tall spacers make focus scroll the page, so restoring scroll is tested.
const simplePage = `<header><a href="/home" id="home">Home</a></header>
  <main>
    <button id="save">Save</button>
    <div style="height: 1500px"></div>
    <input id="name" aria-label="Name">
    <div tabindex="0" id="card">Card</div>
    <span tabindex="-1" id="not-a-stop">Not a stop</span>
    <button tabindex="2" id="first">First by tabindex</button>
    <div id="host"></div>
    <select id="pick" aria-label="Pick"><option>One</option></select>
    <div style="height: 1500px"></div>
    <a href="/more" id="more">More</a>
  </main>
  <script>
    document.getElementById("host").attachShadow({ mode: "open" }).innerHTML =
      '<button id="inner-1">One</button><button id="inner-2">Two</button>';
  </script>`;

const forwardOrder = [
  "#first",
  "#home",
  "#save",
  "#name",
  "#card",
  "#host #inner-1",
  "#host #inner-2",
  "#pick",
  "#more",
];

for (const batchSize of [undefined, 1]) {
  test(`walks the same order forward and in reverse (batchSize ${batchSize ?? "default"})`, async ({
    page,
  }) => {
    await load(page, simplePage);
    // Leave Chromium's focus navigation starting point mid-page: a walk
    // that only blurred would start after #card.
    await page.evaluate(() => {
      const card = document.getElementById("card")!;
      card.focus();
      card.blur();
      window.scrollTo(0, 300);
    });
    const bodyChildren = await page.evaluate(
      () => document.body.children.length,
    );

    const forward = await walkFocus(page, "forward", { batchSize });
    expect(selectors(forward)).toEqual(forwardOrder);
    expect(forward.endReason).toBe("left-document");
    expect(forward.stops.map((s) => s.isIframe)).not.toContain(true);
    // Ids follow first visit; the shadow buttons are tabbable candidates.
    expect(forward.stops.map((s) => s.id)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    expect(forward.stops.every((s) => s.tabbableIndex >= 0)).toBe(true);
    await expectNeutral(page, bodyChildren, 300);

    const backward = await walkFocus(page, "backward", { batchSize });
    expect(selectors(backward)).toEqual([...forwardOrder].reverse());
    expect(backward.endReason).toBe("left-document");
    await expectNeutral(page, bodyChildren, 300);
  });
}

test("a composite widget with a roving tabindex is one stop", async ({
  page,
}) => {
  await load(
    page,
    `<a href="/before" id="before">Before</a>
     <div role="toolbar" aria-label="Format" id="toolbar">
       <button tabindex="0" id="bold">Bold</button>
       <button tabindex="-1" id="italic">Italic</button>
       <button tabindex="-1" id="underline">Underline</button>
     </div>
     <fieldset><legend>Size</legend>
       <label><input type="radio" name="size" id="small"> Small</label>
       <label><input type="radio" name="size" id="medium" checked> Medium</label>
       <label><input type="radio" name="size" id="large"> Large</label>
     </fieldset>
     <a href="/after" id="after">After</a>`,
  );

  const forward = await walkFocus(page, "forward");
  expect(selectors(forward)).toEqual(["#before", "#bold", "#medium", "#after"]);
  const backward = await walkFocus(page, "backward");
  expect(selectors(backward)).toEqual([
    "#after",
    "#medium",
    "#bold",
    "#before",
  ]);
});

test("stops early, without using up the budget, when a key handler keeps focus in place", async ({
  page,
}) => {
  await load(
    page,
    `<a href="/a" id="a">A</a>
     <button id="trap">Trap</button>
     <a href="/b" id="b">B</a>
     <script>
       document.getElementById("trap").addEventListener("keydown", (event) => {
         if (event.key === "Tab") event.preventDefault();
       });
     </script>`,
  );
  const bodyChildren = await page.evaluate(() => document.body.children.length);

  const walk = await walkFocus(page, "forward");

  expect(walk.endReason).toBe("budget-exhausted");
  expect(selectors(walk)).toEqual(["#a", "#trap"]);
  // The trail settles (see trailSettled()) well before the budget runs out,
  // and it is still long enough for analyzeWalk() to call it a trap.
  expect(walk.presses).toBeLessThan(walk.budget);
  expect(analyzeWalk(walk)).toEqual({
    kind: "trap",
    ids: [walk.stops[1].id],
  });
  await expectNeutral(page, bodyChildren, 0);
});

test("selectors: false leaves stop selectors out", async ({ page }) => {
  await load(page, `<a href="/a" id="a">A</a> <button id="b">B</button>`);

  const walk = await walkFocus(page, "forward", { selectors: false });

  expect(walk.endReason).toBe("left-document");
  expect(walk.stops).toEqual([
    { id: 0, selector: undefined, isIframe: false, tabbableIndex: 0 },
    { id: 1, selector: undefined, isIframe: false, tabbableIndex: 1 },
  ]);
});
