import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { promises as fs } from "fs";
import os from "os";
import path from "path";

const { mockToBe, mockExpectSoft, mockExpectHard } = vi.hoisted(() => {
  const mockToBe = vi.fn();
  const mockExpectSoft = vi.fn(() => ({ toBe: mockToBe }));
  const mockExpectHard = vi.fn(() => ({ toBe: mockToBe }));
  return { mockToBe, mockExpectSoft, mockExpectHard };
});

vi.mock("@playwright/test", () => ({
  expect: Object.assign(mockExpectHard, { soft: mockExpectSoft }),
}));

import {
  assertCheckFindings,
  findingsToAxeResults,
  isExcluded,
  type CheckFinding,
} from "./a11y-check-findings";

function makeTestInfo(dir: string, title: string) {
  return {
    testId: `${title}-${Math.random()}`,
    title,
    titlePath: ["file.spec.ts", title],
    annotations: [] as Array<{ type: string; description?: string }>,
    attach: vi.fn().mockResolvedValue(undefined),
    snapshotPath: (...segs: string[]) => path.join(dir, ...segs),
    // Would route axe scans to legacy snapshot mode; checks must ignore it.
    config: { updateSnapshots: "all" },
  } as any;
}

const findings: CheckFinding[] = [
  {
    rule: "duplicate-link-name",
    targets: ["#nav--42 > a", "footer a"],
    description: 'Links named "Read more" go to different URLs',
  },
  {
    rule: "duplicate-link-name",
    targets: [".teaser a"],
    description: 'Links named "Details" go to different URLs',
    helpUrl: "https://example.com/help",
    impact: "moderate",
  },
];

describe("check findings", () => {
  let dir: string;
  let originalCI: string | undefined;

  beforeEach(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), "a11y-findings-"));
    originalCI = process.env.CI;
    delete process.env.CI;
    vi.clearAllMocks();
  });

  afterEach(async () => {
    await fs.rm(dir, { recursive: true, force: true });
    if (originalCI === undefined) delete process.env.CI;
    else process.env.CI = originalCI;
  });

  it("converts each finding to its own axe violation with one node per target", () => {
    const results = findingsToAxeResults(findings);

    expect(results.violations).toHaveLength(2);
    expect(results.violations[0]).toMatchObject({
      id: "duplicate-link-name",
      description: 'Links named "Read more" go to different URLs',
      impact: "serious",
      nodes: [{ target: ["#nav--42 > a"] }, { target: ["footer a"] }],
    });
    expect(results.violations[0].helpUrl).toMatch(/^https:\/\//);
    expect(results.violations[1]).toMatchObject({
      helpUrl: "https://example.com/help",
      impact: "moderate",
    });
    expect(results.passes).toEqual([]);
  });

  it("seeds a per-kind baseline with normalized targets, and passes without a file when clean", async () => {
    const seeded = makeTestInfo(dir, "seeded");
    await assertCheckFindings(
      seeded,
      "focus-states",
      "Focus states check",
      findings,
    );

    const file = path.join(dir, "seeded-1.a11y-baseline-focus-states.json");
    const written = JSON.parse(await fs.readFile(file, "utf8"));
    expect(written.violations.map((v: any) => v.targets)).toEqual([
      ["#nav--UNIQUE-ID > a", "footer a"],
      [".teaser a"],
    ]);

    const clean = makeTestInfo(dir, "clean");
    await assertCheckFindings(clean, "keyboard", "Keyboard check", []);
    expect(
      (await fs.readdir(dir)).filter((n) => n.startsWith("clean")),
    ).toEqual([]);
    expect(mockToBe).not.toHaveBeenCalled();
  });

  it("asserts unmatched findings softly against an in-code baseline", async () => {
    const testInfo = makeTestInfo(dir, "in code");
    await assertCheckFindings(
      testInfo,
      "focus-states",
      "Focus state check",
      findings,
      [
        {
          rule: "duplicate-link-name",
          targets: ["footer a"],
          reason: "Known",
          willBeFixedIn: "PROJ-1",
        },
      ],
    );

    expect(testInfo.annotations).toContainEqual({
      type: "Accessibility",
      description: "Focus state check: 1 new violations (1 baselined)",
    });
    expect(mockExpectSoft).toHaveBeenCalledTimes(1);
    expect(mockExpectHard).not.toHaveBeenCalled();
    expect(mockExpectSoft.mock.calls[0]).toEqual([
      null,
      expect.stringContaining('Targets: [".teaser a"]'),
    ]);
  });

  it("isExcluded matches an excluded element or any of its ancestors", () => {
    const el = {
      closest: (selector: string) => (selector === ".skip" ? {} : null),
    } as unknown as Element;

    expect(isExcluded(el, [".other", ".skip"])).toBe(true);
    expect(isExcluded(el, [".other"])).toBe(false);
    expect(isExcluded(el, [])).toBe(false);
  });
});
