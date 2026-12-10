import { describe, expect, it } from "vitest";
import { classifyWalk, LEFT, SENTINEL } from "./keyboard-walk.js";

describe("classifyWalk", () => {
  it("ends with left-document when focus leaves the page", () => {
    expect(classifyWalk([0, 1, 2, LEFT, 0, 1])).toEqual({
      stops: [0, 1, 2],
      trail: [0, 1, 2],
      endReason: "left-document",
    });
  });

  it("treats focus wrapping onto the start sentinel as leaving the document", () => {
    expect(classifyWalk([0, 1, SENTINEL, 0])).toEqual({
      stops: [0, 1],
      trail: [0, 1],
      endReason: "left-document",
    });
  });

  it("ends with returned-to-start when the first stop is reached again", () => {
    expect(classifyWalk([0, 1, 2, 0, 1])).toEqual({
      stops: [0, 1, 2],
      trail: [0, 1, 2],
      endReason: "returned-to-start",
    });
  });

  it("collapses presses that leave focus in place, so a stall is not a return", () => {
    expect(classifyWalk([0, 0, 0, 1, 1])).toEqual({
      stops: [0, 1],
      // The trail keeps every press, for stall detection.
      trail: [0, 0, 0, 1, 1],
      endReason: undefined,
    });
  });

  it("keeps cycles that never reach the start or leave (no end yet)", () => {
    expect(classifyWalk([0, 1, 2, 1, 2, 1])).toEqual({
      stops: [0, 1, 2, 1, 2, 1],
      trail: [0, 1, 2, 1, 2, 1],
      endReason: undefined,
    });
  });
});
