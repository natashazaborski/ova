import { describe, expect, it } from "vitest";
import { choose, clearSlot, countChosen, startSelection } from "@/lib/compare-selection";
import { compareHref } from "@/lib/content/ids";
import { heroSeparation } from "@/lib/hero-motion";

describe("choosing two methods", () => {
  it("fills both slots in order", () => {
    const s = choose(choose(startSelection(null, null), "patch"), "ring");
    expect([s.a, s.b, countChosen(s)]).toEqual(["patch", "ring", 2]);
    expect(compareHref(s.a, s.b)).toBe("/compare?a=patch&b=ring");
  });
  it("cannot hold the same method twice", () => {
    const s = choose(choose(startSelection(null, null), "patch"), "patch");
    expect([s.a, s.b]).toEqual([null, null]);
  });
  it("replaces one side and keeps the other", () => {
    const second = choose(startSelection("patch", "ring", "b"), "shot");
    expect([second.a, second.b]).toEqual(["patch", "shot"]);
    const first = choose(clearSlot(startSelection("patch", "ring"), "a"), "shot");
    expect([first.a, first.b]).toEqual(["shot", "ring"]);
  });
});

describe("opening motion", () => {
  it("holds still, accelerates, then settles", () => {
    const at = (p: number) => heroSeparation(p * 800, 1000);
    expect(at(0)).toBe(0);
    expect(at(0.2)).toBeCloseTo(0);
    expect(at(0.5)).toBeCloseTo(0.25);
    expect(at(0.65) - at(0.5)).toBeGreaterThan(at(0.5) - at(0.35));
    expect(at(0.8)).toBeCloseTo(1);
    expect(at(3)).toBe(1);
    expect(heroSeparation(-50, 1000)).toBe(0);
  });
});
