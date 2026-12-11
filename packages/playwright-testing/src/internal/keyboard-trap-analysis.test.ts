import { describe, expect, it } from "vitest";
import {
  analyzeWalk,
  dialogTrapDescription,
  loopDescription,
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
});

describe("descriptions", () => {
  it("names the keys and what happened", () => {
    expect(trapDescription(["forward"], 1)).toMatch(
      /^Keyboard trap: pressing Tab, focus cannot move past this element/,
    );
    expect(trapDescription(["forward", "backward"], 3)).toMatch(
      /^Keyboard trap: pressing Tab or Shift\+Tab, focus cycles among these 3 elements/,
    );
    expect(dialogTrapDescription(["backward"])).toMatch(
      /^Keyboard trap: pressing Shift\+Tab, focus stays inside this dialog, and Escape neither closes it nor moves focus out/,
    );
    expect(loopDescription(["backward"], 2)).toMatch(
      /^Focus loop: pressing Shift\+Tab, focus returns to where it started .* these 2 elements/,
    );
  });
});
