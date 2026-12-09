import { test, expect } from "@playwright/test";
import { checkAccessibleNames } from "@lullabot/playwright-testing";
import { load } from "./fixtures";

test("checkAccessibleNames passes a clean page without a baseline file", async ({
  page,
}, testInfo) => {
  await load(
    page,
    `<main><a href="/one">First article</a><a href="/two">Second article</a></main>`,
  );

  await checkAccessibleNames(page, testInfo);

  expect(testInfo.annotations).toContainEqual({
    type: "Accessibility",
    description:
      "Accessible names check: no findings; no baseline file required",
  });
});
