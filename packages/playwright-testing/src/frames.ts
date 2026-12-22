import { Page } from "@playwright/test";

/**
 * Wait for all frames to load.
 *
 * Scrolling each iframe into view moves the page, so the scroll position is put
 * back afterwards. Otherwise a following full-page screenshot draws its `mask`
 * boxes offset from their elements, since Playwright positions them from
 * viewport-relative boxes.
 *
 * @param page
 */
export async function waitForFrames(page: Page): Promise<void> {
  const locators = await page.locator("iframe");
  let start: { x: number; y: number } | undefined;
  let failed = false;
  try {
    // Trigger lazy-loading iframes. Since this should be fast, and we don't want to
    // have to deal with concurrency bugs, we do this in serial.
    for (const locator of await locators.all()) {
      // Ensure iframes are connected to the DOM before trying to scroll to them.
      // https://github.com/microsoft/playwright/issues/23758
      if (await locator.evaluate((iframe) => iframe.isConnected)) {
        if (await locator.isVisible()) {
          start ??= await page.evaluate(() => ({
            x: window.scrollX,
            y: window.scrollY,
          }));
          await locator.scrollIntoViewIfNeeded();
          await locator.scrollIntoViewIfNeeded();
          const element = await locator.elementHandle();
          const frame = await element?.contentFrame();
          await frame?.waitForURL(new RegExp(".*/.*", "i"));
          await frame?.waitForLoadState("load");
        }
      }
    }
  } catch (error) {
    failed = true;
    throw error;
  } finally {
    if (start) {
      // After a frame error, the page may already be closed. Don't let a failed
      // restore replace the error that explains what went wrong.
      await page.evaluate(restoreWindowScroll, start).catch((error) => {
        if (!failed) {
          throw error;
        }
      });
    }
  }
}

/**
 * Scroll the window back to where it was, in the browser.
 *
 * This runs through `page.evaluate()`, which serializes the function source, so
 * it must stay self-contained. It follows the same steps as settleVideos().
 */
async function restoreWindowScroll({
  x,
  y,
}: {
  x: number;
  y: number;
}): Promise<void> {
  // Two frames, so the scroll has painted. The timeout guards against a page
  // that is not being rendered, where animation frames never run.
  const nextPaint = () =>
    new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, 1000);
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          clearTimeout(timer);
          resolve();
        }),
      );
    });

  window.scroll({ top: y, left: x, behavior: "instant" });
  await nextPaint();
  // window.scroll is async and can be dropped outright -- when application UI
  // has locked the body, for example -- so confirm it landed and ask once more.
  if (window.scrollX !== x || window.scrollY !== y) {
    window.scroll({ top: y, left: x, behavior: "instant" });
    await nextPaint();
  }
}
