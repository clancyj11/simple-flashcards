import { App, normalizePath, Notice, TFile } from "obsidian";
import { Store } from "./store";
import { collectCards } from "./queue";
import { buildAnkiExport } from "./anki";
import { isMediaExt } from "./text";
import { dayKey } from "./stats";

export const EXPORT_FOLDER = "Flashcards export";

async function ensureFolder(app: App, path: string): Promise<void> {
  if (!(await app.vault.adapter.exists(path))) await app.vault.createFolder(path);
}

/**
 * Write an Anki import file for the vault's cards (optionally limited to some
 * notes) into `Flashcards export/`, and copy every embedded image or audio
 * file next to it in `media/`. Returns the path of the written file.
 */
export async function exportToAnki(
  app: App,
  store: Store,
  opts: { paths?: Set<string>; label?: string } = {},
): Promise<string | null> {
  let rows = await collectCards(app.vault, store);
  if (opts.paths) rows = rows.filter((r) => opts.paths!.has(r.card.file));
  if (!rows.length) {
    new Notice("No flashcards to export.");
    return null;
  }

  // Anki keeps media in one flat folder, so give each file a unique name.
  const media = new Map<string, { file: TFile; name: string }>();
  const usedNames = new Set<string>();
  const resolve = (link: string, sourcePath: string): string | null => {
    const file = app.metadataCache.getFirstLinkpathDest(link, sourcePath);
    if (!(file instanceof TFile) || !isMediaExt(file.extension)) return null;
    const known = media.get(file.path);
    if (known) return known.name;
    let name = file.name;
    for (let n = 2; usedNames.has(name.toLowerCase()); n++) {
      name = `${file.basename}-${n}.${file.extension}`;
    }
    usedNames.add(name.toLowerCase());
    media.set(file.path, { file, name });
    return name;
  };

  const { text, notes } = buildAnkiExport(
    rows.map((r) => r.card),
    resolve,
  );

  await ensureFolder(app, EXPORT_FOLDER);
  const slug = (opts.label ?? "vault").replace(/[\\/:*?"<>|#^[\]]+/g, "-").replace(/^-+|-+$/g, "");
  const outPath = normalizePath(`${EXPORT_FOLDER}/anki-${slug || "vault"}-${dayKey(Date.now())}.txt`);
  await app.vault.adapter.write(outPath, text);

  if (media.size) {
    const mediaDir = normalizePath(`${EXPORT_FOLDER}/media`);
    await ensureFolder(app, mediaDir);
    for (const { file, name } of media.values()) {
      const data = await app.vault.readBinary(file);
      await app.vault.adapter.writeBinary(normalizePath(`${mediaDir}/${name}`), data);
    }
  }

  const mediaNote = media.size
    ? ` Copy the ${media.size} file(s) in "${EXPORT_FOLDER}/media" into Anki's collection.media folder first.`
    : "";
  new Notice(
    `Exported ${notes} Anki note(s) to "${outPath}". In Anki, use File → Import.${mediaNote}`,
    12000,
  );
  return outPath;
}
