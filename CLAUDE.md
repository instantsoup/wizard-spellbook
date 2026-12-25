# Spellbook

A phone-first PWA for D&D 3.5e spellcasters: keep spellbooks, prepare spells, track the
day's casting, and see what the book cost. Live at
https://majesticfacesweater.com/spellbook/ (GitHub Pages, deployed on every push to
`main`). The player and their group use it at the table; feedback comes in as GitHub issues
from the app's More → Feedback.

Read `docs/PLAN.md` for the rules reference, data model, screens and build history, and
`docs/spell-format.md` for the spell file format. This file is the short version plus the
decisions that matter most.

## Commands

- `npm run dev`: dev server. `npm run build`: typecheck and build.
- `npm test`: Vitest unit tests. `npm run lint`: oxlint.
- `npm run e2e`: build, then Playwright on the `phone` project (Pixel 7). Pass `-- --trace off`.
  `npm run e2e:ios` is the WebKit run (it has its own workflow; the offline test is skipped there).
- Before pushing: `npx tsc -b`, `npm run lint` (no warnings), `npm test` and `npm run e2e` all
  pass. Check UI changes on a phone-sized screenshot.

## Layout

- `src/rules/`: the pure rules engine (slots, bonus spells, specialists, free picks, costs,
  pages, alignment, preparation, ledger). No React or storage. Well tested; keep it that way.
- `src/rules/books.ts`: spellbook pages and capacity (Boccob's), and what writing a spell costs.
  A learn request carries the book itself (`req.book`).
- `src/rules/classes.ts`: what each class does differently (spell list, casting ability,
  spells-per-day table, spellbook, specialty, domains, cure/inflict swaps, alignment blocks).
  Everything else asks `classRules(c)`; never compare `casterClass` to a name (a test checks).
  A new class is a new entry there plus any rules new to it.
- `src/data/`: Dexie (IndexedDB) storage, schema versions and upgrades in `db.ts`, character
  and spellbook actions in `characters.ts`, backup/restore, spell loading and the spell schema.
  Spells load once into a shared store (`spells.ts`): `useSpells(list)` returns the same arrays
  to every screen until the spells change, so memoize on them rather than copying.
- `src/features/<screen>/`: screens (library, spellbook, prepare, today, ledger, characters, more).
  Screens don't import from each other; anything two screens share goes in `src/components/`
  (UI) or `src/data/` (hooks, storage). Rules (costs, pages, which slot to spend) belong in
  `src/rules/`, not in a screen.
- Per-device preferences (theme, filters, open book) go through `src/data/local.ts`, never
  `localStorage` directly.
- `public/data/spells/`: bundled spell files, loaded in `manifest.json` order (later files win
  on the same id).
- `public/data/domains.json`: cleric domains (granted power, spell per level 1–9), applied to
  the spells as they load (`src/data/domains.ts`). Built in dnd-data (`scripts/build_domains.sh`).
- `scripts/`: data pipeline (build the SRD file, convert spell lists, apply corrections, validate).

## Spell data and licensing (do not break)

- `srd.json` is the SRD (Open Game Content): full text is fine.
- `kanderra.json` is the group's own homebrew setting, published with the author's agreement.
- Every other bundled file (`index-*.json`) is from WotC books and holds **stats and a one-line
  summary only**, with `"Summary only. Full text: <Book>, p. N."`. Never add book text to the
  public repo or site; a test checks this. Full text lives in a separate **private** data repo
  (dnd-data) and is loaded on a phone through More → My spells → Import file, replacing the
  summaries by id.
- `domains.json` is the one exception, by the owner's decision: every domain's spell list and
  its granted power text (a few sentences each), from the SRD and the books. Spell text still
  never goes in it.
- No Forgotten Realms: Spell Compendium reprints some domains and spells from Forgotten Realms
  books (Player's Guide to Faerûn, Underdark), which the group doesn't use. The Balance, Drow and
  Spider domains are left out (`scripts/lib/classes.ts` and the dnd-data domain build), along with
  spells only on them (*cloak of dark power*, *clarity of mind*, *weighed in the balance*).
- When a spell exists in several printings, the later 3.5 one wins: Spell Compendium over the
  book it reprints, and anything 3.5 over Savage Species (3.0/3.25).
- Spell ids are stable: books refer to spells by id.

## Rules decisions

- Rules as written; no table-rule settings. Learning costs 100 gp × spell level (cantrips 100 gp).
- Characters: wizard or cleric (`casterClass`, the `Character` type; the level is `classLevel`);
  custom casting score and DC modifier for classes like Tainted Scholar; prestige caster levels
  add to caster level (and, for wizards, free picks).
- Clerics: cleric table, Wisdom (`wis`), two `domains` with one domain slot per level 1–9 (a
  spell from either domain), prepare from the whole cleric list (no spellbook, Book and Ledger
  tabs hidden), can't cast spells opposed to their own or `deityAlignment`, and swap prepared
  spells (not domain slots) for cure (good) or inflict (evil; neutral picks `spontaneous`).
- Starting cantrips: every 0-level wizard spell from every book (PH p. 57 "all 0-level wizard
  spells"), minus prohibited schools. Characters remember cantrips already given
  (`cantripsOffered`), so cantrips from new books arrive once and removed ones stay removed.
- Spellbooks: several per character; the first is "Starting spellbook". 100 pages (1 per spell
  level, 1 for a cantrip); a Boccob's blessed book has 1000 and costs nothing to write in.
  Copying your own spell to another book costs half. A spell that doesn't fit is blocked.
  Free picks are per character, not per book.
- Scrolls: copying from a scroll records the scroll's price too (default DMG market price).
- Corrupt (BoVD) and sanctified (BoED) spells: `special` field; on every prepared caster's list
  (wizard, cleric, druid; paladin/ranger up to 4th), shown as "Corrupt 3".
- Alignment (optional): evil characters can't learn or prepare sanctified spells; for wizards,
  opposed alignment descriptors give a note, not a block (clerics are blocked).
- Library: alphabetical by default, level chips to narrow; rows drawn 60 at a time with
  infinite scroll (drawing all ~2,500 rows makes filter taps take seconds on a phone).

## Conventions

- Phone first: 44 px tap targets, no sideways scrolling, parchment and dark themes.
- Plain, short UI text. Don't add settings for things the rules decide.
- The app was "Wizard's Spellbook" at /wizard-spellbook/ until 2026-12. The database name and
  the backup file tag keep that name (changing them would hide saved data and old backups).
  The `instantsoup/wizard-spellbook` repo is now only a redirect to this site.
- Database changes: put the row change in `src/data/migrate.ts` (one migration per table) and
  add a Dexie version whose upgrade runs it (`migrateTable` in `db.ts`). Backup restore runs the
  same migrations, and a test checks an old phone and an old backup end up identical.
- Don't reformat whole files (the project doesn't run Prettier).
- Commit to `main` and push; the deploy workflow publishes the site.
