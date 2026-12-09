import { describe, expect, it } from "vitest";
import { applyRating, isDue, isNew, newSchedule } from "../src/scheduler";
import { Card, CardSchedule } from "../src/types";
import { settings } from "./helpers";

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 0, 1);
const card = { file: "x.md", raw: "a | b" } as Card;
const fresh = (): CardSchedule => ({ ...newSchedule(settings(), card), due: NOW });

function run(ratings: Array<"again" | "hard" | "good" | "easy">): CardSchedule {
  let s = fresh();
  for (const r of ratings) s = applyRating(s, r, settings(), NOW);
  return s;
}

describe("scheduler", () => {
  it("creates new, due schedules with the starting ease", () => {
    const s = fresh();
    expect(isNew(s)).toBe(true);
    expect(isDue(s, NOW)).toBe(true);
    expect(s.ease).toBe(settings().startingEase);
  });

  it("follows SM-2 intervals for good ratings: 1, 4, then interval × ease", () => {
    expect(run(["good"]).interval).toBe(1);
    expect(run(["good", "good"]).interval).toBe(4);
    expect(run(["good", "good", "good"]).interval).toBe(10);
  });

  it("sets the due date from the interval", () => {
    const s = run(["good", "good"]);
    expect(s.due).toBe(NOW + 4 * DAY);
    expect(s.lastReviewed).toBe(NOW);
    expect(isNew(s)).toBe(false);
  });

  it("resets on again, counts a lapse, and lowers ease", () => {
    const s = run(["good", "good", "again"]);
    expect(s.reps).toBe(0);
    expect(s.lapses).toBe(1);
    expect(s.interval).toBe(0);
    expect(s.ease).toBe(2.3);
    expect(isDue(s, NOW)).toBe(true);
  });

  it("applies the hard factor and easy bonus", () => {
    expect(run(["good", "good", "hard"]).interval).toBe(4.8);
    expect(run(["good", "good", "hard"]).ease).toBe(2.35);
    expect(run(["easy"]).interval).toBe(4);
    expect(run(["good", "easy"]).interval).toBe(5.2);
    expect(run(["easy"]).ease).toBe(2.65);
  });

  it("never drops ease below 1.3", () => {
    expect(run(Array(10).fill("again")).ease).toBe(1.3);
  });

  it("does not mutate the input schedule", () => {
    const s = fresh();
    const copy = { ...s };
    applyRating(s, "good", settings(), NOW);
    expect(s).toEqual(copy);
  });

  it("never treats a suspended card as due", () => {
    expect(isDue({ ...fresh(), suspended: true }, NOW)).toBe(false);
  });
});
