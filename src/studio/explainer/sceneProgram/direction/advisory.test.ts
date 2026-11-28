import { describe, expect, it } from "vitest";
import { advisory } from "./advisory";

describe("advisory", () => {
  it("sends problems back while a repair round is left, then accepts them as warnings on the final round", () => {
    const seen: string[][] = [];
    const check = advisory<number>(() => ["cofre de costas"], (p) => seen.push(p));
    expect(check(1, { final: false })).toEqual(["cofre de costas"]);
    expect(check(2, { final: true })).toEqual([]);
    expect(seen).toEqual([["cofre de costas"]]);
  });
  it("never complains when there is nothing to report", () => {
    expect(advisory<number>(() => [])(1)).toEqual([]);
    expect(advisory<number>(undefined)(1)).toEqual([]);
  });
});
