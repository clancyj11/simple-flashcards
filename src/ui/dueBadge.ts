import { debounce, Plugin } from "obsidian";
import { Store } from "../store";
import { collectCards } from "../queue";

/** Re-count at least this often, so cards that come due while idle show up. */
const REFRESH_MS = 5 * 60 * 1000;

/**
 * Status bar item showing how many cards are due. Clicking it starts a
 * whole-vault review. Re-counts after reviews, after note edits (debounced),
 * and every few minutes.
 */
export class DueBadge {
  private el: HTMLElement;
  private running = false;
  private again = false;
  readonly refresh: () => void;

  constructor(
    private plugin: Plugin,
    private store: Store,
    onClick: () => void,
  ) {
    this.el = plugin.addStatusBarItem();
    this.el.addClass("sf-due-badge", "mod-clickable");
    this.el.addEventListener("click", onClick);
    this.refresh = debounce(() => void this.update(), 1500, true);

    const { vault, workspace } = plugin.app;
    plugin.registerEvent(vault.on("modify", this.refresh));
    plugin.registerEvent(vault.on("create", this.refresh));
    plugin.registerEvent(vault.on("delete", this.refresh));
    plugin.registerEvent(vault.on("rename", this.refresh));
    plugin.register(store.onChange(this.refresh));
    plugin.registerInterval(window.setInterval(this.refresh, REFRESH_MS));
    workspace.onLayoutReady(() => void this.update());
  }

  private async update(): Promise<void> {
    if (!this.store.settings.showDueBadge || !this.store.settings.spacedRepetitionEnabled) {
      this.el.hide();
      return;
    }
    // One count at a time; a change during a count triggers one more.
    if (this.running) {
      this.again = true;
      return;
    }
    this.running = true;
    try {
      const rows = await collectCards(this.plugin.app.vault, this.store, { reconcile: false });
      let due = 0;
      let fresh = 0;
      for (const r of rows) {
        if (r.status === "due") due += 1;
        else if (r.status === "new") fresh += 1;
      }
      const newToday = Math.min(fresh, this.store.settings.newCardsPerSession);
      this.el.setText(`${due} due`);
      this.el.setAttr(
        "aria-label",
        `Flashcards: ${due} due, ${fresh} new (${newToday} per session). Click to review.`,
      );
      this.el.setAttr("data-tooltip-position", "top");
      this.el.toggleClass("sf-due-badge-zero", due === 0);
      this.el.show();
    } catch (e) {
      console.error("Simple Flashcards: due count failed", e);
    } finally {
      this.running = false;
      if (this.again) {
        this.again = false;
        void this.update();
      }
    }
  }
}
