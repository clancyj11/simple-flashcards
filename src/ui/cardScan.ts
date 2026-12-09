import { StateEffect, Text } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { Card } from "../types";

/** Dispatched once typing pauses, telling card-aware extensions to rescan. */
export const rescanEffect = StateEffect.define<null>();

/** Delay after the last edit before a note is rescanned for cards. */
export const RESCAN_DELAY_MS = 250;

/**
 * Card scanning for editor extensions, so a note is not re-parsed on every
 * keystroke or scroll:
 * - Results are cached per document version (CodeMirror `Text` is immutable),
 *   so viewport changes and widget clicks reuse the last scan.
 * - `schedule()` debounces a rescan after edits; until it fires, extensions map
 *   their existing decorations through the changes instead of rebuilding.
 */
export class CardScanner {
  private doc: Text | null = null;
  private key = "";
  private cards: Card[] = [];
  private timer: number | null = null;

  constructor(
    private view: EditorView,
    private scan: (text: string) => Card[],
    private cacheKey: () => string = () => "",
  ) {}

  /** Cards for the view's current document, scanning only if it changed. */
  get(): Card[] {
    const doc = this.view.state.doc;
    const key = this.cacheKey();
    if (doc !== this.doc || key !== this.key) {
      this.cards = this.scan(doc.toString());
      this.doc = doc;
      this.key = key;
    }
    return this.cards;
  }

  /** Whether a debounced rescan is waiting to fire. */
  get pending(): boolean {
    return this.timer !== null;
  }

  /** (Re)start the debounce timer; fires `rescanEffect` when typing pauses. */
  schedule(): void {
    if (this.timer !== null) window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => {
      this.timer = null;
      this.view.dispatch({ effects: rescanEffect.of(null) });
    }, RESCAN_DELAY_MS);
  }

  destroy(): void {
    if (this.timer !== null) window.clearTimeout(this.timer);
    this.timer = null;
  }
}

/** True if any transaction in the update carries `rescanEffect`. */
export function hasRescan(transactions: readonly { effects: readonly StateEffect<unknown>[] }[]): boolean {
  return transactions.some((t) => t.effects.some((e) => e.is(rescanEffect)));
}
