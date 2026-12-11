import { test, expect } from "@playwright/test";
import { blurActiveElement } from "@lullabot/playwright-testing";
import { load } from "./fixtures";

// Placeholder: proves the inline-fixture harness and the built public API work
// in every browser project. Check-specific specs replace or join this one.
test("loads an inline fixture and calls the built public API", async ({
  page,
}) => {
  await load(page, `<button type="button">Fixture button</button>`);
  const button = page.getByRole("button", { name: "Fixture button" });
  await expect(button).toBeVisible();
  await button.focus();
  expect(await blurActiveElement(page)).toBe(true);
  await expect(button).not.toBeFocused();
});
