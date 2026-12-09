import { describe, expect, it } from "vitest";
import { scanCards } from "../src/parser";
import { note, settings } from "./helpers";

const scan = (text: string, patch = {}) => scanCards(text, "Notes/test.md", settings(patch));

describe("card blocks", () => {
  it("reads cards only from direct children of a ::: block", () => {
    const cards = scan(
      note(
        "Capital of France :: Paris",
        "- Vocab :::",
        "    - el perro >> the dog",
        "    - just a note",
        "        - nested :: ignored",
        "- outside :: ignored",
      ),
    );
    expect(cards.map((c) => [c.type, c.front, c.back])).toEqual([["forward", "el perro", "the dog"]]);
  });

  it("ignores cards inside code fences and math blocks", () => {
    const cards = scan(
      note("```", "- Vocab :::", "    - a :: b", "```", "$$", "- Vocab :::", "    - c :: d", "$$"),
    );
    expect(cards).toEqual([]);
  });

  it("records the source file and 0-based line range", () => {
    const [card] = scan(note("intro", "- Deck :::", "    - a :: b"));
    expect(card.file).toBe("Notes/test.md");
    expect(card.startLine).toBe(2);
    expect(card.endLine).toBe(2);
  });
});

describe("delimiters", () => {
  const block = (line: string) => note("- Cards :::", `    - ${line}`);

  it("parses basic, forward and backward cards", () => {
    expect(scan(block("Q :: A")).map((c) => [c.type, c.front, c.back])).toEqual([["basic", "Q", "A"]]);
    expect(scan(block("Q >> A")).map((c) => [c.type, c.front, c.back])).toEqual([["forward", "Q", "A"]]);
    const [back] = scan(block("Answer << Question"));
    expect(back.type).toBe("backward");
    expect(back.front).toBe("Question");
    expect(back.back).toBe("Answer");
  });

  it("makes two cards for bidirectional", () => {
    const cards = scan(block("uno <> one"));
    expect(cards.map((c) => [c.front, c.back])).toEqual([
      ["uno", "one"],
      ["one", "uno"],
    ]);
    expect(new Set(cards.map((c) => c.id)).size).toBe(2);
  });

  it("makes one card per cloze, and groups numbered clozes", () => {
    const single = scan(block("The sky is {blue} and grass is {green}"));
    expect(single).toHaveLength(2);
    expect(single[0].lineText).toBe("The sky is blue and grass is green");
    expect(single.map((c) => c.back)).toEqual(["blue", "green"]);

    const grouped = scan(block("{1|Paris} is in {1|France}; {2|Berlin} is in Germany."));
    expect(grouped).toHaveLength(2);
    expect(grouped[0].back).toBe("Paris, France");
    expect(grouped[0].clozeSpans).toHaveLength(2);
    expect(grouped[1].back).toBe("Berlin");
  });

  it("uses a multiline card's children as its answer, one per line", () => {
    const [card] = scan(
      note("- Astronomy :::", "    - Inner planets ;;", "        - Mercury", "        - Venus, Earth, Mars"),
    );
    expect(card.type).toBe("multiline");
    expect(card.front).toBe("Inner planets");
    expect(card.back).toBe("Mercury\nVenus, Earth, Mars");
    expect(card.endLine).toBe(3);
  });

  it("keeps wikilinks in card text for the renderer", () => {
    const [card] = scan(block("[[Passkeys]] (Definition) :: FIDO credentials"));
    expect(card.front).toBe("[[Passkeys]] (Definition)");
  });

  it("respects per-type enable settings", () => {
    expect(scan(block("Q :: A"), { enableBasic: false })).toEqual([]);
    expect(scan(block("The sky is {blue}"), { enableCloze: false })).toEqual([]);
  });
});

describe("decks", () => {
  it("uses the Default deck when untagged", () => {
    expect(scan(note("- Cards :::", "    - a :: b"))[0].deck).toBe("Default");
  });

  it("applies note-level, block-level and card-level deck tags", () => {
    const cards = scan(
      note(
        "#deck/Note",
        "- Cards :::",
        "    - a :: b",
        "- Spanish #deck/Spanish :::",
        "    - c :: d",
        "    - e :: f #deck/Spanish/Verbs",
      ),
    );
    expect(cards.map((c) => c.deck)).toEqual(["Note", "Spanish", "Spanish/Verbs"]);
    expect(cards[2].back).toBe("f");
  });

  it("honours a custom deck prefix", () => {
    const cards = scan(note("- Cards #topic/Bio :::", "    - a :: b"), { deckTagPrefix: "topic" });
    expect(cards[0].deck).toBe("Bio");
  });
});

describe("card ids", () => {
  it("are stable across scans and depend on file and text", () => {
    const text = note("- Cards :::", "    - a :: b");
    const a = scanCards(text, "x.md", settings())[0].id;
    expect(scanCards(text, "x.md", settings())[0].id).toBe(a);
    expect(scanCards(text, "y.md", settings())[0].id).not.toBe(a);
    expect(scanCards(note("- Cards :::", "    - a :: c"), "x.md", settings())[0].id).not.toBe(a);
  });

  it("do not change when only the card's line number changes", () => {
    const a = scanCards(note("- Cards :::", "    - a :: b"), "x.md", settings())[0].id;
    const b = scanCards(note("intro", "", "- Cards :::", "    - a :: b"), "x.md", settings())[0].id;
    expect(b).toBe(a);
  });
});
