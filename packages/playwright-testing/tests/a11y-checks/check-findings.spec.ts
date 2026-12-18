import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
// Internal helpers are not public API; import the built module directly so
// this also proves axe-core resolves from the built package.
import {
  generateSelectors,
  isExcluded,
} from "../../lib/internal/a11y-check-findings.js";
import { load } from "./fixtures";

test("generated selectors match axe targets and honour exclude", async ({
  page,
}) => {
  await load(
    page,
    `<main>
       <div class="card"><img src="data:," width="10" height="10"></div>
       <div class="card skip"><img src="data:," width="10" height="10"></div>
     </main>`,
  );

  const images = page.locator("img");
  // Works before axe is present in the page (injects it) ...
  const selectors = await generateSelectors(page, images);
  // ... and agrees with the targets axe reports for the same elements.
  const axeResults = await new AxeBuilder({ page })
    .withRules(["image-alt"])
    .analyze();
  const axeTargets = axeResults.violations[0].nodes.map((n) => n.target[0]);
  expect(selectors).toEqual(axeTargets);
  // A JSHandle input, with axe already loaded and torn down, agrees too.
  const handle = await page.evaluateHandle(() => [
    ...document.querySelectorAll("img"),
  ]);
  expect(await generateSelectors(page, handle)).toEqual(selectors);

  expect(await images.nth(0).evaluate(isExcluded, [".skip"])).toBe(false);
  expect(await images.nth(1).evaluate(isExcluded, [".skip"])).toBe(true);
});
