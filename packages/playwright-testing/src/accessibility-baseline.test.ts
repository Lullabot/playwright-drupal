import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// Mock AxeBuilder — must be hoisted since vi.mock is hoisted
const { mockAnalyze, MockAxeBuilder } = vi.hoisted(() => {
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

// Mock @playwright/test
const { mockToMatchSnapshot, mockToBe, mockExpectSoft, mockExpectHard } =
  vi.hoisted(() => {
    const mockToMatchSnapshot = vi.fn();
    const mockToBe = vi.fn();
    const mockExpectSoft = vi.fn(() => ({
      toMatchSnapshot: mockToMatchSnapshot,
      toHaveScreenshot: vi.fn(),
    }));
    const mockExpectHard = vi.fn(() => ({
      toMatchSnapshot: mockToMatchSnapshot,
      toBe: mockToBe,
    }));
    return { mockToMatchSnapshot, mockToBe, mockExpectSoft, mockExpectHard };
  });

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

// These tests cover the axe scans; the accessible names, focus states and
// keyboard trap checks are covered by their own tests and find nothing here.
vi.mock("./accessible-names", () => ({
  collectAccessibleNameFindings: vi.fn().mockResolvedValue([]),
}));
vi.mock("./focus-state-contrast", () => ({
  collectFocusStateContrastFindings: vi.fn().mockResolvedValue([]),
}));
vi.mock("./keyboard-traps", () => ({
  collectKeyboardTrapFindings: vi.fn().mockResolvedValue([]),
}));

import { checkAccessibility } from "./accessible-screenshot";
import { dispatchAssertion } from "./internal/a11y-dispatch";
import {
  defineAccessibilityBaseline,
  AccessibilityBaseline,
} from "./accessibility-baseline";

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

function makeTestInfo(opts?: {
  updateSnapshots?: "all" | "changed" | "missing" | "none";
  snapshotsDir?: string;
  title?: string;
}) {
  // Default to `updateSnapshots: 'all'` so that, in the absence of an
  // explicit `baseline` option, the dispatch routes to snapshot mode (the
  // legacy behavior these tests were originally written against). Tests
  // that want to exercise on-disk baseline mode override this.
  const dir = opts?.snapshotsDir ?? "/tmp/__a11y_test_snapshots__";
  const title = opts?.title ?? "mocked test";
  return {
    testId: `mocked-${Math.random()}`,
    title,
    titlePath: ["file.spec.ts", title],
    annotations: [] as Array<{ type: string; description?: string }>,
    attach: vi.fn().mockResolvedValue(undefined),
    snapshotPath: (...segs: string[]) => `${dir}/${segs.join("/")}`,
    config: { updateSnapshots: opts?.updateSnapshots ?? "all" },
  };
}

function makePage() {
  return {
    evaluate: vi.fn().mockResolvedValue(undefined),
    screenshot: vi.fn().mockResolvedValue(Buffer.from("fake-png")),
  };
}

function makeViolation(
  rule: string,
  targets: string[][],
  extras?: { description?: string; impact?: string; helpUrl?: string },
) {
  return {
    id: rule,
    description: extras?.description ?? `Description for ${rule}`,
    impact: extras?.impact ?? "serious",
    helpUrl:
      extras?.helpUrl ?? `https://dequeuniversity.com/rules/axe/4.8/${rule}`,
    nodes: targets.map((targetArr) => ({
      target: targetArr,
    })),
  };
}

describe("accessibility baseline", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAnalyze.mockResolvedValue(makeAxeResults());
  });

  describe("defineAccessibilityBaseline", () => {
    it("returns the entries unchanged", () => {
      const entries: AccessibilityBaseline = [
        {
          rule: "color-contrast",
          targets: ["#sidebar .tag"],
          reason: "Known issue",
          willBeFixedIn: "PROJ-123",
        },
      ];
      expect(defineAccessibilityBaseline(entries)).toBe(entries);
    });

    it("requires a substantive reason and tracking reference for every waiver", () => {
      expect(() =>
        defineAccessibilityBaseline([
          {
            rule: "image-alt",
            targets: ["img"],
            reason: "",
            willBeFixedIn: "PROJ-1",
          },
        ]),
      ).toThrow("reason");
      expect(() =>
        defineAccessibilityBaseline([
          {
            rule: "image-alt",
            targets: ["img"],
            reason: "Known issue",
            willBeFixedIn: "TODO",
          },
        ]),
      ).toThrow("willBeFixedIn");
    });

    it("rejects duplicate waivers for the same rule and target", () => {
      expect(() =>
        defineAccessibilityBaseline([
          {
            rule: "image-alt",
            targets: ["img.hero"],
            reason: "First",
            willBeFixedIn: "PROJ-1",
          },
          {
            rule: "image-alt",
            targets: ["img.hero"],
            reason: "Second",
            willBeFixedIn: "PROJ-2",
          },
        ]),
      ).toThrow("duplicate");
    });
  });

  describe("baseline matching", () => {
    it("suppresses violations that match a baseline entry (exact rule + target)", async () => {
      const wcagResults = makeAxeResults({
        violations: [makeViolation("color-contrast", [["#sidebar .tag"]])],
      });
      mockAnalyze.mockResolvedValue(wcagResults);

      const testInfo = makeTestInfo();
      const baseline: AccessibilityBaseline = [
        {
          rule: "color-contrast",
          targets: ["#sidebar .tag"],
          reason: "Known issue",
          willBeFixedIn: "PROJ-123",
        },
      ];

      await checkAccessibility(makePage() as any, testInfo as any, {
        bestPracticeMode: "off",
        baseline,
      });

      // Should not call toBe (no failure)
      expect(mockToBe).not.toHaveBeenCalled();
      // Should not call toMatchSnapshot (baseline mode skips it)
      expect(mockToMatchSnapshot).not.toHaveBeenCalled();
    });

    it("suppresses violations with normalized ID match (--UNIQUE-ID replacement)", async () => {
      const wcagResults = makeAxeResults({
        violations: [makeViolation("color-contrast", [["#edit-field--42"]])],
      });
      mockAnalyze.mockResolvedValue(wcagResults);

      const testInfo = makeTestInfo();
      const baseline: AccessibilityBaseline = [
        {
          rule: "color-contrast",
          targets: ["#edit-field--UNIQUE-ID"],
          reason: "Dynamic ID",
          willBeFixedIn: "PROJ-456",
        },
      ];

      await checkAccessibility(makePage() as any, testInfo as any, {
        bestPracticeMode: "off",
        baseline,
      });

      expect(mockToBe).not.toHaveBeenCalled();
      expect(mockToMatchSnapshot).not.toHaveBeenCalled();
    });

    it("fails on unmatched violations with full details", async () => {
      const wcagResults = makeAxeResults({
        violations: [
          makeViolation(
            "color-contrast",
            [["#sidebar .tag", ".footer__copyright"]],
            {
              description:
                "Elements must meet minimum color contrast ratio thresholds",
              impact: "serious",
              helpUrl:
                "https://dequeuniversity.com/rules/axe/4.8/color-contrast",
            },
          ),
        ],
      });
      mockAnalyze.mockResolvedValue(wcagResults);

      const testInfo = makeTestInfo();
      await checkAccessibility(makePage() as any, testInfo as any, {
        bestPracticeMode: "off",
        baseline: [],
      });

      expect(mockToBe).toHaveBeenCalled();
      // First arg is null, second is the message string
      const failureMessage = mockExpectHard.mock.calls.find(
        (call: any[]) => call.length >= 2 && typeof call[1] === "string",
      )?.[1] as string;

      expect(failureMessage).toContain("color-contrast");
      expect(failureMessage).toContain("serious");
      expect(failureMessage).toContain(
        "Elements must meet minimum color contrast ratio thresholds",
      );
      expect(failureMessage).toContain(
        "https://dequeuniversity.com/rules/axe/4.8/color-contrast",
      );
      expect(failureMessage).toContain("#sidebar .tag");
      expect(failureMessage).toContain(".footer__copyright");
    });
  });

  describe("stale detection", () => {
    it("reports stale baseline entries with annotations", async () => {
      const wcagResults = makeAxeResults({ violations: [] });
      mockAnalyze.mockResolvedValue(wcagResults);

      const testInfo = makeTestInfo();
      const baseline: AccessibilityBaseline = [
        {
          rule: "color-contrast",
          targets: ["#old-element"],
          reason: "Was broken",
          willBeFixedIn: "PROJ-789",
        },
      ];

      await checkAccessibility(makePage() as any, testInfo as any, {
        bestPracticeMode: "off",
        baseline,
      });

      const staleAnnotations = testInfo.annotations.filter(
        (a) => a.type === "Stale a11y baseline entry",
      );
      expect(staleAnnotations).toHaveLength(1);
      expect(staleAnnotations[0].description).toContain("color-contrast");
      expect(staleAnnotations[0].description).toContain("#old-element");
      expect(staleAnnotations[0].description).toContain("no longer detected");
    });

    it.each([
      { name: "best-practice", bp: ["page-has-heading-one"], wcag: [] },
      { name: "WCAG", bp: [], wcag: ["image-alt"] },
      { name: "both scans", bp: ["page-has-heading-one"], wcag: ["image-alt"] },
    ])(
      "does not mark entries matched by $name as stale",
      async ({ bp, wcag }) => {
        const rules = [...bp, ...wcag];
        const baseline: AccessibilityBaseline = rules.map((rule) => ({
          rule,
          targets: ["#known"],
          reason: "Known issue",
          willBeFixedIn: "PROJ-353",
        }));
        mockAnalyze
          .mockResolvedValueOnce(
            makeAxeResults({
              violations: bp.map((rule) => makeViolation(rule, [["#known"]])),
            }),
          )
          .mockResolvedValueOnce(
            makeAxeResults({
              violations: wcag.map((rule) => makeViolation(rule, [["#known"]])),
            }),
          );

        const testInfo = makeTestInfo();
        await checkAccessibility(makePage() as any, testInfo as any, {
          baseline,
        });

        expect(
          testInfo.annotations.filter(
            (a) => a.type === "Stale a11y baseline entry",
          ),
        ).toEqual([]);
        expect(
          testInfo.annotations.filter(
            (a) => a.type === "Baselined a11y violation",
          ),
        ).toHaveLength(rules.length);
        expect(
          testInfo.annotations.filter((a) =>
            a.description?.includes("new violations"),
          ),
        ).toEqual([
          {
            type: "Accessibility",
            description: `Best-practice scan: 0 new violations (${bp.length} baselined)`,
          },
          {
            type: "Accessibility",
            description: "Focus states check: 0 new violations (0 baselined)",
          },
          {
            type: "Accessibility",
            description: "Keyboard trap check: 0 new violations (0 baselined)",
          },
          {
            type: "Accessibility",
            description: `WCAG scan: 0 new violations (${wcag.length} baselined)`,
          },
        ]);
        expect(mockToBe).not.toHaveBeenCalled();
      },
    );

    it("reports entries unmatched by either scan only once", async () => {
      const testInfo = makeTestInfo();
      await checkAccessibility(makePage() as any, testInfo as any, {
        baseline: [
          {
            rule: "page-has-heading-one",
            targets: ["html"],
            reason: "Was broken",
            willBeFixedIn: "PROJ-353",
          },
        ],
      });

      expect(
        testInfo.annotations.filter(
          (a) => a.type === "Stale a11y baseline entry",
        ),
      ).toEqual([
        {
          type: "Stale a11y baseline entry",
          description: "page-has-heading-one on html — no longer detected",
        },
      ]);
    });

    it("does not carry baseline matches into later checks in the same test", async () => {
      const baseline: AccessibilityBaseline = [
        {
          rule: "page-has-heading-one",
          targets: ["html"],
          reason: "Known issue",
          willBeFixedIn: "PROJ-353",
        },
      ];
      mockAnalyze.mockResolvedValueOnce(
        makeAxeResults({
          violations: [makeViolation("page-has-heading-one", [["html"]])],
        }),
      );
      const testInfo = makeTestInfo();
      await checkAccessibility(makePage() as any, testInfo as any, {
        baseline,
      });
      expect(
        testInfo.annotations.filter(
          (a) => a.type === "Stale a11y baseline entry",
        ),
      ).toEqual([]);

      await checkAccessibility(makePage() as any, testInfo as any, {
        baseline,
      });
      expect(
        testInfo.annotations.filter(
          (a) => a.type === "Stale a11y baseline entry",
        ),
      ).toHaveLength(1);
    });

    it("reports stale entries before an unmatched WCAG violation throws", async () => {
      const baseline: AccessibilityBaseline = [
        {
          rule: "page-has-heading-one",
          targets: ["html"],
          reason: "Known issue",
          willBeFixedIn: "PROJ-353",
        },
        {
          rule: "heading-order",
          targets: ["h3"],
          reason: "Was broken",
          willBeFixedIn: "PROJ-354",
        },
      ];
      mockAnalyze
        .mockResolvedValueOnce(
          makeAxeResults({
            violations: [makeViolation("page-has-heading-one", [["html"]])],
          }),
        )
        .mockResolvedValueOnce(
          makeAxeResults({
            violations: [makeViolation("image-alt", [["img"]])],
          }),
        );
      mockToBe.mockImplementationOnce(() => {
        throw new Error("new WCAG violation");
      });
      const testInfo = makeTestInfo();

      await expect(
        checkAccessibility(makePage() as any, testInfo as any, { baseline }),
      ).rejects.toThrow("new WCAG violation");

      expect(
        testInfo.annotations.filter(
          (a) => a.type === "Stale a11y baseline entry",
        ),
      ).toEqual([
        {
          type: "Stale a11y baseline entry",
          description: "heading-order on h3 — no longer detected",
        },
      ]);
      expect(mockExpectHard).toHaveBeenCalledWith(
        null,
        expect.stringContaining("image-alt"),
      );
    });
  });

  describe("snapshot bypass", () => {
    it("does NOT call toMatchSnapshot when baseline is active", async () => {
      const wcagResults = makeAxeResults({ violations: [] });
      mockAnalyze.mockResolvedValue(wcagResults);

      const testInfo = makeTestInfo();
      await checkAccessibility(makePage() as any, testInfo as any, {
        bestPracticeMode: "off",
        baseline: [],
      });

      expect(mockToMatchSnapshot).not.toHaveBeenCalled();
    });

    it("calls toMatchSnapshot when no baseline is provided", async () => {
      const testInfo = makeTestInfo();
      await checkAccessibility(makePage() as any, testInfo as any, {
        bestPracticeMode: "off",
      });

      expect(mockToMatchSnapshot).toHaveBeenCalled();
    });
  });

  describe("copy-pasteable baseline entry in failure message", () => {
    it("includes a copy-pasteable entry for unmatched violations", async () => {
      const wcagResults = makeAxeResults({
        violations: [makeViolation("image-alt", [["img.hero"]])],
      });
      mockAnalyze.mockResolvedValue(wcagResults);

      const testInfo = makeTestInfo();
      await checkAccessibility(makePage() as any, testInfo as any, {
        bestPracticeMode: "off",
        baseline: [],
      });

      const failureMessage = mockExpectHard.mock.calls.find(
        (call: any[]) => call.length >= 2 && typeof call[1] === "string",
      )?.[1] as string;

      expect(failureMessage).toContain("rule: 'image-alt'");
      expect(failureMessage).toContain("targets: ['img.hero']");
      expect(failureMessage).toContain("reason:");
      expect(failureMessage).toContain("willBeFixedIn:");
      expect(failureMessage).toContain(
        "Add to your baseline to accept this violation:",
      );
    });
  });

  describe("baseline annotations", () => {
    it("pushes Baselined a11y violation annotations for matched violations", async () => {
      const wcagResults = makeAxeResults({
        violations: [makeViolation("color-contrast", [["#sidebar .tag"]])],
      });
      mockAnalyze.mockResolvedValue(wcagResults);

      const testInfo = makeTestInfo();
      const baseline: AccessibilityBaseline = [
        {
          rule: "color-contrast",
          targets: ["#sidebar .tag"],
          reason: "Known issue",
          willBeFixedIn: "PROJ-123",
        },
      ];

      await checkAccessibility(makePage() as any, testInfo as any, {
        bestPracticeMode: "off",
        baseline,
      });

      const baselinedAnnotations = testInfo.annotations.filter(
        (a) => a.type === "Baselined a11y violation",
      );
      expect(baselinedAnnotations).toHaveLength(1);
      expect(baselinedAnnotations[0].description).toBe(
        "color-contrast: Known issue — PROJ-123",
      );
    });

    it("pushes Stale a11y baseline entry annotations for unmatched baseline entries", async () => {
      const wcagResults = makeAxeResults({ violations: [] });
      mockAnalyze.mockResolvedValue(wcagResults);

      const testInfo = makeTestInfo();
      const baseline: AccessibilityBaseline = [
        {
          rule: "old-rule",
          targets: [".gone"],
          reason: "Was broken",
          willBeFixedIn: "PROJ-999",
        },
      ];

      await checkAccessibility(makePage() as any, testInfo as any, {
        bestPracticeMode: "off",
        baseline,
      });

      const staleAnnotations = testInfo.annotations.filter(
        (a) => a.type === "Stale a11y baseline entry",
      );
      expect(staleAnnotations).toHaveLength(1);
      expect(staleAnnotations[0].description).toBe(
        "old-rule on .gone — no longer detected",
      );
    });
  });

  describe("baseline summary annotation", () => {
    it("includes correct counts in summary annotation", async () => {
      const wcagResults = makeAxeResults({
        violations: [
          makeViolation("color-contrast", [["#sidebar .tag"]]),
          makeViolation("image-alt", [["img.hero"]]),
        ],
      });
      mockAnalyze.mockResolvedValue(wcagResults);

      const testInfo = makeTestInfo();
      const baseline: AccessibilityBaseline = [
        {
          rule: "color-contrast",
          targets: ["#sidebar .tag"],
          reason: "Known",
          willBeFixedIn: "PROJ-1",
        },
      ];

      await checkAccessibility(makePage() as any, testInfo as any, {
        bestPracticeMode: "off",
        baseline,
      });

      const summaryAnnotations = testInfo.annotations.filter(
        (a) =>
          a.type === "Accessibility" && a.description?.includes("baselined"),
      );
      expect(summaryAnnotations.map((a) => a.description)).toEqual([
        "Focus states check: 0 new violations (0 baselined)",
        "Keyboard trap check: 0 new violations (0 baselined)",
        "WCAG scan: 1 new violations (1 baselined)",
      ]);
    });
  });

  describe("snapshot-mode baseline suggestions", () => {
    it("attaches baseline suggestions when violations exist in snapshot mode", async () => {
      const wcagResults = makeAxeResults({
        violations: [makeViolation("color-contrast", [["#sidebar .tag"]])],
      });
      mockAnalyze.mockResolvedValue(wcagResults);

      const testInfo = makeTestInfo();
      await checkAccessibility(makePage() as any, testInfo as any, {
        bestPracticeMode: "off",
      });

      // Should attach a11y-baseline-suggestions
      expect(testInfo.attach).toHaveBeenCalledWith(
        "a11y-baseline-suggestions",
        expect.objectContaining({
          contentType: "text/plain",
        }),
      );

      // Check the attachment body contains the suggestion
      const attachCall = testInfo.attach.mock.calls.find(
        (call: any[]) => call[0] === "a11y-baseline-suggestions",
      );
      expect(attachCall).toBeTruthy();
      const body = attachCall![1].body as string;
      expect(body).toContain("rule: 'color-contrast'");
      expect(body).toContain("targets: ['#sidebar .tag']");

      // Should push annotation about switching to baseline mode
      const baselineHintAnnotation = testInfo.annotations.find((a) =>
        a.description?.includes("switch to baseline mode"),
      );
      expect(baselineHintAnnotation).toBeTruthy();
      expect(baselineHintAnnotation!.type).toBe("Accessibility");
    });

    it("does not attach baseline suggestions when no violations in snapshot mode", async () => {
      const wcagResults = makeAxeResults({ violations: [] });
      mockAnalyze.mockResolvedValue(wcagResults);

      const testInfo = makeTestInfo();
      await checkAccessibility(makePage() as any, testInfo as any, {
        bestPracticeMode: "off",
      });

      expect(testInfo.attach).not.toHaveBeenCalledWith(
        "a11y-baseline-suggestions",
        expect.anything(),
      );
    });
  });

  describe("on-disk baseline (new default for snapshotless tests)", () => {
    let tmpDir: string;
    let originalCI: string | undefined;

    beforeEach(async () => {
      const fs = await import("fs");
      const os = await import("os");
      const path = await import("path");
      tmpDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "a11y-disp-"));
      originalCI = process.env.CI;
      delete process.env.CI;
    });

    afterEach(async () => {
      const fs = await import("fs");
      await fs.promises.rm(tmpDir, { recursive: true, force: true });
      if (originalCI === undefined) delete process.env.CI;
      else process.env.CI = originalCI;
    });

    it("seeds an empty baseline file when no violations and no snapshot exist (local)", async () => {
      mockAnalyze.mockResolvedValue(makeAxeResults({ violations: [] }));

      const testInfo = makeTestInfo({
        updateSnapshots: "none",
        snapshotsDir: tmpDir,
        title: "clean test",
      });
      await checkAccessibility(makePage() as any, testInfo as any, {
        bestPracticeMode: "off",
      });

      const fs = await import("fs");
      const path = await import("path");
      const file = path.join(tmpDir, "clean-test-1.a11y-baseline.json");
      const written = JSON.parse(await fs.promises.readFile(file, "utf8"));
      expect(written.note).toBe("No accessibility violations found");
      expect(written.violations).toEqual([]);

      // Snapshot mode is NOT used; on-disk baseline mode used assertBaseline.
      expect(mockToMatchSnapshot).not.toHaveBeenCalled();
      // Test does not fail (no toBe call against a "baseline file present" sentinel).
      expect(mockToBe).not.toHaveBeenCalled();
    });

    it("seeds a TODO-prompted baseline file when violations exist and no snapshot (local)", async () => {
      mockAnalyze.mockResolvedValue(
        makeAxeResults({
          violations: [makeViolation("color-contrast", [["#footer .legal"]])],
        }),
      );

      const testInfo = makeTestInfo({
        updateSnapshots: "none",
        snapshotsDir: tmpDir,
        title: "with violations",
      });
      await checkAccessibility(makePage() as any, testInfo as any, {
        bestPracticeMode: "off",
      });

      const fs = await import("fs");
      const path = await import("path");
      const file = path.join(tmpDir, "with-violations-1.a11y-baseline.json");
      const written = JSON.parse(await fs.promises.readFile(file, "utf8"));
      expect(written.note).toMatch(/TODO/);
      expect(written.violations).toEqual([
        {
          rule: "color-contrast",
          targets: ["#footer .legal"],
          reason: "TODO",
          willBeFixedIn: "TODO",
        },
      ]);
      expect(mockToBe).not.toHaveBeenCalled();
    });

    it("fails the test on CI when seeding (mirrors Playwright missing-snapshot behaviour)", async () => {
      process.env.CI = "1";
      mockAnalyze.mockResolvedValue(
        makeAxeResults({
          violations: [makeViolation("color-contrast", [["#x"]])],
        }),
      );

      const testInfo = makeTestInfo({
        updateSnapshots: "none",
        snapshotsDir: tmpDir,
        title: "on ci",
      });
      await checkAccessibility(makePage() as any, testInfo as any, {
        bestPracticeMode: "off",
      });

      // File is still seeded.
      const fs = await import("fs");
      const path = await import("path");
      const file = path.join(tmpDir, "on-ci-1.a11y-baseline.json");
      expect(fs.existsSync(file)).toBe(true);

      // Test fails with the seed-and-commit directive.
      expect(mockToBe).toHaveBeenCalled();
      const failureMessage = mockExpectHard.mock.calls.find(
        (call: any[]) =>
          call.length >= 2 &&
          typeof call[1] === "string" &&
          call[1].includes("a11y baseline file was missing"),
      )?.[1] as string;
      expect(failureMessage).toContain(file);
      expect(failureMessage).toMatch(/commit it/i);
    });

    it("loads an existing on-disk baseline JSON and matches violations against it", async () => {
      mockAnalyze.mockResolvedValue(
        makeAxeResults({
          violations: [makeViolation("color-contrast", [["#known"]])],
        }),
      );

      // Pre-write a baseline.
      const fs = await import("fs");
      const path = await import("path");
      const file = path.join(tmpDir, "known-test-1.a11y-baseline.json");
      await fs.promises.writeFile(
        file,
        JSON.stringify({
          note: "Known issue tracked in PROJ-1.",
          violations: [
            {
              rule: "color-contrast",
              targets: ["#known"],
              reason: "Known",
              willBeFixedIn: "PROJ-1",
            },
          ],
        }),
      );

      const testInfo = makeTestInfo({
        updateSnapshots: "none",
        snapshotsDir: tmpDir,
        title: "known test",
      });
      await checkAccessibility(makePage() as any, testInfo as any, {
        bestPracticeMode: "off",
      });

      // Violation matched -> no failure.
      expect(mockToBe).not.toHaveBeenCalled();
      const baselined = testInfo.annotations.filter(
        (a) => a.type === "Baselined a11y violation",
      );
      expect(baselined).toHaveLength(1);
    });

    it("fails before scanning when an in-code baseline is not valid", async () => {
      mockAnalyze.mockResolvedValue(makeAxeResults());
      await expect(
        checkAccessibility(makePage() as any, makeTestInfo() as any, {
          bestPracticeMode: "off",
          baseline: [
            {
              rule: "color-contrast",
              targets: ["#known"],
              reason: "",
              willBeFixedIn: "PROJ-1",
            },
          ],
        }),
      ).rejects.toThrow(
        /^checkAccessibility: the in-code baseline is not valid: .*reason/,
      );
      expect(mockAnalyze).not.toHaveBeenCalled();
    });

    it("fails, naming the file, when a persisted waiver is still TODO", async () => {
      mockAnalyze.mockResolvedValue(
        makeAxeResults({
          violations: [makeViolation("color-contrast", [["#known"]])],
        }),
      );

      const fs = await import("fs");
      const path = await import("path");
      const file = path.join(tmpDir, "unfinished-test-1.a11y-baseline.json");
      await fs.promises.writeFile(
        file,
        JSON.stringify({
          note: "Seeded",
          violations: [
            {
              rule: "color-contrast",
              targets: ["#known"],
              reason: "TODO",
              willBeFixedIn: "TODO",
            },
          ],
        }),
      );

      const testInfo = makeTestInfo({
        updateSnapshots: "none",
        snapshotsDir: tmpDir,
        title: "unfinished test",
      });
      // The rest of the checks still run: the invalid file is an assertion
      // failure that names the file, not an error thrown mid-check.
      await checkAccessibility(makePage() as any, testInfo as any, {
        bestPracticeMode: "off",
      });
      expect(mockExpectHard).toHaveBeenCalledWith(
        null,
        expect.stringMatching(
          /^WCAG scan: the baseline file .*unfinished-test-1\.a11y-baseline\.json is not valid: .*requires a reason.*Fill in reason and willBeFixedIn/s,
        ),
      );
      expect(mockToBe).toHaveBeenCalledWith(
        "a valid accessibility baseline file",
      );
    });

    it("keeps stale detection independent for each scan-specific on-disk baseline", async () => {
      const fs = await import("fs");
      const path = await import("path");
      await fs.promises.writeFile(
        path.join(tmpDir, "separate-scans-1.a11y-baseline-best-practice.json"),
        JSON.stringify({
          note: "Known best-practice violation.",
          violations: [
            {
              rule: "page-has-heading-one",
              targets: ["html"],
              reason: "Known",
              willBeFixedIn: "PROJ-353",
            },
          ],
        }),
      );
      await fs.promises.writeFile(
        path.join(tmpDir, "separate-scans-1.a11y-baseline.json"),
        JSON.stringify({
          note: "Previously broken image.",
          violations: [
            {
              rule: "image-alt",
              targets: ["img"],
              reason: "Was broken",
              willBeFixedIn: "PROJ-354",
            },
          ],
        }),
      );
      mockAnalyze.mockResolvedValueOnce(
        makeAxeResults({
          violations: [makeViolation("page-has-heading-one", [["html"]])],
        }),
      );

      const testInfo = makeTestInfo({
        updateSnapshots: "none",
        snapshotsDir: tmpDir,
        title: "separate scans",
      });
      await checkAccessibility(makePage() as any, testInfo as any);

      expect(
        testInfo.annotations.filter(
          (a) => a.type === "Baselined a11y violation",
        ),
      ).toEqual([
        {
          type: "Baselined a11y violation",
          description: "page-has-heading-one: Known — PROJ-353",
        },
      ]);
      expect(
        testInfo.annotations.filter(
          (a) => a.type === "Stale a11y baseline entry",
        ),
      ).toEqual([
        {
          type: "Stale a11y baseline entry",
          description: "image-alt on img — no longer detected",
        },
      ]);
      expect(mockToBe).not.toHaveBeenCalled();
    });

    it("produces per-call counter files for multi-call tests", async () => {
      mockAnalyze.mockResolvedValue(makeAxeResults({ violations: [] }));

      const testInfo = makeTestInfo({
        updateSnapshots: "none",
        snapshotsDir: tmpDir,
        title: "multi call",
      });
      await checkAccessibility(makePage() as any, testInfo as any, {
        bestPracticeMode: "off",
      });
      await checkAccessibility(makePage() as any, testInfo as any, {
        bestPracticeMode: "off",
      });

      const fs = await import("fs");
      const path = await import("path");
      const f1 = path.join(tmpDir, "multi-call-1.a11y-baseline.json");
      const f2 = path.join(tmpDir, "multi-call-2.a11y-baseline.json");
      expect(fs.existsSync(f1)).toBe(true);
      expect(fs.existsSync(f2)).toBe(true);
    });

    it("still uses snapshot mode when a legacy snapshot file exists for the test", async () => {
      mockAnalyze.mockResolvedValue(
        makeAxeResults({ violations: [makeViolation("image-alt", [["img"]])] }),
      );

      // Pre-create a Playwright-style snapshot file in the snapshots dir.
      const fs = await import("fs");
      const path = await import("path");
      await fs.promises.writeFile(
        path.join(tmpDir, "legacy-test-1.txt"),
        "[]\n",
      );

      const testInfo = makeTestInfo({
        updateSnapshots: "none",
        snapshotsDir: tmpDir,
        title: "legacy test",
      });
      await checkAccessibility(makePage() as any, testInfo as any, {
        bestPracticeMode: "off",
      });

      // A retry must stay in snapshot mode without creating TODO metadata.
      await checkAccessibility(
        makePage() as any,
        makeTestInfo({
          updateSnapshots: "none",
          snapshotsDir: tmpDir,
          title: "legacy test",
        }) as any,
        { bestPracticeMode: "off" },
      );
      expect(
        (await fs.promises.readdir(tmpDir)).filter((name) =>
          name.endsWith(".json"),
        ),
      ).toEqual([]);
      // Snapshot mode -> toMatchSnapshot was invoked.
      expect(mockToMatchSnapshot).toHaveBeenCalled();
    });

    it("uses on-disk baseline mode when updateSnapshots is 'missing' (Playwright's default)", async () => {
      mockAnalyze.mockResolvedValue(makeAxeResults({ violations: [] }));

      const testInfo = makeTestInfo({
        updateSnapshots: "missing",
        snapshotsDir: tmpDir,
        title: "default config",
      });
      await checkAccessibility(makePage() as any, testInfo as any, {
        bestPracticeMode: "off",
      });

      // Playwright's default config value is 'missing' — not an explicit user
      // opt-in via --update-snapshots. It must route to baseline mode so new
      // a11y tests default to baseline mode as documented.
      const fs = await import("fs");
      const path = await import("path");
      const file = path.join(tmpDir, "default-config-1.a11y-baseline.json");
      expect(fs.existsSync(file)).toBe(true);
      expect(mockToMatchSnapshot).not.toHaveBeenCalled();
    });

    it("uses snapshot mode when updateSnapshots is 'changed' (explicit --update-snapshots)", async () => {
      mockAnalyze.mockResolvedValue(makeAxeResults({ violations: [] }));

      const testInfo = makeTestInfo({
        updateSnapshots: "changed",
        snapshotsDir: tmpDir,
        title: "changed mode",
      });
      await checkAccessibility(makePage() as any, testInfo as any, {
        bestPracticeMode: "off",
      });

      expect(mockToMatchSnapshot).toHaveBeenCalled();
    });

    it("uses snapshot mode when updateSnapshots is 'all' (explicit --update-snapshots=all)", async () => {
      mockAnalyze.mockResolvedValue(makeAxeResults({ violations: [] }));

      const testInfo = makeTestInfo({
        updateSnapshots: "all",
        snapshotsDir: tmpDir,
        title: "all mode",
      });
      await checkAccessibility(makePage() as any, testInfo as any, {
        bestPracticeMode: "off",
      });

      expect(mockToMatchSnapshot).toHaveBeenCalled();
    });
  });

  describe("findings-only seeding for new check kinds", () => {
    let tmpDir: string;
    let originalCI: string | undefined;

    beforeEach(async () => {
      const fs = await import("fs");
      const os = await import("os");
      const path = await import("path");
      tmpDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "a11y-new-"));
      originalCI = process.env.CI;
      delete process.env.CI;
    });

    afterEach(async () => {
      const fs = await import("fs");
      await fs.promises.rm(tmpDir, { recursive: true, force: true });
      if (originalCI === undefined) delete process.env.CI;
      else process.env.CI = originalCI;
    });

    function checkCtx(testInfo: ReturnType<typeof makeTestInfo>, results: any) {
      return {
        testInfo: testInfo as any,
        results: results as any,
        scan: "focus-states" as const,
        expectFn: mockExpectHard as any,
        scanLabel: "Focus states check",
      };
    }

    it("passes and writes no file when there are no findings, locally and on CI, ignoring legacy snapshot routing", async () => {
      const fs = await import("fs");
      const path = await import("path");
      // A legacy snapshot and --update-snapshots=all would route wcag to
      // snapshot mode; new kinds must ignore both.
      await fs.promises.writeFile(path.join(tmpDir, "clean-1.txt"), "[]\n");

      for (const ci of [undefined, "1"]) {
        if (ci) process.env.CI = ci;
        const testInfo = makeTestInfo({
          updateSnapshots: "all",
          snapshotsDir: tmpDir,
          title: "clean",
        });
        await dispatchAssertion(checkCtx(testInfo, makeAxeResults()));
        expect(testInfo.annotations).toContainEqual({
          type: "Accessibility",
          description:
            "Focus states check: no findings; no baseline file required",
        });
        expect(testInfo.attach).not.toHaveBeenCalled();
      }

      expect(
        (await fs.promises.readdir(tmpDir)).filter((n) => n.endsWith(".json")),
      ).toEqual([]);
      expect(mockToMatchSnapshot).not.toHaveBeenCalled();
      expect(mockToBe).not.toHaveBeenCalled();
    });

    it("seeds as today when there are findings: annotate locally, attach and fail on CI", async () => {
      const fs = await import("fs");
      const path = await import("path");
      const results = makeAxeResults({
        violations: [makeViolation("link-name", [["a.icon"]])],
      });

      const local = makeTestInfo({
        updateSnapshots: "none",
        snapshotsDir: tmpDir,
        title: "local findings",
      });
      await dispatchAssertion(checkCtx(local, results));
      const localFile = path.join(
        tmpDir,
        "local-findings-1.a11y-baseline-focus-states.json",
      );
      expect(
        JSON.parse(await fs.promises.readFile(localFile, "utf8")).violations,
      ).toEqual([
        {
          rule: "link-name",
          targets: ["a.icon"],
          reason: "TODO",
          willBeFixedIn: "TODO",
        },
      ]);
      expect(local.annotations.map((a) => a.description)).toContain(
        `Focus states check: a11y baseline seeded at ${localFile} with 1 entries — fill in reason/willBeFixedIn before committing.`,
      );
      expect(mockToBe).not.toHaveBeenCalled();

      process.env.CI = "1";
      const ci = makeTestInfo({
        updateSnapshots: "none",
        snapshotsDir: tmpDir,
        title: "ci findings",
      });
      await dispatchAssertion(checkCtx(ci, results));
      const ciFile = path.join(
        tmpDir,
        "ci-findings-1.a11y-baseline-focus-states.json",
      );
      expect(fs.existsSync(ciFile)).toBe(true);
      expect(ci.attach).toHaveBeenCalledWith(
        "a11y-focus-states-baseline-seed",
        {
          path: ciFile,
          contentType: "application/json",
        },
      );
      expect(mockToBe).toHaveBeenCalledWith("a11y baseline file present");
    });

    it("matches an existing file with stale reporting", async () => {
      const fs = await import("fs");
      const path = await import("path");
      await fs.promises.writeFile(
        path.join(tmpDir, "existing-1.a11y-baseline-focus-states.json"),
        JSON.stringify({
          note: "Known.",
          violations: [
            {
              rule: "link-name",
              targets: ["a.icon"],
              reason: "Icon link",
              willBeFixedIn: "PROJ-1",
            },
            {
              rule: "button-name",
              targets: ["button.x"],
              reason: "Fixed already",
              willBeFixedIn: "PROJ-2",
            },
          ],
        }),
      );
      const testInfo = makeTestInfo({
        updateSnapshots: "none",
        snapshotsDir: tmpDir,
        title: "existing",
      });
      await dispatchAssertion(
        checkCtx(
          testInfo,
          makeAxeResults({
            violations: [makeViolation("link-name", [["a.icon"]])],
          }),
        ),
      );
      expect(testInfo.annotations).toContainEqual({
        type: "Baselined a11y violation",
        description: "link-name: Icon link — PROJ-1",
      });
      expect(testInfo.annotations).toContainEqual({
        type: "Stale a11y baseline entry",
        description: "button-name on button.x — no longer detected",
      });
      expect(mockToBe).not.toHaveBeenCalled();
    });
  });
});
