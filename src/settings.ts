import { App, PluginSettingTab, Setting, SettingDefinitionItem, SettingGroupItem } from "obsidian";
import type SimpleFlashcardsPlugin from "./main";
import { Settings } from "./types";

type BoolKey = {
  [K in keyof Settings]: Settings[K] extends boolean ? K : never;
}[keyof Settings];
type NumKey = { [K in keyof Settings]: Settings[K] extends number ? K : never }[keyof Settings];
type StrKey = { [K in keyof Settings]: Settings[K] extends string ? K : never }[keyof Settings];

/**
 * One row of the settings tab. The same list drives the declarative settings
 * API (Obsidian 1.13+, searchable from the settings search) and the
 * imperative `display()` fallback for older versions.
 */
type Row =
  | { kind: "toggle"; key: BoolKey; name: string; desc: string }
  | {
      kind: "number";
      key: NumKey;
      name: string;
      desc: string;
      min: number;
      integer?: boolean;
    }
  | { kind: "text"; key: StrKey; name: string; desc: string }
  /** A description-only row with no control. */
  | { kind: "note"; name: string; desc: string };

interface Section {
  heading: string;
  rows: Row[];
}

const SECTIONS: Section[] = [
  {
    heading: "Spaced repetition",
    rows: [
      {
        kind: "toggle",
        key: "spacedRepetitionEnabled",
        name: "Enable spaced repetition",
        desc: "When off, reviews are a plain flip-through with no scheduling.",
      },
      {
        kind: "number",
        key: "startingEase",
        name: "Starting ease",
        desc: "Initial SM-2 ease factor for new cards (default 2.5).",
        min: 1.3,
      },
      {
        kind: "number",
        key: "easyBonus",
        name: "Easy bonus",
        desc: "Extra interval multiplier applied on an 'Easy' rating.",
        min: 1,
      },
      {
        kind: "number",
        key: "hardFactor",
        name: "Hard factor",
        desc: "Interval multiplier applied on a 'Hard' rating.",
        min: 1,
      },
      {
        kind: "number",
        key: "newCardsPerSession",
        name: "New cards per session",
        desc: "Maximum brand-new cards introduced in one review session.",
        min: 0,
        integer: true,
      },
      {
        kind: "toggle",
        key: "showDueBadge",
        name: "Show due count in status bar",
        desc: "A count of due cards at the bottom of the window. Click it to start a review.",
      },
    ],
  },
  {
    heading: "Decks",
    rows: [
      {
        kind: "text",
        key: "deckTagPrefix",
        name: "Deck tag prefix",
        desc:
          "Tag prefix that assigns a deck. With 'deck', a `#deck/Spanish` tag " +
          "(on a card's line, or anywhere in its note) puts cards in deck 'Spanish'.",
      },
    ],
  },
  {
    heading: "Appearance",
    rows: [
      {
        kind: "toggle",
        key: "livePreviewStyling",
        name: "Style card syntax in live preview",
        desc: "Highlight card delimiters and render deck tags as pills while editing.",
      },
      {
        kind: "toggle",
        key: "autoplayAudio",
        name: "Play audio automatically",
        desc:
          "When a card face with an embedded audio clip (e.g. ![[word.mp3]]) is shown " +
          "in review, play its first clip.",
      },
    ],
  },
  {
    heading: "Card syntax",
    rows: [
      {
        kind: "note",
        name: "Where cards live",
        desc:
          "Cards are only read inside a block: a bullet ending with ':::' opens " +
          "the block, and each of its direct child bullets becomes a card if it " +
          "contains one of the delimiters below. Text outside a ':::' block is " +
          "never scanned.",
      },
      { kind: "toggle", key: "enableBasic", name: "Basic  ::", desc: "Concept :: Descriptor" },
      { kind: "toggle", key: "enableForward", name: "Forward  >>", desc: "Question >> Answer" },
      {
        kind: "toggle",
        key: "enableBackward",
        name: "Backward  <<",
        desc: "Question << Answer (prompts from the answer side)",
      },
      {
        kind: "toggle",
        key: "enableBidirectional",
        name: "Bidirectional  <>",
        desc: "Term A <> Term B (two cards)",
      },
      {
        kind: "toggle",
        key: "enableCloze",
        name: "Cloze  {}",
        desc: "Text with a {hidden} span; {1|grouped} clozes hide together",
      },
      {
        kind: "toggle",
        key: "enableMultiline",
        name: "Multiline  ;;",
        desc: "Prompt ;; with an indented answer below",
      },
      {
        kind: "toggle",
        key: "reverseBasicCards",
        name: "Reverse :: cards",
        desc:
          "Also quiz every '::' card back-to-front, as a second card with its own schedule. " +
          "Use '<>' instead to reverse only some cards.",
      },
    ],
  },
];

