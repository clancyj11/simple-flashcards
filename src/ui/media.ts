import { App, TFile } from "obsidian";

export const IMAGE_EXT = new Set(["png", "jpg", "jpeg", "gif", "bmp", "svg", "webp", "avif"]);
export const AUDIO_EXT = new Set(["mp3", "wav", "m4a", "ogg", "flac", "3gp", "opus"]);
export const VIDEO_EXT = new Set(["mp4", "webm", "ogv", "mov", "mkv"]);

/** `![[file]]` / `![[file|size]]` embeds. */
export const EMBED_RE = /!\[\[([^\[\]|]+?)(?:\|([^\[\]]*))?\]\]/g;

export function isMediaExt(ext: string): boolean {
  const e = ext.toLowerCase();
  return IMAGE_EXT.has(e) || AUDIO_EXT.has(e) || VIDEO_EXT.has(e);
}

/** Apply Obsidian's `|200` or `|200x100` embed size to an element. */
function applySize(el: HTMLElement, size: string | null | undefined): void {
  const m = size?.trim().match(/^(\d+)(?:x(\d+))?$/);
  if (!m) return;
  el.setAttr("width", m[1]);
  if (m[2]) el.setAttr("height", m[2]);
}

/**
 * Build an <img>, <audio> or <video> element for a vault file embed, or return
 * null if the link doesn't resolve to a media file.
 */
export function createMediaEl(
  app: App,
  link: string,
  size: string | null | undefined,
  sourcePath: string,
): HTMLElement | null {
  const path = link.split("#")[0].trim();
  const file = app.metadataCache.getFirstLinkpathDest(path, sourcePath);
  if (!(file instanceof TFile)) return null;
  const ext = file.extension.toLowerCase();
  const src = app.vault.getResourcePath(file);
  let el: HTMLElement;
  if (IMAGE_EXT.has(ext)) {
    el = createEl("img", { attr: { src, alt: size && !/^\d/.test(size) ? size : file.basename } });
  } else if (AUDIO_EXT.has(ext)) {
    el = createEl("audio", { attr: { src, controls: "", preload: "metadata" } });
  } else if (VIDEO_EXT.has(ext)) {
    el = createEl("video", { attr: { src, controls: "", preload: "metadata" } });
  } else {
    return null;
  }
  el.addClass("sf-media");
  applySize(el, size);
  return el;
}

/**
 * MarkdownRenderer leaves some `![[...]]` embeds unloaded when it renders
 * outside a note (as in the review modal). Fill in any media embed that is
 * still empty after rendering.
 */
export function resolveMediaEmbeds(app: App, root: HTMLElement, sourcePath: string): void {
  root.querySelectorAll<HTMLElement>(".internal-embed").forEach((embed) => {
    if (embed.querySelector("img, audio, video")) return;
    const link = embed.getAttribute("src");
    if (!link) return;
    const media = createMediaEl(app, link, embed.getAttribute("width") ?? embed.getAttribute("alt"), sourcePath);
    if (!media) return;
    embed.empty();
    embed.appendChild(media);
    embed.addClass("is-loaded", "media-embed");
  });
}

/** Start the first audio clip in `root`, if any. Browsers may block this silently. */
export function autoplayFirstAudio(root: HTMLElement): void {
  const audio = root.querySelector("audio");
  if (audio) void audio.play().catch(() => undefined);
}
