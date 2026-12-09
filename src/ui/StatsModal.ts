import { App, Modal } from "obsidian";
import { Store } from "../store";
import { collectCards } from "../queue";
import { computeStats, Stats } from "../stats";

function pct(v: number | null): string {
  return v === null ? "–" : `${Math.round(v * 100)}%`;
}

/** Cards due today, streak, retention, and a 30-day history and 7-day forecast. */
export class StatsModal extends Modal {
  private store: Store;

  constructor(app: App, store: Store) {
    super(app);
    this.store = store;
    this.modalEl.addClass("sf-stats-modal");
  }

  async onOpen(): Promise<void> {
    const { contentEl, titleEl } = this;
    titleEl.setText("Flashcard stats");
    contentEl.empty();
    contentEl.createDiv({ cls: "sf-empty", text: "Scanning vault…" });

    let stats: Stats;
    try {
      const rows = await collectCards(this.app.vault, this.store);
      stats = computeStats(rows, this.store.data.history);
    } catch (e) {
      contentEl.empty();
      contentEl.createDiv({ cls: "sf-empty", text: "Failed to scan vault." });
      console.error("Simple Flashcards: stats scan failed", e);
      return;
    }
    contentEl.empty();
    this.render(stats);
  }

  private render(s: Stats): void {
    const { contentEl } = this;

    const tiles = contentEl.createDiv({ cls: "sf-stats-tiles" });
    const tile = (label: string, value: string, hint?: string) => {
      const t = tiles.createDiv({ cls: "sf-stats-tile" });
      t.createDiv({ cls: "sf-stats-value", text: value });
      t.createDiv({ cls: "sf-stats-label", text: label });
      if (hint) t.setAttr("title", hint);
    };
    tile("due today", String(s.dueToday), "Reviewed cards due by the end of today");
    tile("new", String(s.fresh), "Cards you haven't reviewed yet");
    tile("reviewed today", String(s.reviewedToday));
    tile("day streak", String(s.streak), "Days in a row with at least one review");
    tile(
      "retention (30 days)",
      pct(s.retention30),
      "Share of reviews of previously seen cards not rated Again",
    );
    tile("total cards", String(s.total), `${s.suspended} suspended`);

    contentEl.createEl("h4", { text: "Reviews, last 30 days" });
    const maxReviews = Math.max(1, ...s.daily.map((d) => d.reviews));
    const history = contentEl.createDiv({ cls: "sf-stats-chart" });
    for (const d of s.daily) {
      const col = history.createDiv({ cls: "sf-stats-col" });
      col.setAttr(
        "title",
        `${d.day}: ${d.reviews} review${d.reviews === 1 ? "" : "s"}` +
          (d.retention === null ? "" : `, ${pct(d.retention)} retention`),
      );
      const bar = col.createDiv({ cls: "sf-stats-barwrap" }).createDiv({ cls: "sf-stats-bar" });
      bar.style.height = `${(d.reviews / maxReviews) * 100}%`;
    }

    contentEl.createEl("h4", { text: "Coming due, next 7 days" });
    const maxDue = Math.max(1, ...s.forecast);
    const forecast = contentEl.createDiv({ cls: "sf-stats-chart sf-stats-forecast" });
    s.forecast.forEach((n, i) => {
      const col = forecast.createDiv({ cls: "sf-stats-col" });
      const when = new Date();
      when.setDate(when.getDate() + i + 1);
      const label = when.toLocaleDateString(undefined, { weekday: "short" });
      col.setAttr("title", `${label}: ${n} due`);
      const bar = col
        .createDiv({ cls: "sf-stats-barwrap" })
        .createDiv({ cls: "sf-stats-bar sf-stats-bar-forecast" });
      bar.style.height = `${(n / maxDue) * 100}%`;
      col.createDiv({ cls: "sf-stats-axis", text: label });
    });
  }
}
