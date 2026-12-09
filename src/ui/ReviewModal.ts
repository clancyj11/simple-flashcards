import { App, Component, KeymapEventHandler, Modal } from "obsidian";
import { Card, Rating } from "../types";
import { Store } from "../store";
import { appendTextWithMedia, renderCardText, wikilinkDisplayText } from "./render";
import { autoplayFirstAudio } from "./media";

const RATINGS: Array<{ rating: Rating; label: string; cls: string }> = [
  { rating: "again", label: "Again", cls: "sf-rate-again" },
  { rating: "hard", label: "Hard", cls: "sf-rate-hard" },
  { rating: "good", label: "Good", cls: "sf-rate-good" },
  { rating: "easy", label: "Easy", cls: "sf-rate-easy" },
];

/** Render a cloze line into `el`, with each target span blanked or revealed. */
function renderCloze(
  app: App,
  el: HTMLElement,
  card: Card,
  lineText: string,
  spans: Array<[number, number]>,
  reveal: boolean,
) {
  el.empty();
  const sorted = [...spans].sort((a, b) => a[0] - b[0]);
  let cursor = 0;
  for (const [start, end] of sorted) {
    if (start > cursor) appendTextWithMedia(app, el, lineText.slice(cursor, start), card.file);
    const hidden = lineText.slice(start, end);
    const target = el.createSpan({ cls: reveal ? "sf-cloze-filled" : "sf-cloze-blank" });
    if (reveal) appendTextWithMedia(app, target, hidden, card.file);
    else target.setText(wikilinkDisplayText(hidden));
    cursor = end;
  }
  if (cursor < lineText.length) appendTextWithMedia(app, el, lineText.slice(cursor), card.file);
}

export class ReviewModal extends Modal {
  private store: Store;
  private queue: Card[];
  private index = 0;
  private closeCallback?: () => void;
  /** Owns rendered Markdown children for the current card; reset per card. */
  private renderScope: Component | null = null;
  /** Hotkeys bound to the current card; replaced on every card. */
  private hotkeys: KeymapEventHandler[] = [];

  constructor(app: App, store: Store, queue: Card[], closeCallback?: () => void) {
    super(app);
    this.store = store;
    this.queue = [...queue];
    this.closeCallback = closeCallback;
    this.modalEl.addClass("sf-review-modal");
  }

  onOpen(): void {
    this.renderCard();
  }

  onClose(): void {
    this.renderScope?.unload();
    this.renderScope = null;
    this.closeCallback?.();
  }

  private renderCard(): void {
    const { contentEl } = this;
    contentEl.empty();
    // Drop the previous card's hotkeys, or they keep firing (and re-rating
    // the previous card) ahead of this card's handlers.
    for (const h of this.hotkeys) this.scope.unregister(h);
    this.hotkeys = [];
    this.renderScope?.unload();
    this.renderScope = new Component();
    this.renderScope.load();
    const scope = this.renderScope;

    if (this.index >= this.queue.length) {
      contentEl.createDiv({ cls: "sf-empty", text: "All done — no cards left to review." });
      const close = contentEl.createEl("button", { text: "Close" });
      close.addEventListener("click", () => this.close());
      return;
    }

    const card = this.queue[this.index];
    const srEnabled = this.store.settings.spacedRepetitionEnabled;

    contentEl.createDiv({
      cls: "sf-progress",
      text: `Card ${this.index + 1} of ${this.queue.length} · ${card.deck}`,
    });

    const face = contentEl.createDiv({ cls: "sf-card-face" });
    const promptEl = face.createDiv({ cls: "sf-card-prompt" });

    if (card.type === "cloze" && card.lineText && card.clozeSpans) {
      renderCloze(this.app, promptEl, card, card.lineText, card.clozeSpans, false);
      this.autoplay(promptEl);
    } else {
      void renderCardText(this.app, card.front, promptEl, card.file, scope).then(() =>
        this.autoplay(promptEl),
      );
    }

    let revealed = false;
    const revealBtn = contentEl.createEl("button", { text: "Show answer", cls: "mod-cta" });
    const buttonRow = contentEl.createDiv({ cls: "sf-button-row" });

    const suspendBtn = contentEl.createEl("button", { text: "Suspend card", cls: "sf-suspend" });
    suspendBtn.addEventListener("click", () => void this.suspend(card));

    const showAnswer = () => {
      if (revealed) return;
      revealed = true;
      revealBtn.remove();

      if (card.type === "cloze" && card.lineText && card.clozeSpans) {
        renderCloze(this.app, promptEl, card, card.lineText, card.clozeSpans, true);
      } else {
        const answerEl = face.createDiv({ cls: "sf-card-answer" });
        void renderCardText(this.app, card.back, answerEl, card.file, scope).then(() =>
          this.autoplay(answerEl),
        );
      }

      if (srEnabled) {
        for (const { rating, label, cls } of RATINGS) {
          const btn = buttonRow.createEl("button", { text: label, cls });
          btn.addEventListener("click", () => void this.rate(card, rating));
        }
      } else {
        const next = buttonRow.createEl("button", { text: "Next", cls: "mod-cta" });
        next.addEventListener("click", () => this.advance());
      }
    };

    revealBtn.addEventListener("click", showAnswer);

    // Spacebar reveals; 1-4 rate.
    this.hotkeys.push(this.scope.register([], " ", (evt) => {
      evt.preventDefault();
      showAnswer();
      return false;
    }));
    if (srEnabled) {
      RATINGS.forEach(({ rating }, i) => {
        this.hotkeys.push(this.scope.register([], String(i + 1), (evt) => {
          if (!revealed) return false;
          evt.preventDefault();
          void this.rate(card, rating);
          return false;
        }));
      });
    }
  }

  /** Play a face's first audio clip, if the setting is on and the card is still shown. */
  private autoplay(el: HTMLElement): void {
    if (this.store.settings.autoplayAudio && el.isConnected) autoplayFirstAudio(el);
  }

  private async rate(card: Card, rating: Rating): Promise<void> {
    this.store.recordReview(card, rating);
    await this.store.save();

    // "Again" cards come back later in the same session.
    if (rating === "again") this.queue.push(card);
    this.advance();
  }

  private async suspend(card: Card): Promise<void> {
    const sched = this.store.ensureSchedule(card);
    sched.suspended = true;
    await this.store.save();
    this.advance();
  }

  private advance(): void {
    this.index += 1;
    this.renderCard();
  }
}
