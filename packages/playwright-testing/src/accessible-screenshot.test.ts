import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock AxeBuilder — must be hoisted since vi.mock is hoisted
const { mockWithTags, mockExclude, mockOptions, mockAnalyze, MockAxeBuilder } =
  vi.hoisted(() => {
    const mockWithTags = vi.fn().mockReturnThis();
    const mockExclude = vi.fn().mockReturnThis();
    const mockOptions = vi.fn().mockReturnThis();
    const mockAnalyze = vi.fn();

    class MockAxeBuilder {
      withTags = mockWithTags;
      exclude = mockExclude;
      options = mockOptions;
      analyze = mockAnalyze;
    }

    return {
      mockWithTags,
      mockExclude,
      mockOptions,
      mockAnalyze,
      MockAxeBuilder,
    };
  });

vi.mock("@axe-core/playwright", () => ({
  default: MockAxeBuilder,
}));

// Mock @playwright/test — use vi.hoisted to define values before the hoisted vi.mock call
const { mockToHaveScreenshot, mockExpectSoft, mockExpectHard } = vi.hoisted(
  () => {
    const mockToMatchSnapshot = vi.fn();
    const mockToHaveScreenshot = vi.fn();
    const mockExpectSoft = vi.fn(() => ({
      toMatchSnapshot: mockToMatchSnapshot,
      toHaveScreenshot: mockToHaveScreenshot,
    }));
    const mockExpectHard = vi.fn(() => ({
      toMatchSnapshot: mockToMatchSnapshot,
    }));
    return {
      mockToMatchSnapshot,
      mockToHaveScreenshot,
      mockExpectSoft,
      mockExpectHard,
    };
  },
);

vi.mock("@playwright/test", () => {
  const expectFn = Object.assign(mockExpectHard, {
    soft: mockExpectSoft,
  });
  return {
    expect: expectFn,
    Locator: {},
    Page: {},
    TestInfo: {},
  };
});

const {
  mockWaitForAllImages,
  mockWaitForFrames,
  mockWaitForFonts,
  mockWaitForVideos,
  mockRestoreVideoPlayback,
  mockBlurActiveElement,
  mockClearHover,
  mockRemoveHoverShield,
} = vi.hoisted(() => ({
  mockWaitForAllImages: vi.fn(),
  mockWaitForFrames: vi.fn(),
  mockWaitForFonts: vi.fn(),
  mockWaitForVideos: vi.fn(),
  mockRestoreVideoPlayback: vi.fn(),
  mockBlurActiveElement: vi.fn(),
  mockClearHover: vi.fn(),
  mockRemoveHoverShield: vi.fn(),
}));

vi.mock("./images", () => ({ waitForAllImages: mockWaitForAllImages }));
vi.mock("./frames", () => ({ waitForFrames: mockWaitForFrames }));
vi.mock("./fonts", () => ({ waitForFonts: mockWaitForFonts }));
vi.mock("./videos", () => ({
  waitForVideos: mockWaitForVideos,
  restoreVideoPlayback: mockRestoreVideoPlayback,
}));
vi.mock("./focus", () => ({ blurActiveElement: mockBlurActiveElement }));
vi.mock("./hover", () => ({ clearHover: mockClearHover }));

// The additional checks are exercised for real in the browser suite
// (tests/a11y-checks); here they are mocked so only the wiring is tested.
const {
  mockCollectAccessibleNameFindings,
  mockCollectFocusStateContrastFindings,
  mockCollectKeyboardTrapFindings,
  mockAssertCheckFindings,
} = vi.hoisted(() => ({
  mockCollectAccessibleNameFindings: vi.fn(async () => []),
  mockCollectFocusStateContrastFindings: vi.fn(),
  mockCollectKeyboardTrapFindings: vi.fn(),
  mockAssertCheckFindings: vi.fn(),
}));
vi.mock("./accessible-names", () => ({
  collectAccessibleNameFindings: mockCollectAccessibleNameFindings,
}));
vi.mock("./focus-state-contrast", () => ({
  collectFocusStateContrastFindings: mockCollectFocusStateContrastFindings,
}));
vi.mock("./keyboard-traps", () => ({
  collectKeyboardTrapFindings: mockCollectKeyboardTrapFindings,
}));
vi.mock("./internal/a11y-check-findings", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  assertCheckFindings: mockAssertCheckFindings,
}));

import {
  checkAccessibility,
  takeAccessibleScreenshot,
} from "./accessible-screenshot";

function makeAxeResults(
  overrides?: Partial<{ violations: any[]; passes: any[] }>,
) {
  return {
    violations: [],
    passes: [],
    incomplete: [],
    inapplicable: [],
    ...overrides,
  };
}

