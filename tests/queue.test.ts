import { describe, expect, it } from "vitest";
import { VaultScanCache } from "../src/queue";
import { note, settings } from "./helpers";

function fakeVault(files: Record<string, string>) {
  const stats: Record<string, { mtime: number; size: number }> = {};
  for (const p of Object.keys(files)) stats[p] = { mtime: 1, size: files[p].length };
  let reads = 0;
  const vault = {
    getMarkdownFiles: () => Object.keys(files).map((path) => ({ path, stat: stats[path] })),
    cachedRead: async (f: { path: string }) => {
      reads++;
      return files[f.path];
    },
  };
  return {
    vault: vault as never,
    reads: () => reads,
    edit(path: string, text: string) {
      files[path] = text;
      stats[path] = { mtime: (stats[path]?.mtime ?? 0) + 1, size: text.length };
    },
    remove(path: string) {
      delete files[path];
      delete stats[path];
    },
  };
}

const block = (...cards: string[]) => note("- Cards :::", ...cards.map((c) => `    - ${c}`));

describe("VaultScanCache", () => {
  it("reuses scans of unchanged files", async () => {
    const v = fakeVault({ "a.md": block("a :: 1"), "b.md": block("b :: 2") });
    const cache = new VaultScanCache();
    expect(await cache.scan(v.vault, settings())).toHaveLength(2);
    expect(await cache.scan(v.vault, settings())).toHaveLength(2);
    expect(v.reads()).toBe(2);
  });

  it("rescans a file when it changes", async () => {
    const v = fakeVault({ "a.md": block("a :: 1"), "b.md": block("b :: 2") });
    const cache = new VaultScanCache();
    await cache.scan(v.vault, settings());
    v.edit("a.md", block("a :: 1", "c :: 3"));
    expect(await cache.scan(v.vault, settings())).toHaveLength(3);
    expect(v.reads()).toBe(3);
  });

  it("rescans everything when parser settings change", async () => {
    const v = fakeVault({ "a.md": block("a :: 1", "b >> 2") });
    const cache = new VaultScanCache();
    await cache.scan(v.vault, settings());
    expect(await cache.scan(v.vault, settings({ enableForward: false }))).toHaveLength(1);
    expect(v.reads()).toBe(2);
  });

  it("forgets deleted files", async () => {
    const v = fakeVault({ "a.md": block("a :: 1"), "b.md": block("b :: 2") });
    const cache = new VaultScanCache();
    await cache.scan(v.vault, settings());
    v.remove("b.md");
    expect(await cache.scan(v.vault, settings())).toHaveLength(1);
    expect(cache.size).toBe(1);
  });
});
