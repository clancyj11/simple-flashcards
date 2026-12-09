# Simple Flashcards

RemNote-style flashcards for Obsidian. Write cards inline in your notes with
simple delimiters, then review them with optional spaced repetition.

## Install

Copy `main.js`, `manifest.json`, and `styles.css` into
`<your-vault>/.obsidian/plugins/simple-flashcards/`, then enable
**Simple Flashcards** under Settings → Community plugins.

## The `:::` block — where cards live

Cards are **only** read inside a block. A bullet ending with `:::` opens a
block; each of its **direct child bullets** becomes a card *if* it contains a
delimiter. Plain bullets, deeper-nested bullets, and anything outside a `:::`
block are ignored — so template files, LaTeX math, and ordinary prose are
never mistaken for cards.

```markdown
- French vocab :::
    - Capital of France :: Paris
    - el perro >> the dog
    - just a note to myself        <- no delimiter, ignored
```

## Card delimiters

| Syntax | Example | Result |
|--------|---------|--------|
| `::` basic | `Capital of France :: Paris` | front → back |
| `>>` forward | `Question >> Answer` | front → back |
| `<<` backward | `Answer << Question` | prompts from the right side |
| `<>` bidirectional | `uno <> one` | two cards, one each direction |
| `{}` cloze | `The sky is {blue}` | fill-in-the-blank |
| `;;` multiline | `Planets ;;` | answer is the bullet's own sub-bullets |

**Grouped clozes** — number them so several blanks hide together as one card:

```markdown
- Geography :::
    - {1|Paris} is the capital of {1|France}; {2|Berlin} is in Germany.
```

**Multiline answer** — the `;;` bullet's children are its answer:

```markdown
- Astronomy :::
    - Inner planets ;;
        - Mercury
        - Venus, Earth, Mars
```

## Decks

Tag a card with `#deck/Name` to file it into a deck (nesting allowed:
`#deck/Spanish/Verbs`). Put the tag on the `:::` header to deck the whole
block, on a single card line to deck just that card, or anywhere in the note as
a default. Cards with no tag go to the **Default** deck. The deck prefix
(`deck`) is configurable in settings.

## Reviewing

Open the command palette and run any of:

- **Review due cards (whole vault)** — review everything that's due. Also on
  the ribbon (layers icon).
- **Review a deck…** — pick a deck from a list showing due/new counts.
- **Review a folder or tag…** — review only notes in a folder (and its
  sub-folders) or with a tag (frontmatter or inline; `#lang` also covers
  `#lang/es`). You can also right-click a folder → *Review flashcards in this
  folder*.
- **Review current note** — review only this note's cards.
- **Toggle inline review for current note** — review in place: answers blur,
  click *Reveal*, then rate without leaving the note.

In the review modal: **Show answer** (or `Space`), then rate **Again / Hard /
Good / Easy** (or keys `1`–`4`). *Suspend card* removes it from rotation.
If spaced repetition is turned off in settings, review is a plain flip-through.

The **status bar** shows how many cards are due; click it to start a review.

### Images and audio

Card faces render as Markdown, so embeds work on either side:

```markdown
- Anatomy :::
    - ![[heart-diagram.png|300]] :: The heart
    - el perro ![[perro.mp3]] :: the dog
```

Images, audio and video show in review (including cloze lines). Turn on
*Play audio automatically* to hear a face's first clip as soon as it's shown.

### Reverse cards

Turn on *Reverse :: cards* in settings to also quiz every `::` card
back-to-front, as a second card with its own schedule. Your existing progress
on the front-to-back cards is kept. To reverse only some cards, use `<>`.

## Stats

**Show stats** shows cards due today, new cards, reviews today, your day
streak, retention over the last 30 days (the share of reviews of
already-seen cards not rated *Again*), a 30-day review chart and a 7-day
forecast. Review history is kept per day in the plugin's `data.json`, starting
from this version.

## Export to Anki

**Export all cards to Anki** (or **Export a folder or tag to Anki…**) writes
a text file to `Flashcards export/` in your vault, which Anki 2.1.55+ imports
with *File → Import*. Decks keep their hierarchy (`Spanish/Verbs` becomes
`Spanish::Verbs`), cloze lines become Cloze notes, and every other card
becomes a Basic note. Re-exporting and importing again updates the same notes
instead of duplicating them, as long as the card text hasn't changed.
Embedded images and audio are copied to `Flashcards export/media/`; copy those
into Anki's `collection.media` folder before importing. Scheduling progress is
not exported.

## Browsing & editing

- **Browse all flashcards** — a searchable list of every card with its deck,
  type, and status; click a row to jump to that line in the note.
- **Right-click a card line** for: *review this card*, *reset schedule*,
  *suspend / unsuspend*.

## Spaced repetition

Scheduling uses the SM-2 algorithm. Intervals, ease, and due dates are stored
in the plugin's own `data.json` — your notes are never modified. If you edit a
card's text, the plugin fuzzy-matches it back to its original schedule so your
progress isn't lost.

## Settings

- **Spaced repetition** — enable/disable; tune starting ease, easy bonus, hard
  factor, and new-cards-per-session.
- **Show due count in status bar** — on by default.
- **Decks** — change the deck tag prefix.
- **Appearance** — toggle live-preview styling of card delimiters, and
  autoplay of audio in review.
- **Card syntax** — enable or disable each delimiter type individually, and
  reverse `::` cards.

## Development

```sh
npm ci          # install dependencies
npm run dev     # rebuild main.js on change
npm run build   # type-check and build main.js
npm test        # run the test suite
npm run lint    # lint with Obsidian's community plugin review rules
```

Releases are built by CI: push a tag matching the version in `manifest.json`
(e.g. `0.1.1`) and the release workflow publishes `main.js`, `manifest.json`
and `styles.css`.