function makeTestInfo() {
  return {
    testId: `mocked-${Math.random()}`,
    title: "mocked test",
    titlePath: ["file.spec.ts", "mocked test"],
    annotations: [] as Array<{ type: string; description?: string }>,
    attach: vi.fn().mockResolvedValue(undefined),
    snapshotPath: (...segs: string[]) =>
      `/tmp/__a11y_test_snapshots__/${segs.join("/")}`,
    config: { updateSnapshots: "all" as const },
    project: { name: "desktop chromium" },
  };
}

describe("checkAccessibility", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAnalyze.mockResolvedValue(makeAxeResults());
    mockClearHover.mockResolvedValue(mockRemoveHoverShield);
  });

  it("uses default WCAG tags when none provided", async () => {
    const testInfo = makeTestInfo();
    await checkAccessibility({} as any, testInfo as any);

    expect(mockWithTags).toHaveBeenCalledWith([
      "wcag2a",
      "wcag2aa",
      "wcag21a",
      "wcag21aa",
    ]);
  });

  it("respects custom wcagTags", async () => {
    const testInfo = makeTestInfo();
    await checkAccessibility({} as any, testInfo as any, {
      wcagTags: ["wcag22aa"],
    });

    expect(mockWithTags).toHaveBeenCalledWith(["wcag22aa"]);
  });

  it("respects exclude option — adds extra .exclude() calls", async () => {
    const testInfo = makeTestInfo();
    await checkAccessibility({} as any, testInfo as any, {
      exclude: [".my-selector", "#another"],
    });

    expect(mockExclude).toHaveBeenCalledWith(".my-selector");
    expect(mockExclude).toHaveBeenCalledWith("#another");
  });

  it("skips best-practice scan when bestPracticeMode is off", async () => {
    const testInfo = makeTestInfo();
    await checkAccessibility({} as any, testInfo as any, {
      bestPracticeMode: "off",
    });

    // withTags should only be called once (for the WCAG scan, not best-practice)
    expect(mockWithTags).toHaveBeenCalledTimes(1);
    expect(mockWithTags).not.toHaveBeenCalledWith(["best-practice"]);
    expect(mockWithTags).toHaveBeenCalledWith([
      "wcag2a",
      "wcag2aa",
      "wcag21a",
      "wcag21aa",
    ]);
  });

  it("always uses expect.soft() for best-practice so WCAG scan runs even in hard mode", async () => {
    const testInfo = makeTestInfo();
    await checkAccessibility({} as any, testInfo as any, {
      bestPracticeMode: "hard",
    });

    // Best-practice always uses expect.soft() so the WCAG scan is never blocked
    expect(mockExpectSoft).toHaveBeenCalled();
    // WCAG uses expect() (hard)
    expect(mockExpectHard).toHaveBeenCalled();
  });

  it("uses expect.soft() when bestPracticeMode is soft (default)", async () => {
    const testInfo = makeTestInfo();
    await checkAccessibility({} as any, testInfo as any);

    // Best-practice scan should use expect.soft()
    expect(mockExpectSoft).toHaveBeenCalled();
  });

  it("has no framework-specific exclusions by default", async () => {
    const testInfo = makeTestInfo();
    await checkAccessibility({} as any, testInfo as any);

    expect(mockExclude).not.toHaveBeenCalled();
  });

  it("supports scan-specific explicit exclusions", async () => {
    const testInfo = makeTestInfo();
    await checkAccessibility({} as any, testInfo as any, {
      bestPracticeExclude: [".best-practice-only"],
      wcagExclude: [".wcag-only"],
    });

    expect(mockExclude).toHaveBeenCalledWith(".best-practice-only");
    expect(mockExclude).toHaveBeenCalledWith(".wcag-only");
  });

  it("passes rules to AxeBuilder .options()", async () => {
    const testInfo = makeTestInfo();
    const rules = { "color-contrast": { enabled: false } };
    await checkAccessibility({} as any, testInfo as any, { rules });

    expect(mockOptions).toHaveBeenCalledWith({ rules });
    // Called twice: once for best-practice, once for WCAG
    expect(mockOptions).toHaveBeenCalledTimes(2);
  });

  it("pushes @a11y annotation and deduplicates on second call", async () => {
    const testInfo = makeTestInfo();

    await checkAccessibility({} as any, testInfo as any);
    const a11yAnnotations = testInfo.annotations.filter(
      (a: any) => a.type === "@a11y",
    );
    expect(a11yAnnotations).toHaveLength(1);

    // Call again — should not duplicate
    await checkAccessibility({} as any, testInfo as any);
    const a11yAnnotationsAfter = testInfo.annotations.filter(
      (a: any) => a.type === "@a11y",
    );
    expect(a11yAnnotationsAfter).toHaveLength(1);
  });

  it("pushes summary annotations after each scan", async () => {
    const bestPracticeResults = makeAxeResults({
      violations: [{ id: "rule1", nodes: [] }],
      passes: [{ id: "rule2" }, { id: "rule3" }],
    });
    const wcagResults = makeAxeResults({
      violations: [],
      passes: [{ id: "rule4" }],
    });

    mockAnalyze
      .mockResolvedValueOnce(bestPracticeResults)
      .mockResolvedValueOnce(wcagResults);

    const testInfo = makeTestInfo();
    await checkAccessibility({} as any, testInfo as any);

    const accessibilityAnnotations = testInfo.annotations.filter(
      (a: any) =>
        a.type === "Accessibility" && / scan: /.test(a.description ?? ""),
    );
    expect(accessibilityAnnotations).toHaveLength(2);
    expect(accessibilityAnnotations[0].description).toBe(
      "Best-practice scan: 1 violations (2 rules passed)",
    );
    expect(accessibilityAnnotations[1].description).toBe(
      "WCAG scan: 0 violations (1 rules passed)",
    );
  });

  it("skips best-practice summary annotation when bestPracticeMode is off", async () => {
    const testInfo = makeTestInfo();
    await checkAccessibility({} as any, testInfo as any, {
      bestPracticeMode: "off",
    });

    const accessibilityAnnotations = testInfo.annotations.filter(
      (a: any) =>
        a.type === "Accessibility" && / scan: /.test(a.description ?? ""),
    );
    expect(accessibilityAnnotations).toHaveLength(1);
    expect(accessibilityAnnotations[0].description).toContain("WCAG scan");
  });

  it("attaches a violation screenshot when screenshotViolations is true and violations exist", async () => {
    const wcagResults = makeAxeResults({
      violations: [
        {
          id: "color-contrast",
          description: "test",
          impact: "serious",
          helpUrl: "https://example.com",
          nodes: [{ target: [".bad-element"] }],
        },
      ],
    });

    mockAnalyze
      .mockResolvedValueOnce(makeAxeResults()) // best-practice
      .mockResolvedValueOnce(wcagResults); // WCAG

    const mockPage = {
      evaluate: vi.fn().mockResolvedValue(undefined),
      screenshot: vi.fn().mockResolvedValue(Buffer.from("fake-png")),
    };
    const testInfo = makeTestInfo();

    await checkAccessibility(mockPage as any, testInfo as any, {
      screenshotViolations: true,
    });

    // Should have injected highlight styles and then removed them.
    expect(mockPage.evaluate).toHaveBeenCalledTimes(2);
    // Should have taken a full-page screenshot.
    expect(mockPage.screenshot).toHaveBeenCalledWith({ fullPage: true });
    // Should have attached the screenshot.
    expect(testInfo.attach).toHaveBeenCalledWith("a11y-violation-screenshot", {
      body: Buffer.from("fake-png"),
      contentType: "image/png",
    });
  });

  it("removes violation highlights when attaching the screenshot fails", async () => {
    const wcagResults = makeAxeResults({
      violations: [
        {
          id: "image-alt",
          description: "test",
          impact: "serious",
          helpUrl: "https://example.com",
          nodes: [{ target: ["img"] }],
        },
      ],
    });
    mockAnalyze
      .mockResolvedValueOnce(makeAxeResults())
      .mockResolvedValueOnce(wcagResults);
    const page = {
      evaluate: vi.fn().mockResolvedValue(undefined),
      screenshot: vi.fn().mockResolvedValue(Buffer.from("fake-png")),
    };
    const testInfo = makeTestInfo();
    testInfo.attach.mockImplementation((name: string) =>
      name === "a11y-violation-screenshot"
        ? Promise.reject(new Error("attach failed"))
        : Promise.resolve(),
    );

    await expect(
      checkAccessibility(page as any, testInfo as any),
    ).rejects.toThrow("attach failed");

    expect(page.evaluate).toHaveBeenCalledTimes(2);
  });

  it("does not take a screenshot when screenshotViolations is true but no violations", async () => {
    const mockPage = {
      evaluate: vi.fn(),
      screenshot: vi.fn(),
    };
    const testInfo = makeTestInfo();

    await checkAccessibility(mockPage as any, testInfo as any, {
      screenshotViolations: true,
    });

    expect(mockPage.screenshot).not.toHaveBeenCalled();
  });

  it("takes a screenshot by default when violations exist", async () => {
    const wcagResults = makeAxeResults({
      violations: [
        {
          id: "color-contrast",
          description: "test",
          impact: "serious",
          helpUrl: "https://example.com",
          nodes: [{ target: [".bad-element"] }],
        },
      ],
    });

    mockAnalyze
      .mockResolvedValueOnce(makeAxeResults()) // best-practice
      .mockResolvedValueOnce(wcagResults); // WCAG

    const mockPage = {
      evaluate: vi.fn().mockResolvedValue(undefined),
      screenshot: vi.fn().mockResolvedValue(Buffer.from("fake-png")),
    };
    const testInfo = makeTestInfo();

    await checkAccessibility(mockPage as any, testInfo as any);

    expect(mockPage.screenshot).toHaveBeenCalledWith({ fullPage: true });
  });

  it("does not take a screenshot when screenshotViolations is explicitly false", async () => {
    const wcagResults = makeAxeResults({
      violations: [
        {
          id: "color-contrast",
          description: "test",
          impact: "serious",
          helpUrl: "https://example.com",
          nodes: [{ target: [".bad-element"] }],
        },
      ],
    });

    mockAnalyze
      .mockResolvedValueOnce(makeAxeResults()) // best-practice
      .mockResolvedValueOnce(wcagResults); // WCAG

    const mockPage = {
      evaluate: vi.fn(),
      screenshot: vi.fn(),
    };
    const testInfo = makeTestInfo();

    await checkAccessibility(mockPage as any, testInfo as any, {
      screenshotViolations: false,
    });

    expect(mockPage.screenshot).not.toHaveBeenCalled();
  });
});

