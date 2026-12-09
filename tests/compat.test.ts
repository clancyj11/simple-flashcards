import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { markdownToAnkiHtml } from "../src/anki";

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? sourceFiles(path) : path.endsWith(".ts") ? [path] : [];
  });
}

describe("mobile compatibility", () => {
  // A regex lookbehind is a syntax error on iOS before 16.4, which would stop
  // the whole plugin from loading there.
  it("uses no regex lookbehind", () => {
    const offenders = sourceFiles("src").filter((f) => /\(\?<[=!]/.test(readFileSync(f, "utf8")));
    expect(offenders).toEqual([]);
  });
});

describe("Anki export without lookbehind", () => {
  it("leaves unresolved image links alone and still converts plain links", () => {
    expect(markdownToAnkiHtml("![x](missing.png) [site](https://a.b)", "a.md", () => null)).toBe(
      '![x](missing.png) <a href="https://a.b">site</a>',
    );
  });

  it("only italicises whole words", () => {
    expect(markdownToAnkiHtml("snake_case_name and *em* 2*3*4", "a.md", () => null)).toBe(
      "snake_case_name and <i>em</i> 2*3*4",
    );
  });
});
