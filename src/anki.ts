import { Card } from "./types";
import { AUDIO_EXT, EMBED_RE, IMAGE_EXT, VIDEO_EXT, wikilinkDisplayText } from "./text";

/**
 * Export cards as an Anki text file (File → Import in Anki 2.1.55+).
 *
 * One note per line, tab separated, with header lines telling Anki which
 * column holds the note's GUID, note type, deck and tags. GUIDs are the card
 * ids, so importing again updates the same notes instead of duplicating them.
 * `::`/`>>`/`<<`/`<>`/`;;` cards become "Basic" notes; each cloze line becomes
 * one "Cloze" note with a `{{cN::…}}` deletion per card.
 */

/** Maps a media link in a card (e.g. `img.png`) to the file name it is exported as. */
export type MediaResolver = (link: string, sourcePath: string) => string | null;

export interface AnkiExport {
  text: string;
  notes: number;
}

const TAG = "simple-flashcards";

const CLOZE_OPEN = "";
const CLOZE_NUM_END = "";
const CLOZE_CLOSE = "";
const SLOT = "";

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function extOf(name: string): string {
  const m = name.match(/\.([^./\\]+)$/);
  return m ? m[1].toLowerCase() : "";
}

function mediaHtml(fileName: string): string | null {
  const ext = extOf(fileName);
  if (IMAGE_EXT.has(ext)) return `<img src="${escapeHtml(fileName)}">`;
  if (AUDIO_EXT.has(ext) || VIDEO_EXT.has(ext)) return `[sound:${fileName}]`;
  return null;
}

/**
 * Convert card Markdown to the small HTML subset Anki shows: media, links,
 * bold/italic/highlight, inline code, and MathJax math. Line breaks become <br>.
 */
export function markdownToAnkiHtml(md: string, sourcePath: string, resolve: MediaResolver): string {
  // Pull out pieces whose contents must not be touched, replacing each with a slot.
  const slots: string[] = [];
  const keep = (html: string) => {
    slots.push(html);
    return `${SLOT}${slots.length - 1}${SLOT}`;
  };

  let s = md;
  s = s.replace(/(`+)([\s\S]+?)\1/g, (_m, _t, code: string) => keep(`<code>${escapeHtml(code)}</code>`));
  s = s.replace(/\$\$([\s\S]+?)\$\$/g, (_m, tex: string) => keep(`\\[${escapeHtml(tex)}\\]`));
  s = s.replace(/\$([^$\n]+?)\$/g, (_m, tex: string) => keep(`\\(${escapeHtml(tex)}\\)`));
  s = s.replace(EMBED_RE, (m, link: string) => {
    const name = resolve(link.split("#")[0].trim(), sourcePath);
    const html = name ? mediaHtml(name) : null;
    return html ? keep(html) : m;
  });
  s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (m, _alt: string, url: string) => {
    if (/^[a-z]+:/i.test(url)) return keep(`<img src="${escapeHtml(url)}">`);
    const name = resolve(decodeURI(url), sourcePath);
    const html = name ? mediaHtml(name) : null;
    return html ? keep(html) : m;
  });
  // Regex lookbehind is a syntax error on iOS before 16.4, so leftover
  // `![...](...)` images are matched here and passed through unchanged.
  s = s.replace(/(!?)\[([^\]]+)\]\(([^)\s]+)\)/g, (m, bang: string, text: string, url: string) => {
    if (bang) return m;
    return /^[a-z]+:/i.test(url) ? keep(`<a href="${escapeHtml(url)}">${escapeHtml(text)}</a>`) : text;
  });
  s = wikilinkDisplayText(s);

  s = escapeHtml(s);
  s = s.replace(/\*\*(.+?)\*\*|__(.+?)__/g, (_m, a?: string, b?: string) => `<b>${a ?? b}</b>`);
  s = s.replace(/(^|[^\w*])\*(\S(?:.*?\S)?)\*(?!\*)/g, "$1<i>$2</i>");
  s = s.replace(/(^|[^\w_])_(\S(?:.*?\S)?)_(?![\w_])/g, "$1<i>$2</i>");
  s = s.replace(/~~(.+?)~~/g, "<s>$1</s>");
  s = s.replace(/==(.+?)==/g, "<mark>$1</mark>");
  s = s.replace(/\n/g, "<br>");

  return s.replace(new RegExp(`${SLOT}(\\d+)${SLOT}`, "g"), (_m, i: string) => slots[Number(i)]);
}

/** Quote a field for Anki's CSV-style importer. */
function field(s: string): string {
  return `"${s.replace(/\t/g, " ").replace(/"/g, '""')}"`;
}

function ankiDeck(deck: string): string {
  return deck.split("/").map((p) => p.trim()).filter(Boolean).join("::");
}

/** Build one Cloze note's text from every cloze card on the same line. */
function clozeNoteText(cards: Card[]): string {
  const line = cards[0].lineText ?? cards[0].front;
  const marks: Array<{ start: number; end: number; n: number }> = [];
  cards.forEach((c, i) => {
    for (const [start, end] of c.clozeSpans ?? []) marks.push({ start, end, n: i + 1 });
  });
  marks.sort((a, b) => a.start - b.start);
  let out = "";
  let cursor = 0;
  for (const m of marks) {
    if (m.start < cursor) continue; // overlapping spans can't happen, but stay safe
    out += line.slice(cursor, m.start);
    out += `${CLOZE_OPEN}${m.n}${CLOZE_NUM_END}${line.slice(m.start, m.end)}${CLOZE_CLOSE}`;
    cursor = m.end;
  }
  return out + line.slice(cursor);
}

export function buildAnkiExport(cards: Card[], resolve: MediaResolver): AnkiExport {
  const rows: string[] = [];

  const clozeGroups = new Map<string, Card[]>();
  for (const card of cards) {
    if (card.type === "cloze") {
      const key = `${card.file}\n${card.startLine}\n${card.lineText ?? ""}`;
      const group = clozeGroups.get(key);
      if (group) group.push(card);
      else clozeGroups.set(key, [card]);
      continue;
    }
    rows.push(
      [
        field(card.id),
        field("Basic"),
        field(ankiDeck(card.deck)),
        field(markdownToAnkiHtml(card.front, card.file, resolve)),
        field(markdownToAnkiHtml(card.back, card.file, resolve)),
        field(TAG),
      ].join("\t"),
    );
  }

  for (const group of clozeGroups.values()) {
    const first = group[0];
    const html = markdownToAnkiHtml(clozeNoteText(group), first.file, resolve)
      .replace(new RegExp(`${CLOZE_OPEN}(\\d+)${CLOZE_NUM_END}`, "g"), "{{c$1::")
      .replace(new RegExp(CLOZE_CLOSE, "g"), "}}");
    rows.push(
      [
        // The first card's id is stable for the line as long as its text is unchanged.
        field(`${first.id}-cloze`),
        field("Cloze"),
        field(ankiDeck(first.deck)),
        field(html),
        field(""),
        field(TAG),
      ].join("\t"),
    );
  }

  const header = [
    "#separator:tab",
    "#html:true",
    "#guid column:1",
    "#notetype column:2",
    "#deck column:3",
    "#tags column:6",
  ];
  return { text: header.join("\n") + "\n" + rows.join("\n") + "\n", notes: rows.length };
}