describe("checkAccessibility additional checks", () => {
  const nameFinding = {
    rule: "duplicate-link-name",
    targets: ["footer a"],
    description: 'Links named "Read more" go to different URLs',
  };
  const focusFinding = {
    rule: "focus-state-color-contrast",
    targets: ["nav a"],
    description: "Text colour contrast is 1.9:1 when focused",
  };
  const keyboardFinding = {
    rule: "keyboard-trap",
    targets: ["#editor"],
    description:
      "Keyboard trap: pressing Tab, focus cannot move past this element",
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockAnalyze.mockResolvedValue(makeAxeResults());
    mockCollectAccessibleNameFindings.mockResolvedValue([nameFinding]);
    mockCollectFocusStateContrastFindings.mockResolvedValue([focusFinding]);
    mockCollectKeyboardTrapFindings.mockResolvedValue([keyboardFinding]);
    mockAssertCheckFindings.mockResolvedValue(undefined);
  });

  it("runs the accessible names check by default with the shared exclude", async () => {
    const page = {};
    const testInfo = makeTestInfo();
    await checkAccessibility(page as any, testInfo as any, {
      exclude: [".skip"],
      wcagExclude: [".wcag-only"],
    });

    expect(mockCollectAccessibleNameFindings).toHaveBeenCalledWith(page, {
      exclude: [".skip"],
    });
  });

  it("reports accessible names findings as warnings, never through the baseline", async () => {
    const testInfo = makeTestInfo();
    await checkAccessibility({} as any, testInfo as any, {
      focusStates: false,
      keyboardTraps: false,
    });

    expect(mockAssertCheckFindings).not.toHaveBeenCalled();
    expect(testInfo.annotations).toContainEqual({
      type: "Accessibility warning",
      description: `Accessible names check: ${nameFinding.description} Links: ${nameFinding.targets.join(", ")}. This is a warning and does not fail the test.`,
    });
  });

  it("skips the accessible names check when accessibleNames is false", async () => {
    await checkAccessibility({} as any, makeTestInfo() as any, {
      accessibleNames: false,
      focusStates: false,
      keyboardTraps: false,
    });

    expect(mockCollectAccessibleNameFindings).not.toHaveBeenCalled();
    expect(mockAssertCheckFindings).not.toHaveBeenCalled();
  });

  it("runs the focus states check by default with the shared exclude", async () => {
    const page = {};
    const testInfo = makeTestInfo();
    await checkAccessibility(page as any, testInfo as any, {
      exclude: [".skip"],
      wcagExclude: [".wcag-only"],
    });

    expect(mockCollectFocusStateContrastFindings).toHaveBeenCalledWith(page, {
      exclude: [".skip"],
    });
    expect(mockAssertCheckFindings).toHaveBeenCalledWith(
      testInfo,
      "focus-states",
      "Focus states check",
      [focusFinding],
      undefined,
      expect.any(Set),
    );
  });

  it("skips the focus states check when focusStates is false", async () => {
    await checkAccessibility({} as any, makeTestInfo() as any, {
      focusStates: false,
      keyboardTraps: false,
    });

    expect(mockCollectFocusStateContrastFindings).not.toHaveBeenCalled();
    expect(mockAssertCheckFindings).not.toHaveBeenCalled();
  });

  it("runs the keyboard trap check by default with the shared exclude", async () => {
    const page = {};
    const testInfo = makeTestInfo();
    await checkAccessibility(page as any, testInfo as any, {
      exclude: [".skip"],
      wcagExclude: [".wcag-only"],
    });

    expect(mockCollectKeyboardTrapFindings).toHaveBeenCalledWith(page, {
      exclude: [".skip"],
      keyboardTrapIframeExclude: [],
      onWarning: expect.any(Function),
    });
    expect(mockAssertCheckFindings).toHaveBeenCalledWith(
      testInfo,
      "keyboard",
      "Keyboard trap check",
      [keyboardFinding],
      undefined,
      expect.any(Set),
    );
  });

  it("passes keyboardTrapIframeExclude to the keyboard trap check", async () => {
    await checkAccessibility({} as any, makeTestInfo() as any, {
      keyboardTrapIframeExclude: ["iframe.embed"],
    });

    expect(mockCollectKeyboardTrapFindings.mock.calls[0][1]).toMatchObject({
      keyboardTrapIframeExclude: ["iframe.embed"],
    });
  });

  it("adds keyboard trap check warnings as annotations", async () => {
    mockCollectKeyboardTrapFindings.mockImplementation(
      async (_page, options) => {
        options.onWarning("the Tab walk could not be judged");
        return [];
      },
    );
    const testInfo = makeTestInfo();

    await checkAccessibility({} as any, testInfo as any);

    expect(testInfo.annotations).toContainEqual({
      type: "Accessibility warning",
      description: "Keyboard trap check: the Tab walk could not be judged",
    });
  });

  it("skips the keyboard trap check when keyboardTraps is false", async () => {
    await checkAccessibility({} as any, makeTestInfo() as any, {
      keyboardTraps: false,
    });

    expect(mockCollectKeyboardTrapFindings).not.toHaveBeenCalled();
    expect(mockAssertCheckFindings.mock.calls.map((call) => call[1])).toEqual([
      "focus-states",
    ]);
  });

  it("runs names, focus states, then keyboard traps, before the hard WCAG assertion can fail", async () => {
    const order: string[] = [];
    mockCollectAccessibleNameFindings.mockImplementation(async () => {
      order.push("names");
      return [];
    });
    mockAssertCheckFindings.mockImplementation(async (_testInfo, kind) => {
      order.push(kind);
    });
    mockExpectHard.mockReturnValueOnce({
      toMatchSnapshot: vi.fn(() => {
        order.push("wcag");
        throw new Error("WCAG violations");
      }),
    } as any);

    await expect(
      checkAccessibility({} as any, makeTestInfo() as any),
    ).rejects.toThrow("WCAG violations");

    expect(order).toEqual(["names", "focus-states", "keyboard", "wcag"]);
  });

  it("does not let a shared baseline entry match accessible names warnings", async () => {
    // Names findings are warnings, so a baseline entry for one is stale.
    const actual = await vi.importActual<
      typeof import("./internal/a11y-check-findings")
    >("./internal/a11y-check-findings");
    mockAssertCheckFindings.mockImplementation(actual.assertCheckFindings);
    mockCollectFocusStateContrastFindings.mockResolvedValue([]);
    mockCollectKeyboardTrapFindings.mockResolvedValue([]);
    const testInfo = makeTestInfo();
    await checkAccessibility({} as any, testInfo as any, {
      baseline: [
        {
          rule: "duplicate-link-name",
          targets: ["footer a"],
          reason: "Known teaser links",
          willBeFixedIn: "PROJ-1",
        },
      ],
    });

    expect(
      testInfo.annotations
        .filter((a) => a.type === "Stale a11y baseline entry")
        .map((a) => a.description),
    ).toEqual(["duplicate-link-name on footer a — no longer detected"]);
  });

  it("fails softly, naming the check, when a check throws, and runs the rest", async () => {
    const toBe = vi.fn();
    mockExpectSoft.mockReturnValueOnce({ toBe } as any);
    mockCollectFocusStateContrastFindings.mockRejectedValue(
      new Error("page script threw"),
    );
    await checkAccessibility(
      { isClosed: () => false } as any,
      makeTestInfo() as any,
      { bestPracticeMode: "off" },
    );

    expect(mockExpectSoft).toHaveBeenCalledWith(
      null,
      "Focus states check could not run: page script threw",
    );
    expect(toBe).toHaveBeenCalledWith("check completed");
    expect(mockCollectKeyboardTrapFindings).toHaveBeenCalled();
    expect(mockAssertCheckFindings.mock.calls.map((call) => call[1])).toEqual([
      "keyboard",
    ]);
  });

  it("rethrows a check's error once the page has closed", async () => {
    mockCollectKeyboardTrapFindings.mockRejectedValue(
      new Error("Target page has been closed"),
    );
    await expect(
      checkAccessibility(
        { isClosed: () => true } as any,
        makeTestInfo() as any,
      ),
    ).rejects.toThrow("Target page has been closed");
  });

  it("does not report baseline entries for checks that did not run as stale", async () => {
    const testInfo = makeTestInfo();
    await checkAccessibility({} as any, testInfo as any, {
      bestPracticeMode: "off",
      focusStates: false,
      keyboardTraps: false,
      baseline: [
        {
          rule: "focus-state-color-contrast",
          targets: ["nav a"],
          reason: "Known",
          willBeFixedIn: "PROJ-1",
        },
        {
          rule: "keyboard-trap",
          targets: ["#widget"],
          reason: "Known",
          willBeFixedIn: "PROJ-2",
        },
        {
          // Best-practice only, so the scan that matches it is off.
          rule: "region",
          targets: ["main"],
          reason: "Known",
          willBeFixedIn: "PROJ-3",
        },
        {
          rule: "image-alt",
          targets: ["img"],
          reason: "Known",
          willBeFixedIn: "PROJ-4",
        },
      ],
    });

    expect(
      testInfo.annotations
        .filter((a) => a.type === "Stale a11y baseline entry")
        .map((a) => a.description),
    ).toEqual(["image-alt on img — no longer detected"]);
  });
});

