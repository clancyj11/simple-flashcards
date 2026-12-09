import { App, Component, MarkdownRenderer } from "obsidian";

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

  // Rendered internal links don't navigate on their own inside a modal.
  el.querySelectorAll<HTMLAnchorElement>("a.internal-link").forEach((a) => {
    a.addEventListener("click", (evt) => {
      evt.preventDefault();
      const href = a.getAttribute("data-href") ?? a.getAttribute("href");
      if (href) void app.workspace.openLinkText(href, sourcePath, true);
    });
  });
}
