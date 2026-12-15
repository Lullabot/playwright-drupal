import {
  expect,
  Locator,
  Page,
  test as base_test,
  WebError,
} from "@playwright/test";
import { task, taskSync } from "../cli/task";
import { getDocroot } from "../util/docroot";
import { drushPlaywrightCommand, findDdevProjectRoot } from "./project-paths";
import {
  checkAccessibility,
  takeAccessibleScreenshot,
  AccessibilityOptions,
  ScreenshotOptions,
} from "../util";
import { collector, isVerbose } from "../cli/output-collector";
import * as fs from "fs";
import path from "path";
import * as util from "util";
import child_process from "child_process";
import { suppressWebKitAutofocus } from "@lullabot/playwright-testing";

export interface DrupalTestOptions {
  /** Suppress queued native document autofocus in WebKit. Default: true. */
  webkitAutofocusWorkaround: boolean;
}

/**
 * Keep a reference to the test ID, so we can use it to attach the error log.
 */
let drupal_test_id: number;
const projectRoot = findProjectRoot();
const docroot = getDocroot(path.join(projectRoot, "composer.json"));

/**
 * The DDEV project root, or two levels above the suite outside of DDEV.
 */
function findProjectRoot(): string {
  try {
    return findDdevProjectRoot(__dirname);
  } catch {
    return path.resolve("../..");
  }
}

export interface A11yFixture {
  check(options?: AccessibilityOptions): Promise<void>;
  screenshot(
    options?: ScreenshotOptions,
    scrollLocator?: Locator,
    locator?: Locator | Page,
  ): Promise<void>;
}

/**
 * Wait for a `playwright:prepare` child process to finish.
 *
 * Rejects if the process fails to spawn (the `'error'` event, e.g. ENOENT when
 * `task` is not on PATH) or exits with a non-zero/null code. Without the
 * `'error'` listener a spawn failure never emits `'close'`, so the test would
 * hang until Playwright's timeout instead of failing fast.
 *
 * Waits for `'close'` rather than `'exit'`: stdout may still be open at
 * `'exit'`, and the fixture parses the user agent from prepare's output.
 */
export function waitForPrepare(
  install: child_process.ChildProcess,
): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    install.on("error", reject);
    install.on("close", (code) => {
      if (code === null || code > 0) {
        reject(new Error("Task errored with exit code " + code));
        return;
      }
      resolve();
    });
  });
}

/**
 * Wait for a `playwright:cleanup` child process to finish.
 *
 * Cleanup is best-effort: a spawn failure (the `'error'` event) or a non-zero
 * exit still resolves so teardown can complete rather than failing the test.
 */
export function waitForCleanup(
  cleanup: child_process.ChildProcess,
): Promise<void> {
  return new Promise<void>((resolve) => {
    cleanup.on("error", () => resolve());
    cleanup.on("exit", () => resolve());
  });
}

/**
 * Find the user agent that `playwright:prepare` printed.
 *
 * Task may prefix each line with the task name (`output: prefixed`), so the
 * marker is matched anywhere in a line.
 */
export function parsePrepareUserAgent(output: string): string | undefined {
  return output.match(/PLAYWRIGHT_UA=(\S+)/)?.[1];
}

/**
 * Set a simpletest cookie for routing the tests to a separate database.
 */