describe("takeAccessibleScreenshot hover handling", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAnalyze.mockResolvedValue(makeAxeResults());
    mockClearHover.mockResolvedValue(mockRemoveHoverShield);
  });

  it("clears hover by default and removes the shield after capture", async () => {
    const page = {} as any;
    const testInfo = makeTestInfo();

    await takeAccessibleScreenshot(page, testInfo as any);

    expect(mockClearHover).toHaveBeenCalledWith(page);
    expect(mockToHaveScreenshot).toHaveBeenCalledWith({ timeout: 10000 });
    expect(mockRemoveHoverShield).toHaveBeenCalledOnce();
    expect(mockRestoreVideoPlayback).toHaveBeenCalledWith(page);
    expect(mockRemoveHoverShield.mock.invocationCallOrder[0]).toBeGreaterThan(
      mockToHaveScreenshot.mock.invocationCallOrder[0],
    );
    expect(mockRemoveHoverShield.mock.invocationCallOrder[0]).toBeLessThan(
      mockAnalyze.mock.invocationCallOrder[0],
    );
  });

  it("preserves an intentional hover state when clearHover is false", async () => {
    const page = {} as any;
    const testInfo = makeTestInfo();

    await takeAccessibleScreenshot(page, testInfo as any, {
      clearHover: false,
    });

    expect(mockClearHover).not.toHaveBeenCalled();
    expect(mockRemoveHoverShield).not.toHaveBeenCalled();
    expect(mockToHaveScreenshot).toHaveBeenCalledWith({ timeout: 10000 });
  });

  it("passes a screenshot name to toHaveScreenshot() before the options", async () => {
    await takeAccessibleScreenshot({} as any, makeTestInfo() as any, {
      name: "home-desktop.png",
      fullPage: true,
    });
    expect(mockToHaveScreenshot).toHaveBeenLastCalledWith("home-desktop.png", {
      fullPage: true,
      timeout: 10000,
    });

    await takeAccessibleScreenshot({} as any, makeTestInfo() as any, {
      name: ["home", "mobile.png"],
    });
    expect(mockToHaveScreenshot).toHaveBeenLastCalledWith(
      ["home", "mobile.png"],
      { timeout: 10000 },
    );
  });

  it("runs beforeScreenshot after the readiness waits and before the capture", async () => {
    const page = {} as any;
    const beforeScreenshot = vi.fn();

    await takeAccessibleScreenshot(page, makeTestInfo() as any, {
      beforeScreenshot,
    });

    expect(beforeScreenshot).toHaveBeenCalledExactlyOnceWith(page);
    const order = beforeScreenshot.mock.invocationCallOrder[0];
    for (const wait of [
      mockWaitForFrames,
      mockWaitForAllImages,
      mockWaitForFonts,
      mockWaitForVideos,
    ]) {
      expect(wait.mock.invocationCallOrder[0]).toBeLessThan(order);
    }
    expect(order).toBeLessThan(
      mockToHaveScreenshot.mock.invocationCallOrder[0],
    );
    expect(mockToHaveScreenshot).toHaveBeenCalledWith({ timeout: 10000 });
  });

  it("lifts the hover shield while beforeScreenshot runs", async () => {
    const page = {} as any;
    const removeFirstShield = vi.fn();
    const removeSecondShield = vi.fn();
    mockClearHover
      .mockResolvedValueOnce(removeFirstShield)
      .mockResolvedValueOnce(removeSecondShield);
    const beforeScreenshot = vi.fn();

    await takeAccessibleScreenshot(page, makeTestInfo() as any, {
      beforeScreenshot,
    });

    const order = beforeScreenshot.mock.invocationCallOrder[0];
    expect(removeFirstShield.mock.invocationCallOrder[0]).toBeLessThan(order);
    expect(mockClearHover).toHaveBeenCalledTimes(2);
    expect(mockClearHover.mock.invocationCallOrder[1]).toBeGreaterThan(order);
    expect(mockClearHover.mock.invocationCallOrder[1]).toBeLessThan(
      mockToHaveScreenshot.mock.invocationCallOrder[0],
    );
    expect(removeFirstShield).toHaveBeenCalledOnce();
    expect(removeSecondShield).toHaveBeenCalledOnce();
  });

  it("does not restore the hover shield after beforeScreenshot when clearHover is false", async () => {
    await takeAccessibleScreenshot({} as any, makeTestInfo() as any, {
      beforeScreenshot: vi.fn(),
      clearHover: false,
    });

    expect(mockClearHover).not.toHaveBeenCalled();
  });

  it("does not infer screenshot thresholds from project names", async () => {
    const testInfo = makeTestInfo();
    testInfo.project.name = "desktop safari";

    await takeAccessibleScreenshot({} as any, testInfo as any);

    expect(mockToHaveScreenshot).toHaveBeenCalledWith({ timeout: 10000 });
  });

  it("passes explicit stabilization configuration to image and video waits", async () => {
    const page = {} as any;
    const images = { recoverErroredImages: true };
    const videos = { timeoutMs: 1234 };

    await takeAccessibleScreenshot(page, makeTestInfo() as any, {
      stabilization: { images, videos },
    });

    expect(mockWaitForAllImages).toHaveBeenCalledWith(page, images);
    expect(mockWaitForVideos).toHaveBeenCalledWith(page, videos);
    expect(mockToHaveScreenshot).toHaveBeenCalledWith({ timeout: 10000 });
  });

  it("removes the shield when capture throws", async () => {
    const page = {} as any;
    const testInfo = makeTestInfo();
    mockToHaveScreenshot.mockRejectedValueOnce(new Error("capture failed"));

    await expect(
      takeAccessibleScreenshot(page, testInfo as any),
    ).rejects.toThrow("capture failed");

    expect(mockRemoveHoverShield).toHaveBeenCalledOnce();
    expect(mockRestoreVideoPlayback).toHaveBeenCalledWith(page);
  });

  it("applies real hover and focus after settling and keeps them through the accessibility scan", async () => {
    const initialShieldCleanup = vi.fn();
    const interactionShieldCleanup = vi.fn();
    mockClearHover
      .mockResolvedValueOnce(initialShieldCleanup)
      .mockResolvedValueOnce(interactionShieldCleanup);
    const hoverLocator = { hover: vi.fn() };
    const focusLocator = { focus: vi.fn(), blur: vi.fn() };
    const page = {} as any;
    const testInfo = makeTestInfo();

    await takeAccessibleScreenshot(page, testInfo as any, {
      interactionStates: [
        { locator: hoverLocator as any, states: ["hover"] },
        { locator: focusLocator as any, states: ["focus"] },
      ],
    });

    expect(initialShieldCleanup).toHaveBeenCalledOnce();
    expect(hoverLocator.hover).toHaveBeenCalledOnce();
    expect(focusLocator.focus).toHaveBeenCalledOnce();
    expect(mockToHaveScreenshot).toHaveBeenCalledWith({ timeout: 10000 });
    expect(initialShieldCleanup.mock.invocationCallOrder[0]).toBeGreaterThan(
      mockWaitForVideos.mock.invocationCallOrder[0],
    );
    expect(hoverLocator.hover.mock.invocationCallOrder[0]).toBeLessThan(
      focusLocator.focus.mock.invocationCallOrder[0],
    );
    expect(focusLocator.focus.mock.invocationCallOrder[0]).toBeLessThan(
      mockToHaveScreenshot.mock.invocationCallOrder[0],
    );
    expect(mockBlurActiveElement).toHaveBeenCalledOnce();
    expect(focusLocator.blur).toHaveBeenCalledOnce();
    expect(focusLocator.blur.mock.invocationCallOrder[0]).toBeGreaterThan(
      mockAnalyze.mock.invocationCallOrder.at(-1)!,
    );
    expect(
      interactionShieldCleanup.mock.invocationCallOrder[0],
    ).toBeGreaterThan(mockAnalyze.mock.invocationCallOrder.at(-1)!);
  });

  it("cleans up real states when the accessibility scan throws", async () => {
    const initialShieldCleanup = vi.fn();
    const interactionShieldCleanup = vi.fn();
    mockClearHover
      .mockResolvedValueOnce(initialShieldCleanup)
      .mockResolvedValueOnce(interactionShieldCleanup);
    const locator = { hover: vi.fn(), focus: vi.fn(), blur: vi.fn() };
    mockAnalyze.mockRejectedValueOnce(new Error("scan failed"));

    await expect(
      takeAccessibleScreenshot({} as any, makeTestInfo() as any, {
        interactionStates: [
          { locator: locator as any, states: ["hover", "focus"] },
        ],
      }),
    ).rejects.toThrow("scan failed");

    expect(mockBlurActiveElement).toHaveBeenCalledOnce();
    expect(locator.blur).toHaveBeenCalledOnce();
    expect(interactionShieldCleanup).toHaveBeenCalledOnce();
  });

  it("cleans up when applying a real interaction state throws", async () => {
    const initialShieldCleanup = vi.fn();
    const interactionShieldCleanup = vi.fn();
    mockClearHover
      .mockResolvedValueOnce(initialShieldCleanup)
      .mockResolvedValueOnce(interactionShieldCleanup);
    const locator = {
      hover: vi.fn().mockRejectedValue(new Error("hover failed")),
      focus: vi.fn(),
    };

    await expect(
      takeAccessibleScreenshot({} as any, makeTestInfo() as any, {
        interactionStates: [
          { locator: locator as any, states: ["hover", "focus"] },
        ],
      }),
    ).rejects.toThrow("hover failed");

    expect(locator.focus).not.toHaveBeenCalled();
    expect(interactionShieldCleanup).toHaveBeenCalledOnce();
  });

  it("rejects interaction states that a real pointer cannot hold simultaneously", async () => {
    const first = { hover: vi.fn() };
    const second = { hover: vi.fn() };

    await expect(
      takeAccessibleScreenshot({} as any, makeTestInfo() as any, {
        interactionStates: [
          { locator: first as any, states: ["hover"] },
          { locator: second as any, states: ["hover"] },
        ],
      }),
    ).rejects.toThrow("can hover at most one locator");

    expect(mockClearHover).not.toHaveBeenCalled();
    expect(first.hover).not.toHaveBeenCalled();
    expect(second.hover).not.toHaveBeenCalled();
  });
});

