/** Pure text helpers shared by the UI and exporters (no Obsidian imports). */

export const WIKILINK_RE = /!?\[\[([^\[\]|]*?)(?:\|([^\[\]]*))?\]\]/g;

/**
 * Replace Obsidian wikilinks/embeds with the text Obsidian would display:
 * `[[Note|Alias]]` -> `Alias`, `[[Note]]` -> `Note`, `[[Note#Heading]]` -> `Note > Heading`.
 * Used where card text is shown as plain text (cloze lines, card browser).
 */
export function wikilinkDisplayText(text: string): string {
  return text.replace(WIKILINK_RE, (_m, target: string, alias?: string) => {
    if (alias && alias.trim()) return alias.trim();
    const t = target.trim();
    const [note, ...sub] = t.split("#");
    const parts = [note.replace(/\.md$/i, ""), ...sub].filter((p) => p.trim());
    return parts.map((p) => p.replace(/^\^/, "").trim()).join(" > ");
  });
}

export const IMAGE_EXT = new Set(["png", "jpg", "jpeg", "gif", "bmp", "svg", "webp", "avif"]);
export const AUDIO_EXT = new Set(["mp3", "wav", "m4a", "ogg", "flac", "3gp", "opus"]);
export const VIDEO_EXT = new Set(["mp4", "webm", "ogv", "mov", "mkv"]);

/** `![[file]]` / `![[file|size]]` embeds. */
export const EMBED_RE = /!\[\[([^\[\]|]+?)(?:\|([^\[\]]*))?\]\]/g;

export function isMediaExt(ext: string): boolean {
  const e = ext.toLowerCase();
  return IMAGE_EXT.has(e) || AUDIO_EXT.has(e) || VIDEO_EXT.has(e);
}
