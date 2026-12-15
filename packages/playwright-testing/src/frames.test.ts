import { afterEach, describe, expect, it, vi } from "vitest";

import { waitForFrames } from "./frames";

function makeLocator({
  connected = true,
  visible = true,
  frame = makeFrame(),
}: {
  connected?: boolean;
  visible?: boolean;
  frame?: ReturnType<typeof makeFrame> | null;
} = {}) {
  const element = {
    contentFrame: vi.fn().mockResolvedValue(frame),
  };

  return {
    evaluate: vi.fn().mockResolvedValue(connected),
    isVisible: vi.fn().mockResolvedValue(visible),
    scrollIntoViewIfNeeded: vi.fn().mockResolvedValue(undefined),
    elementHandle: vi.fn().mockResolvedValue(element),
    element,
  };
}

function makeFrame() {
  return {
    waitForURL: vi.fn().mockResolvedValue(undefined),
    waitForLoadState: vi.fn().mockResolvedValue(undefined),
  };
}

function makePage(locators: ReturnType<typeof makeLocator>[]) {
  return {
    locator: vi.fn().mockReturnValue({
      all: vi.fn().mockResolvedValue(locators),
    }),
    // Run browser-side functions against the stubbed window.
    evaluate: vi.fn(async (fn: (arg?: unknown) => unknown, arg?: unknown) =>
      fn(arg),
    ),
  } as never;
}

/**
 * Install a window whose scroll position iframes move, as the browser would.
 */
function installWindow(scroll = { x: 0, y: 0 }) {
  const win = {
    scrollX: scroll.x,
    scrollY: scroll.y,
    scroll: vi.fn((opts: { top: number; left: number }) => {
      win.scrollX = opts.left;
      win.scrollY = opts.top;
    }),
  };
  vi.stubGlobal("window", win);
  vi.stubGlobal("requestAnimationFrame", (cb: () => void) => {
    setTimeout(cb, 0);
    return 0;
  });
  return win;
}

describe("waitForFrames", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("waits for each visible frame URL and load state", async () => {
    installWindow();
    const first = makeLocator();
    const second = makeLocator();

    await waitForFrames(makePage([first, second]));

    for (const locator of [first, second]) {
      expect(locator.scrollIntoViewIfNeeded).toHaveBeenCalledTimes(2);
      expect(locator.element.contentFrame).toHaveBeenCalledOnce();
      expect(locator.element.contentFrame.mock.results[0].value).toBeInstanceOf(
        Promise,
      );
      const frame = await locator.element.contentFrame.mock.results[0].value;
      expect(frame?.waitForURL).toHaveBeenCalledOnce();
      expect(frame?.waitForLoadState).toHaveBeenCalledWith("load");
    }
  });

  it("ignores frames that are detached or hidden", async () => {
    const detached = makeLocator({ connected: false });
    const hidden = makeLocator({ visible: false });

    await waitForFrames(makePage([detached, hidden]));

    expect(detached.isVisible).not.toHaveBeenCalled();
    expect(detached.elementHandle).not.toHaveBeenCalled();
    expect(hidden.elementHandle).not.toHaveBeenCalled();
  });

  it("tolerates an iframe that detaches before its content frame is resolved", async () => {
    installWindow();
    const locator = makeLocator({ frame: null });

    await expect(waitForFrames(makePage([locator]))).resolves.toBeUndefined();
  });

  it("restores the scroll position the frames moved", async () => {
    const win = installWindow({ x: 10, y: 40 });
    const first = makeLocator();
    first.scrollIntoViewIfNeeded.mockImplementation(async () => {
      win.scrollY = 1200;
    });
    const second = makeLocator();
    second.scrollIntoViewIfNeeded.mockImplementation(async () => {
      win.scrollX = 0;
      win.scrollY = 2400;
    });

    await waitForFrames(makePage([first, second]));

    expect(win.scrollX).toBe(10);
    expect(win.scrollY).toBe(40);
  });

  it("restores the scroll position when a frame fails to load", async () => {
    const win = installWindow();
    const frame = makeFrame();
    frame.waitForLoadState.mockRejectedValue(new Error("Timeout"));
    const locator = makeLocator({ frame });
    locator.scrollIntoViewIfNeeded.mockImplementation(async () => {
      win.scrollY = 1200;
    });

    await expect(waitForFrames(makePage([locator]))).rejects.toThrow("Timeout");
    expect(win.scrollY).toBe(0);
  });

  it("keeps the frame error when the restore also fails", async () => {
    installWindow();
    const frame = makeFrame();
    frame.waitForLoadState.mockRejectedValue(new Error("Timeout"));
    const page = makePage([makeLocator({ frame })]);
    const evaluate = (page as { evaluate: ReturnType<typeof vi.fn> }).evaluate;
    // The first call reads the scroll position; the restore finds the page closed.
    evaluate
      .mockResolvedValueOnce({ x: 0, y: 0 })
      .mockRejectedValueOnce(new Error("Target page has been closed"));

    await expect(waitForFrames(page)).rejects.toThrow("Timeout");
  });

  it("reports a failed restore when the frames loaded", async () => {
    installWindow();
    const page = makePage([makeLocator()]);
    const evaluate = (page as { evaluate: ReturnType<typeof vi.fn> }).evaluate;
    evaluate
      .mockResolvedValueOnce({ x: 0, y: 0 })
      .mockRejectedValueOnce(new Error("Target page has been closed"));

    await expect(waitForFrames(page)).rejects.toThrow(
      "Target page has been closed",
    );
  });

  it("leaves the page alone when no frame is scrolled into view", async () => {
    const win = installWindow();
    const page = makePage([makeLocator({ visible: false })]);

    await waitForFrames(page);

    expect((page as { evaluate: unknown }).evaluate).not.toHaveBeenCalled();
    expect(win.scroll).not.toHaveBeenCalled();
  });
});
