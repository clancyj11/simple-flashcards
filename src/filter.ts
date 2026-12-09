import { App, getAllTags, TFile, TFolder } from "obsidian";

/** A folder or tag the user can narrow a review to. */
export type ReviewFilter = { kind: "folder"; path: string } | { kind: "tag"; tag: string };

export function filterLabel(f: ReviewFilter): string {
  return f.kind === "folder" ? `${f.path || "/"}` : f.tag;
}

/** True if `file` sits in `folder` or any of its sub-folders. */
export function inFolder(filePath: string, folder: string): boolean {
  if (!folder || folder === "/") return true;
  return filePath.startsWith(folder.replace(/\/$/, "") + "/");
}

/** True if `tags` contains `tag` or a nested child of it (`#lang` covers `#lang/es`). */
export function hasTag(tags: string[], tag: string): boolean {
  const want = normalizeTag(tag);
  return tags.some((t) => {
    const n = normalizeTag(t);
    return n === want || n.startsWith(want + "/");
  });
}

export function normalizeTag(tag: string): string {
  return "#" + tag.trim().replace(/^#/, "").toLowerCase();
}

/** Every tag (frontmatter and inline) on a note. */
export function noteTags(app: App, file: TFile): string[] {
  const cache = app.metadataCache.getFileCache(file);
  return cache ? getAllTags(cache) ?? [] : [];
}

/** Paths of the Markdown notes a filter selects. */
export function filterPaths(app: App, f: ReviewFilter): Set<string> {
  const out = new Set<string>();
  for (const file of app.vault.getMarkdownFiles()) {
    const match =
      f.kind === "folder" ? inFolder(file.path, f.path) : hasTag(noteTags(app, file), f.tag);
    if (match) out.add(file.path);
  }
  return out;
}

/** Every folder and tag in the vault that holds at least one Markdown note. */
export function availableFilters(app: App): ReviewFilter[] {
  const folders = new Set<string>();
  const tags = new Map<string, string>();
  for (const file of app.vault.getMarkdownFiles()) {
    let parent: TFolder | null = file.parent;
    while (parent && !parent.isRoot()) {
      folders.add(parent.path);
      parent = parent.parent;
    }
    for (const t of noteTags(app, file)) {
      // Offer every level of a nested tag: #lang/es also offers #lang.
      const parts = t.replace(/^#/, "").split("/");
      for (let i = 1; i <= parts.length; i++) {
        const tag = "#" + parts.slice(0, i).join("/");
        const key = tag.toLowerCase();
        if (!tags.has(key)) tags.set(key, tag);
      }
    }
  }
  return [
    ...[...folders].sort().map((path): ReviewFilter => ({ kind: "folder", path })),
    ...[...tags.values()].sort().map((tag): ReviewFilter => ({ kind: "tag", tag })),
  ];
}