/** Error text for an invalid number, or undefined if `n` is acceptable. */
function numberError(row: Extract<Row, { kind: "number" }>, n: number): string | undefined {
  if (!Number.isFinite(n)) return "Enter a number.";
  if (row.integer && !Number.isInteger(n)) return "Enter a whole number.";
  if (n < row.min) return `Must be at least ${row.min}.`;
  return undefined;
}

function cleanTagPrefix(v: string): string {
  return v.trim().replace(/^#/, "");
}

export class SimpleFlashcardsSettingTab extends PluginSettingTab {
  private plugin: SimpleFlashcardsPlugin;

  constructor(app: App, plugin: SimpleFlashcardsPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  /** Settings live on the plugin's store, not `plugin.settings`. */
  getControlValue(key: string): unknown {
    return this.plugin.store.settings[key as keyof Settings];
  }

  async setControlValue(key: string, value: unknown): Promise<void> {
    const v = key === "deckTagPrefix" ? cleanTagPrefix(String(value)) : value;
    await this.save({ [key]: v } as Partial<Settings>);
  }

  private async save(patch: Partial<Settings>): Promise<void> {
    await this.plugin.store.updateSettings(patch);
    if ("livePreviewStyling" in patch) this.app.workspace.updateOptions();
  }

  /** Obsidian 1.13+: declarative settings, which also show up in settings search. */
  getSettingDefinitions(): SettingDefinitionItem[] {
    return SECTIONS.map((section) => ({
      type: "group" as const,
      heading: section.heading,
      items: section.rows.map((row): SettingGroupItem => {
        switch (row.kind) {
          case "note":
            return { name: row.name, desc: row.desc, searchable: false };
          case "toggle":
            return { name: row.name, desc: row.desc, control: { type: "toggle", key: row.key } };
          case "text":
            return {
              name: row.name,
              desc: row.desc,
              control: {
                type: "text",
                key: row.key,
                validate: (v: string) => (cleanTagPrefix(v) ? undefined : "Enter a tag prefix."),
              },
            };
          case "number":
            return {
              name: row.name,
              desc: row.desc,
              control: {
                type: "number",
                key: row.key,
                min: row.min,
                step: row.integer ? 1 : "any",
                validate: (n: number) => numberError(row, n),
              },
            };
        }
      }),
    }));
  }

  /** Fallback for Obsidian versions before 1.13, which don't call getSettingDefinitions(). */
  display(): void {
    const { containerEl } = this;
    containerEl.empty();
    const settings = this.plugin.store.settings;

    for (const section of SECTIONS) {
      new Setting(containerEl).setName(section.heading).setHeading();
      for (const row of section.rows) {
        const s = new Setting(containerEl).setName(row.name).setDesc(row.desc);
        switch (row.kind) {
          case "note":
            break;
          case "toggle":
            s.addToggle((t) =>
              t.setValue(settings[row.key]).onChange(async (v) => {
                await this.save({ [row.key]: v });
              }),
            );
            break;
          case "text":
            s.addText((t) =>
              t.setValue(settings[row.key]).onChange(async (v) => {
                const clean = cleanTagPrefix(v);
                if (clean) await this.save({ [row.key]: clean });
              }),
            );
            break;
          case "number":
            s.addText((t) =>
              t.setValue(String(settings[row.key])).onChange(async (v) => {
                const n = Number(v);
                if (v.trim() && !numberError(row, n)) await this.save({ [row.key]: n });
              }),
            );
            break;
        }
      }
    }
  }
}
