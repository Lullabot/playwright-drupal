import { describe, expect, it, vi } from "vitest";

const { checkGenericAccessibility } = vi.hoisted(() => ({
  checkGenericAccessibility: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@lullabot/playwright-testing", () => ({
  checkAccessibility: checkGenericAccessibility,
  takeAccessibleScreenshot: vi.fn(),
  normalizeTarget: vi.fn(),
}));

import { checkAccessibility } from "./accessible-screenshot";
import { DRUPAL_WCAG_EXCLUSIONS } from "../drupal-preset";

describe("Drupal checkAccessibility wrapper", () => {
  it("passes the expanded-check options through unchanged", async () => {
    const page = {} as any;
    const testInfo = { project: { name: "desktop chrome" } } as any;

    await checkAccessibility(page, testInfo, {
      accessibleNames: false,
      focusStates: false,
      keyboardTraps: false,
      keyboardTrapIframeExclude: ["iframe.embed"],
      exclude: [".consumer"],
    });

    expect(checkGenericAccessibility).toHaveBeenCalledTimes(1);
    const [calledPage, calledTestInfo, options] =
      checkGenericAccessibility.mock.calls[0];
    expect(calledPage).toBe(page);
    expect(calledTestInfo).toBe(testInfo);
    expect(options).toMatchObject({
      accessibleNames: false,
      focusStates: false,
      keyboardTraps: false,
      keyboardTrapIframeExclude: ["iframe.embed"],
      exclude: [".consumer"],
      // Drupal defaults still apply alongside the new options.
      wcagExclude: [...DRUPAL_WCAG_EXCLUSIONS],
    });
  });
});
