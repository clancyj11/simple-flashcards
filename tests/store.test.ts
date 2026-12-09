import { describe, expect, it } from "vitest";
import { diceSimilarity, Store } from "../src/store";
import { scanCards } from "../src/parser";
import { DEFAULT_SETTINGS } from "../src/types";
import { note, settings } from "./helpers";

function memoryStore(initial: unknown = null) {
  let saved: unknown = initial;
  const store = new Store({
    loadData: async () => saved,
    saveData: async (d) => {
      saved = JSON.parse(JSON.stringify(d));
    },
  });
  return { store, saved: () => saved };
}

const cardsFor = (file: string, back: string) =>
  scanCards(note("- Cards :::", `    - What is the capital of France :: ${back}`), file, settings());

describe("diceSimilarity", () => {
  it("scores identical, similar and unrelated strings", () => {
    expect(diceSimilarity("abc", "abc")).toBe(1);
    expect(diceSimilarity("night", "nacht")).toBeCloseTo(0.25);
    expect(diceSimilarity("a", "b")).toBe(0);
  });
});

describe("Store", () => {
  it("loads defaults and merges saved settings", async () => {
    const { store } = memoryStore({ settings: { newCardsPerSession: 5 } });
    await store.load();
    expect(store.settings).toEqual({ ...DEFAULT_SETTINGS, newCardsPerSession: 5 });
  });

  it("round-trips schedules through save and load", async () => {
    const { store, saved } = memoryStore();
    await store.load();
    const [card] = cardsFor("x.md", "Paris");
    store.ensureSchedule(card).suspended = true;
    await store.save();

    const again = memoryStore(saved()).store;
    await again.load();
    expect(again.getSchedule(card.id)?.suspended).toBe(true);
  });

  it("migrates progress when a card's text is edited in the same file", async () => {
    const { store } = memoryStore();
    await store.load();
    const [before] = cardsFor("x.md", "Paris");
    store.ensureSchedule(before).reps = 3;

    const [after] = cardsFor("x.md", "Paris, France");
    store.reconcile([after]);
    expect(store.getSchedule(before.id)).toBeUndefined();
    expect(store.getSchedule(after.id)?.reps).toBe(3);
  });

  it("does not migrate progress across files, and prunes orphans", async () => {
    const { store } = memoryStore();
    await store.load();
    const [before] = cardsFor("x.md", "Paris");
    store.ensureSchedule(before).reps = 3;

    const [elsewhere] = cardsFor("y.md", "Paris");
    store.reconcile([elsewhere]);
    expect(store.getSchedule(elsewhere.id)).toBeUndefined();
    expect(store.getSchedule(before.id)).toBeUndefined();
  });
});
