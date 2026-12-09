import { describe, expect, it } from "vitest";
import {
  findDuplicateLinkNames,
  normalizeLinkName,
} from "./duplicate-link-names.js";

describe("normalizeLinkName", () => {
  it("trims, collapses whitespace and lower-cases", () => {
    expect(normalizeLinkName("  Read\n\t  MORE  ")).toBe("read more");
  });
});

describe("findDuplicateLinkNames", () => {
  it("groups links whose normalized names match but URLs differ", () => {
    const findings = findDuplicateLinkNames(
      [
        { selector: "#a", name: "Read more", href: "https://x.test/one" },
        { selector: "#b", name: "Other", href: "https://x.test/two" },
        { selector: "#c", name: " read   MORE ", href: "https://x.test/two" },
        { selector: "#d", name: "Read more", href: "https://x.test/one" },
      ],
      "https://x.test/",
    );

    expect(findings).toHaveLength(1);
    expect(findings[0].rule).toBe("duplicate-link-name");
    expect(findings[0].targets).toEqual(["#a", "#c", "#d"]);
    expect(findings[0].description).toContain('"Read more"');
    expect(findings[0].description).toContain("2 different URLs");
  });

  it("treats same-page fragment links as one destination", () => {
    expect(
      findDuplicateLinkNames(
        [
          { selector: "#a", name: "Top", href: "https://x.test/page#top" },
          { selector: "#b", name: "Top", href: "https://x.test/page#main" },
          { selector: "#c", name: "Top", href: "https://x.test/page" },
        ],
        "https://x.test/page#current",
      ),
    ).toEqual([]);
  });

  it("treats other-page links differing by fragment as different", () => {
    const findings = findDuplicateLinkNames(
      [
        { selector: "#a", name: "Answer", href: "https://x.test/faq#q1" },
        { selector: "#b", name: "Answer", href: "https://x.test/faq#q2" },
      ],
      "https://x.test/page",
    );
    expect(findings).toHaveLength(1);
    expect(findings[0].targets).toEqual(["#a", "#b"]);
  });

  it("ignores links with an empty name", () => {
    expect(
      findDuplicateLinkNames(
        [
          { selector: "#a", name: "  ", href: "https://x.test/one" },
          { selector: "#b", name: "", href: "https://x.test/two" },
        ],
        "https://x.test/",
      ),
    ).toEqual([]);
  });
});
