import type { Page } from "@playwright/test";

// Local test harness only: wraps a fixture body in a minimal valid document so
// specs can stay focused on the markup under test.
export async function load(page: Page, html: string): Promise<void> {
  await page.setContent(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Fixture</title></head><body>${html}</body></html>`,
  );
}