const testBase = base_test.extend<DrupalTestOptions>({
  webkitAutofocusWorkaround: [true, { option: true }],
  async context(
    { context, browserName, webkitAutofocusWorkaround },
    use,
    testInfo,
  ) {
    if (browserName === "webkit" && webkitAutofocusWorkaround) {
      await context.addInitScript(suppressWebKitAutofocus);
    }
    // Test against a single database in the default (typically mariadb) site.
    if (process.env.PLAYWRIGHT_NO_TEST_ISOLATION) {
      await use(context);
      return;
    }

    collector.reset();

    // We don't implement a lock like how Drupal core does. We may want to
    // if we ever get reports of failures.
    // See \Drupal\Core\Test\TestDatabase::getTestLock().
    const id = Math.round(Math.random() * 1000000);
    drupal_test_id = id;

    // Copy the base database to a new one.
    const install = task("playwright:prepare test_id=" + id);
    let prepareOutput = "";
    install.stdout?.on("data", (data) => {
      prepareOutput += data.toString();
    });

    // Wait for the installation to complete.
    await waitForPrepare(install);

    // After installation, set the right cookie in the browser so tests are
    // routed correctly. Use the user agent prepare printed: generating
    // another would invalidate the one prepare used for its health check.
    const ua =
      parsePrepareUserAgent(prepareOutput) ??
      taskSync("-o group playwright:ua test_id=" + id).toString();

    if (typeof process.env.DDEV_HOSTNAME !== "undefined") {
      await context.addCookies([
        {
          name: "SIMPLETEST_USER_AGENT",
          value: ua,
          path: "/",
          domain: process.env.DDEV_HOSTNAME.split(",")[0],
        },
      ]);
    }

    // Mirror browser errors to the Playwright console log or collector.
    context.on("weberror", (webError: WebError) => {
      const message = webError.error().toString();
      if (isVerbose()) {
        console.log(message);
      } else {
        collector.addWebError(message);
      }
    });

    await use(context);

    // Clean up after the test is complete. This runs after afterEach() and
    // the browser context is no longer in use.
    await context.close();

    const cleanup = task("playwright:cleanup test_id=" + id);
    await waitForCleanup(cleanup);

    // Attach the PHP error log to the test results.
    const logPath = path.join(
      projectRoot,
      docroot,
      "sites/simpletest",
      String(drupal_test_id),
      "error.log",
    );
    if (fs.existsSync(logPath)) {
      await testInfo.attach("error.log", { path: logPath });
    }

    // Attach collected CLI output and web errors to the test results.
    if (!isVerbose()) {
      for (const entry of collector.getEntries()) {
        if (entry.stdout.trim()) {
          await testInfo.attach(`${entry.label}-stdout.txt`, {
            body: entry.stdout,
            contentType: "text/plain",
          });
        }
        if (entry.stderr.trim()) {
          await testInfo.attach(`${entry.label}-stderr.txt`, {
            body: entry.stderr,
            contentType: "text/plain",
          });
        }
      }
      const webErrors = collector.getWebErrors();
      if (webErrors.length > 0) {
        await testInfo.attach("web-errors.txt", {
          body: webErrors.join("\n\n"),
          contentType: "text/plain",
        });
      }
    }
  },
});

const test = testBase.extend<{ a11y: A11yFixture }>({
  a11y: async ({ page }, use, testInfo) => {
    await use({
      async check(options?) {
        await checkAccessibility(page, testInfo, options);
      },
      async screenshot(options?, scrollLocator?, locator?) {
        await takeAccessibleScreenshot(
          page,
          testInfo,
          options,
          scrollLocator,
          locator,
        );
      },
    });
  },
});

/**
 * Run a Drush command in a test site.
 *
 * @param command
 *   The drush command and flags to use, such as
 *   `pm:uninstall environment_indicator -y`.
 */
async function execDrushInTestSite(command: string) {
  const drush = drushPlaywrightCommand(
    drupal_test_id,
    __dirname,
    Boolean(process.env.DDEV_HOSTNAME),
  );

  const exec = util.promisify(child_process.exec);
  const p = exec(`${drush} ${command}`, {
    cwd: process.env.DDEV_HOSTNAME
      ? process.env.PLAYWRIGHT_DRUPAL_ROOT || "/var/www/html"
      : undefined,
  });
  p.then(
    (res) => {
      if (isVerbose()) {
        console.log(res.stdout);
        console.error(res.stderr);
      } else {
        const label = `drush-test-${command}`;
        collector.startCommand(label);
        collector.appendStdout(res.stdout);
        collector.appendStderr(res.stderr);
        collector.finishCommand();
      }
    },
    (reason) => {
      if (isVerbose()) {
        console.error(reason);
      } else {
        const label = `drush-test-${command}`;
        collector.startCommand(label);
        collector.appendStderr(reason.stderr || reason.toString());
        collector.finishCommand();
      }
    },
  );
  p.catch((error) => {
    if (isVerbose()) {
      console.error(error.stderr);
    }
  });

  return p;
}

export { test, expect, execDrushInTestSite };
