import { describe, expect, it } from "vitest";
import { scanCards } from "../src/parser";
import { buildAnkiExport, markdownToAnkiHtml } from "../src/anki";
import { computeStats, dayKey, streak } from "../src/stats";
import { hasTag, inFolder } from "../src/filter";
import { Store } from "../src/store";
import { CardSchedule, DayStats } from "../src/types";
import { note, settings } from "./helpers";

const DAY = 24 * 60 * 60 * 1000;
const noMedia = () => null;

describe("reverse :: cards", () => {
  const text = note("- Vocab :::", "    - el perro :: the dog", "    - a >> b");

  it("is off by default", () => {
    expect(scanCards(text, "a.md", settings())).toHaveLength(2);
  });

  it("adds a back-to-front copy of :: cards only, keeping the forward id", () => {
    const plain = scanCards(text, "a.md", settings());
    const cards = scanCards(text, "a.md", settings({ reverseBasicCards: true }));
    expect(cards).toHaveLength(3);
    const rev = cards.find((c) => c.reversed)!;
    expect(rev).toMatchObject({ front: "the dog", back: "el perro", type: "basic" });
    expect(cards[0].id).toBe(plain[0].id);
    expect(rev.id).not.toBe(plain[0].id);
  });
});

describe("folder and tag filters", () => {
  it("matches folders and their sub-folders", () => {
    expect(inFolder("Lang/Spanish/a.md", "Lang")).toBe(true);
    expect(inFolder("Lang/a.md", "Lang/")).toBe(true);
    expect(inFolder("Language/a.md", "Lang")).toBe(false);
    expect(inFolder("a.md", "/")).toBe(true);
  });

  it("matches tags case-insensitively, with parents covering nested tags", () => {
    expect(hasTag(["#Lang/es"], "#lang")).toBe(true);
    expect(hasTag(["#lang"], "lang")).toBe(true);
    expect(hasTag(["#language"], "#lang")).toBe(false);
    expect(hasTag(["#lang"], "#lang/es")).toBe(false);
  });
});

function sched(patch: Partial<CardSchedule>): CardSchedule {
  return {
    due: 0,
    interval: 1,
    ease: 2.5,
    reps: 1,
    lapses: 0,
    lastReviewed: 1,
    suspended: false,
    file: "a.md",
    text: "",
    ...patch,
  };
}

describe("stats", () => {
  const now = new Date(2026, 11, 9, 15, 0).getTime();
  const day = (offset: number) => dayKey(now + offset * DAY);
  const h = (reviews: number, passed = 0, failed = 0): DayStats => ({
    reviews,
    learned: reviews - passed - failed,
    passed,
    failed,
  });

  it("counts a streak ending today, or yesterday when today has no reviews yet", () => {
    expect(streak({ [day(0)]: h(1), [day(-1)]: h(2), [day(-3)]: h(1) }, now)).toBe(2);
    expect(streak({ [day(-1)]: h(2), [day(-2)]: h(1) }, now)).toBe(2);
    expect(streak({ [day(-2)]: h(1) }, now)).toBe(0);
  });

  it("splits cards into new, due today, suspended and a 7-day forecast", () => {
    const tonight = new Date(2026, 11, 9, 23, 0).getTime();
    const s = computeStats(
      [
        { schedule: undefined },
        { schedule: sched({ reps: 0, lastReviewed: null }) },
        { schedule: sched({ due: now - DAY }) },
        { schedule: sched({ due: tonight }) },
        { schedule: sched({ due: now + DAY }) },
        { schedule: sched({ due: now + 3 * DAY }) },
        { schedule: sched({ due: now - DAY, suspended: true }) },
      ],
      { [day(0)]: h(4, 2, 1), [day(-40)]: h(10, 0, 10) },
      now,
    );
    expect(s).toMatchObject({ total: 7, fresh: 2, dueToday: 2, suspended: 1, reviewedToday: 4 });
    expect(s.forecast).toEqual([1, 0, 1, 0, 0, 0, 0]);
    // Days older than 30 don't count toward retention.
    expect(s.retention30).toBeCloseTo(2 / 3);
    expect(s.daily).toHaveLength(30);
    expect(s.daily[29]).toMatchObject({ day: day(0), reviews: 4 });
  });

  it("logs reviews per day through the store", () => {
    const store = new Store({ loadData: async () => null, saveData: async () => undefined });
    const [card] = scanCards(note("- x :::", "    - a :: b"), "a.md", settings());
    store.recordReview(card, "good", now);
    store.recordReview(card, "again", now + 60_000);
    store.recordReview(card, "good", now + 120_000);
    expect(store.data.history[day(0)]).toEqual({ reviews: 3, learned: 1, passed: 1, failed: 1 });
  });
});

describe("Anki export", () => {
  it("converts Markdown, math, links and media to Anki HTML", () => {
    const resolve = (link: string) => (link.endsWith(".md") ? null : link.split("/").pop()!);
    expect(
      markdownToAnkiHtml(
        "**bold** _it_ `a*b*` $x<1$ [[Note|alias]] ![[img/d.png|200]] ![[w.mp3]]\nline 2",
        "a.md",
        resolve,
      ),
    ).toBe(
      '<b>bold</b> <i>it</i> <code>a*b*</code> \\(x&lt;1\\) alias <img src="d.png"> [sound:w.mp3]<br>line 2',
    );
  });

  it("writes Basic notes and one Cloze note per cloze line", () => {
    const cards = scanCards(
      note(
        "- Vocab #deck/Lang/Spanish :::",
        '    - "el" perro :: the dog',
        "    - The {sky} is {2|blue} and {2|wide}",
      ),
      "a.md",
      settings(),
    );
    const { text, notes } = buildAnkiExport(cards, noMedia);
    const lines = text.trim().split("\n");
    expect(lines.slice(0, 6)).toEqual([
      "#separator:tab",
      "#html:true",
      "#guid column:1",
      "#notetype column:2",
      "#deck column:3",
      "#tags column:6",
    ]);
    expect(notes).toBe(2);
    const basic = lines[6].split("\t");
    expect(basic.slice(1)).toEqual([
      '"Basic"',
      '"Lang::Spanish"',
      '"""el"" perro"',
      '"the dog"',
      '"simple-flashcards"',
    ]);
    const cloze = lines[7].split("\t");
    expect(cloze[1]).toBe('"Cloze"');
    expect(cloze[3]).toBe('"The {{c1::sky}} is {{c2::blue}} and {{c2::wide}}"');
  });

  it("uses stable GUIDs so re-imports update notes", () => {
    const text = note("- x :::", "    - a :: b");
    const a = buildAnkiExport(scanCards(text, "a.md", settings()), noMedia).text;
    const b = buildAnkiExport(scanCards(text, "a.md", settings()), noMedia).text;
    expect(a).toBe(b);
  });
});
