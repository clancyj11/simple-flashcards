import { Extension, RangeSetBuilder } from "@codemirror/state";
import { Decoration, DecorationSet, EditorView, ViewPlugin, ViewUpdate } from "@codemirror/view";
import { Settings } from "../types";
import { scanCards } from "../parser";
import { CardScanner, hasRescan } from "./cardScan";

const DELIM_MARK = Decoration.mark({ class: "sf-lp-delim" });
const HEADER_RE = /:::\s*$/;
// No lookbehind: regex lookbehind is a syntax error on iOS before 16.4.
// Group 1 is the whitespace before the delimiter, group 2 the delimiter.
const INLINE_DELIM = /(\s)(>>|<<|<>|::)(?=\s)/g;
const END_DELIM = /(;;)\s*$/;

/**
 * Always-on (setting-gated) styling of card syntax in the editor: the `:::`
 * block marker and delimiter tokens on actual card lines get an accent.
 * Cosmetic only — separate from the inline-review extension.
 */
export function livePreviewExtension(getSettings: () => Settings): Extension {
  return ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;
      private scanner: CardScanner;

      constructor(view: EditorView) {
        this.scanner = new CardScanner(
          view,
          (text) => scanCards(text, "__lp__", getSettings()),
          () => JSON.stringify(getSettings()),
        );
        this.decorations = this.build(view);
      }

      update(u: ViewUpdate): void {
        if (u.docChanged) {
          // Keep existing marks in place while typing; rescan once it pauses.
          this.decorations = this.decorations.map(u.changes);
          this.scanner.schedule();
        } else if (hasRescan(u.transactions) || (u.viewportChanged && !this.scanner.pending)) {
          this.decorations = this.build(u.view);
        }
      }

      destroy(): void {
        this.scanner.destroy();
      }

      private build(view: EditorView): DecorationSet {
        const builder = new RangeSetBuilder<Decoration>();
        const settings = getSettings();
        if (!settings.livePreviewStyling) return builder.finish();

        // Only style delimiters that the parser actually treats as cards.
        const cardLines = new Set(
          this.scanner.get().map((c) => c.startLine),
        );

        for (const { from, to } of view.visibleRanges) {
          let pos = from;
          while (pos <= to) {
            const line = view.state.doc.lineAt(pos);
            const marks: Array<[number, number]> = [];

            if (HEADER_RE.test(line.text)) {
              const idx = line.text.length - line.text.replace(/:::\s*$/, "").length;
              const start = line.from + line.text.length - idx;
              marks.push([start, start + 3]);
            } else if (cardLines.has(line.number - 1)) {
              let m: RegExpExecArray | null;
              INLINE_DELIM.lastIndex = 0;
              while ((m = INLINE_DELIM.exec(line.text))) {
                const start = line.from + m.index + m[1].length;
                marks.push([start, start + m[2].length]);
              }
              const end = line.text.match(END_DELIM);
              if (end) {
                const start = line.from + (end.index ?? 0);
                marks.push([start, start + 2]);
              }
            }

            marks.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
            for (const [s, e] of marks) builder.add(s, e, DELIM_MARK);

            pos = line.to + 1;
          }
        }
        return builder.finish();
      }
    },
    {
      decorations: (v) => v.decorations,
    },
  );
}
