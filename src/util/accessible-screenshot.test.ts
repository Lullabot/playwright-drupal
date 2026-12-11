import { describe, expect, it, vi } from "vitest";

const {
  checkGenericAccessibility,
  checkGenericAccessibleNames,
  checkGenericFocusStateContrast,
  checkGenericKeyboardTraps,
} = vi.hoisted(() => ({
  checkGenericAccessibility: vi.fn().mockResolvedValue(undefined),
  checkGenericAccessibleNames: vi.fn().mockResolvedValue(undefined),
  checkGenericFocusStateContrast: vi.fn().mockResolvedValue(undefined),
  checkGenericKeyboardTraps: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@lullabot/playwright-testing", () => ({
  checkAccessibility: checkGenericAccessibility,
  checkAccessibleNames: checkGenericAccessibleNames,
  checkFocusStateContrast: checkGenericFocusStateContrast,
  checkKeyboardTraps: checkGenericKeyboardTraps,
  takeAccessibleScreenshot: vi.fn(),
  normalizeTarget: vi.fn(),
}));

import {
  checkAccessibility,
  checkAccessibleNames,
  checkFocusStateContrast,
  checkKeyboardTraps,
} from "./accessible-screenshot";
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

describe("Drupal checkAccessibleNames wrapper", () => {
  it("delegates to the generic check with the caller's options", async () => {
    const page = {} as any;
    const testInfo = { project: { name: "desktop chrome" } } as any;
    const options = { exclude: [".consumer"] };

    await checkAccessibleNames(page, testInfo, options);

    expect(checkGenericAccessibleNames).toHaveBeenCalledWith(
      page,
      testInfo,
      options,
    );
  });
});

describe("Drupal checkFocusStateContrast wrapper", () => {
  it("delegates to the generic check with the caller's options", async () => {
    const page = {} as any;
    const testInfo = { project: { name: "desktop chrome" } } as any;
    const options = { exclude: [".consumer"] };

    await checkFocusStateContrast(page, testInfo, options);

    expect(checkGenericFocusStateContrast).toHaveBeenCalledWith(
      page,
      testInfo,
      options,
    );
  });
});

describe("Drupal checkKeyboardTraps wrapper", () => {
  it("delegates to the generic check with the caller's options", async () => {
    const page = {} as any;
    const testInfo = { project: { name: "desktop chrome" } } as any;
    const options = {
      exclude: [".consumer"],
      keyboardTrapIframeExclude: ["iframe.embed"],
    };

    await checkKeyboardTraps(page, testInfo, options);

    expect(checkGenericKeyboardTraps).toHaveBeenCalledWith(
      page,
      testInfo,
      options,
    );
  });
});