describe("locator-derived clip", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAnalyze.mockResolvedValue(makeAxeResults());
    mockClearHover.mockResolvedValue(mockRemoveHoverShield);
  });

  function fixture() {
    const page = {
      evaluate: vi
        .fn()
        .mockResolvedValueOnce(undefined)
        .mockResolvedValue({ x: 100, y: 800, width: 640, height: 480 }),
    };
    const locator = {
      page: () => page,
      scrollIntoViewIfNeeded: vi.fn(),
      boundingBox: vi
        .fn()
        .mockResolvedValue({ x: 10.2, y: 20.3, width: 200.4, height: 100.2 }),
    };
    return { page, locator };
  }

  for (const fullPage of [false, true]) {
    it(`measures after readiness and scroll, with fullPage=${fullPage}`, async () => {
      const { page, locator } = fixture();
      await takeAccessibleScreenshot(page as any, makeTestInfo() as any, {
        clipLocator: locator as any,
        fullPage,
      });
      expect(mockToHaveScreenshot).toHaveBeenCalledWith({
        timeout: 10000,
        fullPage,
        clip: {
          x: fullPage ? 110 : 10,
          y: fullPage ? 820 : 20,
          width: 200,
          height: 100,
        },
      });
      expect(mockExpectSoft).toHaveBeenCalledWith(page);
      expect(
        locator.scrollIntoViewIfNeeded.mock.invocationCallOrder[0],
      ).toBeGreaterThan(mockWaitForVideos.mock.invocationCallOrder[0]);
      expect(locator.boundingBox.mock.invocationCallOrder[0]).toBeGreaterThan(
        locator.scrollIntoViewIfNeeded.mock.invocationCallOrder[0],
      );
      expect(mockAnalyze).toHaveBeenCalledTimes(2);
    });
  }

  it("rejects conflicting capture modes before readiness", async () => {
    const { page, locator } = fixture();
    await expect(
      takeAccessibleScreenshot(page as any, makeTestInfo() as any, {
        clipLocator: locator as any,
        clip: { x: 0, y: 0, width: 1, height: 1 },
      }),
    ).rejects.toThrow("cannot be combined");
    await expect(
      takeAccessibleScreenshot(
        page as any,
        makeTestInfo() as any,
        { clipLocator: locator as any },
        undefined,
        locator as any,
      ),
    ).rejects.toThrow("cannot be combined");
    expect(mockWaitForFrames).not.toHaveBeenCalled();
  });

  it("preserves existing raw clip and locator screenshot paths", async () => {
    const page = {} as any;
    const locator = {} as any;
    const clip = { x: 5, y: 10, width: 100, height: 80 };
    await takeAccessibleScreenshot(page, makeTestInfo() as any, { clip });
    expect(mockToHaveScreenshot).toHaveBeenLastCalledWith({
      timeout: 10000,
      clip,
    });
    await takeAccessibleScreenshot(
      page,
      makeTestInfo() as any,
      {},
      undefined,
      locator,
    );
    expect(mockExpectSoft).toHaveBeenCalledWith(locator);
    expect(mockToHaveScreenshot).toHaveBeenLastCalledWith({ timeout: 10000 });
  });

  it("rejects a clip locator from a different page", async () => {
    const { locator } = fixture();
    await expect(
      takeAccessibleScreenshot({} as any, makeTestInfo() as any, {
        clipLocator: locator as any,
      }),
    ).rejects.toThrow("must belong");
    expect(mockWaitForFrames).not.toHaveBeenCalled();
  });

  it("rejects missing and zero-sized bounds and restores capture state", async () => {
    for (const bounds of [null, { x: 0, y: 0, width: 0.2, height: 1 }]) {
      const { page, locator } = fixture();
      locator.boundingBox.mockResolvedValue(bounds as any);
      await expect(
        takeAccessibleScreenshot(page as any, makeTestInfo() as any, {
          clipLocator: locator as any,
        }),
      ).rejects.toThrow(/bounding box|positive rounded/);
    }
    expect(mockRestoreVideoPlayback).toHaveBeenCalledTimes(2);
    expect(mockToHaveScreenshot).not.toHaveBeenCalled();
  });
});
