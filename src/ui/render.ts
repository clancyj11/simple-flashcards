import { App, Component, MarkdownRenderer } from "obsidian";
import { createMediaEl, EMBED_RE, resolveMediaEmbeds } from "./media";

const WIKILINK_RE = /!?\[\[([^\[\]|]*?)(?:\|([^\[\]]*))?\]\]/g;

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

/**
 * Render card text as Markdown, so wikilinks, emphasis, math, etc. display
 * the way they do in the note. Each line is rendered as its own block, so the
 * line breaks of multi-line (`;;`) answers are preserved.
 */
export async function renderCardText(
  app: App,
  text: string,
  el: HTMLElement,
  sourcePath: string,
  component: Component,
): Promise<void> {
  el.empty();
  el.addClass("sf-markdown");
  for (const line of text.split("\n")) {
    const lineEl = el.createDiv({ cls: "sf-card-line" });
    if (!line.trim()) {
      lineEl.addClass("sf-card-line-empty");
      continue;
    }
    await MarkdownRenderer.render(app, line, lineEl, sourcePath, component);
  }

  resolveMediaEmbeds(app, el, sourcePath);

  // Rendered internal links don't navigate on their own inside a modal.
  el.querySelectorAll<HTMLAnchorElement>("a.internal-link").forEach((a) => {
    a.addEventListener("click", (evt) => {
      evt.preventDefault();
      const href = a.getAttribute("data-href") ?? a.getAttribute("href");
      if (href) void app.workspace.openLinkText(href, sourcePath, true);
    });
  });
}

/**
 * Append plain card text to `el`, turning `![[image.png]]` / `![[clip.mp3]]`
 * embeds into media elements and other wikilinks into their display text.
 * Used for cloze lines, which are built span by span rather than rendered.
 */
export function appendTextWithMedia(
  app: App,
  el: HTMLElement,
  text: string,
  sourcePath: string,
): void {
  let last = 0;
  for (const m of text.matchAll(EMBED_RE)) {
    const media = createMediaEl(app, m[1], m[2], sourcePath);
    if (!media) continue;
    if (m.index! > last) el.appendText(wikilinkDisplayText(text.slice(last, m.index)));
    el.appendChild(media);
    last = m.index! + m[0].length;
  }
  if (last < text.length) el.appendText(wikilinkDisplayText(text.slice(last)));
}
