import { test, expect, type Page } from "@playwright/test";
import {
  checkKeyboardTraps,
  collectKeyboardTrapFindings,
} from "@lullabot/playwright-testing";
import { load } from "./fixtures";

/** Findings and warnings for the page as it stands. */
async function inspect(page: Page) {
  const warnings: string[] = [];
  const findings = await collectKeyboardTrapFindings(page, {
    onWarning: (message) => warnings.push(message),
  });
  return { findings, warnings };
}

// Pages keyboard users can work through: none may produce a finding or a
// warning in any browser.
const mustNotFlag: Record<string, string> = {
  "roving tabindex toolbar and radio group": `
    <a href="/before">Before</a>
    <div role="toolbar" aria-label="Format">
      <button tabindex="0">Bold</button>
      <button tabindex="-1">Italic</button>
      <button tabindex="-1">Underline</button>
    </div>
    <fieldset><legend>Size</legend>
      <label><input type="radio" name="size"> Small</label>
      <label><input type="radio" name="size" checked> Medium</label>
      <label><input type="radio" name="size"> Large</label>
    </fieldset>
    <a href="/after">After</a>`,

  "aria-activedescendant listbox": `
    <a href="/before">Before</a>
    <div role="listbox" tabindex="0" aria-label="Fruit" aria-activedescendant="apple">
      <div role="option" id="apple" aria-selected="true">Apple</div>
      <div role="option" id="pear">Pear</div>
    </div>
    <a href="/after">After</a>`,

  "open popover and non-modal dialog": `
    <a href="/before">Before</a>
    <button popovertarget="menu">Menu</button>
    <div popover id="menu"><a href="/one">One</a> <a href="/two">Two</a></div>
    <dialog open><p>Saved.</p><button>Dismiss</button></dialog>
    <a href="/after">After</a>
    <script>document.getElementById("menu").showPopover();</script>`,

  "visually hidden skip link": `
    <style>
      .visually-hidden { position: absolute !important; overflow: hidden;
        clip: rect(1px, 1px, 1px, 1px); width: 1px; height: 1px; }
      .visually-hidden.focusable:focus { position: static !important;
        overflow: visible; clip: auto; width: auto; height: auto; }
    </style>
    <a href="#main" class="visually-hidden focusable">Skip to main content</a>
    <nav><a href="/home">Home</a></nav>
    <main id="main" tabindex="-1"><a href="/content">Content</a></main>`,

  "closed details with links": `
    <a href="/before">Before</a>
    <details><summary>More</summary><a href="/hidden">Hidden link</a></details>
    <a href="/after">After</a>`,

  "elements that appear only on focus": `
    <style>
      .menu .sub { display: none; }
      .menu:focus-within .sub { display: block; }
      .contextual button { opacity: 0; }
      .contextual:focus-within button { opacity: 1; }
    </style>
    <ul class="menu"><li><a href="/parent">Parent</a>
      <ul class="sub"><li><a href="/child">Child</a></li></ul></li></ul>
    <div class="contextual"><button>Edit block</button><a href="/block">Block</a></div>
    <a href="/after">After</a>`,

  "positive tabindex": `
    <a href="/a">A</a>
    <button tabindex="2">Second</button>
    <button tabindex="1">First</button>
    <input aria-label="Name">
    <a href="/b">B</a>`,

  "focus handler that opens a submenu": `
    <nav id="nav"><a href="/products" id="products">Products</a>
      <ul id="submenu" hidden><li><a href="/a">A</a></li><li><a href="/b">B</a></li></ul>
    </nav>
    <a href="/after">After</a>
    <script>
      const nav = document.getElementById("nav");
      const submenu = document.getElementById("submenu");
      document.getElementById("products").addEventListener("focus", () => {
        submenu.hidden = false;
      });
      nav.addEventListener("focusout", (event) => {
        if (!nav.contains(event.relatedTarget)) submenu.hidden = true;
      });
    </script>`,
};

for (const [name, html] of Object.entries(mustNotFlag)) {
  test(`does not flag: ${name}`, async ({ page }) => {
    await load(page, html);
    expect(await inspect(page)).toEqual({ findings: [], warnings: [] });
  });
}

const blockTab = (id: string, shift: boolean | "any", focus?: string) => `
  <script>
    document.getElementById("${id}").addEventListener("keydown", (event) => {
      if (event.key !== "Tab") return;
      if (${shift === "any" ? "false" : shift ? "!event.shiftKey" : "event.shiftKey"}) return;
      event.preventDefault();
      ${focus ? `document.getElementById("${focus}").focus();` : ""}
    });
  </script>`;

