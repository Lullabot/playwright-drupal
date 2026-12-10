import { describe, expect, it } from "vitest";
import { buildStateContrastFindings } from "./state-contrast-findings";

describe("buildStateContrastFindings", () => {
  it("reports each node once per state, hover findings first", () => {
    const findings = buildStateContrastFindings([
      // A link inside a focusable card is reached through both candidates.
      { state: "focus", target: ".card a" },
      { state: "hover", target: ".card a" },
      { state: "focus", target: ".card a" },
      { state: "hover", target: "#other" },
    ]);

    expect(findings.map((f) => [f.rule, ...f.targets])).toEqual([
      ["hover-state-color-contrast", ".card a"],
      ["hover-state-color-contrast", "#other"],
      ["focus-state-color-contrast", ".card a"],
    ]);
  });

  it("describes the measured contrast when axe provides it", () => {
    const [measured, unmeasured] = buildStateContrastFindings([
      {
        state: "hover",
        target: "a",
        fgColor: "#bbbbbb",
        bgColor: "#ffffff",
        contrastRatio: 1.92,
        expectedContrastRatio: "4.5:1",
        helpUrl: "https://example.test/color-contrast",
      },
      { state: "focus", target: "button" },
    ]);

    expect(measured.description).toBe(
      "Text colour contrast is 1.92:1 (#bbbbbb on #ffffff) when hovered; expected 4.5:1",
    );
    expect(measured.helpUrl).toBe("https://example.test/color-contrast");
    expect(unmeasured.description).toBe(
      "Text colour contrast is insufficient when focused",
    );
  });
});
