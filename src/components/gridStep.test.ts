import { describe, expect, it } from "vitest";
import { gridStep } from "./gridStep";

// 10 cells in rows of 4: [0 1 2 3] [4 5 6 7] [8 9]
describe("gridStep", () => {
  it("moves along a row and clamps at both ends", () => {
    expect(gridStep("ArrowRight", 2, 10, 4)).toBe(3);
    expect(gridStep("ArrowRight", 9, 10, 4)).toBe(9);
    expect(gridStep("ArrowLeft", 0, 10, 4)).toBe(0);
  });

  it("moves by a column count and lands on the last cell of a short row", () => {
    expect(gridStep("ArrowDown", 1, 10, 4)).toBe(5);
    expect(gridStep("ArrowDown", 7, 10, 4)).toBe(9);
    expect(gridStep("ArrowUp", 9, 10, 4)).toBe(5);
    expect(gridStep("ArrowUp", 2, 10, 4)).toBe(2);
  });

  it("jumps to the ends and ignores other keys", () => {
    expect(gridStep("Home", 6, 10, 4)).toBe(0);
    expect(gridStep("End", 1, 10, 4)).toBe(9);
    expect(gridStep("Enter", 6, 10, 4)).toBe(6);
  });

  it("treats a single-row grid as one column per cell", () => {
    expect(gridStep("ArrowDown", 0, 3, 0)).toBe(1);
  });
});
