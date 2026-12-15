import { describe, expect, it } from "vitest";
import {
  analyzeWalk,
  escapeWarning,
  loopDescription,
  trailSettled,
  trapDescription,
} from "./keyboard-trap-analysis.js";

const stop = (id: number, isIframe = false) => ({ id, isIframe });

describe("analyzeWalk", () => {
  it("accepts a walk that left the document", () => {
    expect(
      analyzeWalk({ endReason: "left-document", trail: [0, 1], stops: [] }),
    ).toEqual({ kind: "complete" });
  });

  it("reports a walk that returned to its start as a loop", () => {
    expect(
      analyzeWalk({ endReason: "returned-to-start", trail: [0, 1], stops: [] }),
    ).toEqual({ kind: "loop" });
  });

  it("reports a stall as a trap on the stalled element", () => {
    expect(
      analyzeWalk({
        endReason: "budget-exhausted",
        trail: [0, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2],
        stops: [stop(0), stop(1), stop(2)],
      }),
    ).toEqual({ kind: "trap", ids: [2] });
  });

  it("reports a cycle as a trap on every element of the cycle", () => {
    expect(
      analyzeWalk({
        endReason: "budget-exhausted",
        trail: [0, 1, 2, 3, 1, 2, 3, 1, 2, 3, 1, 2, 3, 1],
        stops: [0, 1, 2, 3, 1, 2, 3, 1, 2, 3, 1, 2, 3, 1].map((id) => stop(id)),
      }),
    ).toEqual({ kind: "trap", ids: [1, 2, 3] });
  });

  it("is inconclusive when focus still reached new elements at the end", () => {
    // A page with more stops than the budget allows for, not a trap.
    const trail = Array.from({ length: 30 }, (_, i) => i);
    expect(
      analyzeWalk({
        endReason: "budget-exhausted",
        trail,
        stops: trail.map((id) => stop(id)),
      }),
    ).toMatchObject({ kind: "inconclusive" });
  });

  it("is inconclusive with too little evidence", () => {
    expect(
      analyzeWalk({
        endReason: "budget-exhausted",
        trail: [0, 0, 0],
        stops: [stop(0)],
      }),
    ).toMatchObject({ kind: "inconclusive" });
  });

  it("is inconclusive when focus stays in an iframe", () => {
    expect(
      analyzeWalk({
        endReason: "budget-exhausted",
        trail: [0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
        stops: [stop(0), stop(1, true)],
      }),
    ).toMatchObject({
      kind: "inconclusive",
      reason: expect.stringMatching(/iframe/),
    });
  });

  it("is inconclusive when a script pulls focus back into a frame", () => {
    expect(
      analyzeWalk({
        endReason: "frame-refocused",
        trail: [0, 1],
        stops: [stop(0), stop(1, true)],
      }),
    ).toMatchObject({
      kind: "inconclusive",
      reason: expect.stringMatching(/straight back into a frame/),
    });
  });
});

describe("trailSettled", () => {
  it("never settles while every press reaches a new element", () => {
    expect(trailSettled(Array.from({ length: 200 }, (_, i) => i))).toBe(false);
  });

  it("settles a stall once it is ten presses and half the trail long", () => {
    const stall = (n: number) => [0, 1, 2, ...Array(n).fill(2)];
    expect(trailSettled(stall(9))).toBe(false);
    expect(trailSettled(stall(10))).toBe(true);
    // A long run of new elements first needs a longer stall.
    const long = (n: number) => [
      ...Array.from({ length: 30 }, (_, i) => i),
      ...Array(n).fill(29),
    ];
    expect(trailSettled(long(29))).toBe(false);
    expect(trailSettled(long(30))).toBe(true);
  });

  it("only settles trails analyzeWalk() calls a trap", () => {
    // Every prefix of a cycle that settles is a trap on the cycle.
    const cycle = [0, 1, 2, 3, 4, ...Array(40).fill([2, 3, 4]).flat()];
    for (let n = 1; n <= cycle.length; n++) {
      const trail = cycle.slice(0, n);
      if (!trailSettled(trail)) continue;
      expect(
        analyzeWalk({
          endReason: "budget-exhausted",
          trail,
          stops: [0, 1, 2, 3, 4].map((id) => stop(id)),
        }),
      ).toMatchObject({ kind: "trap" });
    }
  });
});

describe("descriptions", () => {
  it("names the keys and what happened", () => {
    expect(trapDescription(["forward"], 1)).toMatch(
      /^Keyboard trap: pressing Tab, focus cannot move past this element/,
    );
    expect(trapDescription(["forward", "backward"], 3)).toMatch(
      /^Keyboard trap: pressing Tab or Shift\+Tab, focus cycles among these 3 elements/,
    );
    expect(escapeWarning("open modal dialog", "#terms")).toMatch(
      /^the open modal dialog #terms does not close on Escape, .* such as a close button\. This is a warning and does not fail the test\.$/,
    );
    expect(loopDescription(["backward"], 2)).toMatch(
      /^Focus loop: pressing Shift\+Tab, focus returns to where it started .* these 2 elements/,
    );
  });
});
