import { test, expect, type Page } from "@playwright/test";
import {
  checkAccessibleNames,
  collectAccessibleNameFindings,
} from "@lullabot/playwright-testing";
import { load } from "./fixtures";

test("checkAccessibleNames notes a clean page", async ({ page }, testInfo) => {
  await load(
    page,
    `<main><a href="/one">First article</a><a href="/two">Second article</a></main>`,
  );

  await checkAccessibleNames(page, testInfo);

  expect(testInfo.annotations).toContainEqual({
    type: "Accessibility",
    description: "Accessible names check: no warnings",
  });
});

test("checkAccessibleNames warns about duplicate link names without failing", async ({
  page,
}, testInfo) => {
  await load(
    page,
    `<main>
       <h2>State of Iowa</h2><a id="one" href="/iowa">Read case study</a>
       <h2>GovHub</h2><a id="two" href="/govhub">Read case study</a>
     </main>`,
  );

  await checkAccessibleNames(page, testInfo);

  const warnings = testInfo.annotations.filter(
    (a) => a.type === "Accessibility warning",
  );
  expect(warnings).toHaveLength(1);
  expect(warnings[0].description).toMatch(
    /^Accessible names check: 2 links share the accessible name "Read case study" but go to 2 different URLs\. This fails WCAG 2\.4\.9 .* Links: #one, #two\. This is a warning and does not fail the test\.$/,
  );
  // A warning is not a failure, and no baseline file is written.
  expect(testInfo.errors).toEqual([]);
  expect(
    testInfo.annotations.some((a) => a.description?.includes("baseline")),
  ).toBe(false);
});

const visuallyHidden =
  "position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap";

test.describe("duplicate-link-name", () => {
  test("two same-named links to different URLs give one finding", async ({
    page,
  }) => {
    await load(
      page,
      `<main>
         <a id="one" href="/one">Read more</a>
         <a id="two" href="/two"> read
           MORE </a>
       </main>`,
    );

    const findings = await collectAccessibleNameFindings(page);

    expect(findings).toHaveLength(1);
    expect(findings[0].rule).toBe("duplicate-link-name");
    expect(findings[0].targets).toEqual(["#one", "#two"]);
    expect(findings[0].description).toContain("2 different URLs");
  });

  test("names computed with hidden text, aria-label and aria-labelledby", async ({
    page,
  }) => {
    await load(
      page,
      `<main>
         <a href="/one">Read more<span style="${visuallyHidden}"> about cats</span></a>
         <a href="/two">Read more<span style="${visuallyHidden}"> about dogs</span></a>
         <a href="/three" aria-label="Read more about birds">Read more</a>
         <span id="fish" hidden>Read more about fish</span>
         <a href="/four" aria-labelledby="fish">Read more</a>
         <a id="same" href="/five" aria-label="Same name">Click</a>
         <span id="same-label">Same name</span>
         <a id="same-2" href="/six" aria-labelledby="same-label">Here</a>
       </main>`,
    );

    const findings = await collectAccessibleNameFindings(page);

    // Only the aria-label / aria-labelledby pair shares a computed name.
    expect(findings).toHaveLength(1);
    expect(findings[0].targets).toEqual(["#same", "#same-2"]);
  });

  // Served from a real URL so in-page anchors resolve against document.URL.
  async function serve(page: Page, html: string): Promise<void> {
    await page.route("https://example.test/**", (route) =>
      route.fulfill({
        contentType: "text/html",
        body: `<!doctype html><html lang="en"><head><title>Fixture</title></head><body>${html}</body></html>`,
      }),
    );
    await page.goto("https://example.test/page#intro");
  }

  test("same URL, or same-page anchors, is not a finding", async ({ page }) => {
    await serve(
      page,
      `<main id="main">
         <a href="/one">Details</a>
         <a href="https://example.test/one">Details</a>
         <a href="#top">Back to top</a>
         <a href="#main">Back to top</a>
         <a href="/page">Back to top</a>
       </main>`,
    );

    expect(await collectAccessibleNameFindings(page)).toEqual([]);
  });

  test("same-page anchors match even when a base element points elsewhere", async ({
    page,
  }) => {
    await serve(
      page,
      `<base href="https://example.test/other/">
       <main id="main">
         <a href="#top">Back to top</a>
         <a href="#main">Back to top</a>
         <a href="/about/">About</a>
         <a href="https://example.test/about">About</a>
       </main>`,
    );

    expect(await collectAccessibleNameFindings(page)).toEqual([]);
  });

  test("other-page links differing only by fragment are a finding", async ({
    page,
  }) => {
    await serve(
      page,
      `<main>
         <a id="q1" href="/faq#q1">Answer</a>
         <a id="q2" href="/faq#q2">Answer</a>
       </main>`,
    );

    const findings = await collectAccessibleNameFindings(page);
    expect(findings).toHaveLength(1);
    expect(findings[0].targets).toEqual(["#q1", "#q2"]);
  });

  test("skips empty-named, hidden, inert and excluded links", async ({
    page,
  }) => {
    await load(
      page,
      `<main>
         <a id="visible" href="/one">Read more</a>
         <a href="/two" style="display:none">Read more</a>
         <a href="/three" style="visibility:hidden">Read more</a>
         <div aria-hidden="true"><a href="/four" tabindex="-1">Read more</a></div>
         <div inert><a href="/five">Read more</a></div>
         <a href="/six"></a>
         <a href="/seven"><img src="data:," alt=""></a>
         <div class="teaser"><a id="teaser" href="/eight">Read more</a></div>
       </main>`,
    );

    const findings = await collectAccessibleNameFindings(page);
    expect(findings).toHaveLength(1);
    expect(findings[0].targets).toEqual(["#visible", "#teaser"]);
    expect(
      await collectAccessibleNameFindings(page, { exclude: [".teaser"] }),
    ).toEqual([]);
  });
});