test("detects a forward trap from a keydown handler", async ({ page }) => {
  await load(
    page,
    `<a href="/a">A</a><button id="trap">Trap</button><a href="/b">B</a>
     ${blockTab("trap", false)}`,
  );
  const bodyChildren = await page.evaluate(() => document.body.children.length);

  const { findings, warnings } = await inspect(page);

  expect(warnings).toEqual([]);
  expect(findings).toHaveLength(1);
  expect(findings[0]).toMatchObject({
    rule: "keyboard-trap",
    targets: ["#trap"],
  });
  expect(findings[0].description).toMatch(
    /^Keyboard trap: pressing Tab, focus cannot move past this element/,
  );
  // Left neutral.
  expect(
    await page.evaluate(() => [
      document.activeElement?.tagName,
      document.body.children.length,
    ]),
  ).toEqual(["BODY", bodyChildren]);
});

test("detects a forward trap from a focus handler", async ({ page }) => {
  await load(
    page,
    `<a href="/a">A</a><button id="trap">Trap</button>
     <button id="next">Next</button><a href="/b">B</a>
     <script>
       document.getElementById("next").addEventListener("focus", () =>
         document.getElementById("trap").focus());
     </script>`,
  );

  const { findings, warnings } = await inspect(page);

  expect(warnings).toEqual([]);
  expect(findings.map((f) => [f.rule, ...f.targets])).toEqual([
    ["keyboard-trap", "#trap"],
  ]);
});

test("detects a reverse-only trap", async ({ page }) => {
  await load(
    page,
    `<a href="/a">A</a><button id="trap">Trap</button><a href="/b">B</a>
     ${blockTab("trap", true)}`,
  );

  const { findings, warnings } = await inspect(page);

  expect(warnings).toEqual([]);
  expect(findings).toHaveLength(1);
  expect(findings[0].targets).toEqual(["#trap"]);
  expect(findings[0].description).toMatch(/pressing Shift\+Tab, focus cannot/);
});

test("reports a trap in both directions on the same element once", async ({
  page,
}) => {
  await load(
    page,
    `<a href="/a">A</a><button id="trap">Trap</button><a href="/b">B</a>
     ${blockTab("trap", "any")}`,
  );

  const { findings } = await inspect(page);

  expect(findings).toHaveLength(1);
  expect(findings[0].targets).toEqual(["#trap"]);
  expect(findings[0].description).toMatch(/pressing Tab or Shift\+Tab/);
});

test("detects a cycle within a subset of elements", async ({ page }) => {
  await load(
    page,
    `<a href="/a">A</a>
     <button id="x">X</button><button id="y">Y</button><button id="z">Z</button>
     <a href="/b">B</a>
     ${blockTab("z", false, "x")}`,
  );

  const { findings, warnings } = await inspect(page);

  expect(warnings).toEqual([]);
  expect(findings).toHaveLength(1);
  expect(findings[0]).toMatchObject({
    rule: "keyboard-trap",
    targets: ["#x", "#y", "#z"],
  });
  expect(findings[0].description).toMatch(
    /pressing Tab, focus cycles among these 3 elements/,
  );
});

test("detects a premature focus loop", async ({ page }) => {
  // Tab on C wraps to A and Shift+Tab on E wraps to F, so D cannot be
  // reached in either direction.
  await load(
    page,
    `<a href="/a" id="a">A</a><a href="/b">B</a><a href="/c" id="c">C</a>
     <a href="/d" id="d">D</a>
     <a href="/e" id="e">E</a><a href="/f" id="f">F</a>
     ${blockTab("c", false, "a")}${blockTab("e", true, "f")}`,
  );

  const { findings, warnings } = await inspect(page);

  expect(warnings).toEqual([]);
  expect(findings).toHaveLength(1);
  expect(findings[0]).toMatchObject({
    rule: "keyboard-focus-loop",
    targets: ["#d"],
  });
  expect(findings[0].description).toMatch(
    /^Focus loop: pressing Tab or Shift\+Tab, focus returns to where it started before reaching this element/,
  );
});

test("does not report a loop when the other direction reaches everything", async ({
  page,
}) => {
  await load(
    page,
    `<a href="/a" id="a">A</a><a href="/b">B</a><a href="/c" id="c">C</a>
     <a href="/d">D</a>
     ${blockTab("c", false, "a")}`,
  );

  expect(await inspect(page)).toEqual({ findings: [], warnings: [] });
});

test("warns instead of failing when focus stays in an iframe", async ({
  page,
}, testInfo) => {
  const links = Array.from(
    { length: 40 },
    (_, i) => `<a href='/${i}'>Link ${i}</a>`,
  ).join("");
  await load(
    page,
    `<a href="/a">A</a><iframe title="Embed" srcdoc="${links}"></iframe><a href="/b">B</a>`,
  );
  await page.frameLocator("iframe").locator("a").first().waitFor();

  await checkKeyboardTraps(page, testInfo);

  const warnings = testInfo.annotations.filter(
    (a) => a.type === "Accessibility warning",
  );
  expect(warnings.length).toBeGreaterThan(0);
  expect(warnings[0].description).toMatch(
    /^Keyboard trap check: the (Shift\+)?Tab walk could not be judged \(focus stayed inside an iframe/,
  );
  expect(testInfo.annotations).toContainEqual({
    type: "Accessibility",
    description: "Keyboard trap check: no findings; no baseline file required",
  });
});
