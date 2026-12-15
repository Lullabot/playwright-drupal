import { describe, expect, it } from "vitest";
import {
  findDuplicateLinkNames,
  normalizeLinkName,
  normalizeLinkUrl,
} from "./duplicate-link-names.js";

describe("normalizeLinkName", () => {
  it("trims, collapses whitespace and lower-cases", () => {
    expect(normalizeLinkName("  Read\n\t  MORE  ")).toBe("read more");
  });
});

describe("normalizeLinkUrl", () => {
  it.each([
    ["https://x.test/about/", "https://x.test/about"],
    ["https://x.test/about?", "https://x.test/about"],
    ["https://x.test/about#", "https://x.test/about"],
    ["https://x.test/about/?#", "https://x.test/about"],
    ["https://x.test/", "https://x.test/"],
    ["https://x.test/search?q=a#", "https://x.test/search?q=a"],
    ["not a url", "not a url"],
  ])("normalizes %s to %s", (url, expected) => {
    expect(normalizeLinkUrl(url)).toBe(expected);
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

  it("treats spellings of the same address as one destination", () => {
    expect(
      findDuplicateLinkNames(
        [
          { selector: "#a", name: "About", href: "https://x.test/about" },
          { selector: "#b", name: "About", href: "https://x.test/about/" },
          { selector: "#c", name: "About", href: "https://x.test/about?#" },
          { selector: "#d", name: "Home", href: "https://x.test/page/#top" },
          { selector: "#e", name: "Home", href: "https://x.test/page" },
        ],
        "https://x.test/page/",
      ),
    ).toEqual([]);
  });

  it("treats different query strings as different destinations", () => {
    const findings = findDuplicateLinkNames(
      [
        { selector: "#a", name: "Results", href: "https://x.test/s?q=a" },
        { selector: "#b", name: "Results", href: "https://x.test/s?q=b" },
      ],
      "https://x.test/",
    );
    expect(findings).toHaveLength(1);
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
